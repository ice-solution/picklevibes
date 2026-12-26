const express = require('express');
const mongoose = require('mongoose');
const { body, validationResult } = require('express-validator');
const Activity = require('../models/Activity');
const ActivityRegistration = require('../models/ActivityRegistration');
const Booking = require('../models/Booking');
const Court = require('../models/Court');
const UserBalance = require('../models/UserBalance');
const User = require('../models/User');
const RedeemCode = require('../models/RedeemCode');
const RedeemUsage = require('../models/RedeemUsage');
const emailService = require('../services/emailService');
const { consumeRedeemCodeOnce } = require('../services/redeemUsageService');
const { auth, adminAuth, optionalAuth } = require('../middleware/auth');
const { activityUpload, processActivityImage, deleteFile } = require('../middleware/upload');
const {
  buildActivityListSortStages,
  withActivityPinFields,
} = require('../utils/activityPin');
const {
  isMultiSession,
  sessionUnitPrice,
  formatSessionLabel,
  validateMultiSessionPayload,
  normalizeSessionsFromBody,
  maybeConfirmSessionsAfterRegistration,
  cancelActivitySession,
  recountSessionParticipants,
  notifyAdminsOfSessionChange,
} = require('../services/activityCourseService');

const router = express.Router();
const Store = require('../models/Store');

/**
 * 解析活動所屬店鋪：明確 storeId 優先；否則用 location 對應 Store.address。
 */
async function resolveActivityStoreId({ storeId, location } = {}) {
  const raw = storeId != null ? String(storeId).trim() : '';
  if (raw && mongoose.Types.ObjectId.isValid(raw)) {
    const byId = await Store.findById(raw).select('_id address').lean();
    if (byId) return byId._id;
  }
  const loc = location != null ? String(location).trim() : '';
  if (loc) {
    const byAddress = await Store.findOne({ address: loc }).select('_id').lean();
    if (byAddress) return byAddress._id;
  }
  return null;
}

/** 是否為店鋪管理地址（可設定場地佔用方式／做衝突檢查） */
async function isStoreManagedVenue({ storeId, location } = {}) {
  const loc = location != null ? String(location).trim() : '';
  if (!loc) return false;
  const raw = storeId != null ? String(storeId).trim() : '';
  if (raw && mongoose.Types.ObjectId.isValid(raw)) {
    const store = await Store.findById(raw).select('address').lean();
    if (store && String(store.address || '').trim() === loc) return true;
  }
  const byAddress = await Store.findOne({ address: loc }).select('_id').lean();
  return Boolean(byAddress);
}

/**
 * 將 datetime-local 格式的字符串轉換為正確的 Date 對象
 * datetime-local 格式: "2024-11-15T15:00" (本地時間，無時區)
 * 問題：datetime-local 提交的是本地時間字符串，但可能被當作 UTC 處理
 * 解決：將字符串明確解析為香港時區（UTC+8）的本地時間
 */
/**
 * 活動開始／結束僅允許「整點」（本地 datetime 字串之分鐘為 :00），避免與場地預約整點時段衝突
 * 僅處理形如 2024-11-15T15:00 或 2024-11-15T15:30 之字串；含 Z/±offset 的 ISO 仍走 parseLocalDateTime 原邏輯
 */
function snapActivityStartEndToHourLocalString(dateTimeString) {
  if (!dateTimeString || typeof dateTimeString !== 'string') return dateTimeString;
  const m = dateTimeString.match(/^(\d{4}-\d{2}-\d{2}T\d{2}):\d{2}(?::\d{2})?/);
  if (m) return `${m[1]}:00`;
  return dateTimeString;
}

function parseLocalDateTime(dateTimeString) {
  if (!dateTimeString) return null;
  
  // 如果已經是完整的 ISO 格式（包含時區），直接解析
  if (dateTimeString.includes('Z') || dateTimeString.match(/[+-]\d{2}:\d{2}$/)) {
    return new Date(dateTimeString);
  }
  
  // datetime-local 格式: "2024-11-15T15:00"
  // 這個字符串沒有時區信息，會被 JavaScript 解釋為本地時區
  // 為了確保正確，我們需要明確指定這是香港時區（UTC+8）的時間
  // 然後轉換為 UTC 存儲
  
  // 方法：將 "2024-11-15T15:00" 轉換為 "2024-11-15T15:00+08:00"（香港時區）
  // 然後讓 JavaScript 正確解析
  const hkTimeString = dateTimeString + '+08:00';
  return new Date(hkTimeString);
}

async function recalcActivityParticipantCount(activityId) {
  const registrations = await ActivityRegistration.find({
    activity: activityId,
    status: 'registered'
  }).select('participantCount');

  const totalRegistered = registrations.reduce((sum, reg) => sum + reg.participantCount, 0);

  await Activity.findByIdAndUpdate(activityId, {
    currentParticipants: totalRegistered
  });

  return totalRegistered;
}

/** 多分堂：各堂人數由報名紀錄即時計（唔靠 session.currentParticipants 快取） */
function buildSessionSummaries(activity, registrations) {
  const counts = new Map();
  for (const reg of registrations) {
    if (reg.status !== 'registered') continue;
    const n = Number(reg.participantCount) || 0;
    for (const sid of reg.selectedSessionIds || []) {
      const key = String(sid);
      counts.set(key, (counts.get(key) || 0) + n);
    }
  }
  return (activity.sessions || [])
    .slice()
    .sort((a, b) => new Date(a.startAt) - new Date(b.startAt))
    .map((s) => ({
      _id: String(s._id),
      startAt: s.startAt,
      endAt: s.endAt,
      maxParticipants: s.maxParticipants,
      minToConfirm: s.minToConfirm,
      currentParticipants: counts.get(String(s._id)) || 0,
      status: s.status,
    }));
}

/**
 * 加減參加者後重算人數。多分堂要按堂重算（activity.currentParticipants = 各堂加總），
 * 回傳值一律為「已報名人數」（按報名紀錄 participantCount 加總）。
 */
async function refreshActivityParticipantTotals(activity) {
  if (!isMultiSession(activity)) {
    return recalcActivityParticipantCount(activity._id);
  }
  await recountSessionParticipants(activity._id);
  const regs = await ActivityRegistration.find({
    activity: activity._id,
    status: 'registered'
  }).select('participantCount');
  return regs.reduce((sum, reg) => sum + (Number(reg.participantCount) || 0), 0);
}

/** 香港時區下的日曆日期 YYYY-MM-DD（與前台預約選擇的日期一致） */
function getHKCalendarYMD(dateObj) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Hong_Kong',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).formatToParts(dateObj);
  const y = parts.find((p) => p.type === 'year')?.value;
  const m = parts.find((p) => p.type === 'month')?.value;
  const d = parts.find((p) => p.type === 'day')?.value;
  return `${y}-${m}-${d}`;
}

/**
 * 與 POST /bookings 相同：`date` 為該日 YYYY-MM-DD 的 UTC 午夜（與前端傳入的 date 字串一致），
 * 否則 Booking.checkTimeConflict 用 date 精確比對會找不到活動預約，前台仍可預約同一時段。
 */
function hkYmdToBookingUtcMidnight(ymdStr) {
  if (!ymdStr || !/^\d{4}-\d{2}-\d{2}$/.test(ymdStr)) return new Date(ymdStr);
  return new Date(`${ymdStr}T00:00:00.000Z`);
}

function formatHHMMHK(dateObj) {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Hong_Kong',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false
  }).formatToParts(dateObj);
  const hour = (parts.find((p) => p.type === 'hour')?.value ?? '00').padStart(2, '0');
  const minute = (parts.find((p) => p.type === 'minute')?.value ?? '00').padStart(2, '0');
  return `${hour}:${minute}`;
}

/**
 * 與一般場地預約 / Booking.checkTimeConflict 一致的 date／時間欄位（香港時間）
 * duration 以當日 startTime～endTime 計算（跨夜加一日），唔好用活動系列 start～end 絕對差。
 */
function computeActivityVenueBookingFields(activity) {
  const {
    sessionDurationMinutes,
    bookingRangeUtcMs,
  } = require('../utils/bookingDateTime');

  const startDate = new Date(activity.startDate);
  const endDate = new Date(activity.endDate);

  const startYmd = getHKCalendarYMD(startDate);
  const bookingDate = hkYmdToBookingUtcMidnight(startYmd);

  const startTime = formatHHMMHK(startDate);
  const endTime = formatHHMMHK(endDate);

  const durationMinutes =
    sessionDurationMinutes(startTime, endTime, startYmd) ||
    Math.max(1, Math.round((endDate.getTime() - startDate.getTime()) / (1000 * 60)));

  const { endMs } = bookingRangeUtcMs(startYmd, startTime, endTime);
  const endCalendarYmd = getHKCalendarYMD(new Date(endMs - 1));
  const calculatedEndDate = hkYmdToBookingUtcMidnight(endCalendarYmd || startYmd);

  return {
    bookingDate,
    calculatedEndDate,
    startTime,
    endTime,
    durationMinutes,
    specialRequests: `活動預約 - ${activity.title}`
  };
}

/** 活動既有之場地佔用預約 ID（供衝突檢查時排除自身） */
async function getActivityVenueBookingIdList(activityId, previousTitle) {
  const or = [{ relatedActivity: activityId }];
  if (previousTitle) {
    or.push({
      specialRequests: `活動預約 - ${previousTitle}`,
      bypassRestrictions: true
    });
  }
  const rows = await Booking.find({
    status: { $in: ['confirmed', 'pending'] },
    $or: or
  })
    .select('_id')
    .lean();
  const seen = new Set();
  return rows
    .filter((row) => {
      const k = String(row._id);
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    })
    .map((row) => row._id);
}

/** 由 body／activity 解析選定場地 ID 清單（相容舊單一 venueHoldCourtId） */
function resolveVenueHoldCourtIdList(source = {}) {
  const ids = [];
  const pushId = (raw) => {
    if (raw == null || raw === '') return;
    const s = typeof raw === 'object' && raw._id != null ? String(raw._id) : String(raw).trim();
    if (s && mongoose.Types.ObjectId.isValid(s) && !ids.includes(s)) ids.push(s);
  };

  if (Array.isArray(source.venueHoldCourtIds)) {
    source.venueHoldCourtIds.forEach(pushId);
  } else if (typeof source.venueHoldCourtIds === 'string' && source.venueHoldCourtIds.trim()) {
    try {
      const parsed = JSON.parse(source.venueHoldCourtIds);
      if (Array.isArray(parsed)) parsed.forEach(pushId);
      else pushId(source.venueHoldCourtIds);
    } catch {
      pushId(source.venueHoldCourtIds);
    }
  }

  Object.keys(source)
    .filter((key) => /^venueHoldCourtIds\[\d+\]$/.test(key))
    .sort()
    .forEach((key) => pushId(source[key]));

  pushId(source.venueHoldCourtId);
  return ids;
}

function toObjectIds(idStrings) {
  return idStrings.map((id) => new mongoose.Types.ObjectId(id));
}

/** 店鋪場地活動：要檢查的場地清單（包場=該店全部；選定場地=可多場） */
async function getActivityTargetCourts(activity) {
  const storeFilter = activity.store ? { store: activity.store } : {};
  const mode = activity.venueHoldMode || 'full_venue';
  if (mode === 'single_court') {
    const idList = resolveVenueHoldCourtIdList(activity);
    if (!idList.length) return [];
    return Court.find({
      _id: { $in: idList },
      isActive: true,
      type: { $in: ['competition', 'training', 'solo'] },
      ...storeFilter,
    });
  }
  return Court.find({
    isActive: true,
    type: { $in: ['competition', 'training', 'solo'] },
    ...storeFilter,
  });
}

