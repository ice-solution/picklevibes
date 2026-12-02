const mongoose = require('mongoose');

const activitySchema = new mongoose.Schema({
  title: {
    type: String,
    required: [true, '活動標題為必填項目'],
    trim: true,
    maxlength: [100, '活動標題不能超過100個字符']
  },
  description: {
    type: String,
    required: [true, '活動描述為必填項目'],
    trim: true,
    maxlength: [1000, '活動描述不能超過1000個字符']
  },
  poster: {
    type: String, // 海報圖片URL
    default: null
  },
  // 用於卡片/列表顯示的裁切縮略圖（cover）
  posterThumb: {
    type: String,
    default: null
  },
  maxParticipants: {
    type: Number,
    required: [true, '人數限制為必填項目'],
    min: [1, '人數限制至少為1人'],
    max: [100, '人數限制最多為100人']
  },
  currentParticipants: {
    type: Number,
    default: 0
  },
  price: {
    type: Number,
    required: [true, '費用為必填項目'],
    min: [0, '費用不能為負數']
  },
  /**
   * single = 舊單次活動（預設，唔郁舊 data）
   * multi_session = 多分堂課程（任選 N 堂 × 每堂價 × 人數）
   */
  courseMode: {
    type: String,
    enum: ['single', 'multi_session'],
    default: 'single',
    index: true,
  },
  /** multi_session 時每堂單價（積分）；single 時可空，用 price */
  pricePerSession: {
    type: Number,
    default: null,
    min: [0, '每堂費用不能為負數'],
  },
  /**
   * 多分堂時段；舊活動 sessions 為 []
   * currentParticipants = 該堂已報「人數」合計（含帶人）
   */
  sessions: [
    {
      startAt: { type: Date, required: true },
      endAt: { type: Date, required: true },
      maxParticipants: { type: Number, required: true, min: 1, max: 100 },
      minToConfirm: { type: Number, required: true, min: 1, max: 100 },
      currentParticipants: { type: Number, default: 0, min: 0 },
      status: {
        type: String,
        enum: ['open', 'confirmed', 'cancelled'],
        default: 'open',
      },
      confirmedAt: { type: Date, default: null },
      cancelledAt: { type: Date, default: null },
      cancelReason: { type: String, trim: true, default: '' },
    },
  ],
  startDate: {
    type: Date,
    required: [true, '活動開始時間為必填項目']
  },
  endDate: {
    type: Date,
    required: [true, '活動結束時間為必填項目']
  },
  registrationDeadline: {
    type: Date,
    required: [true, '報名截止時間為必填項目']
  },
  status: {
    type: String,
    enum: ['upcoming', 'ongoing', 'completed', 'cancelled'],
    default: 'upcoming'
  },
  /** regular = 恆常班；trial = 體驗班 */
  category: {
    type: String,
    enum: ['regular', 'trial'],
    index: true,
  },
  store: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Store',
    default: null,
    index: true,
  },
  location: {
    type: String,
    required: [true, '活動地點為必填項目'],
    trim: true
  },
  /**
   * 當 location 等於所屬店鋪 Store.address 時有效：
   * full_venue=該店全部場地檢查；single_court=僅檢查選定場地（venueHoldCourtIds／venueHoldCourtId）
   */
  venueHoldMode: {
    type: String,
    enum: ['full_venue', 'single_court'],
    default: 'full_venue'
  },
  /** @deprecated 改用 venueHoldCourtIds；保留作舊資料相容（等同第一個選定場） */
  venueHoldCourtId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Court',
    default: null
  },
  /** 選定場地（可多選）；single_court 模式使用 */
  venueHoldCourtIds: [{
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Court'
  }],
  organizer: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  coaches: [{
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  }],
  requirements: {
    type: String,
    trim: true,
    maxlength: [500, '活動要求不能超過500個字符']
  },
  isActive: {
    type: Boolean,
    default: true
  },
  /** 置頂顯示於活動中心列表前方 */
  isPinned: {
    type: Boolean,
    default: false,
  },
  pinnedAt: {
    type: Date,
    default: null,
  },
  /** null = 直至管理員手動取消 */
  pinnedUntil: {
    type: Date,
    default: null,
  },
}, {
  timestamps: true
});

// 索引
activitySchema.index({ startDate: 1 });
activitySchema.index({ status: 1 });
activitySchema.index({ registrationDeadline: 1 });

// 虛擬字段：檢查是否可報名
activitySchema.virtual('canRegister').get(function() {
  const now = new Date();
  return this.isActive && 
         this.status === 'upcoming' && 
         now < this.registrationDeadline && 
         this.currentParticipants < this.maxParticipants;
});

// 虛擬字段：檢查是否已截止
activitySchema.virtual('isExpired').get(function() {
  const now = new Date();
  return now > this.registrationDeadline;
});

// 虛擬字段：檢查是否已滿員
activitySchema.virtual('isFull').get(function() {
  return this.currentParticipants >= this.maxParticipants;
});

// 更新活動狀態的中間件
activitySchema.pre('save', function(next) {
  const now = new Date();
  
  // 只有當活動真正結束時才標記為 completed
  if (now > this.endDate) {
    this.status = 'completed';
  } else if (now >= this.startDate && now <= this.endDate) {
    this.status = 'ongoing';
  } else {
    // 其他情況都保持為 upcoming
    this.status = 'upcoming';
  }
  
  next();
});

// 實例方法：檢查用戶是否已報名
activitySchema.methods.isUserRegistered = async function(userId) {
  const ActivityRegistration = mongoose.model('ActivityRegistration');
  const registration = await ActivityRegistration.findOne({
    activity: this._id,
    user: userId
  });
  return !!registration;
};

// 實例方法：獲取報名用戶列表
activitySchema.methods.getRegisteredUsers = async function() {
  const ActivityRegistration = mongoose.model('ActivityRegistration');
  return await ActivityRegistration.find({ activity: this._id })
    .populate('user', 'name email phone')
    .sort({ createdAt: 1 });
};

module.exports = mongoose.model('Activity', activitySchema);
