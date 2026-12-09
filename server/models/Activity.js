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
   * 僅當 location 為本店固定地址時有效：full_venue=三場地佔用；single_court=僅佔用 venueHoldCourtId
   */
  venueHoldMode: {
    type: String,
    enum: ['full_venue', 'single_court'],
    default: 'full_venue'
  },
  venueHoldCourtId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Court',
    default: null
  },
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
  /** store＝場館活動；player_meetup＝球友揪團 */
  origin: {
    type: String,
    enum: ['store', 'player_meetup'],
    default: 'store',
    index: true,
  },
  skillLevel: {
    type: String,
    enum: {
      values: ['casual', 'intermediate', 'advanced', 'open'],
      message: '程度無效',
    },
    default: null,
  },
  requiresApproval: {
    type: Boolean,
    default: false,
  },
  /** 0＝不開放候補 */
  waitlistCapacity: {
    type: Number,
    default: 0,
    min: [0, '候補名額不能為負'],
    max: [50, '候補名額最多50'],
  },
  visibility: {
    type: String,
    enum: ['public', 'unlisted'],
    default: 'public',
  },
  meetupSeriesId: {
    type: String,
    default: null,
    index: true,
  },
  meetupWeekIndex: {
    type: Number,
    default: null,
    min: 0,
  },
}, {
  timestamps: true
});

// 索引
activitySchema.index({ startDate: 1 });
activitySchema.index({ status: 1 });
activitySchema.index({ registrationDeadline: 1 });
activitySchema.index({ origin: 1, isActive: 1, startDate: 1 });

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
