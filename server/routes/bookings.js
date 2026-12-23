const express = require('express');
const mongoose = require('mongoose');
const { body, validationResult, query } = require('express-validator');
const Booking = require('../models/Booking');
const Court = require('../models/Court');
const User = require('../models/User');
const UserBalance = require('../models/UserBalance');
const { auth, adminAuth } = require('../middleware/auth');
const { loadTenantAccess, canAccessStore, getMembershipRoleForStore } = require('../utils/tenantAccess');
const { applyAdminBookingStoreScope } = require('../utils/bookingStoreQuery');
const {
  sendBookingNotification,
  applyTempAuthToBooking,
  resendBookingNotification,
  sendBookingCancellationWhatsApp,
} = require('../services/bookingNotificationService');
const Store = require('../models/Store');
const Config = require('../models/Config');
const { collectBundledBookingIds } = require('../utils/bookingBundle');
const { consumeRedeemCodeOnce } = require('../services/redeemUsageService');
const { assertRedeemCodePricingSlotAllowed } = require('../utils/redeemBookingContext');
const { scheduleTuyaCourtSync, scheduleTuyaCourtsSync } = require('../services/tuyaSchedulerService');
const {
  hasBookingVipDiscount,
  bookingVipDiscountLabel,
  applyBookingVipDiscount,
  getBookingDiscountRate,
  resolveMaxAdvanceDays,
} = require('../utils/memberBenefits');
const { calculateSoloCourtFee } = require('../utils/soloCourtFee');
const { resolveCourtExtras } = require('../utils/courtExtraServices');

async function createLinkedExtraCourtBooking({
  targetCourtDoc,
  bookingUserId,
  storeId,
  bookingDate,
  calculatedEndDate,
  startTime,
  endTime,
  duration,
  players,
  totalPlayers,
  title,
  bypassRestrictions,
  isVip,
  isMember,
  bookingUser,
}) {
  const conflict = await Booking.checkTimeConflict(
    targetCourtDoc._id,
    bookingDate,
    startTime,
    endTime
  );
  if (conflict) {
    const err = new Error(`額外場地「${targetCourtDoc.name}」在該時間段已被預約`);
    err.status = 400;
    throw err;
  }

  const userObjectId =
    typeof bookingUserId === 'string'
      ? new mongoose.Types.ObjectId(bookingUserId)
      : bookingUserId;
  const courtObjectId =
    typeof targetCourtDoc._id === 'string'
      ? new mongoose.Types.ObjectId(targetCourtDoc._id)
      : targetCourtDoc._id;

  const tempLinked = new Booking({
    user: userObjectId,
    court: courtObjectId,
    date: bookingDate,
    endDate: calculatedEndDate,
    startTime,
    endTime,
    duration,
    players,
    totalPlayers,
    specialRequests: `${title} - 與主場地同時段使用`,
    includeSoloCourt: false,
    bypassRestrictions,
    status: 'confirmed',
  });
  tempLinked.calculatePrice(targetCourtDoc, isMember);

  const linkedData = {
    user: userObjectId,
    store: storeId,
    court: courtObjectId,
    date: bookingDate,
    endDate: calculatedEndDate,
    startTime,
    endTime,
    duration,
    players,
    totalPlayers,
    specialRequests: `${title} - 與主場地同時段使用`,
    includeSoloCourt: false,
    bypassRestrictions,
    noUserBalanceDebited: !!bypassRestrictions,
    status: 'confirmed',
    payment: {
      status: 'paid',
      method: bypassRestrictions ? 'admin_waived' : 'points',
      paidAt: new Date(),
      pointsDeducted: 0,
      originalPrice: tempLinked.pricing.totalPrice,
      discount: isVip ? Math.round(tempLinked.pricing.totalPrice * 0.2) : 0,
    },
    pricing: {
      basePrice: tempLinked.pricing.basePrice,
      memberDiscount: tempLinked.pricing.memberDiscount,
      totalPrice: isVip
        ? applyBookingVipDiscount(
            tempLinked.pricing.totalPrice,
            bookingUser,
            new Date(),
            duration,
            tempLinked.$locals.secondHourListPrice
          )
        : tempLinked.pricing.totalPrice,
      originalPrice: tempLinked.pricing.totalPrice,
      pointsDeducted: 0,
      vipDiscount: isVip
        ? Math.round(
            tempLinked.pricing.totalPrice -
              applyBookingVipDiscount(
                tempLinked.pricing.totalPrice,
                bookingUser,
                new Date(),
                duration,
                tempLinked.$locals.secondHourListPrice
              )
          )
        : 0,
      soloCourtFee: 0,
    },
    createdAt: new Date(),
    updatedAt: new Date(),
  };

  if (bypassRestrictions) {
    const result = await Booking.collection.insertOne(linkedData);
    return Booking.findById(result.insertedId);
  }
  const doc = new Booking(linkedData);
  await doc.save();
  return doc;
}
const {
  settleBookingWithPoints,
  settleBookingWithExternalPayment,
  getSettlePreview,
  isBookingEligibleForSettle,
  suggestedSettlePoints,
  voidPendingSettle,
  BOOKING_EXTERNAL_PAYMENT_METHODS,
} = require('../services/bookingSettleService');
const {
  addPendingRedeem,
  removePendingRedeem,
  computePendingRedeemPreview,
} = require('../services/bookingPendingRedeemService');
const {
  refundPointsOnBookingCancel,
} = require('../services/bookingCancelRefundService');

const router = express.Router();

// 輔助函數：將 24:00 轉換為 00:00
function normalizeTime(time) {
  if (time === '24:00') {
    return '00:00';
  }
  return time;
}

// 輔助函數：將 24:00 轉換為下一天的 00:00
function normalizeDateTime(date, time) {
  const normalizedDate = new Date(date);
  
  if (time === '24:00') {
    // 如果是 24:00，則轉換為下一天的 00:00
    normalizedDate.setDate(normalizedDate.getDate() + 1);
    return { date: normalizedDate, time: '00:00' };
  }
  
  return { date: normalizedDate, time };
}

/** 平台管理員或店鋪員工後台建單（hold 場）：未上線店／停用場地仍可預約 */
function isBackendOperator(user) {
  const { hasRole } = require('../utils/userRoles');
  return hasRole(user, 'admin') || hasRole(user, 'staff');
}

function bookingStoreId(booking) {
  return (
    booking?.store?._id ||
    booking?.store ||
    booking?.court?.store?._id ||
    booking?.court?.store ||
    null
  );
}

function bookingUserId(booking) {
  if (!booking?.user) return null;
  if (typeof booking.user === 'object' && booking.user._id) {
    return booking.user._id.toString();
  }
  return booking.user.toString();
}

async function getStoreOperatorAccess(user, booking) {
  const { hasRole } = require('../utils/userRoles');
  if (!user) return { ok: false, role: null };
  if (hasRole(user, 'admin')) return { ok: true, role: 'platform' };
  if (!hasRole(user, 'staff')) return { ok: false, role: null };
  const tenantAccess = await loadTenantAccess(user);
  const storeId = bookingStoreId(booking);
  if (!canAccessStore(tenantAccess, storeId)) return { ok: false, role: null };
  return {
    ok: true,
    role: getMembershipRoleForStore(tenantAccess, storeId) || 'staff',
  };
}

