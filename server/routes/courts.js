const express = require('express');
const rateLimit = require('express-rate-limit');
const { body, validationResult, query } = require('express-validator');
const path = require('path');
const fs = require('fs').promises;
const Court = require('../models/Court');
const Booking = require('../models/Booking');
const { auth, adminAuth, optionalAuth } = require('../middleware/auth');
const { applyStoreScope, checkDocumentStoreAccess, resolveStoreForCreate } = require('../utils/tenantAccess');
const {
  normalizeTimeSlots,
  syncLegacyPricingFromSlots,
} = require('../utils/courtPricing');
const { courtUpload, processCourtImage, deleteFile } = require('../middleware/upload');
const {
  normalizeCourtSlug,
  isValidCourtSlug,
  suggestCourtSlug,
  assertCourtSlugUnique,
  assertCourtNumberUnique,
  formatCourtDuplicateKeyError,
} = require('../utils/courtSlug');
const { normalizeCourtExtraServicesInput } = require('../utils/courtExtraServices');
const { findUserByPhone } = require('../services/botUserService');
const {
  buildPricingForUser,
  calculateDuration: memberCalculateDuration,
} = require('../services/botAvailabilityService');

/** 公開／Bot 共用：登入用戶或 phone → 會員，用來計 finalCost */
async function resolveMemberForAvailabilityPricing(req) {
  if (req.user) return req.user;
  const phone = String(
    req.query?.phone || req.body?.phone || ''
  ).trim();
  if (!phone) return null;
  try {
    return await findUserByPhone(phone);
  } catch (error) {
    console.warn('[availability] findUserByPhone failed:', error.message);
    return null;
  }
}

function buildSlotPricing(court, bookingDate, startTime, endTime, memberUser) {
  const duration = memberCalculateDuration(String(startTime), String(endTime));
  const breakdown = court.getListPriceBreakdown(String(startTime), String(endTime), bookingDate);
  const basePrice = breakdown.startHourlyPrice;
  const listTotal = Math.round(breakdown.total);
  const slotName = court.getTimeSlotName(startTime, bookingDate);
  const hour = parseInt(String(startTime).split(':')[0], 10);
  const isWeekend = bookingDate.getDay() === 0 || bookingDate.getDay() === 6;
  const isPeakHour = isWeekend || (hour >= 18 && hour < 23);
  const memberPricing = buildPricingForUser(
    listTotal,
    duration,
    memberUser,
    breakdown.secondHourListPrice
  );
  return {
    basePrice,
    duration,
    isPeakHour,
    slotName,
    ...memberPricing,
  };
}

async function assertExtraServiceTargetsSameStore(storeId, extras, selfCourtId = null) {
  const courtTargets = (extras || [])
    .filter((e) => e.kind === 'court' && e.targetCourt)
    .map((e) => String(e.targetCourt));
  if (!courtTargets.length) return;
  const unique = [...new Set(courtTargets)];
  if (selfCourtId && unique.some((id) => id === String(selfCourtId))) {
    const err = new Error('額外場地不能選擇本場地本身');
    err.code = 'INVALID_TARGET_COURT';
    throw err;
  }
  const found = await Court.find({
    _id: { $in: unique },
    store: storeId,
  })
    .select('_id')
    .lean();
  if (found.length !== unique.length) {
    const err = new Error('額外場地必須為同一店鋪內的場地');
    err.code = 'INVALID_TARGET_COURT';
    throw err;
  }
}

function handleCourtWriteError(res, error) {
  if (error.code === 'DUPLICATE_NUMBER' || error.code === 'DUPLICATE_SLUG') {
    return res.status(400).json({ message: error.message, code: error.code });
  }
  const dupMsg = formatCourtDuplicateKeyError(error);
  if (dupMsg) {
    return res.status(400).json({
      message: dupMsg,
      code: 'DUPLICATE_KEY',
      keyPattern: error.keyPattern,
      keyValue: error.keyValue,
    });
  }
  return null;
}

// 為批量 API 創建專門的速率限制（跨店日曆會逐場打 batch）
const batchLimiter = rateLimit({
  windowMs: 1 * 60 * 1000, // 1分鐘
  max: 120,
  message: '批量請求過於頻繁，請稍後再試',
  standardHeaders: true,
  legacyHeaders: false
});