/**
 * 店鋪管理地址活動：檢查各場是否已被預約（不 throw；回傳衝突場地名）
 */
async function findFixedVenueConflicts(activityLike, { excludeBookingIds = [] } = {}) {
  const targetCourts = await getActivityTargetCourts(activityLike);
  if (!targetCourts.length) {
    return {
      error: '找不到可用場地，請確認已選擇有效場地（選定場地模式須至少選一場）',
      conflicts: [],
    };
  }
  const fields = computeActivityVenueBookingFields(activityLike);
  const conflicts = [];
  for (const court of targetCourts) {
    const hasConflict = await Booking.checkTimeConflict(
      court._id,
      fields.bookingDate,
      fields.startTime,
      fields.endTime,
      null,
      excludeBookingIds
    );
    if (hasConflict) {
      conflicts.push(court.name || String(court._id));
    }
  }
  return { conflicts, error: null };
}

/**
 * 固定場地活動：檢查各場是否可佔用（與一般預約同一套 checkTimeConflict）
 * @deprecated 新流程改用 findFixedVenueConflicts + admin confirm；保留給舊 hold 同步邏輯
 */
async function assertFixedVenueSlotsFree(activityLike, { excludeBookingIds = [] } = {}) {
  const { conflicts, error } = await findFixedVenueConflicts(activityLike, { excludeBookingIds });
  if (error) throw new Error(error);
  if (conflicts.length) {
    throw new Error(
      `以下場地在該時段已有其他預約：${conflicts.join('、')}`
    );
  }
}

function parseConfirmVenueConflict(body) {
  const raw = body?.confirmVenueConflict;
  return raw === true || raw === 'true' || raw === '1' || raw === 1;
}

async function createActivityVenueBookings({ activity, adminUser }) {
  const targetCourts = await getActivityTargetCourts(activity);

  if (!targetCourts.length) {
    throw new Error('找不到可用場地，無法建立活動場地預約');
  }

  const fields = computeActivityVenueBookingFields(activity);

  const players = [{
    name: adminUser.name || '活動管理員',
    email: adminUser.email || 'admin@picklevibes.local',
    phone: adminUser.phone || '00000000'
  }];

  const venueBundleId = new mongoose.Types.ObjectId();

  const bookingDocs = targetCourts.map((court) => ({
    user: adminUser._id,
    store: court.store || activity.store || null,
    court: court._id,
    relatedActivity: activity._id,
    venueBundleId,
    venueBundleKind: 'activity_hold',
    date: fields.bookingDate,
    endDate: fields.calculatedEndDate,
    startTime: fields.startTime,
    endTime: fields.endTime,
    duration: fields.durationMinutes,
    players,
    totalPlayers: 1,
    specialRequests: fields.specialRequests,
    bypassRestrictions: true,
    noUserBalanceDebited: true,
    status: 'confirmed',
    payment: {
      status: 'paid',
      method: 'admin_waived',
      paidAt: new Date(),
      pointsDeducted: 0,
      originalPrice: 0,
      discount: 100
    },
    pricing: {
      basePrice: 0,
      memberDiscount: 0,
      totalPrice: 0,
      originalPrice: 0,
      pointsDeducted: 0
    },
    createdAt: new Date(),
    updatedAt: new Date()
  }));

  await Booking.collection.insertMany(bookingDocs);
}

/**
 * 活動時間／標題變更後，同步已建立的場地佔用（略過 Mongoose 驗證以允許長時數）
 */
async function syncActivityVenueBookings({ activity, previousTitle }) {
  const fields = computeActivityVenueBookingFields(activity);

  const or = [{ relatedActivity: activity._id }];
  if (previousTitle) {
    or.push({
      specialRequests: `活動預約 - ${previousTitle}`,
      bypassRestrictions: true
    });
  }

  const rows = await Booking.find({
    status: { $in: ['confirmed', 'pending'] },
    $or: or
  })
    .select('_id')
    .lean();

  const seen = new Set();
  const bookingIds = rows.filter((row) => {
    const k = String(row._id);
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });

  const existingBundle = await Booking.findOne({
    relatedActivity: activity._id,
    venueBundleId: { $exists: true, $ne: null }
  })
    .select('venueBundleId')
    .lean();
  const venueBundleId = existingBundle?.venueBundleId || new mongoose.Types.ObjectId();

  const now = new Date();
  const activityStoreId = activity.store || null;
  for (const row of bookingIds) {
    const existing = await Booking.findById(row._id).select('court').lean();
    let storeId = activityStoreId;
    if (existing?.court) {
      const court = await Court.findById(existing.court).select('store').lean();
      storeId = court?.store || activityStoreId;
    }
    await Booking.collection.updateOne(
      { _id: row._id },
      {
        $set: {
          date: fields.bookingDate,
          endDate: fields.calculatedEndDate,
          startTime: fields.startTime,
          endTime: fields.endTime,
          duration: fields.durationMinutes,
          specialRequests: fields.specialRequests,
          relatedActivity: activity._id,
          venueBundleId,
          venueBundleKind: 'activity_hold',
          store: storeId,
          updatedAt: now
        }
      }
    );
  }
}

/**
 * 依活動的 venueHoldMode／場地 同步資料庫：取消多餘場地、補建新場地、再 sync 時間／標題
 */
async function reconcileActivityVenueBookings(activity, adminUserId, previousTitle) {
  const adminUser = await User.findById(adminUserId).select('name email phone');
  if (!adminUser) {
    throw new Error('找不到管理員資料');
  }

  const courts = await getActivityTargetCourts(activity);
  if (!courts.length) {
    await cancelActivityVenueBookingsForActivity(activity._id, previousTitle);
    return;
  }

  const desiredIds = courts.map((c) => c._id);

  const existing = await Booking.find({
    relatedActivity: activity._id,
    status: { $in: ['confirmed', 'pending'] }
  }).lean();

  const now = new Date();
  for (const b of existing) {
    const keep = desiredIds.some((id) => id.equals(b.court));
    if (!keep) {
      await Booking.collection.updateOne(
        { _id: b._id },
        {
          $set: {
            status: 'cancelled',
            updatedAt: now,
            'cancellation.cancelledAt': now,
            'cancellation.cancelledBy': 'admin',
            'cancellation.reason': '活動場地範圍變更（包場／單一場地）'
          }
        }
      );
    }
  }

  const fields = computeActivityVenueBookingFields(activity);
  const bundleRow = await Booking.findOne({
    relatedActivity: activity._id,
    venueBundleId: { $exists: true, $ne: null }
  })
    .select('venueBundleId')
    .lean();
  const venueBundleId = bundleRow?.venueBundleId || new mongoose.Types.ObjectId();

  const players = [{
    name: adminUser.name || '活動管理員',
    email: adminUser.email || 'admin@picklevibes.local',
    phone: adminUser.phone || '00000000'
  }];

  for (const court of courts) {
    const has = await Booking.findOne({
      relatedActivity: activity._id,
      court: court._id,
      status: { $in: ['confirmed', 'pending'] }
    });
    if (!has) {
      await Booking.collection.insertOne({
        user: adminUser._id,
        store: court.store || activity.store || null,
        court: court._id,
        relatedActivity: activity._id,
        venueBundleId,
        venueBundleKind: 'activity_hold',
        date: fields.bookingDate,
        endDate: fields.calculatedEndDate,
        startTime: fields.startTime,
        endTime: fields.endTime,
        duration: fields.durationMinutes,
        players,
        totalPlayers: 1,
        specialRequests: fields.specialRequests,
        bypassRestrictions: true,
        noUserBalanceDebited: true,
        status: 'confirmed',
        payment: {
          status: 'paid',
          method: 'admin_waived',
          paidAt: now,
          pointsDeducted: 0,
          originalPrice: 0,
          discount: 100
        },
        pricing: {
          basePrice: 0,
          memberDiscount: 0,
          totalPrice: 0,
          originalPrice: 0,
          pointsDeducted: 0
        },
        createdAt: now,
        updatedAt: now
      });
    }
  }

  await syncActivityVenueBookings({ activity, previousTitle });
}

/** 取消活動相關自動佔場（保留工具函式；新活動已停用 hold，預設唔會自動呼叫清場） */
async function cancelActivityVenueBookingsForActivity(activityId, previousTitle) {
  const now = new Date();
  const $set = {
    status: 'cancelled',
    updatedAt: now,
    'cancellation.cancelledAt': now,
    'cancellation.cancelledBy': 'admin',
    'cancellation.reason': '活動已取消自動佔場'
  };

  await Booking.updateMany(
    {
      relatedActivity: activityId,
      status: { $in: ['confirmed', 'pending'] }
    },
    { $set }
  );

  if (previousTitle) {
    await Booking.updateMany(
      {
        status: { $in: ['confirmed', 'pending'] },
        bypassRestrictions: true,
        specialRequests: `活動預約 - ${previousTitle}`,
        $or: [{ relatedActivity: { $exists: false } }, { relatedActivity: null }]
      },
      { $set }
    );
  }
}

// @route   GET /api/activities
// @desc    獲取所有活動列表（排序：最接近今天的在前，較後的在下，已完結的放最後）
// @access  Public
router.get('/', async (req, res) => {
  try {
    const { status, page = 1, limit = 10, store, category } = req.query;
    
    const query = { isActive: true };
    if (status) {
      query.status = status;
    }
    if (store === 'other' || store === 'none') {
      query.store = null;
    } else if (store && mongoose.Types.ObjectId.isValid(String(store))) {
      query.store = store;
    }
    if (category === 'regular' || category === 'trial') {
      query.category = category;
    } else if (category === 'none') {
      query.$or = [{ category: null }, { category: { $exists: false } }];
    }

    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const limitNum = Math.min(100, Math.max(1, parseInt(limit, 10) || 10));
    const skip = (pageNum - 1) * limitNum;
    const now = new Date();

    /** 置頂優先，其餘依開始時間接近今天排序 */
    const sortPipeline = buildActivityListSortStages(now);

    const idRows = await Activity.aggregate([
      { $match: query },
      ...sortPipeline,
      { $skip: skip },
      { $limit: limitNum },
      { $project: { _id: 1 } }
    ]);
    const orderedIds = idRows.map((r) => r._id);

    let activities = [];
    if (orderedIds.length > 0) {
      const found = await Activity.find({ _id: { $in: orderedIds } })
        .populate('organizer', 'name email')
        .populate('coaches', 'name email')
        .populate('store', 'name slug address');
      const byId = new Map(found.map((a) => [a._id.toString(), a]));
      activities = orderedIds
        .map((id) => byId.get(id.toString()))
        .filter(Boolean);
    }

    const total = await Activity.countDocuments(query);
    
    // 為每個活動添加用戶報名狀態
    const activitiesWithRegistration = await Promise.all(
      activities.map(async (activity) => {
        // 獲取該活動的報名記錄
        const registrations = await ActivityRegistration.find({ 
          activity: activity._id, 
          status: 'registered' 
        });
        
        const totalRegistered = registrations.reduce((sum, reg) => sum + reg.participantCount, 0);
        
        // 檢查當前用戶是否已報名
        let userRegistration = null;
        if (req.user) {
          const userReg = registrations.find(reg => reg.user.toString() === req.user.id);
          if (userReg) {
            userRegistration = {
              id: userReg._id,
              participantCount: userReg.participantCount,
              totalCost: userReg.totalCost,
              createdAt: userReg.createdAt
            };
          }
        }
        
        return {
          ...withActivityPinFields(activity, now),
          totalRegistered,
          availableSpots: activity.maxParticipants - totalRegistered,
          userRegistration,
          canRegister: activity.canRegister,
          isExpired: activity.isExpired,
          isFull: activity.isFull,
        };
      })
    );
    
    res.json({
      activities: activitiesWithRegistration,
      totalPages: Math.ceil(total / limitNum),
      currentPage: pageNum,
      total
    });
  } catch (error) {
    console.error('獲取活動列表錯誤:', error);
    res.status(500).json({ message: '服務器錯誤' });
  }
});