// @route   POST /api/bookings
// @desc    創建新預約
// @access  Private
router.post('/', [
  auth,
  body('court').isMongoId().withMessage('請提供有效的場地ID'),
  body('date').isISO8601().withMessage('請提供有效的日期格式'),
  body('startTime').matches(/^([0-1]?[0-9]|2[0-3]):[0-5][0-9]$/).withMessage('請提供有效的開始時間'),
  // 結束時間允許 00:00-23:59，另外特別允許 24:00 作為結束時間（代表隔天 00:00）
  body('endTime').matches(/^((?:[0-1]?[0-9]|2[0-3]):[0-5][0-9]|24:00)$/).withMessage('請提供有效的結束時間'),
  body('players').isArray({ min: 1, max: 7 }).withMessage('玩家信息必須是1-7個對象的數組'),
  body('players.*.name').trim().isLength({ min: 1, max: 50 }).withMessage('玩家姓名必須在1-50個字符之間'),
  body('players.*.email').isEmail().withMessage('玩家電子郵件格式無效'),
  body('players.*.phone').matches(/^[0-9]+$/).withMessage('玩家電話號碼只能包含數字'),
  body('specialRequests').optional().trim().isLength({ max: 500 }).withMessage('特殊要求不能超過500個字符'),
  body('includeSoloCourt').optional().isBoolean().withMessage('單人場租用選項必須是布爾值'),
  body('extraServiceIds').optional().isArray().withMessage('額外服務必須是陣列'),
  body('customPoints').optional().isInt({ min: 0 }).withMessage('自訂積分必須是非負整數'),
  body('isCustomPoints').optional().isBoolean().withMessage('自訂積分選項必須是布爾值')
], async (req, res) => {
  try {
    const { resolveBookingExtras } = require('../utils/bookingExtras');
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ 
        message: '輸入驗證失敗',
        errors: errors.array()
      });
    }

    let { user, court, date, startTime, endTime, players, totalPlayers, specialRequests, includeSoloCourt = false, extraServiceIds = [], redeemCodeId, customPoints, isCustomPoints = false } = req.body;
    
    // 只有管理員才能 bypass 限制（兼容 JSON／表單傳 "true"）
    const bypassFlag =
      req.body.bypassRestrictions === true ||
      req.body.bypassRestrictions === 'true' ||
      req.body.bypassRestrictions === 1 ||
      req.body.bypassRestrictions === '1';
    const bypassRestrictions = isBackendOperator(req.user) && bypassFlag;
    /** 自訂積分：兼容字串／布林；真正扣款與餘額檢查都必須用此數量 */
    const customPointsFlag =
      isCustomPoints === true ||
      isCustomPoints === 'true' ||
      isCustomPoints === 1 ||
      isCustomPoints === '1';
    const customPointsNum = Math.max(0, parseInt(String(customPoints ?? '0'), 10) || 0);
    /**
     * 後台建單且未勾選「管理員權限」時：放寬可預約天數、營業時段，以及停用／未上線場地。
     * 仍檢查維護中、時段衝突；時長 1～2 小時；照常扣積分。
     * 勾選管理員權限時：仍會檢查時段衝突，其餘可繞過（不扣分等）。
     */
    const adminRelaxRules = isBackendOperator(req.user) && !bypassRestrictions;

    // 如果沒有指定用戶（普通用戶創建），使用當前登錄用戶
    // 如果指定了用戶（管理員創建），使用指定的用戶
    const bookingUserId = user || req.user.id;
    
    // 調試：記錄接收到的參數
    console.log('🔍 預約創建請求參數:', {
      court,
      date,
      startTime,
      endTime,
      players: players?.length,
      totalPlayers,
      specialRequests,
      includeSoloCourt
    });

    // 營業時間檢查須用原始 endTime（可為 24:00）；其後再把 24:00 normalize 成翌日 00:00 入庫
    const rawEndTimeForOpenCheck = endTime;
    const normalizedEndTime = normalizeDateTime(date, endTime);
    const normalizedStartTime = { date: new Date(date), time: startTime };
    
    // 使用標準化後的時間
    endTime = normalizedEndTime.time;
    const endDate = normalizedEndTime.date;

    // 檢查場地是否存在且可用
    const courtDoc = await Court.findById(court);
    if (!courtDoc) {
      return res.status(404).json({ message: '場地不存在' });
    }

    const isAdminBooking = isBackendOperator(req.user);

    // 後台建單：停用場地仍可預約，僅擋維護中；一般用戶仍檢查 isActive
    if (!bypassRestrictions) {
      if (isAdminBooking) {
        const m = courtDoc.maintenance;
        if (m?.isUnderMaintenance && m.maintenanceStart && m.maintenanceEnd) {
          const now = new Date();
          if (now >= m.maintenanceStart && now <= m.maintenanceEnd) {
            return res.status(400).json({ message: '場地維護中' });
          }
        }
      } else if (!courtDoc.isAvailable()) {
        return res.status(400).json({ message: '場地目前不可用' });
      }
    }

    const bookingDate = new Date(date);

    // 未勾選管理員權限之後台建單：可超出營業時段；勾選則一併略過
    if (
      !bypassRestrictions &&
      !adminRelaxRules &&
      !courtDoc.isOpenAt(bookingDate, startTime, rawEndTimeForOpenCheck)
    ) {
      return res.status(400).json({ message: '場地在該時間段不開放' });
    }

    // 過去日期：除完全繞過外一律禁止；可預約天數上限：僅一般用戶與非放寬後台建單需遵守
    if (!bypassRestrictions) {
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      const bookingDateOnly = new Date(bookingDate);
      bookingDateOnly.setHours(0, 0, 0, 0);
      const diffDays = Math.floor((bookingDateOnly - today) / (1000 * 60 * 60 * 24));
      if (diffDays < 0) {
        return res.status(400).json({ message: '不可預約過去的日期' });
      }
      if (!adminRelaxRules) {
        const bookingUserDoc = await User.findById(bookingUserId).select('role membershipLevel');
        const bookingConfig = await Config.getBookingConfig();
        const maxDays = resolveMaxAdvanceDays(
          bookingUserDoc || { role: 'user', membershipLevel: 'basic' },
          bookingConfig.maxAdvanceDaysByRole
        );
        if (diffDays > maxDays) {
          return res.status(400).json({
            message: `您的身份最多可預約 ${maxDays} 天內的場地，請選擇較近的日期`
          });
        }
      }
    }

    // 無論是否管理員繞過（bypassRestrictions），皆須檢查時段是否已被占用，避免重疊預約
    const hasConflict = await Booking.checkTimeConflict(court, date, startTime, endTime);
    if (hasConflict) {
      return res.status(400).json({ message: '該時間段已被預約' });
    }

    // 計算持續時間
    const startMinutes = parseInt(startTime.split(':')[0]) * 60 + parseInt(startTime.split(':')[1]);
    let endMinutes = parseInt(endTime.split(':')[0]) * 60 + parseInt(endTime.split(':')[1]);
    
    // 處理 24:00 的情況（應該視為隔天的 00:00）
    if (endTime === '24:00') {
      endMinutes = 24 * 60; // 1440 分鐘
    }
    
    // 判斷是否跨天
    const isOvernight = endMinutes <= startMinutes;
    
    // 如果結束時間小於開始時間，表示跨天（例如 22:00 到 00:00）
    if (isOvernight) {
      endMinutes += 24 * 60; // 加上 24 小時
    }
    
    const duration = endMinutes - startMinutes;

    if (duration <= 0) {
      return res.status(400).json({ message: '結束時間必須晚於開始時間' });
    }

    // 僅「管理員權限」繞過時不限制時長；未勾選時仍須 1～2 小時
    if (!bypassRestrictions) {
      if (duration < 60) {
        return res.status(400).json({ message: '預約時長至少1小時' });
      }

      if (duration > 120) {
        return res.status(400).json({ message: '預約時長最多2小時' });
      }
    }

    // 計算結束日期（如果跨天，則為下一天）
    const calculatedEndDate = new Date(bookingDate);
    if (isOvernight) {
      calculatedEndDate.setDate(calculatedEndDate.getDate() + 1);
    }

    // 計算價格
    // 獲取預約用戶的會員級別（如果是管理員創建，使用選擇的用戶；否則使用當前用戶）
    let bookingUser;
    if (user) {
      // 管理員創建預約，獲取選擇的用戶信息
      bookingUser = await User.findById(bookingUserId);
      if (!bookingUser) {
        return res.status(404).json({ message: '選擇的用戶不存在' });
      }
    } else {
      // 普通用戶創建預約，使用當前登錄用戶
      bookingUser = req.user;
    }
    
    const isMember = bookingUser.membershipLevel !== 'basic';
    const isVip = hasBookingVipDiscount(bookingUser);
    
    // 創建預約對象來計算價格
    const tempBooking = new Booking({
      user: req.user.id,
      court,
      date: bookingDate,
      endDate: calculatedEndDate,
      startTime,
      endTime,
      duration,
      players,
      totalPlayers: totalPlayers, // 直接使用前端發送的 totalPlayers
      specialRequests
    });
    
    // 計算價格
    tempBooking.calculatePrice(courtDoc, isMember);

    // 店鋪額外服務（純加價）＋場地額外服務（可含佔場）
    const storeForExtras = await Store.findById(courtDoc.store).select('extraServices name').lean();
    const storeResolved = resolveBookingExtras(
      storeForExtras?.extraServices,
      extraServiceIds,
      duration
    );
    const courtResolved = resolveCourtExtras(
      courtDoc.extraServices || [],
      extraServiceIds,
      duration
    );
    const bookingExtras = [
      ...storeResolved.lines,
      ...courtResolved.lines.map((l) => ({
        serviceId: l.serviceId,
        name: l.title,
        unit: l.unit,
        unitPrice: l.unitPrice,
        quantity: l.quantity,
        amount: l.amount,
        kind: l.kind,
        targetCourt: l.targetCourt,
      })),
    ];
    const extrasTotal = storeResolved.extrasTotal + courtResolved.extrasTotal;

    const hasCourtKindExtras = (courtDoc.extraServices || []).some(
      (s) => s && s.isActive !== false && s.kind === 'court'
    );
    const useLegacySolo = Boolean(includeSoloCourt) && !hasCourtKindExtras;

    for (const occ of courtResolved.courtOccupancies) {
      const targetId = occ.targetCourt?._id || occ.targetCourt;
      const targetCourtDoc = await Court.findById(targetId);
      if (!targetCourtDoc || String(targetCourtDoc.store) !== String(courtDoc.store)) {
        return res.status(400).json({ message: `額外場地「${occ.title}」設定無效` });
      }
      if (!isAdminBooking && (!targetCourtDoc.isActive || !targetCourtDoc.isAvailable())) {
        return res.status(400).json({ message: `額外場地「${targetCourtDoc.name}」目前不可用` });
      }
      const conflict = await Booking.checkTimeConflict(
        targetCourtDoc._id,
        date,
        startTime,
        endTime
      );
      if (conflict) {
        return res.status(400).json({
          message: `額外場地「${targetCourtDoc.name}」在該時間段已被預約`,
        });
      }
      occ._targetCourtDoc = targetCourtDoc;
    }
    
    // 計算實際需要扣除的積分（主場 VIP 折扣；單人場／額外服務另計且不折扣）
    const soloCourtFee = useLegacySolo ? calculateSoloCourtFee(duration) : 0;
    let pointsToDeduct = Math.round(tempBooking.pricing.totalPrice);

    if (isVip) {
      pointsToDeduct = applyBookingVipDiscount(
        pointsToDeduct,
        bookingUser,
        new Date(),
        duration,
        tempBooking.$locals.secondHourListPrice
      );
    }

    pointsToDeduct += soloCourtFee + extrasTotal;
    
    // 處理兌換碼折扣
    let redeemCodeData = null;
    if (redeemCodeId) {
      try {
        const RedeemCode = require('../models/RedeemCode');
        const RedeemUsage = require('../models/RedeemUsage');
        
        const redeemCode = await RedeemCode.findById(redeemCodeId);
        if (redeemCode && redeemCode.isValid()) {
          // 檢查適用範圍（僅以此為準）
          if (!redeemCode.applicableTypes.includes('all') && 
              !redeemCode.applicableTypes.includes('booking')) {
            throw new Error('此兌換碼不適用於預約場地');
          }

          await assertRedeemCodePricingSlotAllowed(redeemCode, {
            orderType: 'booking',
            courtId: courtDoc._id,
            date: bookingDate,
            startTime,
          });

          // 檢查用戶是否可以使用
          const canUse = await redeemCode.canUserUse(bookingUserId);
          if (canUse) {
            // 兌換碼折扣以 VIP／第二小時半價後的應付總價為基數（含單人場加租）
            let discountAmount = 0;
            const payableTotal = pointsToDeduct;

            // 檢查最低消費金額
            if (payableTotal < redeemCode.minAmount) {
              throw new Error(`此兌換碼需要最低消費 HK$${redeemCode.minAmount}`);
            }

            if (redeemCode.type === 'fixed') {
              discountAmount = redeemCode.value;
            } else if (redeemCode.type === 'percentage') {
              discountAmount = Math.round(payableTotal * (redeemCode.value / 100));
              if (redeemCode.maxDiscount && discountAmount > redeemCode.maxDiscount) {
                discountAmount = redeemCode.maxDiscount;
              }
            }

            // 應用兌換碼折扣
            pointsToDeduct = Math.max(0, pointsToDeduct - discountAmount);
            redeemCodeData = {
              id: redeemCode._id,
              name: redeemCode.name,
              discountAmount: discountAmount,
              finalAmount: pointsToDeduct
            };
          }
        }
      } catch (error) {
        console.error('兌換碼處理錯誤:', error);
        return res.status(400).json({
          message: error.message || '兌換碼無法用於此預約',
        });
      }
    }
    
    // 檢查用戶餘額（使用預約用戶的 ID，而不是當前登錄用戶）
    let userBalance = await UserBalance.findOne({ user: bookingUserId });
    if (!userBalance) {
      userBalance = new UserBalance({ user: bookingUserId });
    }

    // 實際應付：自訂積分優先，否則用系統計價（含 VIP／兌換碼）
    const chargePoints = customPointsFlag ? customPointsNum : pointsToDeduct;
    
    // 如果不是管理員 bypass，檢查積分餘額（必須用 chargePoints，唔好用未覆寫嘅系統價）
    if (!bypassRestrictions && userBalance.balance < chargePoints) {
      return res.status(400).json({ 
        message: '積分餘額不足',
        required: chargePoints,
        available: userBalance.balance,
        discount: customPointsFlag
          ? '自訂積分'
          : bookingVipDiscountLabel(bookingUser)
      });
    }
    
    // 如果不是管理員 bypass，扣除積分
    if (!bypassRestrictions) {
      await userBalance.deductBalance(
        chargePoints, 
        `場地預約 - ${courtDoc.name} ${bookingDate.toDateString()} ${startTime}-${endTime}${customPointsFlag ? ' (自訂積分)' : ''}`,
        null // 稍後會更新為實際的預約ID
      );
    }
    
    // 創建預約數據對象
    // 確保 ObjectId 類型正確（特別是在 bypass 模式下）
    const userObjectId = typeof bookingUserId === 'string' ? new mongoose.Types.ObjectId(bookingUserId) : bookingUserId;
    const courtObjectId = typeof court === 'string' ? new mongoose.Types.ObjectId(court) : court;
    
    const bookingData = {
      user: userObjectId,
      store: courtDoc.store,
      court: courtObjectId,
      date: bookingDate,
      endDate: calculatedEndDate,
      startTime,
      endTime,
      duration,
      players,
      totalPlayers: totalPlayers, // 直接使用前端發送的 totalPlayers
      specialRequests,
      includeSoloCourt: useLegacySolo || courtResolved.courtOccupancies.length > 0,
      extras: bookingExtras,
      bypassRestrictions, // 記錄是否繞過了限制
      noUserBalanceDebited: !!bypassRestrictions, // 繞過限制建單時未扣用戶積分，取消時不可退分
      status: 'confirmed', // 直接確認
      // 添加兌換碼信息
      redeemCode: redeemCodeData ? redeemCodeData.id : undefined,
      redeemDiscount: redeemCodeData ? redeemCodeData.discountAmount : 0,
      payment: {
        status: 'paid',
        paidAt: new Date(),
        // 管理員繞過限制：未扣積分，標記 admin_waived 並記 pointsDeducted=0，避免取消時誤退
        method: bypassRestrictions ? 'admin_waived' : 'points',
        pointsDeducted: bypassRestrictions ? 0 : chargePoints,
        originalPrice: tempBooking.pricing.totalPrice,
        discount: isVip ? Math.round((1 - getBookingDiscountRate(bookingUser)) * 100) : 0 // 會員折扣百分比
      },
      pricing: {
        basePrice: tempBooking.pricing.basePrice,
        memberDiscount: tempBooking.pricing.memberDiscount,
        // 仍保存「參考應付」金額供列表顯示；實際扣款以 pointsDeducted / noUserBalanceDebited 為準
        totalPrice: chargePoints,
        originalPrice: tempBooking.pricing.totalPrice, // 保存原價
        pointsDeducted: bypassRestrictions ? 0 : chargePoints,
        vipDiscount: isVip ? Math.round(tempBooking.pricing.totalPrice - applyBookingVipDiscount(tempBooking.pricing.totalPrice, bookingUser, new Date(), duration, tempBooking.$locals.secondHourListPrice)) : 0,
        soloCourtFee,
        extrasTotal,
        customPoints: customPointsFlag ? customPointsNum : undefined, // 自訂積分
        isCustomPoints: customPointsFlag // 是否使用自訂積分
      },
      createdAt: new Date(),
      updatedAt: new Date()
    };

    let booking;

    if (bypassRestrictions) {
      const result = await Booking.collection.insertOne(bookingData);
      booking = await Booking.findById(result.insertedId);
    } else {
      booking = new Booking(bookingData);
      await booking.save();
    }
    
    // 記錄兌換碼使用
    if (redeemCodeData) {
      try {
        await consumeRedeemCodeOnce({
          redeemCodeId: redeemCodeData.id,
          userId: bookingUserId,
          orderType: 'booking',
          orderId: booking._id,
          originalAmount: tempBooking.pricing.totalPrice + soloCourtFee + extrasTotal,
          discountAmount: redeemCodeData.discountAmount,
          finalAmount: pointsToDeduct,
          ipAddress: req.ip,
          userAgent: req.get('User-Agent'),
        });

        console.log('✅ 兌換碼使用記錄已保存');
      } catch (error) {
        console.error('❌ 兌換碼使用記錄保存失敗:', error);
      }
    }
    
    // 調試：記錄保存的預約信息
    console.log('🔍 預約保存成功:', {
      bookingId: booking._id,
      includeSoloCourt: booking.includeSoloCourt,
      soloCourtFee: booking.pricing.soloCourtFee,
      totalPointsDeducted: booking.pricing.pointsDeducted,
      redeemCodeUsed: !!redeemCodeData
    });
    
    // 場地額外服務佔場／舊版單人場：建立連動預約
    let soloCourtBooking = null;
    const linkedExtraBookings = [];
    try {
      for (const occ of courtResolved.courtOccupancies) {
        const linked = await createLinkedExtraCourtBooking({
          targetCourtDoc: occ._targetCourtDoc,
          bookingUserId,
          storeId: courtDoc.store,
          bookingDate,
          calculatedEndDate,
          startTime,
          endTime,
          duration,
          players,
          totalPlayers,
          title: occ.title || '額外場地',
          bypassRestrictions,
          isVip,
          isMember,
          bookingUser,
        });
        linkedExtraBookings.push(linked);
        if (!soloCourtBooking) soloCourtBooking = linked;
      }

      if (useLegacySolo) {
        const soloQuery = { type: 'solo', store: courtDoc.store };
        if (!isAdminBooking) soloQuery.isActive = true;
        const soloCourt = await Court.findOne(soloQuery);
        if (!soloCourt) {
          return res.status(500).json({ message: '找不到單人場' });
        }
        soloCourtBooking = await createLinkedExtraCourtBooking({
          targetCourtDoc: soloCourt,
          bookingUserId,
          storeId: courtDoc.store,
          bookingDate,
          calculatedEndDate,
          startTime,
          endTime,
          duration,
          players,
          totalPlayers,
          title: '單人場租用',
          bypassRestrictions,
          isVip,
          isMember,
          bookingUser,
        });
        linkedExtraBookings.push(soloCourtBooking);
      }
    } catch (linkedErr) {
      console.error('建立額外場地預約失敗:', linkedErr);
      return res.status(linkedErr.status || 500).json({
        message: linkedErr.message || '建立額外場地預約失敗',
      });
    }
    
    // 更新用戶餘額記錄中的預約ID（僅在有實際扣款時，避免誤掛到無關交易）
    if (!bypassRestrictions) {
      const latestTransaction = userBalance.transactions[userBalance.transactions.length - 1];
      if (latestTransaction) {
        latestTransaction.relatedBooking = booking._id;
        await userBalance.save();
      }
    }

    // 填充場地信息
    await booking.populate('court', 'name number type amenities');

    const storeDoc = await Store.findById(courtDoc.store).lean();

    try {
      const notifyResult = await sendBookingNotification({
        booking,
        courtDoc,
        store: storeDoc,
        userFallback: bookingUser,
      });
      if (notifyResult.mode === 'hik' && notifyResult.accessControlResult) {
        await applyTempAuthToBooking(booking, notifyResult.accessControlResult);
        console.log('✅ 門禁／開門郵件流程完成');
      } else {
        console.log('✅ 預約確認郵件已發送（無門禁）');
      }
      if (notifyResult.whatsapp?.success) {
        console.log(`✅ WhatsApp 預約通知已發送（${notifyResult.whatsapp.provider || 'openwa'}）`);
      } else if (notifyResult.whatsapp?.skipped) {
        console.log('⚠️ WhatsApp 預約通知略過:', notifyResult.whatsapp.reason);
      }
    } catch (notifyError) {
      console.error('❌ 預約通知發送失敗:', notifyError);
    }

    try {
      const { notifyOnBookingCreated } = require('../services/overnightDutyNotifyService');
      await notifyOnBookingCreated(booking);
    } catch (dutyErr) {
      console.error('❌ 夜間值班通知失敗（不影響預約）:', dutyErr);
    }

    try {
      const {
        notifyExtraServicesOnBookingCreated,
      } = require('../services/extraServiceNotifyService');
      await notifyExtraServicesOnBookingCreated(booking);
    } catch (extraNotifyErr) {
      console.error('❌ 額外服務準備通知失敗（不影響預約）:', extraNotifyErr);
    }

    const tuyaCourtIds = [booking.court];
    if (soloCourtBooking?.court) tuyaCourtIds.push(soloCourtBooking.court);
    scheduleTuyaCourtsSync(tuyaCourtIds, 'booking_created');

    // 準備響應數據
    const responseData = {
      message: '預約創建成功',
      booking,
      pointsDeducted: pointsToDeduct,
      remainingBalance: userBalance.balance,
      discount: bookingVipDiscountLabel(bookingUser)
    };

    // 如果創建了單人場預約，添加到響應中
    if (soloCourtBooking) {
      await soloCourtBooking.populate('court', 'name number type amenities');
      responseData.soloCourtBooking = soloCourtBooking;
      responseData.message = '預約創建成功（包含單人場）';
    }

    res.status(201).json(responseData);
  } catch (error) {
    console.error('創建預約錯誤:', error);
    res.status(500).json({ message: '服務器錯誤，請稍後再試' });
  }
});

