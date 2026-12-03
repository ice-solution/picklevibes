const mongoose = require('mongoose');

const bookingSchema = new mongoose.Schema({
  user: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: [true, '用戶為必填項目']
  },
  store: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Store',
    index: true,
  },
  court: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Court',
    required: [true, '場地為必填項目']
  },
  /** 活動中心自動佔用場地時，指向活動 ID（便於更新／取消時同步） */
  relatedActivity: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Activity',
    default: null
  },
  isFullVenue: {
    type: Boolean,
    default: false,
    description: '是否為包場預約'
  },
  fullVenueBookings: [{
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Booking',
    description: '包場時關聯的其他場地預約'
  }],
  /** 多場地同一筆預約（包場／活動佔場）共用，取消任一场地時一併取消同組 */
  venueBundleId: {
    type: mongoose.Schema.Types.ObjectId,
    default: null,
    index: true
  },
  venueBundleKind: {
    type: String,
    enum: [null, 'full_venue', 'activity_hold'],
    default: null
  },
  date: {
    type: Date,
    required: [true, '預約日期為必填項目']
  },
  endDate: {
    type: Date,
    required: false // 如果跨天則需要，否則與 date 相同
  },
  startTime: {
    type: String,
    required: [true, '開始時間為必填項目'],
    match: [/^([0-1]?[0-9]|2[0-3]):[0-5][0-9]$/, '請輸入有效的時間格式 (HH:MM)']
  },
  endTime: {
    type: String,
    required: [true, '結束時間為必填項目'],
    // 允許 00:00-23:59，另外特別允許 24:00 作為結束時間（代表隔天 00:00）
    match: [/^((?:[0-1]?[0-9]|2[0-3]):[0-5][0-9]|24:00)$/, '請輸入有效的時間格式 (HH:MM)']
  },
  duration: {
    type: Number,
    required: [true, '預約時長為必填項目'],
    validate: {
      validator(v) {
        const n = Number(v);
        if (!Number.isFinite(n) || n <= 0) return false;
        // 管理員繞過／免扣款／包場：最長 24 小時
        const adminOrBundle =
          this.bypassRestrictions === true ||
          this.noUserBalanceDebited === true ||
          this.payment?.method === 'admin_waived' ||
          this.venueBundleKind === 'full_venue' ||
          this.isFullVenue === true;
        if (adminOrBundle) {
          return n <= 24 * 60;
        }
        // 一般用戶預約：1～2 小時
        return n >= 60 && n <= 120;
      },
      message(props) {
        const n = Number(props.value);
        if (!Number.isFinite(n) || n <= 0) return '預約時長必須大於 0 分鐘';
        if (n > 24 * 60) return '預約時長最多 24 小時';
        return '預約時長最多120分鐘（2小時）';
      },
    },
  },
  players: [{
    name: { type: String, required: true },
    email: { type: String, required: true },
    phone: { type: String, required: true }
  }],
  totalPlayers: {
    type: Number,
    required: [true, '總人數為必填項目'],
    min: [1, '至少需要1人'],
    max: [8, '最多8人']
  },
  pricing: {
    basePrice: { type: Number, required: true },
    memberDiscount: { type: Number, default: 0 },
    totalPrice: { type: Number, required: true },
    customPoints: { 
      type: Number, 
      required: false,
      description: '自訂積分扣除數量（管理員設定）'
    },
    isCustomPoints: { 
      type: Boolean, 
      default: false,
      description: '是否使用自訂積分扣除'
    },
    /** 單人場加租（不享 VIP）；寫入 schema 以免 save() 被 strict 丟掉 */
    soloCourtFee: { type: Number, default: 0 },
    /** 店鋪額外服務合計（不享 VIP） */
    extrasTotal: { type: Number, default: 0 },
    originalPrice: { type: Number },
    pointsDeducted: { type: Number },
    vipDiscount: { type: Number, default: 0 },
  },
  /** 訂場勾選的店鋪額外服務明細（快照） */
  extras: {
    type: [
      {
        serviceId: { type: mongoose.Schema.Types.ObjectId },
        name: { type: String, trim: true },
        unit: { type: String, enum: ['per_booking', 'per_hour'], default: 'per_booking' },
        unitPrice: { type: Number, default: 0 },
        quantity: { type: Number, default: 1 },
        amount: { type: Number, default: 0 },
      },
    ],
    default: [],
  },
  status: {
    type: String,
    enum: ['pending', 'confirmed', 'cancelled', 'completed', 'no_show'],
    default: 'pending'
  },
  /** 預約來源（報表／客服追蹤） */
  source: {
    type: String,
    enum: ['web', 'admin', 'whatsapp_bot', 'bot', 'api', 'other'],
    default: 'web',
    index: true,
  },
  googleEventId: {
    type: String,
    required: false,
    description: 'Google Calendar公開事件ID，用於同步到Google Calendar'
  },
  googlePrivateEventId: {
    type: String,
    required: false,
    description: 'Google Calendar私人事件ID，包含詳細信息'
  },
  googleSyncStatus: {
    type: String,
    enum: ['pending', 'synced', 'failed'],
    default: 'pending',
    description: 'Google Calendar同步狀態：pending=待同步，synced=已同步，failed=同步失敗'
  },
  googleSyncAt: {
    type: Date,
    required: false,
    description: 'Google Calendar最後同步時間'
  },
  payment: {
    status: {
      type: String,
      enum: ['pending', 'paid', 'failed', 'refunded'],
      default: 'pending'
    },
    method: {
      type: String,
      enum: ['stripe', 'cash', 'kpay', 'fps', 'bank_transfer', 'other', 'points', 'admin_waived'],
      default: 'stripe',
      description:
        'admin_waived = 管理員繞過限制建單，未從用戶扣積分',
    },
    externalNote: {
      type: String,
      maxlength: [200, '付款備註不能超過200個字符'],
      description: '現金／FPS 等外部收款備註（尤其 method=other）',
    },
    transactionId: String,
    paidAt: Date,
    refundedAt: Date,
    // 積分支付相關字段
    pointsDeducted: {
      type: Number,
      default: 0
    },
    originalPrice: {
      type: Number,
      default: 0
    },
    discount: {
      type: Number,
      default: 0
    }
  },
  specialRequests: {
    type: String,
    maxlength: [500, '特殊要求不能超過500個字符']
  },
  specialRequestsProcessed: {
    type: Boolean,
    default: false,
    description: '特殊要求是否已處理'
  },
  /** 預約日曆：標記需要安排教練但尚未派課 */
  needsCoach: {
    type: Boolean,
    default: false,
    index: true,
  },
  adminNotes: [{
    content: {
      type: String,
      required: true,
      maxlength: [1000, '留言內容不能超過1000個字符'],
      description: '留言內容'
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      description: '創建留言的管理員'
    },
    createdAt: {
      type: Date,
      default: Date.now,
      description: '留言創建時間'
    }
  }],
  includeSoloCourt: {
    type: Boolean,
    default: false
  },
  bypassRestrictions: {
    type: Boolean,
    default: false,
    description: '管理員是否繞過了所有系統限制'
  },
  /** 建立時未從「預約所屬用戶」扣除積分；取消時不得自動退回積分 */
  noUserBalanceDebited: {
    type: Boolean,
    default: false,
  },
  /** 待結算已 Void（例如活動包場已在他處扣數），不取消預約、不再出現於待結算 */
  settleVoided: {
    type: Boolean,
    default: false,
  },
  settleVoidRemark: {
    type: String,
    maxlength: [500, 'Void 備註不能超過500個字符'],
  },
  settleVoidedAt: {
    type: Date,
  },
  settleVoidedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
  },
  /**
   * 待結算預約可預先掛載的兌換碼（結算時才 consume）。
   * 折扣以結算基數（customPoints / suggestedSettlePoints）計算，多券各自對同一基數折扣後加總。
   */
  pendingRedeems: [{
    redeemCode: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'RedeemCode',
      required: true,
    },
    code: { type: String, trim: true },
    name: { type: String, trim: true },
    type: { type: String, enum: ['fixed', 'percentage'] },
    value: { type: Number },
    attachedAt: { type: Date, default: Date.now },
    attachedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
    },
  }],
  cancellation: {
    cancelledAt: Date,
    cancelledBy: {
      type: String,
      enum: ['user', 'admin', 'system']
    },
    reason: String,
    refundAmount: Number
  },
  reminders: [{
    type: {
      type: String,
      enum: ['email', 'sms'],
      required: true
    },
    sentAt: Date,
    status: {
      type: String,
      enum: ['sent', 'failed', 'pending'],
      default: 'pending'
    }
  }],
  tempAuth: {
    code: {
      type: String,
      required: false,
      description: '臨時授權二維碼 (base64)'
    },
    password: {
      type: String,
      required: false,
      description: '臨時授權密碼'
    },
    startTime: {
      type: String,
      required: false,
      description: '授權開始時間 (ISO string)'
    },
    endTime: {
      type: String,
      required: false,
      description: '授權結束時間 (ISO string)'
    },
    createdAt: {
      type: Date,
      default: Date.now,
      description: '臨時授權創建時間'
    }
  }
}, {
  timestamps: true
});