// @route   GET /api/activities/coach
// @desc    獲取教練負責的活動列表
// @access  Private (Coach only)
router.get('/coach', auth, async (req, res) => {
  try {
    const { hasCoachAccess } = require('../utils/userRoles');
    if (!hasCoachAccess(req.user)) {
      return res.status(403).json({ message: '只有教練可以訪問此功能' });
    }

    const { status, page = 1, limit = 10 } = req.query;
    
    const query = {
      isActive: true,
      coaches: req.user.id,
    };

    if (status) {
      query.status = status;
    }

    const activities = await Activity.find(query)
      .populate('organizer', 'name email')
      .populate('coaches', 'name email')
      .sort({ startDate: 1 })
      .limit(limit * 1)
      .skip((page - 1) * limit);
    
    const total = await Activity.countDocuments(query);
    
    res.json({
      activities,
      totalPages: Math.ceil(total / limit),
      currentPage: page,
      total
    });
  } catch (error) {
    console.error('獲取教練活動列表錯誤:', error);
    res.status(500).json({ message: '服務器錯誤' });
  }
});

// @route   GET /api/activities/coach-courses
// @desc    獲取教練課程 - 只返回當前用戶作為教練的活動
// @access  Private (Coach only)
router.get('/coach-courses', auth, async (req, res) => {
  try {
    const { hasCoachAccess } = require('../utils/userRoles');
    if (!hasCoachAccess(req.user)) {
      return res.status(403).json({ message: '僅教練可存取此功能' });
    }

    const userId = req.user.id;

    // 查找當前用戶作為教練的活動（活動中心指派於 coaches 陣列）
    const activities = await Activity.find({
      coaches: userId,
    })
    .populate('coaches', 'name email')
    .sort({ startDate: 1 });

    // 計算每個活動的報名人數
    const activitiesWithStats = await Promise.all(
      activities.map(async (activity) => {
        const totalRegistered = await ActivityRegistration.countDocuments({
          activity: activity._id
        });

        return {
          ...activity.toObject(),
          totalRegistered,
          availableSpots: activity.maxParticipants - totalRegistered
        };
      })
    );

    res.json(activitiesWithStats);
  } catch (error) {
    console.error('獲取教練課程錯誤:', error);
    res.status(500).json({ 
      message: '服務器錯誤，請稍後再試' 
    });
  }
});

// @route   GET /api/activities/coach-calendar
// @desc    教練專用：依可視日期範圍回傳「指派給我」的活動（供 FullCalendar）
// @access  Private (Coach only)
router.get('/coach-calendar', auth, async (req, res) => {
  try {
    const { hasCoachAccess } = require('../utils/userRoles');
    if (!hasCoachAccess(req.user)) {
      return res.status(403).json({ message: '僅教練可存取此功能' });
    }

    const userId = req.user.id;
    const { start, end } = req.query;

    const query = {
      isActive: true,
      coaches: userId,
    };

    if (start && end) {
      const rangeStart = new Date(start);
      const rangeEnd = new Date(end);
      if (!Number.isNaN(rangeStart.getTime()) && !Number.isNaN(rangeEnd.getTime())) {
        query.startDate = { $lt: rangeEnd };
        query.endDate = { $gt: rangeStart };
      }
    }

    const activities = await Activity.find(query)
      .select('title startDate endDate location status poster')
      .sort({ startDate: 1 })
      .lean();

    res.json({ success: true, activities });
  } catch (error) {
    console.error('獲取教練課表日曆錯誤:', error);
    res.status(500).json({ message: '服務器錯誤，請稍後再試' });
  }
});

// @route   GET /api/activities/user/registrations
// @desc    獲取用戶的活動報名記錄
// @access  Private
router.get('/user/registrations', auth, async (req, res) => {
  try {
    const { status, page = 1, limit = 10 } = req.query;
    
    const query = { user: req.user.id };
    if (status) {
      query.status = status;
    }

    console.log(`🔍 查詢用戶報名記錄: userId=${req.user.id}, status=${status || 'all'}, query:`, JSON.stringify(query));

    // 先檢查總數
    const total = await ActivityRegistration.countDocuments(query);
    console.log(`📊 數據庫中總共有 ${total} 條符合條件的報名記錄`);

    const registrations = await ActivityRegistration.find(query)
      .populate({
        path: 'activity',
        select: 'title description startDate endDate location status poster isActive courseMode sessions'
      })
      .sort({ createdAt: -1 })
      .limit(limit * 1)
      .skip((page - 1) * limit);

    console.log(`📊 查詢到 ${registrations.length} 條報名記錄`);
    
    // 詳細日誌每條記錄
    registrations.forEach((reg, index) => {
      console.log(`  [${index + 1}] Registration ID: ${reg._id}, Activity: ${reg.activity ? reg.activity._id : 'NULL'}, Status: ${reg.status}`);
    });
    
    // 檢查是否有 activity 為 null 的記錄
    const nullActivityCount = registrations.filter(reg => !reg.activity).length;
    if (nullActivityCount > 0) {
      console.warn(`⚠️ 有 ${nullActivityCount} 條記錄的活動不存在或已被刪除`);
    }

    // 返回所有記錄，包括活動已被刪除的（前端可以處理顯示）
    const validRegistrations = registrations;

    res.json({
      registrations: validRegistrations,
      totalPages: Math.ceil(total / limit),
      currentPage: page,
      total
    });
  } catch (error) {
    console.error('獲取用戶報名記錄錯誤:', error);
    res.status(500).json({ message: '服務器錯誤' });
  }
});

// @route   GET /api/activities/:id
// @desc    獲取單個活動詳情
// @access  Public (with optional auth)
router.get('/:id/registrations', [auth, adminAuth], async (req, res) => {
  try {
    const activityId = req.params.id;
    const activity = await Activity.findById(activityId).select(
      'title maxParticipants currentParticipants courseMode pricePerSession price sessions'
    );

    if (!activity) {
      return res.status(404).json({ message: '活動不存在' });
    }

    const registrations = await ActivityRegistration.find({ activity: activityId })
      .populate('user', 'name email phone')
      .sort({ createdAt: -1 });

    const totalRegistered = registrations
      .filter(reg => reg.status === 'registered')
      .reduce((sum, reg) => sum + reg.participantCount, 0);

    const multi = isMultiSession(activity);

    res.json({
      courseMode: multi ? 'multi_session' : 'single',
      pricePerSession: multi ? sessionUnitPrice(activity) : null,
      sessions: multi ? buildSessionSummaries(activity, registrations) : [],
      registrations: registrations.map(reg => ({
        _id: reg._id,
        user: reg.user ? {
          _id: reg.user._id,
          name: reg.user.name,
          email: reg.user.email,
          phone: reg.user.phone
        } : null,
        participantCount: reg.participantCount,
        totalCost: reg.totalCost,
        status: reg.status,
        paymentStatus: reg.paymentStatus,
        contactInfo: reg.contactInfo,
        notes: reg.notes,
        selectedSessionIds: (reg.selectedSessionIds || []).map(String),
        sessionCharges: (reg.sessionCharges || []).map((c) => ({
          sessionId: String(c.sessionId),
          amount: c.amount,
          refunded: Boolean(c.refunded),
        })),
        cancelledAt: reg.cancelledAt,
        cancellationReason: reg.cancellationReason,
        createdAt: reg.createdAt,
        updatedAt: reg.updatedAt
      })),
      stats: {
        totalRegistered,
        availableSpots: Math.max(0, activity.maxParticipants - totalRegistered),
        maxParticipants: activity.maxParticipants,
        currentParticipants: activity.currentParticipants || totalRegistered
      }
    });
  } catch (error) {
    console.error('獲取活動報名列表錯誤:', error);
    res.status(500).json({ message: '服務器錯誤' });
  }
});

router.get('/:id', optionalAuth, async (req, res) => {
  try {
    const activity = await Activity.findById(req.params.id)
      .populate('organizer', 'name email phone')
      .populate('coaches', 'name email');
    
    if (!activity) {
      return res.status(404).json({ message: '活動不存在' });
    }
    
    // 獲取報名統計
    const registrations = await ActivityRegistration.find({ 
      activity: activity._id, 
      status: 'registered' 
    });
    
    const totalRegistered = registrations.reduce((sum, reg) => sum + reg.participantCount, 0);

    // 檢查當前用戶是否已報名 - 使用參加者列表對比
    let userRegistration = null;
    if (req.user) {
      const userReg = registrations.find(reg => reg.user.toString() === req.user.id);
      if (userReg) {
        userRegistration = {
          id: userReg._id,
          participantCount: userReg.participantCount,
          totalCost: userReg.totalCost,
          selectedSessionIds: userReg.selectedSessionIds,
          createdAt: userReg.createdAt
        };
      }
    }

    const obj = activity.toObject();
    const multi = isMultiSession(activity);
    const sessionsView = (obj.sessions || []).map((s) => ({
      ...s,
      availableSpots: Math.max(
        0,
        Number(s.maxParticipants || 0) - Number(s.currentParticipants || 0)
      ),
      label: undefined,
    }));

    const anyOpenSession = sessionsView.some(
      (s) => s.status !== 'cancelled' && (s.availableSpots > 0 || userRegistration)
    );
    const withinDeadline =
      activity.isActive &&
      activity.status !== 'cancelled' &&
      new Date() < activity.registrationDeadline;
    const heldIds = new Set((userRegistration?.selectedSessionIds || []).map(String));
    const nowForSessions = new Date();
    // 已報名：之後仍可補揀「未開始」且有位的堂，不受報名截止或課程已開始限制
    const canUpdateLater = sessionsView.some((s) => {
      if (s.status === 'cancelled') return false;
      if (new Date(s.startAt) <= nowForSessions) return false;
      return heldIds.has(String(s._id)) || s.availableSpots > 0;
    });
    const canRegisterMulti = multi && (
      userRegistration
        ? activity.isActive && activity.status !== 'cancelled' && canUpdateLater
        : withinDeadline && anyOpenSession
    );
    const canRegisterSingle =
      Boolean(activity.canRegister) && !userRegistration;

    res.json({
      ...obj,
      sessions: sessionsView,
      pricePerSession: multi ? sessionUnitPrice(activity) : obj.pricePerSession,
      totalRegistered,
      availableSpots: multi
        ? Math.max(...sessionsView.map((s) => s.availableSpots), 0)
        : activity.maxParticipants - totalRegistered,
      canRegister: multi ? canRegisterMulti : canRegisterSingle,
      userRegistration: userRegistration
        ? {
            id: userRegistration.id,
            participantCount: userRegistration.participantCount,
            totalCost: userRegistration.totalCost,
            selectedSessionIds: (userRegistration.selectedSessionIds || []).map(String),
            createdAt: userRegistration.createdAt,
          }
        : null,
      isExpired: multi
        ? new Date() > activity.registrationDeadline
        : activity.isExpired,
      isFull: multi ? !anyOpenSession : activity.isFull,
    });
  } catch (error) {
    console.error('獲取活動詳情錯誤:', error);
    res.status(500).json({ message: '服務器錯誤' });
  }
});