// @route   GET /api/bookings
// @desc    獲取用戶預約列表
// @access  Private
router.get('/', [auth], async (req, res) => {
  try {
    const { status, page = 1, limit = 10 } = req.query;
    
    let query = { user: req.user.id };
    if (status) {
      query.status = status;
    }

    const bookings = await Booking.find(query)
      .populate('store', 'name slug address phone enableHikAccess')
      .populate({
        path: 'court',
        select: 'name number type store',
        populate: { path: 'store', select: 'name slug address phone enableHikAccess' },
      })
      .sort({ date: -1, startTime: -1 })
      .limit(limit * 1)
      .skip((page - 1) * limit);

    const total = await Booking.countDocuments(query);

    res.json({
      bookings,
      pagination: {
        current: parseInt(page),
        pages: Math.ceil(total / limit),
        total
      }
    });
  } catch (error) {
    console.error('獲取預約列表錯誤:', error);
    res.status(500).json({ message: '服務器錯誤，請稍後再試' });
  }
});

// @route   POST /api/bookings/:id/admin-notes
// @desc    添加預約管理員留言（管理員）
// @access  Private (Admin)
router.post('/:id/admin-notes', [
  auth,
  adminAuth,
  body('content').trim().notEmpty().withMessage('留言內容不能為空').isLength({ max: 1000 }).withMessage('留言內容不能超過1000個字符')
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ 
        message: '輸入驗證失敗',
        errors: errors.array()
      });
    }

    const { content } = req.body;
    
    const booking = await Booking.findById(req.params.id);
    if (!booking) {
      return res.status(404).json({ message: '預約不存在' });
    }

    // 添加新留言
    booking.adminNotes.push({
      content: content.trim(),
      createdBy: req.user.id,
      createdAt: new Date()
    });

    await booking.save();

    // 填充創建者信息
    await booking.populate('adminNotes.createdBy', 'name email');

    res.json({
      message: '留言添加成功',
      booking
    });
  } catch (error) {
    console.error('添加預約留言錯誤:', error);
    res.status(500).json({ message: '服務器錯誤，請稍後再試' });
  }
});