const router = express.Router();

// 上傳配置已移至通用中間件

// 計算時間長度（分鐘）
function calculateDuration(startTime, endTime) {
  const [startHour, startMin] = startTime.split(':').map(Number);
  const [endHour, endMin] = endTime.split(':').map(Number);
  
  const startTotalMin = startHour * 60 + startMin;
  let endTotalMin = endHour * 60 + endMin;
  
  // 如果結束時間小於開始時間，表示跨天（例如 22:00 到 00:00）
  if (endTotalMin <= startTotalMin) {
    endTotalMin += 24 * 60; // 加上 24 小時
  }
  
  return endTotalMin - startTotalMin;
}

/** YYYY-MM-DD → 本地日曆日（避免 UTC 解析令 getDay 錯日） */
function parseBookingDate(dateStr) {
  const raw = String(dateStr || '').slice(0, 10);
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(raw);
  if (m) {
    return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  }
  return new Date(dateStr);
}

// @route   GET /api/courts
// @desc    獲取所有場地
// @access  Public
router.get('/', optionalAuth, async (req, res) => {
  try {
    const { type, available, all, store: storeId } = req.query;
    
    let query = {};
    
    // 如果是管理員請求所有場地（包括停用的）
    if (all === 'true') {
      // 不添加 isActive 篩選條件
    } else {
      // 默認只返回啟用的場地
      query.isActive = true;
    }
    
    if (type) {
      query.type = type;
    }

    if (storeId && String(storeId).trim() !== '') {
      query.store = String(storeId).trim();
    }

    // 僅店鋪員工（staff）限制只能看自己管理的店；一般登入用戶／訪客不受此限
    if (
      req.user?.role === 'staff' &&
      req.tenantAccess &&
      !req.tenantAccess.isPlatformAdmin
    ) {
      query = applyStoreScope(query, req.tenantAccess, 'store');
    }
    
    const courts = await Court.find(query)
      .populate('store', 'name slug address enableHikAccess isActive')
      .populate('extraServices.targetCourt', 'name number type isActive')
      .sort({ number: 1 });
    
    const isStoreStaffRequest =
      req.user?.role === 'admin' ||
      (req.user?.role === 'staff' && (req.tenantAccess?.managedStoreIds || []).length > 0);

    let result = courts;
    if (all !== 'true') {
      result = courts.filter((court) => {
        if (!court.isActive) return false;
        // 店員／管理員後台：店鋪停用仍可管理場地；前台訪客不顯示未上線店鋪
        if (isStoreStaffRequest) return true;
        const store = court.store;
        if (store && store.isActive === false) return false;
        return true;
      });
    }
    
    // 如果請求可用場地，過濾掉維護中的場地
    if (available === 'true') {
      const availableCourts = result.filter(court => court.isAvailable());
      return res.json({ courts: availableCourts });
    }
    
    res.json({ courts: result });
  } catch (error) {
    console.error('獲取場地錯誤:', error);
    res.status(500).json({ message: '服務器錯誤，請稍後再試' });
  }
});

// @route   GET /api/courts/:id
// @desc    獲取單個場地詳情
// @access  Public
router.get('/:id', async (req, res) => {
  try {
    const court = await Court.findById(req.params.id)
      .populate('store', 'name slug address enableHikAccess isActive')
      .populate('extraServices.targetCourt', 'name number type isActive');
    
    if (!court) {
      return res.status(404).json({ message: '場地不存在' });
    }
    
    res.json({ court });
  } catch (error) {
    console.error('獲取場地詳情錯誤:', error);
    res.status(500).json({ message: '服務器錯誤，請稍後再試' });
  }
});