// @route   POST /api/activities/:id/duplicate
// @desc    複制活動（僅管理員），產生新活動且報名人數歸零
// @access  Private (Admin)
router.post('/:id/duplicate', [auth, adminAuth], async (req, res) => {
  try {
    const source = await Activity.findById(req.params.id);
    if (!source) {
      return res.status(404).json({ message: '活動不存在' });
    }
    const title = (source.title + ' (複製)').slice(0, 100);
    const doc = {
      title,
      description: source.description,
      poster: source.poster,
      posterThumb: source.posterThumb,
      maxParticipants: source.maxParticipants,
      currentParticipants: 0,
      price: source.price,
      startDate: source.startDate,
      endDate: source.endDate,
      registrationDeadline: source.registrationDeadline,
      location: source.location,
      category: source.category,
      store: source.store || null,
      requirements: source.requirements,
      organizer: req.user.id,
      coaches: source.coaches ? [...source.coaches] : [],
      isActive: source.isActive,
      venueHoldMode: source.venueHoldMode || 'full_venue',
      venueHoldCourtId: source.venueHoldCourtId || null,
      venueHoldCourtIds: Array.isArray(source.venueHoldCourtIds)
        ? [...source.venueHoldCourtIds]
        : source.venueHoldCourtId
          ? [source.venueHoldCourtId]
          : []
    };
    const activity = new Activity(doc);
    await activity.save();
    console.log(`📋 複制活動: ${source.title} -> ${activity.title} (${activity._id})`);
    res.status(201).json({ message: '活動已複制', activity });
  } catch (error) {
    console.error('複制活動錯誤:', error);
    res.status(500).json({ message: '服務器錯誤，請稍後再試' });
  }
});

// @route   POST /api/activities
// @desc    創建新活動（僅管理員）
// @access  Private (Admin)
router.post('/', [
  auth,
  adminAuth,
  activityUpload.single('poster'),
  processActivityImage,
  body('title').trim().isLength({ min: 1, max: 100 }).withMessage('活動標題必須在1-100個字符之間'),
  body('description').trim().isLength({ min: 1, max: 1000 }).withMessage('活動描述必須在1-1000個字符之間'),
  body('maxParticipants').isInt({ min: 1, max: 100 }).withMessage('人數限制必須在1-100之間'),
  body('price').isFloat({ min: 0 }).withMessage('費用不能為負數'),
  body('startDate').isISO8601().withMessage('請提供有效的開始時間'),
  body('endDate').isISO8601().withMessage('請提供有效的結束時間'),
  body('registrationDeadline').isISO8601().withMessage('請提供有效的報名截止時間'),
  body('location').trim().isLength({ min: 1 }).withMessage('活動地點不能為空'),
  body('category').isIn(['regular', 'trial']).withMessage('請選擇活動分類（恆常班或體驗班）')
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ 
        message: errors.array()[0].msg 
      });
    }

    const {
      title,
      description,
      poster,
      maxParticipants,
      price,
      startDate,
      endDate,
      registrationDeadline,
      location,
      requirements,
      coaches
    } = req.body;

    const courseMode =
      req.body.courseMode === 'multi_session' ? 'multi_session' : 'single';

    // 處理教練 ID 陣列 - 支援 FormData 陣列格式
    let coachIds = [];
    if (coaches) {
      if (Array.isArray(coaches)) {
        coachIds = coaches.map(coach => {
          if (typeof coach === 'string') {
            return coach;
          } else if (typeof coach === 'object' && coach._id) {
            return coach._id;
          }
          return null;
        }).filter(id => id !== null);
      } else if (typeof coaches === 'string') {
        coachIds = [coaches];
      }
    }
    
    // 處理 FormData 中的 coaches[0], coaches[1] 等格式
    const coachKeys = Object.keys(req.body).filter(key => key.startsWith('coaches['));
    if (coachKeys.length > 0) {
      coachIds = coachKeys.map(key => req.body[key]).filter(id => id);
    }

    // 使用上傳的圖片路徑（同時包含縮略圖）
    const posterPath = req.activityImages
      ? `/uploads/activities/${req.activityImages.fullFilename}`
      : (req.file ? `/uploads/activities/${req.file.filename}` : (poster || ''));
    const posterThumbPath = req.activityImages
      ? `/uploads/activities/${req.activityImages.thumbFilename}`
      : null;

    const deadline = parseLocalDateTime(registrationDeadline);
    let start;
    let end;
    let sessions = [];
    let pricePerSession = null;
    let resolvedPrice = Number(price);
    let resolvedMaxParticipants = Number(maxParticipants);

    if (courseMode === 'multi_session') {
      const rawSessions = normalizeSessionsFromBody(req.body.sessions);
      sessions = rawSessions.map((s) => ({
        ...s,
        startAt: parseLocalDateTime(snapActivityStartEndToHourLocalString(s.startAt)),
        endAt: parseLocalDateTime(snapActivityStartEndToHourLocalString(s.endAt)),
      }));
      pricePerSession = Number(req.body.pricePerSession);
      const sessionErr = validateMultiSessionPayload(sessions, pricePerSession);
      if (sessionErr) {
        return res.status(400).json({ message: sessionErr });
      }
      start = new Date(Math.min(...sessions.map((s) => s.startAt.getTime())));
      end = new Date(Math.max(...sessions.map((s) => s.endAt.getTime())));
      resolvedPrice = pricePerSession;
      resolvedMaxParticipants = Math.max(...sessions.map((s) => s.maxParticipants));
      if (!(deadline instanceof Date) || Number.isNaN(deadline.getTime()) || deadline >= start) {
        return res.status(400).json({
          message: '報名截止時間必須早於第一堂開始時間',
        });
      }
    } else {
      start = parseLocalDateTime(snapActivityStartEndToHourLocalString(startDate));
      end = parseLocalDateTime(snapActivityStartEndToHourLocalString(endDate));

      if (deadline >= start) {
        return res.status(400).json({
          message: '報名截止時間必須早於活動開始時間',
        });
      }

      if (start >= end) {
        return res.status(400).json({
          message: '活動開始時間必須早於結束時間',
        });
      }
    }

    const venueHoldMode =
      req.body.venueHoldMode === 'single_court' ? 'single_court' : 'full_venue';
    const venueHoldCourtIdStrings = resolveVenueHoldCourtIdList(req.body);
    const venueHoldCourtIds = toObjectIds(venueHoldCourtIdStrings);
    const venueHoldCourtId = venueHoldCourtIds[0] || null;

    const resolvedStoreId = await resolveActivityStoreId({
      storeId: req.body.storeId || req.body.store,
      location,
    });
    const storeVenue = await isStoreManagedVenue({
      storeId: resolvedStoreId,
      location,
    });

    // 多分堂暫唔做場地衝突檢查（產品：唔預留場）
    if (storeVenue && courseMode !== 'multi_session') {
      if (venueHoldMode === 'single_court' && !venueHoldCourtIds.length) {
        return res.status(400).json({ message: '請至少選擇一個要檢查的場地' });
      }
      const { conflicts, error } = await findFixedVenueConflicts({
        startDate: start,
        endDate: end,
        title,
        store: resolvedStoreId,
        venueHoldMode,
        venueHoldCourtId,
        venueHoldCourtIds,
      });
      if (error) {
        return res.status(400).json({ message: error });
      }
      if (conflicts.length && !parseConfirmVenueConflict(req.body)) {
        return res.status(409).json({
          requiresConfirm: true,
          conflictCourts: conflicts,
          message: `以下場地在該時段已有預約：${conflicts.join('、')}。活動不會自動佔用場地；確認仍要建立？`,
        });
      }
    }

    const activity = new Activity({
      title,
      description,
      poster: posterPath,
      posterThumb: posterThumbPath,
      maxParticipants: resolvedMaxParticipants,
      price: resolvedPrice,
      courseMode,
      pricePerSession: courseMode === 'multi_session' ? pricePerSession : null,
      sessions: courseMode === 'multi_session' ? sessions : [],
      startDate: start,
      endDate: end,
      registrationDeadline: deadline,
      location,
      category: req.body.category,
      requirements,
      organizer: req.user.id,
      coaches: coachIds,
      store: resolvedStoreId,
      venueHoldMode: storeVenue ? venueHoldMode : 'full_venue',
      venueHoldCourtId:
        storeVenue && venueHoldMode === 'single_court' ? venueHoldCourtId : null,
      venueHoldCourtIds:
        storeVenue && venueHoldMode === 'single_court' ? venueHoldCourtIds : [],
    });

    await activity.save();

    console.log(`🎯 管理員創建新活動: ${activity.title} (${activity._id}) mode=${courseMode}`);

    res.status(201).json({
      message: '活動創建成功',
      activity
    });
  } catch (error) {
    console.error('創建活動錯誤:', error);
    res.status(500).json({ 
      message: '服務器錯誤，請稍後再試' 
    });
  }
});