// @route   PUT /api/bookings/:id/admin-notes/:noteId
// @desc    更新或刪除特定留言（管理員，只能編輯/刪除自己的留言）
// @access  Private (Admin)
router.put('/:id/admin-notes/:noteId', [
  auth,
  adminAuth,
  body('content').optional().trim().isLength({ max: 1000 }).withMessage('留言內容不能超過1000個字符')
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ 
        message: '輸入驗證失敗',
        errors: errors.array()
      });
    }

    const { content } = req.body;
    const { id: bookingId, noteId } = req.params;
    
    const booking = await Booking.findById(bookingId);
    if (!booking) {
      return res.status(404).json({ message: '預約不存在' });
    }

    const note = booking.adminNotes.id(noteId);
    if (!note) {
      return res.status(404).json({ message: '留言不存在' });
    }

    // 檢查是否是留言創建者（處理 createdBy 可能是 ObjectId 或 Object 的情況）
    const noteCreatedBy = note.createdBy.toString ? note.createdBy.toString() : note.createdBy;
    if (noteCreatedBy !== req.user.id && req.user.role !== 'admin') {
      return res.status(403).json({ message: '只能編輯自己的留言' });
    }

    if (content !== undefined) {
      note.content = content.trim();
    }

    await booking.save();
    await booking.populate('adminNotes.createdBy', 'name email');

    res.json({
      message: '留言更新成功',
      booking
    });
  } catch (error) {
    console.error('更新留言錯誤:', error);
    res.status(500).json({ message: '服務器錯誤，請稍後再試' });
  }
});

