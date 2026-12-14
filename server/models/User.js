const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const userSchema = new mongoose.Schema({
  name: {
    type: String,
    required: [true, '姓名為必填項目'],
    trim: true,
    maxlength: [50, '姓名不能超過50個字符']
  },
  email: {
    type: String,
    required: [true, '電子郵件為必填項目'],
    unique: true,
    lowercase: true,
    match: [/^\w+([.-]?\w+)*@\w+([.-]?\w+)*(\.\w{2,3})+$/, '請輸入有效的電子郵件地址']
  },
  password: {
    type: String,
    required: [true, '密碼為必填項目'],
    minlength: [6, '密碼至少需要6個字符']
  },
  phone: {
    type: String,
    required: [true, '電話號碼為必填項目'],
    match: [/^[0-9+\-\s()]+$/, '請輸入有效的電話號碼']
  },
  /** 教練預設時薪（積分／小時）；開課堂時帶入，admin 可再改該堂價 */
  coachHourlyRate: {
    type: Number,
    default: 0,
    min: [0, '時薪不能為負數'],
  },
  /** 教練過數資料（銀行／FPS／戶口等） */
  coachPaymentInfo: {
    type: String,
    trim: true,
    maxlength: [500, '過數資料過長'],
    default: '',
  },
  role: {
    type: String,
    enum: ['user', 'admin', 'coach', 'staff', 'athlete'],
    default: 'user'
  },
  /**
   * 多角色（可同時 coach + athlete 等）
   * 舊欄位 role 仍作 primaryRole，由 roles 同步；讀能力請用 hasRole
   */
  roles: {
    type: [
      {
        type: String,
        enum: ['user', 'admin', 'coach', 'staff', 'athlete'],
      },
    ],
    default: undefined,
  },
  /** 選手 role 到期日；過期後只移除 athlete，並保持／恢復 VIP 會籍 */
  roleExpiry: {
    type: Date,
    default: null,
  },
  membershipLevel: {
    type: String,
    enum: ['basic', 'vip', 'silver', 'gold', 'platinum'],
    default: 'basic'
  },
  membershipExpiry: {
    type: Date,
    default: null
  },
  isActive: {
    type: Boolean,
    default: true
  },
  resetPasswordToken: {
    type: String,
    default: undefined
  },
  resetPasswordExpiry: {
    type: Date,
    default: undefined
  },
  preferences: {
    notifications: {
      email: { type: Boolean, default: true },
      sms: { type: Boolean, default: false }
    },
    skillLevel: {
      type: String,
      enum: ['beginner', 'intermediate', 'advanced', 'expert'],
      default: 'beginner'
    }
  },
  lastLogin: {
    type: Date,
    default: Date.now
  }
}, {
  timestamps: true
});

// 雙寫：roles ↔ primary role
userSchema.pre('validate', function (next) {
  try {
    const { ensureRolesArray, syncPrimaryRole } = require('../utils/userRoles');
    ensureRolesArray(this);
    if (Array.isArray(this.roles) && this.roles.length) {
      this.role = syncPrimaryRole(this.roles);
    }
    next();
  } catch (err) {
    next(err);
  }
});

// 密碼加密中間件
userSchema.pre('save', async function(next) {
  if (!this.isModified('password')) return next();
  
  try {
    const salt = await bcrypt.genSalt(12);
    this.password = await bcrypt.hash(this.password, salt);
    next();
  } catch (error) {
    next(error);
  }
});

// 密碼驗證方法
userSchema.methods.comparePassword = async function(candidatePassword) {
  return await bcrypt.compare(candidatePassword, this.password);
};

userSchema.methods.hasRole = function (role) {
  const { hasRole } = require('../utils/userRoles');
  return hasRole(this, role);
};

userSchema.methods.getRoles = function () {
  const { getRoles } = require('../utils/userRoles');
  return getRoles(this);
};

// 檢查會員狀態是否過期（付費級過期 → 回到 vip 常駐；vip 過期 → basic）
userSchema.methods.checkMembershipStatus = function() {
  const { isPaidMembershipTier } = require('../constants/membershipTiers');
  const { VIP_PERIOD_MS } = require('../constants/vipMembership');
  const now = new Date();

  if (isPaidMembershipTier(this.membershipLevel) && this.membershipExpiry) {
    if (now > this.membershipExpiry) {
      this.membershipLevel = 'vip';
      this.membershipExpiry = new Date(now.getTime() + VIP_PERIOD_MS);
      return false;
    }
    return true;
  }

  if (this.membershipLevel === 'vip' && this.membershipExpiry) {
    if (now > this.membershipExpiry) {
      this.membershipLevel = 'basic';
      this.membershipExpiry = null;
      return false;
    }
    return true;
  }
  return this.membershipLevel === 'vip' || isPaidMembershipTier(this.membershipLevel);
};

// 設置VIP會員（與 server/constants/vipMembership.js 週期一致）
userSchema.methods.setVipMembership = function() {
  const { VIP_PERIOD_MS } = require('../constants/vipMembership');
  const expiryDate = new Date(Date.now() + VIP_PERIOD_MS);

  this.membershipLevel = 'vip';
  this.membershipExpiry = expiryDate;

  return this.save();
};

// 設定付費會籍（silver/gold/platinum）；到期後會回到 vip
userSchema.methods.setPaidMembershipTier = function(level, months) {
  const {
    isPaidMembershipTier,
    addMonths,
    GRANT_MONTHS_BY_TIER,
  } = require('../constants/membershipTiers');
  if (!isPaidMembershipTier(level)) {
    throw new Error('無效的付費會籍等級');
  }
  const m = months != null ? Number(months) : GRANT_MONTHS_BY_TIER[level];
  this.membershipLevel = level;
  this.membershipExpiry = addMonths(new Date(), m);
  return this.save();
};

// 隱藏密碼字段
userSchema.methods.toJSON = function() {
  const user = this.toObject();
  delete user.password;
  return user;
};

module.exports = mongoose.model('User', userSchema);