// @route   POST /api/activities/:id/register
// @desc    用戶報名活動
// @access  Private
router.post('/:id/register', [
  auth,
  body('participantCount').isInt({ min: 1, max: 10 }).withMessage('參加人數必須在1-10之間'),
  body('contactInfo.email').isEmail().withMessage('請提供有效的電子郵件地址'),
  body('contactInfo.phone').matches(/^[0-9+\-\s()]+$/).withMessage('請提供有效的電話號碼'),
  body('notes').optional().isLength({ max: 200 }).withMessage('備註不能超過200個字符'),
  body('redeemCodeId').optional().isMongoId().withMessage('請提供有效的兌換碼ID')
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ 
        message: errors.array()[0].msg 
      });
    }

    const { participantCount, contactInfo, notes, redeemCodeId, selectedSessionIds } = req.body;
    const activityId = req.params.id;
    const userId = req.user.id;

    // 檢查活動是否存在
    const activity = await Activity.findById(activityId);
    if (!activity) {
      return res.status(404).json({ message: '活動不存在' });
    }

    const multi = isMultiSession(activity);
    const now = new Date();

    if (!activity.isActive || activity.status === 'cancelled') {
      return res.status(400).json({ message: '活動不可報名' });
    }
    // 檢查用戶是否已報名（多分堂允許再次提交以加堂／改選）
    const existingRegistration = await ActivityRegistration.findOne({
      activity: activityId,
      user: userId
    });

    const isMultiUpdate =
      multi &&
      existingRegistration &&
      existingRegistration.status === 'registered';

    // 首次報名仍受截止限制；已報名的多分堂可在課堂開始前補選
    if (now > activity.registrationDeadline && !isMultiUpdate) {
      return res.status(400).json({ message: '活動報名已截止' });
    }

    if (existingRegistration && !isMultiUpdate) {
      if (existingRegistration.status === 'registered') {
        return res.status(400).json({ message: '您已經報名此活動' });
      }
      // 已取消等：多分堂以外仍擋；多分堂取消後當新報名處理（下面走新建／重啟）
      if (!multi) {
        return res.status(400).json({ message: '您已經報名此活動' });
      }
    }

    let selectedIds = [];
    let sessionCharges = [];
    let baseCost = 0;
    let refundAmount = 0;
    const touchedSessionIds = [];
    let sessionChange = { toAdd: [], toRemove: [], prevIds: [] };

    if (multi) {
      selectedIds = Array.isArray(selectedSessionIds)
        ? selectedSessionIds.map(String)
        : [];
      if (!selectedIds.length) {
        return res.status(400).json({ message: '請至少選擇一堂課' });
      }
      const uniqueIds = [...new Set(selectedIds)];
      if (uniqueIds.length !== selectedIds.length) {
        return res.status(400).json({ message: '選擇的課堂有重複' });
      }

      const unit = sessionUnitPrice(activity);
      const effectiveCount = isMultiUpdate
        ? Number(existingRegistration.participantCount) || participantCount
        : participantCount;
      const prevIds = isMultiUpdate
        ? (existingRegistration.selectedSessionIds || []).map(String)
        : [];
      const prevSet = new Set(prevIds);
      const nextSet = new Set(uniqueIds);
      const toAdd = uniqueIds.filter((id) => !prevSet.has(id));
      const toRemove = prevIds.filter((id) => !nextSet.has(id));
      sessionChange = { toAdd, toRemove, prevIds };

      if (isMultiUpdate) {
        for (const sid of toRemove) {
          const session = (activity.sessions || []).id(sid);
          if (session && new Date(session.startAt) <= now) {
            return res.status(400).json({ message: '已開始的課堂不能取消' });
          }
        }
      }

      if (isMultiUpdate && toAdd.length === 0 && toRemove.length === 0) {
        // 僅更新聯絡／備註
        existingRegistration.contactInfo = contactInfo;
        if (notes != null) existingRegistration.notes = notes;
        await existingRegistration.save();
        return res.json({
          message: '報名資料已更新',
          registration: {
            id: existingRegistration._id,
            activity: activity.title,
            participantCount: existingRegistration.participantCount,
            totalCost: existingRegistration.totalCost,
            contactInfo: existingRegistration.contactInfo,
            notes: existingRegistration.notes,
            selectedSessionIds: existingRegistration.selectedSessionIds,
            createdAt: existingRegistration.createdAt,
            charged: 0,
            refunded: 0,
          },
        });
      }

      for (const sid of uniqueIds) {
        const session = (activity.sessions || []).id(sid);
        if (!session) {
          return res.status(400).json({ message: '所選課堂無效' });
        }
        if (session.status === 'cancelled') {
          return res.status(400).json({ message: '所選課堂已取消，請重新選擇' });
        }
        if (!prevSet.has(sid) && new Date(session.startAt) <= now) {
          return res.status(400).json({ message: '已開始的課堂不能再加選' });
        }
        const held = prevSet.has(sid) ? effectiveCount : 0;
        const remaining =
          Number(session.maxParticipants) -
          Number(session.currentParticipants || 0) +
          held;
        if (effectiveCount > remaining) {
          return res.status(400).json({
            message: `課堂名額不足（剩餘 ${Math.max(0, remaining)} 人）`,
          });
        }
      }

      if (isMultiUpdate) {
        // 保留仍選堂的收費；新增堂計費；移除堂標退款並退積分
        const nextCharges = [];
        for (const c of existingRegistration.sessionCharges || []) {
          const sid = String(c.sessionId);
          if (nextSet.has(sid)) {
            nextCharges.push(c);
            continue;
          }
          // 已不在選擇：標退款（若尚未退）
          if (!c.refunded) {
            refundAmount += Number(c.amount) || 0;
            nextCharges.push({
              sessionId: c.sessionId,
              amount: c.amount,
              refunded: true,
              refundedAt: new Date(),
            });
          } else {
            nextCharges.push(c);
          }
          touchedSessionIds.push(sid);
        }
        for (const sid of toAdd) {
          const session = (activity.sessions || []).id(sid);
          const amount = unit * effectiveCount;
          nextCharges.push({
            sessionId: session._id,
            amount,
            refunded: false,
          });
          baseCost += amount;
          touchedSessionIds.push(sid);
        }
        sessionCharges = nextCharges;
        selectedIds = uniqueIds;
      } else {
        for (const sid of uniqueIds) {
          const session = (activity.sessions || []).id(sid);
          const amount = unit * effectiveCount;
          sessionCharges.push({ sessionId: session._id, amount, refunded: false });
          baseCost += amount;
          touchedSessionIds.push(sid);
        }
        selectedIds = uniqueIds;
      }
    } else {
      if (!activity.canRegister) {
        if (activity.isExpired) {
          return res.status(400).json({ message: '活動報名已截止' });
        }
        if (activity.isFull) {
          return res.status(400).json({ message: '活動人數已滿' });
        }
        return res.status(400).json({ message: '活動不可報名' });
      }

      const currentRegistrations = await ActivityRegistration.find({
        activity: activityId,
        status: 'registered'
      });

      const totalRegistered = currentRegistrations.reduce(
        (sum, reg) => sum + reg.participantCount,
        0
      );
      const availableSpots = activity.maxParticipants - totalRegistered;

      if (participantCount > availableSpots) {
        return res.status(400).json({
          message: `人數已到上限，剩餘名額：${availableSpots}人`,
        });
      }

      baseCost = activity.price * participantCount;
    }

    let totalCost = baseCost;
    let discountAmount = 0;
    let redeemCode = null;

    // 處理兌換碼（僅套用於本次新扣費）
    if (redeemCodeId && baseCost > 0) {
      redeemCode = await RedeemCode.findById(redeemCodeId);
      
      if (!redeemCode || !redeemCode.isValid()) {
        return res.status(400).json({ message: '兌換碼無效或已過期' });
      }

      if (!redeemCode.applicableTypes.includes('all') && 
          !redeemCode.applicableTypes.includes('activity')) {
        return res.status(400).json({ message: '此兌換碼不適用於活動報名' });
      }

      if (baseCost < redeemCode.minAmount) {
        return res.status(400).json({ 
          message: `此兌換碼需要最低消費 HK$${redeemCode.minAmount}` 
        });
      }

      const userUsageCount = await RedeemUsage.countDocuments({
        redeemCode: redeemCodeId,
        user: userId
      });
      
      if (userUsageCount >= redeemCode.userUsageLimit) {
        return res.status(400).json({ message: '您已超過此兌換碼的使用次數限制' });
      }

      discountAmount = redeemCode.calculateDiscount(baseCost);
      totalCost = baseCost - discountAmount;
    }

    const userBalance = await UserBalance.findOne({ user: userId });
    if (totalCost > 0) {
      if (!userBalance || userBalance.balance < totalCost) {
        return res.status(400).json({ 
          message: '積分餘額不足，請先充值' 
        });
      }

      await userBalance.deductBalance(
        totalCost,
        `${isMultiUpdate ? '活動加堂' : '活動報名'} - ${activity.title}${discountAmount > 0 ? ` (已使用兌換碼，折扣 ${discountAmount} 積分)` : ''}`,
        null
      );
    }

    if (refundAmount > 0) {
      const balanceDoc =
        userBalance || (await UserBalance.findOne({ user: userId }));
      if (balanceDoc && typeof balanceDoc.refund === 'function') {
        await balanceDoc.refund(
          refundAmount,
          `活動改選退款 - ${activity.title}`
        );
      } else if (balanceDoc) {
        await balanceDoc.addBalance(
          refundAmount,
          `活動改選退款 - ${activity.title}`
        );
      }
    }

    if (redeemCode && discountAmount > 0) {
      await consumeRedeemCodeOnce({
        redeemCodeId,
        userId,
        orderType: 'activity',
        orderId: activityId,
        originalAmount: baseCost,
        discountAmount,
        finalAmount: totalCost,
        ipAddress: req.ip,
        userAgent: req.get('User-Agent'),
      });
    }

    let registration;
    if (isMultiUpdate) {
      const selectedSet = new Set(selectedIds.map(String));
      const paidKept = (sessionCharges || [])
        .filter((c) => !c.refunded && selectedSet.has(String(c.sessionId)))
        .reduce((sum, c) => sum + (Number(c.amount) || 0), 0);
      existingRegistration.selectedSessionIds = selectedIds;
      existingRegistration.sessionCharges = sessionCharges;
      existingRegistration.totalCost = paidKept;
      existingRegistration.contactInfo = contactInfo;
      if (notes != null) existingRegistration.notes = notes;
      existingRegistration.status = 'registered';
      existingRegistration.paymentStatus = 'paid';
      registration = await existingRegistration.save();
    } else if (multi && existingRegistration && existingRegistration.status !== 'registered') {
      // 取消後重新報名：重用同一筆記錄
      existingRegistration.participantCount = participantCount;
      existingRegistration.totalCost = totalCost;
      existingRegistration.contactInfo = contactInfo;
      existingRegistration.notes = notes || '';
      existingRegistration.selectedSessionIds = selectedIds;
      existingRegistration.sessionCharges = sessionCharges;
      existingRegistration.status = 'registered';
      existingRegistration.paymentStatus = 'paid';
      existingRegistration.cancelledAt = null;
      existingRegistration.cancellationReason = null;
      registration = await existingRegistration.save();
    } else {
      registration = new ActivityRegistration({
        activity: activityId,
        user: userId,
        participantCount,
        totalCost,
        contactInfo,
        notes,
        selectedSessionIds: multi ? selectedIds : [],
        sessionCharges: multi ? sessionCharges : [],
      });
      await registration.save();
    }

    if (multi) {
      await recountSessionParticipants(activityId);
      await maybeConfirmSessionsAfterRegistration(
        activityId,
        touchedSessionIds.length ? touchedSessionIds : selectedIds
      );
    } else {
      const currentRegistrations = await ActivityRegistration.find({
        activity: activityId,
        status: 'registered',
      });
      const totalRegistered = currentRegistrations.reduce(
        (sum, reg) => sum + reg.participantCount,
        0
      );
      activity.currentParticipants = totalRegistered;
      await activity.save();
    }

    try {
      const activityData = activity.toObject ? activity.toObject() : activity;
      const registrationData = {
        _id: registration._id,
        participantCount: registration.participantCount,
        totalCost: registration.totalCost,
        contactInfo,
        notes,
        selectedSessionIds: registration.selectedSessionIds,
        createdAt: registration.createdAt
      };

      await emailService.sendActivityRegistrationEmail(
        {
          name: req.user.name,
          email: req.user.email,
          phone: req.user.phone
        },
        activityData,
        registrationData
      );
    } catch (emailError) {
      console.error('發送活動報名確認電郵失敗:', emailError);
    }

    if (
      isMultiUpdate &&
      (sessionChange.toAdd.length > 0 || sessionChange.toRemove.length > 0)
    ) {
      try {
        const labelOf = (sid) => {
          const session = (activity.sessions || []).id(sid);
          return session ? formatSessionLabel(session) : sid;
        };
        await notifyAdminsOfSessionChange({
          activity,
          user: req.user,
          participantCount: registration.participantCount,
          addedLabels: sessionChange.toAdd.map(labelOf),
          removedLabels: sessionChange.toRemove.map(labelOf),
          selectedLabels: (registration.selectedSessionIds || []).map((sid) => labelOf(String(sid))),
        });
      } catch (notifyErr) {
        console.error('加堂 WhatsApp 通知店鋪失敗:', notifyErr);
      }
    }

    console.log(
      `🎯 用戶${isMultiUpdate ? '更新' : '報名'}活動: ${req.user.name} ${activity.title}，人數: ${registration.participantCount}，新扣: ${totalCost}，退款: ${refundAmount}`
    );

    res.status(isMultiUpdate ? 200 : 201).json({
      message: isMultiUpdate
        ? `課堂已更新${totalCost > 0 ? `（加收 ${totalCost} 積分）` : ''}${refundAmount > 0 ? `（退回 ${refundAmount} 積分）` : ''}`
        : '報名成功',
      registration: {
        id: registration._id,
        activity: activity.title,
        participantCount: registration.participantCount,
        totalCost: registration.totalCost,
        contactInfo,
        notes,
        selectedSessionIds: registration.selectedSessionIds,
        createdAt: registration.createdAt,
        charged: totalCost,
        refunded: refundAmount,
      }
    });
  } catch (error) {
    console.error('報名活動錯誤:', error);
    res.status(500).json({ 
      message: '服務器錯誤，請稍後再試' 
    });
  }
});