// @route   DELETE /api/bookings/:id/admin-notes/:noteId
// @desc    刪除特定留言（管理員，只能刪除自己的留言）
// @access  Private (Admin)
router.delete('/:id/admin-notes/:noteId', [
  auth,
  adminAuth
], async (req, res) => {
  try {
    const { id: bookingId, noteId } = req.params;
    
    const booking = await Booking.findById(bookingId);
    if (!booking) {
      return res.status(404).json({ message: '預約不存在' });
    }

    const note = booking.adminNotes.id(noteId);
    if (!note) {
      return res.status(404).json({ message: '留言不存在' });
    }

    // 檢查是否是留言創建者（處理 createdBy 可能是 ObjectId 或 Object 的情況）
    const noteCreatedBy = note.createdBy.toString ? note.createdBy.toString() : note.createdBy;
    if (noteCreatedBy !== req.user.id && req.user.role !== 'admin') {
      return res.status(403).json({ message: '只能刪除自己的留言' });
    }

    note.deleteOne();
    await booking.save();
    await booking.populate('adminNotes.createdBy', 'name email');

    res.json({
      message: '留言刪除成功',
      booking
    });
  } catch (error) {
    console.error('刪除留言錯誤:', error);
    res.status(500).json({ message: '服務器錯誤，請稍後再試' });
  }
});

/** YYYY-MM-DD → 香港日曆日起點／終點（避免 UTC 解讀偏移） */
function hkDayStart(ymd) {
  return new Date(`${String(ymd).slice(0, 10)}T00:00:00+08:00`);
}
function hkDayEndInclusive(ymd) {
  return new Date(`${String(ymd).slice(0, 10)}T23:59:59.999+08:00`);
}

function buildAdminBookingDateQuery({ date, dateFrom, dateTo } = {}) {
  if (date) {
    const startDate = hkDayStart(date);
    const endDate = new Date(hkDayStart(date));
    endDate.setTime(endDate.getTime() + 86400000);
    return { date: { $gte: startDate, $lt: endDate } };
  }
  if (dateFrom && dateTo) {
    const df = hkDayStart(dateFrom);
    const dt = hkDayEndInclusive(dateTo);
    return {
      $or: [
        { date: { $gte: df, $lte: dt } },
        { endDate: { $gte: df, $lte: dt } },
        { $and: [{ date: { $lte: dt } }, { endDate: { $gte: df } }] },
      ],
    };
  }
  return null;
}

// @route   GET /api/bookings/admin/calendar
// @desc    管理員日曆視圖（僅可見日期範圍、精簡欄位）
// @access  Private (Admin)
router.get('/admin/calendar', [auth, adminAuth], async (req, res) => {
  try {
    const { store, dateFrom, dateTo } = req.query;
    if (!dateFrom || !dateTo) {
      return res.status(400).json({ message: '請提供 dateFrom 與 dateTo' });
    }

    const dateQuery = buildAdminBookingDateQuery({ dateFrom, dateTo });
    let query = { ...dateQuery };
    const scope = await applyAdminBookingStoreScope(query, req.tenantAccess, store);
    if (scope.denied) {
      return res.status(scope.status || 403).json({ message: scope.message });
    }
    query = scope.query;

    const bookings = await Booking.find(query)
      .select(
        'date startTime endTime status store court user specialRequests specialRequestsProcessed needsCoach adminNotes createdAt venueBundleId venueBundleKind isFullVenue fullVenueBookings'
      )
      .populate('user', 'name email')
      .populate('store', 'name slug')
      .populate({
        path: 'court',
        select: 'name number type store',
        populate: { path: 'store', select: 'name slug' },
      })
      .sort({ date: 1, startTime: 1 })
      .lean();

    const items = bookings.map((b) => ({
      _id: b._id,
      date: b.date,
      startTime: b.startTime,
      endTime: b.endTime,
      status: b.status,
      store: b.store,
      court: b.court,
      user: b.user,
      specialRequests: b.specialRequests || '',
      specialRequestsProcessed: b.specialRequestsProcessed === true,
      needsCoach: b.needsCoach === true,
      adminNoteCount: Array.isArray(b.adminNotes) ? b.adminNotes.length : 0,
      createdAt: b.createdAt,
      venueBundleId: b.venueBundleId || null,
      venueBundleKind: b.venueBundleKind || null,
      isFullVenue: b.isFullVenue === true,
      fullVenueBookings: b.fullVenueBookings || [],
    }));

    res.json({ bookings: items, count: items.length });
  } catch (error) {
    console.error('獲取日曆預約錯誤:', error);
    res.status(500).json({ message: '服務器錯誤，請稍後再試' });
  }
});

// @route   GET /api/bookings/admin/all
// @desc    獲取所有預約（管理員）
// @access  Private (Admin)
router.get('/admin/all', [
  auth,
  adminAuth
], async (req, res) => {
  try {
    const {
      status,
      court,
      store,
      date,
      dateFrom,
      dateTo,
      page = 1,
      limit = 20,
      sort: sortParam
    } = req.query;

    let query = {};

    if (status) query.status = status;
    if (court) query.court = court;
    const dateQuery = buildAdminBookingDateQuery({ date, dateFrom, dateTo });
    if (dateQuery) {
      Object.assign(query, dateQuery);
    }
    const scope = await applyAdminBookingStoreScope(query, req.tenantAccess, store);
    if (scope.denied) {
      return res.status(scope.status || 403).json({ message: scope.message });
    }
    query = scope.query;

    const sortDir = sortParam === 'asc' ? 1 : -1;
    const limitNum = Math.min(10000, Math.max(1, parseInt(limit, 10) || 20));

    const bookings = await Booking.find(query)
      .populate('user', 'name email phone')
      .populate('store', 'name slug')
      .populate({
        path: 'court',
        select: 'name number type store',
        populate: { path: 'store', select: 'name slug' }
      })
      .populate('adminNotes.createdBy', 'name email')
      .sort({ date: sortDir, startTime: sortDir })
      .limit(limitNum)
      .skip((page - 1) * limitNum);

    const total = await Booking.countDocuments(query);

    res.json({
      bookings,
      pagination: {
        current: parseInt(page),
        pages: Math.ceil(total / limitNum),
        total
      }
    });
  } catch (error) {
    console.error('獲取所有預約錯誤:', error);
    res.status(500).json({ message: '服務器錯誤，請稍後再試' });
  }
});