// 索引優化查詢
bookingSchema.index({ court: 1, date: 1, startTime: 1 });
bookingSchema.index({ relatedActivity: 1 });
bookingSchema.index({ user: 1, date: 1 });
bookingSchema.index({ status: 1, date: 1 });
/** 會計／財務：按店鋪 + 出租日篩選 */
bookingSchema.index({ store: 1, status: 1, date: 1 });

// 找出與指定時段重疊的預約（excludeId／excludeIds：更新或活動佔場時排除自身）
bookingSchema.statics.findTimeConflicts = async function(
  courtId,
  date,
  startTime,
  endTime,
  excludeId = null,
  excludeIds = null
) {
  const {
    getHKCalendarYMD,
    hkYmdToBookingUtcMidnight,
    addDaysToYmd,
    bookingRangeUtcMs,
    rangesOverlap,
    resolveHKYmd
  } = require('../utils/bookingDateTime');

  const courtObjectId = typeof courtId === 'string' ? new mongoose.Types.ObjectId(courtId) : courtId;

  const ymdHk = resolveHKYmd(date);
  const { startMs: newStartMs, endMs: newEndMs } = bookingRangeUtcMs(ymdHk, startTime, endTime);

  const prevYmd = addDaysToYmd(ymdHk, -1);
  const nextYmd = addDaysToYmd(ymdHk, 1);
  const query = {
    court: courtObjectId,
    status: { $in: ['confirmed', 'pending'] },
    date: {
      $gte: hkYmdToBookingUtcMidnight(prevYmd),
      $lte: hkYmdToBookingUtcMidnight(nextYmd)
    }
  };

  const mergedExclude = [];
  if (excludeId) mergedExclude.push(excludeId);
  if (Array.isArray(excludeIds)) mergedExclude.push(...excludeIds);
  const seen = new Set();
  const oidList = [];
  for (const id of mergedExclude) {
    if (id == null) continue;
    const key = String(id);
    if (seen.has(key)) continue;
    seen.add(key);
    oidList.push(typeof id === 'string' ? new mongoose.Types.ObjectId(id) : id);
  }
  if (oidList.length) {
    query._id = { $nin: oidList };
  }

  const candidateBookings = await this.find(query)
    .populate('user', 'name email')
    .populate('relatedActivity', 'title');

  return candidateBookings.filter((booking) => {
    const bookingYmd = getHKCalendarYMD(booking.date);
    const { startMs, endMs } = bookingRangeUtcMs(
      bookingYmd,
      booking.startTime,
      booking.endTime
    );
    return rangesOverlap(newStartMs, newEndMs, startMs, endMs);
  });
};