// @route   POST /api/courts/:id/availability/batch
// @desc    批量檢查場地時間段可用性（可選 phone／登入 → pricing.totalPrice 為最終應付）
// @access  Public
router.post('/:id/availability/batch', optionalAuth, batchLimiter, async (req, res) => {
  try {
    const court = await Court.findById(req.params.id);
    
    if (!court) {
      return res.status(404).json({ message: '場地不存在' });
    }
    
    const { date, timeSlots } = req.body;
    
    if (!date || !timeSlots || !Array.isArray(timeSlots)) {
      return res.status(400).json({ 
        message: '請提供日期和時間段陣列' 
      });
    }

    const memberUser = await resolveMemberForAvailabilityPricing(req);
    
    // 檢查場地是否可用
    if (!court.isAvailable()) {
      const unavailableSlots = timeSlots.map(slot => ({
        startTime: slot.startTime,
        endTime: slot.endTime,
        available: false,
        reason: '場地正在維護中'
      }));
      return res.json({ 
        date,
        courtId: req.params.id,
        timeSlots: unavailableSlots
      });
    }
    
    // 檢查每個時間段是否在營業時間內開放（保持與輸入相同順序）
    const bookingDate = parseBookingDate(date);
    const allResults = await Promise.all(
      timeSlots.map(async (slot) => {
        try {
          if (!court.isOpenAt(bookingDate, slot.startTime, slot.endTime)) {
            return {
              startTime: slot.startTime,
              endTime: slot.endTime,
              available: false,
              reason: '場地在該時間段不開放',
            };
          }

          const hasConflict = await Booking.checkTimeConflict(
            req.params.id,
            date,
            slot.startTime,
            slot.endTime
          );

          if (hasConflict) {
            return {
              startTime: slot.startTime,
              endTime: slot.endTime,
              available: false,
              reason: '該時間段已被預約',
            };
          }

          return {
            startTime: slot.startTime,
            endTime: slot.endTime,
            available: true,
            pricing: buildSlotPricing(
              court,
              bookingDate,
              slot.startTime,
              slot.endTime,
              memberUser
            ),
          };
        } catch (error) {
          console.error(`檢查時間段 ${slot.startTime}-${slot.endTime} 可用性錯誤:`, error);
          return {
            startTime: slot.startTime,
            endTime: slot.endTime,
            available: false,
            reason: '檢查可用性時發生錯誤',
          };
        }
      })
    );

    res.json({
      date,
      courtId: req.params.id,
      timeSlots: allResults,
    });
    
  } catch (error) {
    console.error('批量檢查場地可用性錯誤:', error);
    res.status(500).json({ message: '服務器錯誤' });
  }
});

// @route   GET /api/courts/:id/availability
// @desc    檢查場地可用性；?phone= 或登入後 pricing.totalPrice／finalCost 為最終應付（含 VIP／活動）
// @access  Public
router.get('/:id/availability', optionalAuth, [
  query('date').isISO8601().withMessage('請提供有效的日期格式'),
  query('startTime').matches(/^([0-1]?[0-9]|2[0-3]):[0-5][0-9]$/).withMessage('請提供有效的開始時間'),
  query('endTime').matches(/^([0-1]?[0-9]|2[0-4]):[0-5][0-9]$/).withMessage('請提供有效的結束時間')
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ 
        message: '輸入驗證失敗',
        errors: errors.array()
      });
    }

    const { date, startTime, endTime } = req.query;
    const court = await Court.findById(req.params.id);
    
    if (!court) {
      return res.status(404).json({ message: '場地不存在' });
    }

    const bookingDate = parseBookingDate(date);
    const memberUser = await resolveMemberForAvailabilityPricing(req);
    const pricing = buildSlotPricing(
      court,
      bookingDate,
      startTime,
      endTime,
      memberUser
    );
    
    // 檢查場地是否可用（仍回傳 pricing，方便後台估價／兌換碼）
    if (!court.isAvailable()) {
      return res.json({ 
        available: false, 
        reason: '場地正在維護中',
        pricing,
      });
    }
    
    // 檢查場地是否在營業時間內開放（須含開始+結束，避免 9pm 訂 2 小時超出收場）
    if (!court.isOpenAt(bookingDate, startTime, endTime)) {
      return res.json({ 
        available: false, 
        reason: '場地在該時間段不開放',
        pricing,
      });
    }
    
    // 檢查時間衝突
    const hasConflict = await Booking.checkTimeConflict(
      req.params.id, 
      date, 
      startTime, 
      endTime
    );
    
    if (hasConflict) {
      return res.json({ 
        available: false, 
        reason: '該時間段已被預約',
        pricing,
      });
    }
    
    res.json({ 
      available: true,
      pricing,
    });
  } catch (error) {
    console.error('檢查場地可用性錯誤:', error);
    res.status(500).json({ message: '服務器錯誤，請稍後再試' });
  }
});