// @route   POST /api/activities/:id/sessions/:sessionId/cancel
// @desc    管理員取消多分堂其中一堂（WhatsApp 通知 + 退該堂積分）
// @access  Private (Admin)
router.post('/:id/sessions/:sessionId/cancel', [auth, adminAuth], async (req, res) => {
  try {
    const result = await cancelActivitySession({
      activityId: req.params.id,
      sessionId: req.params.sessionId,
      adminUserId: req.user.id || req.user._id,
      reason: req.body?.reason || '',
    });
    res.json({
      message: `已取消課堂，退款 ${result.refundTotal} 積分予 ${result.refunds.length} 筆報名`,
      ...result,
    });
  } catch (error) {
    console.error('取消活動課堂錯誤:', error);
    res.status(error.status || 500).json({
      message: error.message || '取消課堂失敗',
    });
  }
});

// @route   POST /api/activities/:id/admin/registrations
// @desc    管理員為活動新增參加者
// @access  Private (Admin)
router.post('/:id/admin/registrations', [
  auth,
  adminAuth,
  body('userId').trim().notEmpty().withMessage('請選擇用戶'),
  body('participantCount').isInt({ min: 1, max: 10 }).withMessage('參加人數必須在1-10之間'),
  body('contactInfo.email').optional().isEmail().withMessage('請提供有效的電子郵件地址'),
  body('contactInfo.phone').optional().matches(/^[0-9+\-\s()]+$/).withMessage('請提供有效的電話號碼'),
  body('deductPoints').optional().isBoolean(),
  body('selectedSessionIds').optional().isArray().withMessage('課堂選擇格式無效'),
  body('notes').optional().isLength({ max: 200 }).withMessage('備註不能超過200個字符')
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        message: errors.array()[0].msg
      });
    }

    const activityId = req.params.id;
    const {
      userId,
      participantCount,
      contactInfo = {},
      notes,
      deductPoints = false,
      selectedSessionIds
    } = req.body;

    const activity = await Activity.findById(activityId);
    if (!activity) {
      return res.status(404).json({ message: '活動不存在' });
    }

    const user = await User.findById(userId);
    if (!user) {
      return res.status(404).json({ message: '用戶不存在' });
    }

    const finalEmail = contactInfo.email || user.email;
    const finalPhone = contactInfo.phone || user.phone;

    if (!finalEmail) {
      return res.status(400).json({ message: '請提供聯絡郵箱' });
    }

    if (!finalPhone) {
      return res.status(400).json({ message: '請提供聯絡電話' });
    }

    const multi = isMultiSession(activity);

    const existingRegistration = await ActivityRegistration.findOne({
      activity: activityId,
      user: userId
    });

    // 多分堂：學員已報名時，新選嘅堂併入原報名（人數沿用原報名）
    const isMultiAppend =
      multi && existingRegistration && existingRegistration.status === 'registered';

    if (!multi && existingRegistration && existingRegistration.status === 'registered') {
      return res.status(400).json({ message: '該用戶已是此活動的參加者' });
    }

    const effectiveCount = isMultiAppend
      ? Number(existingRegistration.participantCount) || participantCount
      : participantCount;

    let chargeNow = 0;
    let addedSessionIds = [];
    let newCharges = [];

    if (multi) {
      const uniqueIds = [
        ...new Set((Array.isArray(selectedSessionIds) ? selectedSessionIds : []).map(String))
      ];
      if (!uniqueIds.length) {
        return res.status(400).json({ message: '請至少選擇一堂課' });
      }

      const prevSet = new Set(
        isMultiAppend ? (existingRegistration.selectedSessionIds || []).map(String) : []
      );
      addedSessionIds = uniqueIds.filter((id) => !prevSet.has(id));
      if (!addedSessionIds.length) {
        return res.status(400).json({ message: '該學員已報所選課堂' });
      }

      const activeRegs = await ActivityRegistration.find({
        activity: activityId,
        status: 'registered'
      }).select('participantCount selectedSessionIds status');
      const summaryById = new Map(
        buildSessionSummaries(activity, activeRegs).map((s) => [s._id, s])
      );

      for (const sid of addedSessionIds) {
        const session = summaryById.get(sid);
        if (!session) {
          return res.status(400).json({ message: '所選課堂無效' });
        }
        if (session.status === 'cancelled') {
          return res.status(400).json({ message: `${formatSessionLabel(session)} 已取消，請重新選擇` });
        }
        const remaining = Number(session.maxParticipants) - Number(session.currentParticipants);
        if (effectiveCount > remaining) {
          return res.status(400).json({
            message: `${formatSessionLabel(session)} 名額不足（剩餘 ${Math.max(0, remaining)} 人）`
          });
        }
      }

      // 唔扣積分嘅堂記 0，取消課堂時先唔會退積分俾學員
      const perSession = deductPoints ? sessionUnitPrice(activity) * effectiveCount : 0;
      newCharges = addedSessionIds.map((sid) => ({
        sessionId: sid,
        amount: perSession,
        refunded: false
      }));
      chargeNow = perSession * addedSessionIds.length;
    } else {
      const currentRegistrations = await ActivityRegistration.find({
        activity: activityId,
        status: 'registered'
      });

      const totalRegistered = currentRegistrations.reduce((sum, reg) => sum + reg.participantCount, 0);
      const availableSpots = activity.maxParticipants - totalRegistered;

      if (participantCount > availableSpots) {
        return res.status(400).json({
          message: `人數已到上限，剩餘名額：${availableSpots}人`
        });
      }

      chargeNow = deductPoints ? activity.price * participantCount : 0;
    }

    if (chargeNow > 0) {
      const userBalance = await UserBalance.findOne({ user: userId });
      if (!userBalance || userBalance.balance < chargeNow) {
        return res.status(400).json({ message: '用戶積分不足，無法扣除積分' });
      }
      await userBalance.deductBalance(
        chargeNow,
        `${isMultiAppend ? '活動加堂' : '活動報名'} - ${activity.title}（管理員手動添加）`,
        null
      );
    }

    const singleTotalCost = activity.price * participantCount;

    let registration;
    if (isMultiAppend) {
      existingRegistration.selectedSessionIds = [
        ...(existingRegistration.selectedSessionIds || []),
        ...addedSessionIds
      ];
      existingRegistration.sessionCharges = [
        ...(existingRegistration.sessionCharges || []),
        ...newCharges
      ];
      existingRegistration.totalCost = existingRegistration.sessionCharges
        .filter((c) => !c.refunded)
        .reduce((sum, c) => sum + (Number(c.amount) || 0), 0);
      if (deductPoints) existingRegistration.paymentStatus = 'paid';
      if (notes) existingRegistration.notes = notes;
      registration = await existingRegistration.save();
    } else if (existingRegistration && existingRegistration.status !== 'registered') {
      existingRegistration.participantCount = participantCount;
      existingRegistration.totalCost = multi ? chargeNow : singleTotalCost;
      existingRegistration.selectedSessionIds = multi ? addedSessionIds : [];
      existingRegistration.sessionCharges = multi ? newCharges : [];
      existingRegistration.contactInfo = {
        email: finalEmail,
        phone: finalPhone
      };
      existingRegistration.notes = notes || '管理員手動重新添加';
      existingRegistration.status = 'registered';
      existingRegistration.paymentStatus = deductPoints ? 'paid' : 'pending';
      existingRegistration.cancelledAt = null;
      existingRegistration.cancellationReason = null;
      registration = await existingRegistration.save();
    } else {
      registration = new ActivityRegistration({
        activity: activityId,
        user: userId,
        participantCount,
        totalCost: multi ? chargeNow : singleTotalCost,
        selectedSessionIds: multi ? addedSessionIds : [],
        sessionCharges: multi ? newCharges : [],
        contactInfo: {
          email: finalEmail,
          phone: finalPhone
        },
        notes: notes || '管理員手動添加',
        paymentStatus: deductPoints ? 'paid' : 'pending'
      });

      await registration.save();
    }

    const updatedTotal = await refreshActivityParticipantTotals(activity);
    if (multi) {
      await maybeConfirmSessionsAfterRegistration(activityId, addedSessionIds);
    }
    const availableAfter = Math.max(0, activity.maxParticipants - updatedTotal);

  // 發送報名確認電郵
  try {
    const activityData = activity.toObject ? activity.toObject() : activity;
    const registrationData = {
      _id: registration._id,
      participantCount: registration.participantCount,
      totalCost: registration.totalCost,
      contactInfo: {
        email: finalEmail,
        phone: finalPhone
      },
      notes: registration.notes,
      selectedSessionIds: registration.selectedSessionIds,
      createdAt: registration.createdAt
    };

    await emailService.sendActivityRegistrationEmail(
      {
        name: user.name,
        email: finalEmail,
        phone: finalPhone
      },
      activityData,
      registrationData
    );
  } catch (emailError) {
    console.error('管理員新增參加者後發送確認電郵失敗:', emailError);
  }

    await registration.populate('user', 'name email phone');

    res.status(isMultiAppend ? 200 : 201).json({
      message: isMultiAppend
        ? `已為學員加入 ${addedSessionIds.length} 堂${chargeNow > 0 ? `（扣除 ${chargeNow} 積分）` : ''}`
        : `已新增活動參加者${chargeNow > 0 ? `（扣除 ${chargeNow} 積分）` : ''}`,
      registration: {
        _id: registration._id,
        user: registration.user,
        participantCount: registration.participantCount,
        totalCost: registration.totalCost,
        status: registration.status,
        paymentStatus: registration.paymentStatus,
        contactInfo: registration.contactInfo,
        notes: registration.notes,
        selectedSessionIds: (registration.selectedSessionIds || []).map(String),
        sessionCharges: (registration.sessionCharges || []).map((c) => ({
          sessionId: String(c.sessionId),
          amount: c.amount,
          refunded: Boolean(c.refunded)
        })),
        createdAt: registration.createdAt,
        updatedAt: registration.updatedAt
      },
      stats: {
        totalRegistered: updatedTotal,
        availableSpots: availableAfter,
        maxParticipants: activity.maxParticipants
      }
    });
  } catch (error) {
    console.error('管理員新增活動參加者錯誤:', error);
    res.status(500).json({ message: '服務器錯誤，請稍後再試' });
  }
});