bookingSchema.statics.checkTimeConflict = async function(
  courtId,
  date,
  startTime,
  endTime,
  excludeId = null,
  excludeIds = null
) {
  const conflicts = await this.findTimeConflicts(
    courtId,
    date,
    startTime,
    endTime,
    excludeId,
    excludeIds
  );
  return conflicts.length > 0;
};

// 計算總價格
bookingSchema.methods.calculatePrice = function(court, isMember = false) {
  // 使用新的價格結構，傳遞日期以判斷是否為週末
  const hourlyPrice = court.getPriceForTime(this.startTime, this.date);
  
  // 計算實際時長（小時）
  const startMinutes = parseInt(this.startTime.split(':')[0]) * 60 + parseInt(this.startTime.split(':')[1]);
  let endMinutes = parseInt(this.endTime.split(':')[0]) * 60 + parseInt(this.endTime.split(':')[1]);
  
  // 處理 24:00 的情況
  if (this.endTime === '24:00') {
    endMinutes = 24 * 60; // 1440 分鐘
  }
  
  // 如果結束時間小於開始時間，表示跨天（例如 22:00 到 00:00）
  if (endMinutes <= startMinutes) {
    endMinutes += 24 * 60; // 加上 24 小時
  }
  
  const durationHours = (endMinutes - startMinutes) / 60;
  
  // 計算基礎價格（每小時價格 × 時長）
  const basePrice = hourlyPrice * durationHours;
  
  // 會員折扣（如果用戶是會員）
  const memberDiscount = isMember ? court.pricing.memberDiscount : 0;
  
  this.pricing.basePrice = basePrice;
  this.pricing.memberDiscount = memberDiscount;
  this.pricing.totalPrice = basePrice * (1 - memberDiscount / 100);
  
  return this.pricing.totalPrice;
};

// 檢查是否可以取消
bookingSchema.methods.canBeCancelled = function() {
  if (this.status === 'cancelled' || this.status === 'completed') {
    return false;
  }
  
  const bookingDateTime = new Date(`${this.date.toDateString()} ${this.startTime}`);
  const now = new Date();
  const hoursUntilBooking = (bookingDateTime - now) / (1000 * 60 * 60);
  
  return hoursUntilBooking >= 2; // 至少提前2小時取消
};

module.exports = mongoose.model('Booking', bookingSchema);