// @route   GET /api/bookings/admin/pending-settle
// @desc    日期範圍內未結算的預先 hold 場地（admin_waived / 未扣積分）
// @access  Private (Admin)
router.get('/admin/pending-settle', [auth, adminAuth], async (req, res) => {
  try {
    const { store, dateFrom, dateTo } = req.query;
    if (!dateFrom || !dateTo) {
      return res.status(400).json({ message: '請提供 dateFrom 與 dateTo' });
    }

    const dateQuery = buildAdminBookingDateQuery({ dateFrom, dateTo });
    // 注意：dateQuery 可能含 $or；不可再被外層 $or 覆蓋，否則日期篩選失效
    let query = {
      status: { $nin: ['cancelled', 'no_show'] },
      settleVoided: { $ne: true },
      venueBundleKind: { $ne: 'activity_hold' },
      $and: [
        ...(dateQuery ? [dateQuery] : []),
        {
          $or: [
            { relatedActivity: null },
            { relatedActivity: { $exists: false } },
          ],
        },
        {
          $or: [
            { noUserBalanceDebited: true },
            { bypassRestrictions: true },
            { 'payment.method': 'admin_waived' },
          ],
        },
      ],
    };
    const scope = await applyAdminBookingStoreScope(query, req.tenantAccess, store);
    if (scope.denied) {
      return res.status(scope.status || 403).json({ message: scope.message });
    }
    query = scope.query;

    const bookings = await Booking.find(query)
      .select(
        'date startTime endTime status store court user specialRequests payment pricing noUserBalanceDebited bypassRestrictions venueBundleId venueBundleKind isFullVenue fullVenueBookings createdAt'
      )
      .populate('user', 'name email phone')
      .populate('store', 'name slug')
      .populate({
        path: 'court',
        select: 'name number type store',
        populate: { path: 'store', select: 'name slug' },
      })
      .sort({ date: 1, startTime: 1 })
      .lean();

    const pending = bookings.filter((b) => isBookingEligibleForSettle(b));

    const seenBundles = new Set();
    const items = [];
    for (const b of pending) {
      const bundleKey = b.venueBundleId ? String(b.venueBundleId) : null;
      if (bundleKey) {
        if (seenBundles.has(bundleKey)) continue;
        seenBundles.add(bundleKey);
        const group = pending.filter((x) => String(x.venueBundleId) === bundleKey);
        // 包場代表列用組內最早一筆（最舊在前）
        const leader =
          [...group].sort((a, c) => {
            const dd = new Date(a.date) - new Date(c.date);
            if (dd !== 0) return dd;
            return String(a.startTime || '').localeCompare(String(c.startTime || ''));
          })[0] || group[0];
        const suggestedPoints = group.reduce((sum, x) => sum + (suggestedSettlePoints(x) || 0), 0);
        items.push({
          ...leader,
          suggestedPoints,
          bundleCount: group.length,
          courtNames: group.map((x) => x.court?.name || '場地').filter(Boolean),
        });
      } else {
        items.push({
          ...b,
          suggestedPoints: suggestedSettlePoints(b) || 0,
          bundleCount: 1,
          courtNames: [b.court?.name].filter(Boolean),
        });
      }
    }

    // 合併包場後再按日期／時段由最舊到最新
    items.sort((a, b) => {
      const dd = new Date(a.date) - new Date(b.date);
      if (dd !== 0) return dd;
      return String(a.startTime || '').localeCompare(String(b.startTime || ''));
    });

    res.json({ bookings: items, count: items.length });
  } catch (error) {
    console.error('獲取待結算預約錯誤:', error);
    res.status(500).json({ message: '服務器錯誤，請稍後再試' });
  }
});

// @route   GET /api/bookings/:id/pending-redeems
// @desc    預覽待結算預約掛載的兌換碼與應付金額
// @access  Private (Admin)
router.get('/:id/pending-redeems', [auth, adminAuth], async (req, res) => {
  try {
    const Booking = require('../models/Booking');
    const booking = await Booking.findById(req.params.id);
    if (!booking) {
      return res.status(404).json({ message: '預約不存在' });
    }
    const baseOverride =
      req.query.baseAmount != null && req.query.baseAmount !== ''
        ? Number(req.query.baseAmount)
        : undefined;
    const forUserId = req.query.forUserId || undefined;
    const preview = await computePendingRedeemPreview(booking, {
      baseOverride: Number.isFinite(baseOverride) ? baseOverride : undefined,
      forUserId,
    });
    const settleInfo = await getSettlePreview(booking._id, {
      baseOverride: preview.baseAmount,
      forUserId,
    });
    res.json({
      ...preview,
      eligible: settleInfo.eligible,
      alreadySettled: settleInfo.alreadySettled,
    });
  } catch (error) {
    if (error.status || error.statusCode) {
      return res.status(error.status || error.statusCode).json({ message: error.message });
    }
    console.error('預覽待結算兌換碼錯誤:', error);
    res.status(500).json({ message: '服務器錯誤，請稍後再試' });
  }
});

// @route   POST /api/bookings/:id/pending-redeems
// @desc    為待結算預約掛載兌換碼（可多張，結算前可增刪）
// @access  Private (Admin)
router.post('/:id/pending-redeems', [
  auth,
  adminAuth,
  body('code').optional().trim(),
  body('redeemCodeId').optional().isMongoId().withMessage('無效的兌換碼ID'),
  body('pocketItemId').optional().isMongoId().withMessage('無效的口袋項目'),
  body('forUserId').optional().isMongoId().withMessage('無效的用戶ID'),
  body('baseAmount').optional().isFloat({ min: 0 }).withMessage('結算基數必須是非負數'),
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        message: '輸入驗證失敗',
        errors: errors.array(),
      });
    }

    const preview = await addPendingRedeem({
      bookingId: req.params.id,
      code: req.body.code,
      redeemCodeId: req.body.redeemCodeId,
      pocketItemId: req.body.pocketItemId,
      forUserId: req.body.forUserId,
      baseOverride: req.body.baseAmount,
      adminUser: req.user,
    });

    res.json({
      message: '已掛載兌換碼',
      ...preview,
    });
  } catch (error) {
    if (error.status || error.statusCode) {
      return res.status(error.status || error.statusCode).json({ message: error.message });
    }
    console.error('掛載待結算兌換碼錯誤:', error);
    res.status(500).json({ message: '服務器錯誤，請稍後再試' });
  }
});

// @route   DELETE /api/bookings/:id/pending-redeems/:redeemCodeId
// @desc    移除待結算預約上的兌換碼
// @access  Private (Admin)
router.delete('/:id/pending-redeems/:redeemCodeId', [auth, adminAuth], async (req, res) => {
  try {
    const preview = await removePendingRedeem({
      bookingId: req.params.id,
      redeemCodeId: req.params.redeemCodeId,
      forUserId: req.query.forUserId || req.body?.forUserId,
      baseOverride:
        req.query.baseAmount != null
          ? Number(req.query.baseAmount)
          : req.body?.baseAmount != null
            ? Number(req.body.baseAmount)
            : undefined,
    });
    res.json({
      message: '已移除兌換碼',
      ...preview,
    });
  } catch (error) {
    if (error.status || error.statusCode) {
      return res.status(error.status || error.statusCode).json({ message: error.message });
    }
    console.error('移除待結算兌換碼錯誤:', error);
    res.status(500).json({ message: '服務器錯誤，請稍後再試' });
  }
});

// @route   PUT /api/bookings/:id/special-requests-processed
// @desc    更新特殊要求處理狀態（管理員）
// @access  Private (Admin)
router.put('/:id/special-requests-processed', [
  auth,
  adminAuth,
  body('specialRequestsProcessed').isBoolean().withMessage('特殊要求處理狀態必須是布林值')
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ 
        message: '輸入驗證失敗',
        errors: errors.array()
      });
    }

    const { specialRequestsProcessed } = req.body;
    
    const booking = await Booking.findByIdAndUpdate(
      req.params.id,
      { specialRequestsProcessed },
      { new: true, runValidators: true }
    );

    if (!booking) {
      return res.status(404).json({ message: '預約不存在' });
    }

    res.json({
      message: '處理狀態更新成功',
      booking
    });
  } catch (error) {
    console.error('更新處理狀態錯誤:', error);
    res.status(500).json({ message: '服務器錯誤，請稍後再試' });
  }
});