// @route   POST /api/courts
// @desc    創建新場地（管理員）
// @access  Private (Admin)
router.post('/', [
  auth,
  adminAuth,
  body('name').trim().isLength({ min: 1, max: 50 }).withMessage('場地名稱必須在1-50個字符之間'),
  body('store').notEmpty().withMessage('請選擇店鋪'),
  body('number').isInt({ min: 1 }).withMessage('場地編號必須是正整數'),
  body('type').isIn(['competition', 'training', 'solo', 'dink', 'full_venue']).withMessage('場地類型無效'),
  body('capacity').isInt({ min: 2, max: 8 }).withMessage('場地容量必須在2-8人之間'),
  body('slug').optional().trim().isLength({ min: 2, max: 60 }).withMessage('slug 長度須為 2–60'),
  body('pricing.peakHour').isFloat({ min: 0 }).withMessage('高峰時段價格不能為負數'),
  body('pricing.offPeak').isFloat({ min: 0 }).withMessage('非高峰時段價格不能為負數')
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ 
        message: '輸入驗證失敗',
        errors: errors.array()
      });
    }

    const payload = { ...req.body };
    await assertCourtNumberUnique(Court, payload.store, payload.number);

    let slug = normalizeCourtSlug(payload.slug);
    if (!slug) {
      slug = await suggestCourtSlug(Court, payload.store, payload.type, payload.number);
    }
    if (!isValidCourtSlug(slug)) {
      return res.status(400).json({ message: 'slug 只能包含小寫字母、數字與連字號（如 match-court）' });
    }
    await assertCourtSlugUnique(Court, payload.store, slug);
    payload.slug = slug;

    const court = new Court(payload);
    await court.save();

    res.status(201).json({
      message: '場地創建成功',
      court
    });
  } catch (error) {
    const handled = handleCourtWriteError(res, error);
    if (handled) return handled;

    console.error('創建場地錯誤:', error);
    res.status(500).json({ message: '服務器錯誤，請稍後再試' });
  }
});

// @route   PUT /api/courts/:id/pricing
// @desc    更新場地時段價格（僅影響新預約）
// @access  Private (Admin)
router.put('/:id/pricing', [
  auth,
  adminAuth,
  body('timeSlots').isArray({ min: 1 }).withMessage('至少需要一個時段'),
  body('timeSlots.*.startTime').notEmpty().withMessage('開始時間不能為空'),
  body('timeSlots.*.endTime').notEmpty().withMessage('結束時間不能為空'),
  body('timeSlots.*.name').trim().notEmpty().withMessage('時段名稱不能為空'),
  body('timeSlots.*.price').isFloat({ min: 0 }).withMessage('價格不能為負數'),
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        message: '輸入驗證失敗',
        errors: errors.array(),
      });
    }

    const court = await Court.findById(req.params.id);
    if (!court) {
      return res.status(404).json({ message: '場地不存在' });
    }

    let timeSlots;
    try {
      timeSlots = normalizeTimeSlots(req.body.timeSlots);
    } catch (e) {
      return res.status(400).json({ message: e.message });
    }

    const legacy = syncLegacyPricingFromSlots(timeSlots);
    court.pricing.timeSlots = timeSlots;
    court.pricing.peakHour = legacy.peakHour;
    court.pricing.offPeak = legacy.offPeak;
    court.markModified('pricing');
    await court.save();

    res.json({
      message: '時段價格已更新（僅影響新預約）',
      court,
    });
  } catch (error) {
    console.error('更新場地價格錯誤:', error);
    res.status(500).json({ message: '服務器錯誤，請稍後再試' });
  }
});