// @route   PATCH /api/activities/:activityId/admin/registrations/:registrationId/cancel
// @desc    管理員移除活動參加者
// @access  Private (Admin)
router.patch('/:activityId/admin/registrations/:registrationId/cancel', [
  auth,
  adminAuth,
  body('reason').optional().isLength({ max: 200 }).withMessage('原因不能超過200個字符'),
  body('refundPoints').optional().isBoolean()
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        message: errors.array()[0].msg
      });
    }

    const { activityId, registrationId } = req.params;
    const { reason, refundPoints = false } = req.body;

    const activity = await Activity.findById(activityId);
    if (!activity) {
      return res.status(404).json({ message: '活動不存在' });
    }

    const registration = await ActivityRegistration.findOne({
      _id: registrationId,
      activity: activityId
    }).populate('user', 'name email phone');

    if (!registration) {
      return res.status(404).json({ message: '報名記錄不存在' });
    }

    if (registration.status !== 'registered') {
      return res.status(400).json({ message: '該報名記錄已處理' });
    }

    const multi = isMultiSession(activity);
    // 多分堂：只退未退款嘅堂（已取消課堂嘅錢早已退回）
    const unrefundedCharges = multi
      ? (registration.sessionCharges || []).filter((c) => !c.refunded)
      : [];
    const refundableAmount = multi
      ? unrefundedCharges.reduce((sum, c) => sum + (Number(c.amount) || 0), 0)
      : registration.totalCost;

    let refundedAmount = 0;
    if (refundPoints && registration.paymentStatus === 'paid' && refundableAmount > 0) {
      const registrationUserId = registration.user?._id || registration.user;
      if (!registrationUserId) {
        return res.status(400).json({ message: '找不到用戶，無法退款' });
      }

      let userBalance = await UserBalance.findOne({ user: registrationUserId });
      if (!userBalance) {
        userBalance = new UserBalance({ user: registrationUserId });
      }
      await userBalance.refund(
        refundableAmount,
        `活動報名退款 - ${activity.title}`,
        null
      );
      if (multi) {
        const now = new Date();
        for (const charge of unrefundedCharges) {
          charge.refunded = true;
          charge.refundedAt = now;
        }
      }
      registration.paymentStatus = 'refunded';
      refundedAmount = refundableAmount;
    }

    registration.status = 'cancelled';
    registration.cancelledAt = new Date();
    registration.cancellationReason = reason || '管理員手動移除';
    await registration.save();

    const updatedTotal = await refreshActivityParticipantTotals(activity);
    const availableAfter = Math.max(0, activity.maxParticipants - updatedTotal);

    res.json({
      message: '已移除活動參加者',
      registration: {
        _id: registration._id,
        user: registration.user,
        participantCount: registration.participantCount,
        totalCost: registration.totalCost,
        status: registration.status,
        paymentStatus: registration.paymentStatus,
        contactInfo: registration.contactInfo,
        notes: registration.notes,
        cancelledAt: registration.cancelledAt,
        cancellationReason: registration.cancellationReason
      },
      stats: {
        totalRegistered: updatedTotal,
        availableSpots: availableAfter,
        maxParticipants: activity.maxParticipants,
        refundedAmount
      }
    });
  } catch (error) {
    console.error('管理員移除活動參加者錯誤:', error);
    res.status(500).json({ message: '服務器錯誤，請稍後再試' });
  }
});

// @route   DELETE /api/activities/:id/register
// @desc    取消活動報名
// @access  Private
router.delete('/:id/register', auth, async (req, res) => {
  try {
    const activityId = req.params.id;
    const userId = req.user.id;

    const registration = await ActivityRegistration.findOne({
      activity: activityId,
      user: userId,
      status: 'registered'
    }).populate('activity');

    if (!registration) {
      return res.status(404).json({ message: '未找到報名記錄' });
    }

    // 檢查是否可以取消 - 檢查活動開始時間
    const activity = await Activity.findById(activityId);
    if (!activity) {
      return res.status(404).json({ message: '活動不存在' });
    }
    
    const now = new Date();
    const activityStart = new Date(activity.startDate);
    if (now >= activityStart) {
      return res.status(400).json({ message: '活動已開始，無法取消' });
    }

    // 退還積分
    const userBalance = await UserBalance.findOne({ user: userId });
    if (userBalance) {
      userBalance.balance += registration.totalCost;
      userBalance.totalSpent -= registration.totalCost;
      await userBalance.save();
    }

    // 取消報名
    await registration.cancel('用戶主動取消');

    // 更新活動當前報名人數
    activity.currentParticipants = Math.max(0, activity.currentParticipants - registration.participantCount);
    await activity.save();

    console.log(`🎯 用戶取消活動報名: ${req.user.name} 取消 ${activity.title}，退還: ${registration.totalCost}積分`);

    res.json({
      message: '取消報名成功，積分已退還',
      refundedAmount: registration.totalCost
    });
  } catch (error) {
    console.error('取消報名錯誤:', error);
    res.status(500).json({ 
      message: '服務器錯誤，請稍後再試' 
    });
  }
});

// @route   PATCH /api/activities/:id/pin
// @desc    置頂／取消置頂活動（活動中心）
// @access  Private (Admin)
router.patch('/:id/pin', [
  auth,
  adminAuth,
  body('pinned').isBoolean().withMessage('pinned 須為布林值'),
  body('pinnedUntil')
    .optional({ nullable: true })
    .custom((value) => {
      if (value === null || value === undefined || value === '') return true;
      return !Number.isNaN(Date.parse(value));
    })
    .withMessage('pinnedUntil 須為有效日期'),
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ message: errors.array()[0].msg });
    }

    const { pinned, pinnedUntil } = req.body;
    const pinUpdate = pinned
      ? {
          isPinned: true,
          pinnedAt: new Date(),
          pinnedUntil: pinnedUntil ? new Date(pinnedUntil) : null,
        }
      : {
          isPinned: false,
          pinnedAt: null,
          pinnedUntil: null,
        };

    const activity = await Activity.findByIdAndUpdate(
      req.params.id,
      { $set: pinUpdate },
      { new: true, runValidators: true }
    )
      .populate('organizer', 'name email')
      .populate('coaches', 'name email');

    if (!activity) {
      return res.status(404).json({ message: '活動不存在' });
    }

    res.json({
      message: pinned ? '已置頂' : '已取消置頂',
      activity: withActivityPinFields(activity),
    });
  } catch (error) {
    console.error('更新活動置頂錯誤:', error);
    res.status(500).json({ message: '服務器錯誤' });
  }
});