// @route   PUT /api/bookings/:id/needs-coach
// @desc    標記／取消「需要安排教練」（管理員日曆）
// @access  Private (Admin)
router.put('/:id/needs-coach', [
  auth,
  adminAuth,
  body('needsCoach').isBoolean().withMessage('needsCoach 必須是布林值'),
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        message: '輸入驗證失敗',
        errors: errors.array(),
      });
    }

    const booking = await Booking.findByIdAndUpdate(
      req.params.id,
      { needsCoach: Boolean(req.body.needsCoach) },
      { new: true, runValidators: true }
    );

    if (!booking) {
      return res.status(404).json({ message: '預約不存在' });
    }

    res.json({
      message: booking.needsCoach ? '已標記需要安排教練' : '已取消「需要安排教練」標記',
      booking,
    });
  } catch (error) {
    console.error('更新 needsCoach 錯誤:', error);
    res.status(500).json({ message: '服務器錯誤，請稍後再試' });
  }
});

// @route   POST /api/bookings/:id/settle
// @desc    指派用戶並扣積分結算（admin 留場 → 客戶充值後結算，計入 T&L）
// @access  Private (Admin)
router.post('/:id/settle', [
  auth,
  adminAuth,
  body('userId').notEmpty().withMessage('請選擇用戶'),
  body('points').optional().isInt({ min: 0 }).withMessage('扣款積分必須是非負整數'),
  body('reason').optional().trim().isLength({ max: 200 }).withMessage('原因不能超過200字'),
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        message: '輸入驗證失敗',
        errors: errors.array(),
      });
    }

    const { userId, points, reason = '預約結算' } = req.body;

    const result = await settleBookingWithPoints({
      bookingId: req.params.id,
      targetUserId: userId,
      points,
      reason,
      adminUser: req.user,
      allowReassign: true,
      ipAddress: req.ip,
      userAgent: req.get('User-Agent'),
    });

    res.json({
      message: result.reassigned ? '已指派用戶並完成結算' : '預約結算成功',
      booking: result.booking,
      deduct: result.deductRecord
        ? {
            id: result.deductRecord._id,
            points: result.deductRecord.points,
          }
        : { id: null, points: 0 },
      userBalance: result.userBalance,
      reassigned: result.reassigned,
      bundleCount: result.bundleCount || 1,
      redeem: result.redeem || null,
    });
  } catch (error) {
    if (error.status) {
      return res.status(error.status).json({ message: error.message });
    }
    console.error('預約結算錯誤:', error);
    res.status(500).json({ message: '服務器錯誤，請稍後再試' });
  }
});

// @route   POST /api/bookings/:id/void-pending-settle
// @desc    Void 待結算（不取消預約、不扣積分；寫入 remark／管理員留言）
// @access  Private (Admin)
router.post('/:id/void-pending-settle', [
  auth,
  adminAuth,
  body('remark').trim().notEmpty().withMessage('請填寫 Void 原因／用途說明').isLength({ max: 500 }).withMessage('備註不能超過500字'),
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        message: errors.array()[0]?.msg || '輸入驗證失敗',
        errors: errors.array(),
      });
    }

    const result = await voidPendingSettle({
      bookingId: req.params.id,
      remark: req.body.remark,
      adminUser: req.user,
    });

    res.json({
      message: result.bundleCount > 1
        ? `已 Void 包場（${result.bundleCount} 場），備註已寫入`
        : '已 Void 待結算，備註已寫入',
      booking: result.booking,
      remark: result.remark,
      bundleCount: result.bundleCount,
      courtNames: result.courtNames,
    });
  } catch (error) {
    if (error.status) {
      return res.status(error.status).json({ message: error.message });
    }
    console.error('Void 待結算錯誤:', error);
    res.status(500).json({ message: '服務器錯誤，請稍後再試' });
  }
});

// @route   POST /api/bookings/:id/mark-paid
// @desc    標記外部收款已付（現金、KPay、FPS 等，不扣積分）
// @access  Private (Admin)
router.post('/:id/mark-paid', [
  auth,
  adminAuth,
  body('method')
    .isIn(BOOKING_EXTERNAL_PAYMENT_METHODS)
    .withMessage(`付款方式必須為：${BOOKING_EXTERNAL_PAYMENT_METHODS.join('、')}`),
  body('userId').optional().notEmpty().withMessage('請選擇有效用戶'),
  body('amount').optional().isFloat({ min: 0 }).withMessage('金額必須是非負數'),
  body('note').optional().trim().isLength({ max: 200 }).withMessage('備註不能超過200字'),
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        message: '輸入驗證失敗',
        errors: errors.array(),
      });
    }

    const { method, userId, amount, note = '' } = req.body;

    const result = await settleBookingWithExternalPayment({
      bookingId: req.params.id,
      method,
      targetUserId: userId || null,
      amount: amount != null ? Number(amount) : undefined,
      note,
      adminUser: req.user,
      allowReassign: true,
      ipAddress: req.ip,
      userAgent: req.get('User-Agent'),
    });

    res.json({
      message: result.reassigned
        ? `已指派用戶並標記${result.methodLabel}收款`
        : `已標記${result.methodLabel}收款`,
      booking: result.booking,
      payment: {
        method: result.method,
        methodLabel: result.methodLabel,
        totalAmount: result.totalAmount,
      },
      reassigned: result.reassigned,
      bundleCount: result.bundleCount || 1,
      redeem: result.redeem || null,
    });
  } catch (error) {
    if (error.status) {
      return res.status(error.status).json({ message: error.message });
    }
    console.error('預約 mark-paid 錯誤:', error);
    res.status(500).json({ message: '服務器錯誤，請稍後再試' });
  }
});

// @route   GET /api/bookings/:id
// @desc    獲取單個預約詳情
// @access  Private
router.get('/:id', [auth], async (req, res) => {
  try {
    const booking = await Booking.findById(req.params.id)
      .populate('store', 'name slug address phone enableHikAccess')
      .populate({
        path: 'court',
        select: 'name number type amenities pricing store',
        populate: { path: 'store', select: 'name slug address phone enableHikAccess' },
      })
      .populate('user', 'name email phone')
      .populate('adminNotes.createdBy', 'name email');

    if (!booking) {
      return res.status(404).json({ message: '預約不存在' });
    }

    const isOwner = bookingUserId(booking) === req.user.id;
    const operator = await getStoreOperatorAccess(req.user, booking);
    if (!isOwner && !operator.ok) {
      return res.status(403).json({ message: '無權限查看此預約' });
    }

    const payload = { booking: booking.toObject ? booking.toObject() : booking };
    if (operator.ok) {
      try {
        payload.settleInfo = await getSettlePreview(booking._id);
      } catch {
        payload.settleInfo = { eligible: false, suggestedPoints: 0 };
      }
    }

    res.json(payload);
  } catch (error) {
    console.error('獲取預約詳情錯誤:', error);
    res.status(500).json({ message: '服務器錯誤，請稍後再試' });
  }
});