// @route   PUT /api/courts/:id
// @desc    更新場地信息（管理員）
// @access  Private (Admin)
router.put('/:id', [
  auth,
  adminAuth,
  body('store').optional().notEmpty().withMessage('請選擇店鋪'),
  body('name').optional().trim().isLength({ min: 1, max: 50 }).withMessage('場地名稱必須在1-50個字符之間'),
  body('number').optional().isInt({ min: 1 }).withMessage('場地編號必須是正整數'),
  body('capacity').optional().isInt({ min: 2, max: 8 }).withMessage('場地容量必須在2-8人之間'),
  body('slug').optional().trim().isLength({ min: 2, max: 60 }).withMessage('slug 長度須為 2–60'),
  body('pricing.peakHour').optional().isFloat({ min: 0 }).withMessage('高峰時段價格不能為負數'),
  body('pricing.offPeak').optional().isFloat({ min: 0 }).withMessage('非高峰時段價格不能為負數')
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ 
        message: '輸入驗證失敗',
        errors: errors.array()
      });
    }

    const courtDoc = await Court.findById(req.params.id);
    if (!courtDoc) {
      return res.status(404).json({ message: '場地不存在' });
    }

    const update = { ...req.body };
    const storeId = update.store || courtDoc.store;
    if (update.number != null) {
      await assertCourtNumberUnique(Court, storeId, update.number, courtDoc._id);
    }
    if (update.slug !== undefined) {
      const slug = normalizeCourtSlug(update.slug);
      if (slug && !isValidCourtSlug(slug)) {
        return res.status(400).json({ message: 'slug 只能包含小寫字母、數字與連字號（如 match-court）' });
      }
      if (slug) {
        await assertCourtSlugUnique(Court, storeId, slug, courtDoc._id);
        update.slug = slug;
      }
    }

    if (update.extraServices !== undefined) {
      const normalized = normalizeCourtExtraServicesInput(update.extraServices);
      try {
        await assertExtraServiceTargetsSameStore(storeId, normalized, courtDoc._id);
      } catch (e) {
        if (e.code === 'INVALID_TARGET_COURT') {
          return res.status(400).json({ message: e.message });
        }
        throw e;
      }
      update.extraServices = normalized;
    }

    const court = await Court.findByIdAndUpdate(
      req.params.id,
      update,
      { new: true, runValidators: true }
    )
      .populate('store', 'name slug address enableHikAccess')
      .populate('extraServices.targetCourt', 'name number type isActive');

    res.json({
      message: '場地更新成功',
      court
    });
  } catch (error) {
    const handled = handleCourtWriteError(res, error);
    if (handled) return handled;

    console.error('更新場地錯誤:', error);
    res.status(500).json({ message: '服務器錯誤，請稍後再試' });
  }
});

// @route   DELETE /api/courts/:id
// @desc    刪除場地（管理員）
// @access  Private (Admin)
router.delete('/:id', [auth, adminAuth], async (req, res) => {
  try {
    const court = await Court.findByIdAndDelete(req.params.id);

    if (!court) {
      return res.status(404).json({ message: '場地不存在' });
    }

    res.json({ message: '場地刪除成功' });
  } catch (error) {
    console.error('刪除場地錯誤:', error);
    res.status(500).json({ message: '服務器錯誤，請稍後再試' });
  }
});

// @route   PUT /api/courts/:id/status
// @desc    更新場地啟用/停用狀態（管理員）
// @access  Private (Admin)
router.put('/:id/status', [
  auth,
  adminAuth,
  body('isActive').isBoolean().withMessage('場地狀態必須是布爾值')
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ 
        message: '輸入驗證失敗',
        errors: errors.array()
      });
    }

    const { isActive } = req.body;
    
    const court = await Court.findByIdAndUpdate(
      req.params.id,
      { isActive },
      { new: true, runValidators: true }
    );

    if (!court) {
      return res.status(404).json({ message: '場地不存在' });
    }

    res.json({
      message: `場地已${isActive ? '啟用' : '停用'}`,
      court
    });
  } catch (error) {
    console.error('更新場地狀態錯誤:', error);
    res.status(500).json({ message: '服務器錯誤，請稍後再試' });
  }
});