// @route   PUT /api/activities/:id
// @desc    更新活動（僅管理員）
// @access  Private (Admin)
router.put('/:id', [
  auth,
  adminAuth,
  activityUpload.single('poster'),
  processActivityImage,
  body('title').optional().trim().isLength({ min: 1, max: 100 }).withMessage('活動標題必須在1-100個字符之間'),
  body('description').optional().trim().isLength({ min: 1, max: 1000 }).withMessage('活動描述必須在1-1000個字符之間'),
  body('maxParticipants').optional().isInt({ min: 1, max: 100 }).withMessage('人數限制必須在1-100之間'),
  body('price').optional().isFloat({ min: 0 }).withMessage('費用不能為負數')
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ 
        message: errors.array()[0].msg 
      });
    }

    const activity = await Activity.findById(req.params.id);
    if (!activity) {
      return res.status(404).json({ message: '活動不存在' });
    }

    const updates = req.body;
    
    // 如果有新上傳的圖片，使用新圖片與縮略圖路徑
    if (req.activityImages) {
      updates.poster = `/uploads/activities/${req.activityImages.fullFilename}`;
      updates.posterThumb = `/uploads/activities/${req.activityImages.thumbFilename}`;
    } else if (req.file) {
      updates.poster = `/uploads/activities/${req.file.filename}`;
    }
    
    // 處理教練 ID 陣列 - 支援 FormData 陣列格式
    if (updates.coaches) {
      if (Array.isArray(updates.coaches)) {
        updates.coaches = updates.coaches.map(coach => {
          if (typeof coach === 'string') {
            return coach;
          } else if (typeof coach === 'object' && coach._id) {
            return coach._id;
          }
          return null;
        }).filter(id => id !== null);
      } else if (typeof updates.coaches === 'string') {
        updates.coaches = [updates.coaches];
      }
    }
    
    // 處理 FormData 中的 coaches[0], coaches[1] 等格式
    const coachKeys = Object.keys(req.body).filter(key => key.startsWith('coaches['));
    if (coachKeys.length > 0) {
      updates.coaches = coachKeys.map(key => req.body[key]).filter(id => id);
    }
    
    // 處理日期時間字段 - 使用 parseLocalDateTime 正確處理時區
    const dateTimeFields = ['startDate', 'endDate', 'registrationDeadline'];
    dateTimeFields.forEach(field => {
      if (updates[field] !== undefined) {
        let raw = updates[field];
        if (typeof raw === 'string' && (field === 'startDate' || field === 'endDate')) {
          raw = snapActivityStartEndToHourLocalString(raw);
        }
        updates[field] = parseLocalDateTime(raw);
      }
    });

    const bodyHasVenueHoldCourts =
      updates.venueHoldCourtId !== undefined ||
      updates.venueHoldCourtIds !== undefined ||
      Object.keys(req.body).some((key) => /^venueHoldCourtIds\[\d+\]$/.test(key));

    if (bodyHasVenueHoldCourts) {
      const courtIdStrings = resolveVenueHoldCourtIdList(req.body);
      updates.venueHoldCourtIds = toObjectIds(courtIdStrings);
      updates.venueHoldCourtId = updates.venueHoldCourtIds[0] || null;
    } else if (updates.venueHoldCourtId !== undefined) {
      const raw = updates.venueHoldCourtId;
      updates.venueHoldCourtId =
        raw && String(raw).trim() !== ''
          ? new mongoose.Types.ObjectId(String(raw))
          : null;
      updates.venueHoldCourtIds = updates.venueHoldCourtId
        ? [updates.venueHoldCourtId]
        : [];
    }
    if (updates.venueHoldMode !== undefined) {
      if (!['full_venue', 'single_court'].includes(updates.venueHoldMode)) {
        delete updates.venueHoldMode;
      }
    }
    if (updates.category !== undefined && !['regular', 'trial'].includes(updates.category)) {
      return res.status(400).json({ message: '請選擇活動分類（恆常班或體驗班）' });
    }

    const previousTitle = activity.title;
    const previousLocation = activity.location;
    const previousStore = activity.store;
    const isMultiActivity = isMultiSession(activity);

    // 多分堂：不可喺編輯時改 courseMode；可更新每堂價同課堂時段
    if (updates.courseMode !== undefined) {
      delete updates.courseMode;
    }
    if (isMultiActivity) {
      if (updates.pricePerSession !== undefined) {
        const p = Number(updates.pricePerSession);
        if (!Number.isFinite(p) || p < 0) {
          return res.status(400).json({ message: '請填寫每堂費用' });
        }
        updates.pricePerSession = p;
        updates.price = p;
      }
      if (req.body.sessions !== undefined) {
        let rawList = req.body.sessions;
        if (typeof rawList === 'string') {
          try {
            rawList = JSON.parse(rawList);
          } catch {
            return res.status(400).json({ message: '課堂資料格式錯誤' });
          }
        }
        if (!Array.isArray(rawList) || rawList.length < 2) {
          return res.status(400).json({ message: '多分堂課程請至少保留 2 個課堂時段' });
        }
        const existingById = new Map(
          (activity.sessions || []).map((s) => [String(s._id), s])
        );
        const nextSessions = [];
        for (let i = 0; i < rawList.length; i += 1) {
          const item = rawList[i] || {};
          const start = parseLocalDateTime(
            snapActivityStartEndToHourLocalString(String(item.startAt || ''))
          );
          const end = parseLocalDateTime(
            snapActivityStartEndToHourLocalString(String(item.endAt || ''))
          );
          if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || start >= end) {
            return res.status(400).json({ message: `第 ${i + 1} 堂時間無效` });
          }
          const maxP = Number(item.maxParticipants) || 10;
          const minC = Number(item.minToConfirm) || 1;
          if (minC < 1 || minC > maxP) {
            return res.status(400).json({
              message: `第 ${i + 1} 堂成團人數須介乎 1～名額上限`,
            });
          }
          const sid = item._id ? String(item._id) : '';
          const prev = sid ? existingById.get(sid) : null;
          if (prev) {
            if (prev.status !== 'cancelled') {
              prev.startAt = start;
              prev.endAt = end;
              prev.maxParticipants = maxP;
              prev.minToConfirm = minC;
            }
            nextSessions.push(prev);
            existingById.delete(sid);
          } else {
            nextSessions.push({
              startAt: start,
              endAt: end,
              maxParticipants: maxP,
              minToConfirm: minC,
              currentParticipants: 0,
              status: 'open',
            });
          }
        }
        // 未出現喺表單但已取消嘅課堂保留；其餘未列出嘅 open／confirmed 若有人報名亦保留
        for (const leftover of existingById.values()) {
          if (
            leftover.status === 'cancelled' ||
            Number(leftover.currentParticipants || 0) > 0
          ) {
            nextSessions.push(leftover);
          }
        }
        nextSessions.sort(
          (a, b) => new Date(a.startAt).getTime() - new Date(b.startAt).getTime()
        );
        activity.sessions = nextSessions;
        updates.startDate = new Date(
          Math.min(...nextSessions.map((s) => new Date(s.startAt).getTime()))
        );
        updates.endDate = new Date(
          Math.max(...nextSessions.map((s) => new Date(s.endAt).getTime()))
        );
        updates.maxParticipants = Math.max(
          ...nextSessions.map((s) => Number(s.maxParticipants) || 1),
          1
        );
        delete updates.sessions;
      }
    }

    const effectiveLocation =
      updates.location !== undefined ? updates.location : activity.location;
    const effectiveStart =
      updates.startDate !== undefined ? updates.startDate : activity.startDate;
    const effectiveEnd =
      updates.endDate !== undefined ? updates.endDate : activity.endDate;
    const effectiveTitle =
      updates.title !== undefined ? updates.title : activity.title;
    const effectiveVenueHoldMode =
      updates.venueHoldMode !== undefined
        ? updates.venueHoldMode
        : activity.venueHoldMode || 'full_venue';
    const effectiveVenueHoldCourtIds = bodyHasVenueHoldCourts
      ? updates.venueHoldCourtIds
      : resolveVenueHoldCourtIdList(activity).map(
          (id) => new mongoose.Types.ObjectId(id)
        );
    const effectiveVenueHoldCourtId =
      effectiveVenueHoldCourtIds[0] || null;

    const bodyStoreRaw = req.body.storeId || req.body.store;
    const resolvedStoreForCheck =
      bodyStoreRaw !== undefined || updates.location !== undefined
        ? await resolveActivityStoreId({
            storeId: bodyStoreRaw !== undefined ? bodyStoreRaw : activity.store,
            location: effectiveLocation,
          })
        : activity.store;

    const wasStoreVenue = await isStoreManagedVenue({
      storeId: previousStore,
      location: previousLocation,
    });
    const nextIsStoreVenue = await isStoreManagedVenue({
      storeId: resolvedStoreForCheck,
      location: effectiveLocation,
    });

    const tMs = (d) => new Date(d).getTime();
    const timeChanged =
      tMs(effectiveStart) !== tMs(activity.startDate) ||
      tMs(effectiveEnd) !== tMs(activity.endDate);
    const venueScopeChanged =
      updates.venueHoldMode !== undefined || bodyHasVenueHoldCourts;

    if (
      !isMultiActivity &&
      nextIsStoreVenue &&
      effectiveVenueHoldMode === 'single_court' &&
      !effectiveVenueHoldCourtIds.length
    ) {
      return res.status(400).json({ message: '請至少選擇一個要檢查的場地' });
    }

    // 店鋪管理地址：只檢查衝突，不 hold／不取消既有佔場（多分堂唔佔場，跳過）
    const needConflictCheck =
      !isMultiActivity &&
      nextIsStoreVenue &&
      (!wasStoreVenue || timeChanged || venueScopeChanged || updates.location !== undefined);
    if (needConflictCheck) {
      const excludeIds =
        wasStoreVenue && (timeChanged || venueScopeChanged)
          ? await getActivityVenueBookingIdList(activity._id, previousTitle)
          : [];
      const { conflicts, error } = await findFixedVenueConflicts(
        {
          startDate: effectiveStart,
          endDate: effectiveEnd,
          title: effectiveTitle,
          store: resolvedStoreForCheck,
          venueHoldMode: effectiveVenueHoldMode,
          venueHoldCourtId: effectiveVenueHoldCourtId,
          venueHoldCourtIds: effectiveVenueHoldCourtIds,
        },
        { excludeBookingIds: excludeIds }
      );
      if (error) {
        return res.status(400).json({ message: error });
      }
      if (conflicts.length && !parseConfirmVenueConflict(req.body)) {
        return res.status(409).json({
          requiresConfirm: true,
          conflictCourts: conflicts,
          message: `以下場地在該時段已有預約：${conflicts.join('、')}。活動不會自動佔用場地；確認仍要更新？`,
        });
      }
    }

    Object.keys(updates).forEach(key => {
      if (updates[key] !== undefined) {
        activity[key] = updates[key];
      }
    });

    if (activity.venueHoldMode === 'full_venue') {
      activity.venueHoldCourtId = null;
      activity.venueHoldCourtIds = [];
    }
    if (!nextIsStoreVenue) {
      activity.venueHoldMode = 'full_venue';
      activity.venueHoldCourtId = null;
      activity.venueHoldCourtIds = [];
    }

    if (bodyStoreRaw !== undefined || updates.location !== undefined) {
      activity.store = resolvedStoreForCheck;
    }

    await activity.save();

    // 不建立／同步 activity_hold；亦不取消既有佔場
    console.log(`🎯 管理員更新活動: ${activity.title} (${activity._id})`);

    res.json({
      message: '活動更新成功',
      activity
    });
  } catch (error) {
    console.error('更新活動錯誤:', error);
    res.status(500).json({ 
      message: '服務器錯誤，請稍後再試' 
    });
  }
});

// @route   DELETE /api/activities/:id
// @desc    刪除活動（僅管理員）
// @access  Private (Admin)
router.delete('/:id', [auth, adminAuth], async (req, res) => {
  try {
    const activity = await Activity.findById(req.params.id);
    if (!activity) {
      return res.status(404).json({ message: '活動不存在' });
    }

    // 軟刪除
    activity.isActive = false;
    await activity.save();
    
    // 刪除活動相關的圖片文件
    if (activity.poster) {
      const imagePath = path.join(__dirname, '../../uploads/activities', path.basename(activity.poster));
      await deleteFile(imagePath);
    }

    console.log(`🎯 管理員刪除活動: ${activity.title} (${activity._id})`);

    res.json({ message: '活動刪除成功' });
  } catch (error) {
    console.error('刪除活動錯誤:', error);
    res.status(500).json({ 
      message: '服務器錯誤，請稍後再試' 
    });
  }
});

// @route   POST /api/activities/:activityId/admin/registrations/:registrationId/notify
// @desc    管理員向活動參加者發送提醒電郵
// @access  Private (Admin)
router.post('/:activityId/admin/registrations/:registrationId/notify', [
  auth,
  adminAuth
], async (req, res) => {
  try {
    const { activityId, registrationId } = req.params;

    const activity = await Activity.findById(activityId)
      .populate('coaches', 'name email')
      .lean();
    if (!activity) {
      return res.status(404).json({ message: '活動不存在' });
    }

    const registration = await ActivityRegistration.findOne({
      _id: registrationId,
      activity: activityId
    }).populate('user', 'name email phone');

    if (!registration) {
      return res.status(404).json({ message: '報名記錄不存在' });
    }

    if (registration.status !== 'registered') {
      return res.status(400).json({ message: '僅可向已報名的參加者發送提醒' });
    }

    const finalEmail = registration.contactInfo?.email || registration.user?.email;
    if (!finalEmail) {
      return res.status(400).json({ message: '找不到聯絡電郵，無法發送提醒' });
    }

    const finalPhone = registration.contactInfo?.phone || registration.user?.phone || '';

    try {
      await emailService.sendActivityReminderEmail(
        {
          name: registration.user?.name || '尊貴的用戶',
          email: finalEmail,
          phone: finalPhone
        },
        activity,
        {
          _id: registration._id,
          participantCount: registration.participantCount,
          totalCost: registration.totalCost,
          notes: registration.notes,
          createdAt: registration.createdAt,
          contactInfo: {
            email: finalEmail,
            phone: finalPhone
          }
        }
      );
    } catch (emailError) {
      console.error('發送活動提醒電郵失敗:', emailError);
      return res.status(500).json({ message: '提醒電郵發送失敗' });
    }

    res.json({ message: '提醒電郵已發送給參加者' });
  } catch (error) {
    console.error('管理員發送活動提醒電郵錯誤:', error);
    res.status(500).json({ message: '服務器錯誤，請稍後再試' });
  }
});

// @route   POST /api/activities/:id/admin/registrations/notify-all
// @desc    管理員向活動所有參加者批量發送提醒電郵
// @access  Private (Admin)
router.post('/:id/admin/registrations/notify-all', [
  auth,
  adminAuth
], async (req, res) => {
  try {
    const activityId = req.params.id;

    const activity = await Activity.findById(activityId)
      .populate('coaches', 'name email')
      .lean();
    if (!activity) {
      return res.status(404).json({ message: '活動不存在' });
    }

    const registrations = await ActivityRegistration.find({
      activity: activityId,
      status: 'registered'
    }).populate('user', 'name email phone');

    if (registrations.length === 0) {
      return res.status(400).json({ message: '目前沒有已報名的參加者' });
    }

    let successCount = 0;
    const failedRecipients = [];

    for (const registration of registrations) {
      const finalEmail = registration.contactInfo?.email || registration.user?.email;
      if (!finalEmail) {
        failedRecipients.push({
          registrationId: registration._id,
          reason: '缺少聯絡電郵'
        });
        continue;
      }

      const finalPhone = registration.contactInfo?.phone || registration.user?.phone || '';

      try {
        await emailService.sendActivityReminderEmail(
          {
            name: registration.user?.name || '尊貴的用戶',
            email: finalEmail,
            phone: finalPhone
          },
          activity,
          {
            _id: registration._id,
            participantCount: registration.participantCount,
            totalCost: registration.totalCost,
            notes: registration.notes,
            createdAt: registration.createdAt,
            contactInfo: {
              email: finalEmail,
              phone: finalPhone
            }
          }
        );
        successCount += 1;
      } catch (emailError) {
        console.error(`發送活動提醒電郵失敗 (${registration._id}):`, emailError);
        failedRecipients.push({
          registrationId: registration._id,
          reason: emailError.message || '未知錯誤'
        });
      }
    }

    res.json({
      message: `提醒電郵已發送完成。成功 ${successCount} 位，失敗 ${failedRecipients.length} 位。`,
      successCount,
      failed: failedRecipients
    });
  } catch (error) {
    console.error('管理員批量發送活動提醒電郵錯誤:', error);
    res.status(500).json({ message: '服務器錯誤，請稍後再試' });
  }
});

module.exports = router;
