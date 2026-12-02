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
  /** Google OAuth subject；有值時 password 可為空 */
  googleId: {
    type: String,
    default: null,
    sparse: true,
    unique: true,
    trim: true,
  },
  password: {
    type: String,
    required: [
      function requiredPassword() {
        return !this.googleId;
      },
      '密碼為必填項目',
    ],
    minlength: [6, '密碼至少需要6個字符']
  },
  phone: {
    type: String,
    required: [
      function requiredPhone() {
        return !this.googleId;
      },
      '電話號碼為必填項目',
    ],
    default: '',
    validate: {
      validator(v) {
        if (v == null || String(v).trim() === '') return Boolean(this.googleId);
        return /^[0-9+\-\s()]+$/.test(String(v));
      },
      message: '請輸入有效的電話號碼',
    },
  },
  role: {
    type: String,
    enum: ['user', 'admin', 'coach', 'staff'],
    default: 'user'
  },
  membershipLevel: {
    type: String,
    enum: ['basic', 'vip'],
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
  /** 直接促銷同意（預設 false；須用戶主動勾選） */
  directMarketingOptIn: {
    type: Boolean,
    default: false,
  },
  directMarketingOptInAt: {
    type: Date,
    default: null,
  },
  lastLogin: {
    type: Date,
    default: Date.now
  }
}, {
  timestamps: true
});

// 密碼加密中間件（Google-only 帳戶可無密碼）
userSchema.pre('save', async function(next) {
  if (!this.isModified('password') || !this.password) return next();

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
  if (!this.password) return false;
  return await bcrypt.compare(candidatePassword, this.password);
};

// PickCourt：唔再按到期日自動降級；vip = 有效
userSchema.methods.checkMembershipStatus = function() {
  return this.membershipLevel === 'vip';
};

// 設置VIP會員（與 server/constants/vipMembership.js 週期一致）
userSchema.methods.setVipMembership = function() {
  const { VIP_PERIOD_MS } = require('../constants/vipMembership');
  const expiryDate = new Date(Date.now() + VIP_PERIOD_MS);

  this.membershipLevel = 'vip';
  this.membershipExpiry = expiryDate;

  return this.save();
};

// 隱藏密碼字段
userSchema.methods.toJSON = function() {
  const user = this.toObject();
  delete user.password;
  return user;
};

module.exports = mongoose.model('User', userSchema);