// @route   PUT /api/courts/:id/maintenance
// @desc    設置場地維護狀態（管理員）
// @access  Private (Admin)
router.put('/:id/maintenance', [
  auth,
  adminAuth,
  body('isUnderMaintenance').isBoolean().withMessage('維護狀態必須是布爾值'),
  body('maintenanceStart').optional().isISO8601().withMessage('維護開始時間格式無效'),
  body('maintenanceEnd').optional().isISO8601().withMessage('維護結束時間格式無效'),
  body('maintenanceReason').optional().trim().isLength({ max: 200 }).withMessage('維護原因不能超過200個字符')
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ 
        message: '輸入驗證失敗',
        errors: errors.array()
      });
    }

    const { isUnderMaintenance, maintenanceStart, maintenanceEnd, maintenanceReason } = req.body;
    
    const court = await Court.findByIdAndUpdate(
      req.params.id,
      {
        'maintenance.isUnderMaintenance': isUnderMaintenance,
        'maintenance.maintenanceStart': maintenanceStart ? new Date(maintenanceStart) : undefined,
        'maintenance.maintenanceEnd': maintenanceEnd ? new Date(maintenanceEnd) : undefined,
        'maintenance.maintenanceReason': maintenanceReason
      },
      { new: true, runValidators: true }
    );

    if (!court) {
      return res.status(404).json({ message: '場地不存在' });
    }

    res.json({
      message: '場地維護狀態更新成功',
      court
    });
  } catch (error) {
    console.error('更新場地維護狀態錯誤:', error);
    res.status(500).json({ message: '服務器錯誤，請稍後再試' });
  }
});

// @route   POST /api/courts/:id/images
// @desc    上傳場地圖片（管理員）
// @access  Private (Admin)
router.post('/:id/images', [
  auth,
  adminAuth,
  courtUpload.single('image'),
  processCourtImage
], async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ message: '請選擇要上傳的圖片' });
    }

    const court = await Court.findById(req.params.id);
    if (!court) {
      // 刪除已上傳的文件
      await deleteFile(req.file.path);
      return res.status(404).json({ message: '場地不存在' });
    }

    // 構建圖片 URL
    const imageUrl = `/uploads/courts/${req.file.filename}`;
    
    // 添加圖片到場地
    const newImage = {
      url: imageUrl,
      alt: `${court.name} 場地圖片`,
      isPrimary: court.images.length === 0 // 如果是第一張圖片，設為主圖片
    };

    court.images.push(newImage);
    await court.save();

    res.json({
      message: '圖片上傳成功',
      image: newImage
    });
  } catch (error) {
    console.error('上傳圖片錯誤:', error);
    
    // 如果上傳了文件，刪除它
    if (req.file) {
      await fs.unlink(req.file.path).catch(console.error);
    }
    
    res.status(500).json({ message: '服務器錯誤，請稍後再試' });
  }
});

// @route   DELETE /api/courts/:id/images/:imageId
// @desc    刪除場地圖片（管理員）
// @access  Private (Admin)
router.delete('/:id/images/:imageId', [auth, adminAuth], async (req, res) => {
  try {
    const court = await Court.findById(req.params.id);
    if (!court) {
      return res.status(404).json({ message: '場地不存在' });
    }

    const imageIndex = court.images.findIndex(img => img._id.toString() === req.params.imageId);
    if (imageIndex === -1) {
      return res.status(404).json({ message: '圖片不存在' });
    }

    const image = court.images[imageIndex];
    
    // 刪除文件
    const filePath = path.join(__dirname, '..', image.url);
    await fs.unlink(filePath).catch(console.error);

    // 從數據庫中移除圖片
    court.images.splice(imageIndex, 1);
    
    // 如果刪除的是主圖片，將第一張圖片設為主圖片
    if (image.isPrimary && court.images.length > 0) {
      court.images[0].isPrimary = true;
    }
    
    await court.save();

    res.json({ message: '圖片刪除成功' });
  } catch (error) {
    console.error('刪除圖片錯誤:', error);
    res.status(500).json({ message: '服務器錯誤，請稍後再試' });
  }
});

// @route   PUT /api/courts/:id/images/:imageId/primary
// @desc    設置主圖片（管理員）
// @access  Private (Admin)
router.put('/:id/images/:imageId/primary', [auth, adminAuth], async (req, res) => {
  try {
    const court = await Court.findById(req.params.id);
    if (!court) {
      return res.status(404).json({ message: '場地不存在' });
    }

    // 將所有圖片設為非主圖片
    court.images.forEach(img => img.isPrimary = false);
    
    // 將指定圖片設為主圖片
    const targetImage = court.images.find(img => img._id.toString() === req.params.imageId);
    if (!targetImage) {
      return res.status(404).json({ message: '圖片不存在' });
    }
    
    targetImage.isPrimary = true;
    await court.save();

    res.json({ message: '主圖片設置成功' });
  } catch (error) {
    console.error('設置主圖片錯誤:', error);
    res.status(500).json({ message: '服務器錯誤，請稍後再試' });
  }
});

module.exports = router;