// @route   PUT /api/bookings/:id/cancel
// @desc    取消預約
// @access  Private
router.put('/:id/cancel', [
  auth,
  body('reason').optional().trim().isLength({ max: 200 }).withMessage('取消原因不能超過200個字符')
], async (req, res) => {
  try {
    const { reason } = req.body;
    
    const booking = await Booking.findById(req.params.id);
    if (!booking) {
      return res.status(404).json({ message: '預約不存在' });
    }

    const ownerId = bookingUserId(booking);
    const isOwner = ownerId === req.user.id;
    const operator = await getStoreOperatorAccess(req.user, booking);
    if (!isOwner && !operator.ok) {
      return res.status(403).json({ message: '無權限取消此預約' });
    }
    if (operator.role === 'shareholder') {
      return res.status(403).json({ message: '股東帳號僅可唯讀瀏覽，無法取消預約' });
    }

    const bundledIds = await collectBundledBookingIds(booking);
    const bundleBookings =
      bundledIds.length > 1
        ? await Booking.find({ _id: { $in: bundledIds } })
        : [booking];

    if (!operator.ok) {
      const foreign = bundleBookings.find((b) => bookingUserId(b) !== req.user.id);
      if (foreign) {
        return res.status(403).json({ message: '無權限取消此預約' });
      }
    }

    // 檢查是否可以取消（後台員工／管理員可繞過時間限制）；包場／活動佔用須整組可取消
    if (!operator.ok) {
      const cannot = bundleBookings.find((b) => !b.canBeCancelled());
      if (cannot) {
        return res.status(400).json({
          message: '預約無法取消，請至少提前2小時取消或聯繫客服'
        });
      }
    }

    const cancellation = {
      cancelledAt: new Date(),
      cancelledBy: ownerId === req.user.id ? 'user' : 'admin',
      reason
    };

    // 更新預約狀態；退款以整組實際已扣積分為準（包場成組只退一次）
    booking.status = 'cancelled';
    booking.cancellation = cancellation;

    let refundResult = { refunded: 0, skipped: true };
    try {
      // 確保 bundle 內主預約狀態與 cancellation 一致再計退款
      const refundBundle = bundleBookings.map((b) =>
        String(b._id) === String(booking._id) ? booking : b
      );
      refundResult = await refundPointsOnBookingCancel(refundBundle, {
        courtName: booking.court?.name,
      });
      if (refundResult.skipped && refundResult.reason === 'no_points') {
        console.log(
          `📌 預約 ${booking._id} 無實際扣分可退，取消時跳過積分退回`
        );
      } else if (!refundResult.skipped) {
        console.log(
          `✅ 取消退款 ${refundResult.refunded} 積分（booking ${booking._id}${
            refundResult.fullVenue ? '，包場成組' : ''
          }）`
        );
      }
    } catch (refundError) {
      console.error('退款處理失敗（不影響取消）:', refundError);
    }

    // 使用關閉驗證的保存方式，避免舊資料因缺欄位而無法更新
    await booking.save({ validateBeforeSave: false });

    // 包場／活動佔用：同組其他場地一併取消；若已退款則同步 payment 狀態
    const otherIds = bundledIds.filter((oid) => !oid.equals(booking._id));
    if (otherIds.length > 0) {
      const siblingSet = {
        status: 'cancelled',
        cancellation,
      };
      if (!refundResult.skipped && refundResult.refundedAt) {
        siblingSet['payment.status'] = 'refunded';
        siblingSet['payment.refundedAt'] = refundResult.refundedAt;
        siblingSet['payment.requiresManualRefund'] = false;
      }
      await Booking.updateMany(
        { _id: { $in: otherIds } },
        { $set: siblingSet }
      );
    }

    // 發送 WhatsApp 取消通知（OpenWA）
    try {
      await booking.populate('court', 'name number store');
      const phoneNumber = booking.players[0]?.phone || req.user.phone;
      const cancelWa = await sendBookingCancellationWhatsApp(booking, phoneNumber);
      if (cancelWa.success) {
        console.log('✅ WhatsApp 取消通知已發送');
      } else if (!cancelWa.skipped) {
        console.log('⚠️ WhatsApp 取消通知失敗:', cancelWa.error || cancelWa.reason);
      }
    } catch (whatsappError) {
      console.error('❌ WhatsApp 取消通知發送失敗:', whatsappError);
      // 不影響預約取消，只記錄錯誤
    }

    // 已派課：一併取消教練課堂並通知教練
    let coachClassCancel = { cancelled: 0, notified: 0 };
    try {
      const coachClassNotifyService = require('../services/coachClassNotifyService');
      coachClassCancel = await coachClassNotifyService.cancelLinkedCoachClassesAndNotify(
        bundledIds,
        { reason: reason || '關聯場地預約已取消' }
      );
      if (coachClassCancel.cancelled > 0) {
        console.log(
          `✅ 已取消 ${coachClassCancel.cancelled} 堂關聯教練課堂，通知 ${coachClassCancel.notified} 則`
        );
      }
    } catch (coachCancelErr) {
      console.error('取消關聯教練課堂失敗（場地已取消）:', coachCancelErr);
    }

    scheduleTuyaCourtsSync(
      bundleBookings.map((b) => b.court),
      'booking_cancelled'
    );

    const coachHint =
      coachClassCancel.cancelled > 0
        ? `；已取消 ${coachClassCancel.cancelled} 堂教練派課${
            coachClassCancel.notified > 0 ? `並通知教練（${coachClassCancel.notified} 則）` : ''
          }`
        : '';

    res.json({
      message:
        (bundledIds.length > 1
          ? `已取消 ${bundledIds.length} 筆關聯場地預約（包場／活動佔用）`
          : '預約取消成功') + coachHint,
      cancelledCount: bundledIds.length,
      coachClassCancel,
      booking
    });
  } catch (error) {
    console.error('取消預約錯誤:', error);
    res.status(500).json({ message: '服務器錯誤，請稍後再試' });
  }
});

// @route   PUT /api/bookings/:id/status
// @desc    更新預約狀態（管理員）
// @access  Private (Admin)
router.put('/:id/status', [
  auth,
  adminAuth,
  body('status').isIn(['pending', 'confirmed', 'cancelled', 'completed', 'no_show']).withMessage('無效的預約狀態')
], async (req, res) => {
  try {
    const { status } = req.body;
    
    const booking = await Booking.findByIdAndUpdate(
      req.params.id,
      { status },
      { new: true, runValidators: true }
    );

    if (!booking) {
      return res.status(404).json({ message: '預約不存在' });
    }

    scheduleTuyaCourtSync(booking.court, 'booking_status_updated');

    res.json({
      message: '預約狀態更新成功',
      booking
    });
  } catch (error) {
    console.error('更新預約狀態錯誤:', error);
    res.status(500).json({ message: '服務器錯誤，請稍後再試' });
  }
});

// @route   GET /api/bookings/calendar/:courtId
// @desc    獲取場地日曆視圖
// @access  Public
router.get('/calendar/:courtId', [
  query('date').isISO8601().withMessage('請提供有效的日期格式')
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ 
        message: '輸入驗證失敗',
        errors: errors.array()
      });
    }

    const { courtId } = req.params;
    const { date } = req.query;
    
    const startDate = new Date(date);
    const endDate = new Date(date);
    endDate.setDate(endDate.getDate() + 1);

    const bookings = await Booking.find({
      court: courtId,
      date: { $gte: startDate, $lt: endDate },
      status: { $in: ['confirmed', 'pending'] }
    }).select('startTime endTime status user');

    res.json({ bookings });
  } catch (error) {
    console.error('獲取場地日曆錯誤:', error);
    res.status(500).json({ message: '服務器錯誤，請稍後再試' });
  }
});

// @route   POST /api/bookings/:id/confirm
// @desc    確認預約 (預留功能，待開發)
// @access  Private
router.post('/:id/confirm', auth, async (req, res) => {
  try {
    const { id } = req.params;
    
    // TODO: 在此處實現確認預約的業務邏輯
    // 例如：
    // - 驗證預約狀態
    // - 發送確認通知
    // - 更新預約狀態
    // - 記錄確認時間
    
    // 暫時返回成功訊息
    res.json({ 
      message: '確認預約功能開發中',
      bookingId: id
    });
    
  } catch (error) {
    console.error('確認預約錯誤:', error);
    res.status(500).json({ message: '服務器錯誤，請稍後再試' });
  }
});

// @route   POST /api/bookings/:id/resend-access-email
// @desc    重發預約開門通知郵件
// @access  Private (Admin only)
router.post('/:id/resend-access-email', [auth, adminAuth], async (req, res) => {
  try {
    const { id } = req.params;

    const booking = await Booking.findById(id)
      .populate('user', 'name email phone')
      .populate('court', 'name number type store');

    if (!booking) {
      return res.status(404).json({ message: '預約記錄不存在' });
    }

    const result = await resendBookingNotification(booking);
    const visitorEmail = booking.players[0]?.email || booking.user?.email;

    res.json({
      message: result.message,
      email: visitorEmail,
      tempAuthCreated: result.tempAuthCreated,
      mode: result.mode,
    });
  } catch (error) {
    console.error('重發預約通知郵件錯誤:', error);
    res.status(500).json({
      message: '重發郵件失敗，請稍後再試',
      error: error.message,
    });
  }
});

module.exports = router;
