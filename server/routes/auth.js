const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const nodemailer = require('nodemailer');
const { body, validationResult } = require('express-validator');
const rateLimit = require('express-rate-limit');
const User = require('../models/User');
const { VIP_PERIOD_MS } = require('../constants/vipMembership');
const { auth } = require('../middleware/auth');
const {
  grantVip,
  resolveMembership,
  formatMembershipForClient,
} = require('../utils/platformMembershipService');
const { loadTenantAccess, formatTenantAccessForClient } = require('../utils/tenantAccess');
const { getEmailBrand } = require('../utils/emailBrand');
const { OAuth2Client } = require('google-auth-library');

const router = express.Router();

function userNeedsPhone(user) {
  return !String(user?.phone || '').trim();
}

function formatAuthUser(user, extras = {}) {
  return {
    id: user._id,
    name: user.name,
    email: user.email,
    phone: user.phone || '',
    role: user.role,
    preferences: user.preferences,
    googleLinked: Boolean(user.googleId),
    needsPhone: userNeedsPhone(user),
    ...extras,
  };
}

function signAuthToken(userId) {
  return jwt.sign(
    { userId },
    process.env.JWT_SECRET || 'fallback-secret',
    { expiresIn: '7d' }
  );
}

function getGoogleOAuthClientId() {
  return String(process.env.GOOGLE_OAUTH_CLIENT_ID || '').trim();
}

const AUTH_WINDOW_MS = Number(process.env.AUTH_RATE_LIMIT_WINDOW_MS) || 15 * 60 * 1000;
const AUTH_MAX = Number(process.env.AUTH_RATE_LIMIT_MAX) || 10;
const AUTH_WINDOW_MINUTES = Math.max(1, Math.round(AUTH_WINDOW_MS / 60000));

// 通用速率限制（登入／註冊／改密碼）
const authLimiter = rateLimit({
  windowMs: AUTH_WINDOW_MS,
  max: AUTH_MAX,
  message: { message: `請求過於頻繁，請${AUTH_WINDOW_MINUTES}分鐘後再試` },
  standardHeaders: true,
  legacyHeaders: false,
  skipSuccessfulRequests: true,
});

// 限制忘記密碼請求頻率
const forgotPasswordLimiter = rateLimit({
  windowMs: AUTH_WINDOW_MS,
  max: Number(process.env.AUTH_FORGOT_PASSWORD_MAX) || 3,
  message: { message: `請求過於頻繁，請${AUTH_WINDOW_MINUTES}分鐘後再試` },
  standardHeaders: true,
  legacyHeaders: false,
});

// 限制重置密碼請求頻率
const resetPasswordLimiter = rateLimit({
  windowMs: AUTH_WINDOW_MS,
  max: Number(process.env.AUTH_RESET_PASSWORD_MAX) || 5,
  message: { message: `請求過於頻繁，請${AUTH_WINDOW_MINUTES}分鐘後再試` },
  standardHeaders: true,
  legacyHeaders: false,
});

// 配置郵件發送器
const createTransporter = () => {
  return nodemailer.createTransport({
    service: 'gmail',
    auth: {
      user: process.env.GMAIL_USER,
      pass: process.env.GMAIL_APP_PASSWORD // 使用應用程序密碼
    }
  });
};

// @route   POST /api/auth/register
// @desc    用戶註冊
// @access  Public
router.post('/register', authLimiter, [
  body('name').trim().isLength({ min: 2, max: 50 }).withMessage('姓名必須在2-50個字符之間'),
  body('email').isEmail().withMessage('請提供有效的電子郵件地址'),
  body('password')
    .isLength({ min: 8 }).withMessage('密碼至少需要8個字符')
    .matches(/^(?=.*[a-zA-Z])(?=.*\d)/).withMessage('密碼必須包含至少一個字母和一個數字'),
  body('phone').matches(/^[0-9]+$/).withMessage('電話號碼只能包含數字'),
  body('directMarketingOptIn').optional().isBoolean()
], async (req, res) => {
  try {
    // 驗證輸入
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ 
        message: errors.array()[0].msg 
      });
    }

    const { name, email, password, phone } = req.body;
    const marketingOptIn =
      req.body.directMarketingOptIn === true ||
      req.body.directMarketingOptIn === 'true';

    // 檢查用戶是否已存在
    const existingUser = await User.findOne({ email });
    if (existingUser) {
      return res.status(400).json({ 
        message: '該電子郵件地址已被使用' 
      });
    }

    // 新用戶：VIP（PickCourt 唔再自動續期／到期降級；到期日僅作紀錄）
    const user = new User({
      name,
      email,
      password,
      phone,
      membershipLevel: 'vip',
      membershipExpiry: new Date(Date.now() + VIP_PERIOD_MS),
      directMarketingOptIn: marketingOptIn,
      directMarketingOptInAt: marketingOptIn ? new Date() : null,
    });

    await user.save();
    await grantVip(user._id, {
      expiryDate: user.membershipExpiry,
      source: 'pickcourt',
    });
    const membership = await resolveMembership(user);

    const token = signAuthToken(user._id);

    res.status(201).json({
      message: '註冊成功',
      token,
      user: formatAuthUser(user, {
        ...formatMembershipForClient(membership),
      }),
    });

  } catch (error) {
    console.error('註冊錯誤:', error);
    res.status(500).json({ 
      message: '服務器錯誤' 
    });
  }
});

// @route   POST /api/auth/login
// @desc    用戶登入
// @access  Public
router.post('/login', authLimiter, [
  body('email').isEmail().withMessage('請提供有效的電子郵件地址'),
  body('password').notEmpty().withMessage('密碼不能為空')
], async (req, res) => {
  try {
    // 驗證輸入
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ 
        message: errors.array()[0].msg 
      });
    }

    const { email, password } = req.body;

    // 查找用戶
    const user = await User.findOne({ email });
    if (!user) {
      return res.status(401).json({ 
        message: '電子郵件或密碼錯誤' 
      });
    }

    if (!user.password) {
      return res.status(401).json({
        message: '此帳戶請使用 Google 登入',
      });
    }

    // 檢查密碼
    const isPasswordValid = await user.comparePassword(password);
    if (!isPasswordValid) {
      return res.status(401).json({ 
        message: '電子郵件或密碼錯誤' 
      });
    }

    // 檢查用戶是否啟用
    if (!user.isActive) {
      return res.status(401).json({ 
        message: '帳戶已被停用' 
      });
    }

    // 更新最後登入時間
    user.lastLogin = new Date();
    await user.save();

    const token = signAuthToken(user._id);

    const tenantAccess = await loadTenantAccess(user);
    const membership = await resolveMembership(user);

    res.json({
      message: '登入成功',
      token,
      user: formatAuthUser(user, {
        ...formatTenantAccessForClient(tenantAccess),
        ...formatMembershipForClient(membership),
      }),
    });

  } catch (error) {
    console.error('登入錯誤:', error);
    res.status(500).json({ 
      message: '服務器錯誤' 
    });
  }
});

// @route   POST /api/auth/google
// @desc    以 Google ID token 登入／註冊
// @access  Public
router.post('/google', authLimiter, [
  body('credential').trim().notEmpty().withMessage('缺少 Google 憑證'),
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ message: errors.array()[0].msg });
    }

    const clientId = getGoogleOAuthClientId();
    if (!clientId) {
      return res.status(503).json({
        message: '尚未設定 Google 登入（GOOGLE_OAUTH_CLIENT_ID）',
      });
    }

    const { credential } = req.body;
    const oauthClient = new OAuth2Client(clientId);
    let payload;
    try {
      const ticket = await oauthClient.verifyIdToken({
        idToken: credential,
        audience: clientId,
      });
      payload = ticket.getPayload();
    } catch (verifyErr) {
      console.error('Google token 驗證失敗:', verifyErr?.message || verifyErr);
      return res.status(401).json({ message: 'Google 登入驗證失敗' });
    }

    if (!payload?.email || !payload.sub) {
      return res.status(401).json({ message: '無法取得 Google 帳戶資料' });
    }
    if (payload.email_verified === false) {
      return res.status(401).json({ message: '請先驗證您的 Google 電子郵件' });
    }

    const email = String(payload.email).toLowerCase().trim();
    const googleId = String(payload.sub);
    const displayName = String(payload.name || email.split('@')[0])
      .trim()
      .slice(0, 50) || '會員';

    let user = await User.findOne({ googleId });
    let isNewUser = false;

    if (!user) {
      user = await User.findOne({ email });
      if (user) {
        if (user.googleId && user.googleId !== googleId) {
          return res.status(409).json({ message: '此電郵已連結其他 Google 帳戶' });
        }
        user.googleId = googleId;
        if (!user.name) user.name = displayName;
        user.lastLogin = new Date();
        await user.save();
      } else {
        isNewUser = true;
        user = new User({
          name: displayName,
          email,
          googleId,
          phone: '',
          membershipLevel: 'vip',
          membershipExpiry: new Date(Date.now() + VIP_PERIOD_MS),
          lastLogin: new Date(),
        });
        await user.save();
        await grantVip(user._id, {
          expiryDate: user.membershipExpiry,
          source: 'pickcourt',
        });
      }
    } else {
      if (!user.isActive) {
        return res.status(401).json({ message: '帳戶已被停用' });
      }
      user.lastLogin = new Date();
      await user.save();
    }

    const token = signAuthToken(user._id);
    const tenantAccess = await loadTenantAccess(user);
    const membership = await resolveMembership(user);

    res.json({
      message: isNewUser ? '註冊成功' : '登入成功',
      token,
      user: formatAuthUser(user, {
        ...formatTenantAccessForClient(tenantAccess),
        ...formatMembershipForClient(membership),
      }),
    });
  } catch (error) {
    console.error('Google 登入錯誤:', error);
    if (error.code === 11000) {
      return res.status(400).json({ message: '此帳戶資料已存在，請改用電郵登入' });
    }
    if (error.name === 'ValidationError') {
      const first = Object.values(error.errors || {})[0];
      return res.status(400).json({ message: first?.message || '帳戶資料驗證失敗' });
    }
    res.status(500).json({ message: '服務器錯誤' });
  }
});

// @route   PUT /api/auth/profile
// @desc    用戶更新個人資料（姓名、電話、偏好設置）
// @access  Private
router.put('/profile', auth, [
  body('name').optional().trim().isLength({ min: 2, max: 50 }).withMessage('姓名必須在2-50個字符之間'),
  body('phone').optional().trim().matches(/^[0-9+\-\s()]+$/).withMessage('請輸入有效的電話號碼'),
  body('preferences').optional()
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ message: errors.array()[0].msg });
    }
    const { name, phone, preferences } = req.body;
    const user = await User.findById(req.user.id);
    if (!user) {
      return res.status(404).json({ message: '用戶不存在' });
    }
    if (name !== undefined) user.name = name;
    if (phone !== undefined) user.phone = phone;
    if (preferences !== undefined) user.preferences = { ...user.preferences, ...preferences };
    await user.save();
    const membership = await resolveMembership(user);
    res.json({
      user: formatAuthUser(user, {
        lastLogin: user.lastLogin,
        createdAt: user.createdAt,
        ...formatMembershipForClient(membership),
      }),
    });
  } catch (error) {
    console.error('更新個人資料錯誤:', error);
    res.status(500).json({ message: '服務器錯誤' });
  }
});

// @route   GET /api/auth/me
// @desc    獲取當前用戶信息
// @access  Private
router.get('/me', auth, async (req, res) => {
  try {
    const user = req.user;
    const tenantAccess = await loadTenantAccess(user);
    const membership = await resolveMembership(user);

    res.json({
      user: formatAuthUser(user, {
        lastLogin: user.lastLogin,
        createdAt: user.createdAt,
        ...formatTenantAccessForClient(tenantAccess),
        ...formatMembershipForClient(membership),
      }),
    });

  } catch (error) {
    console.error('獲取用戶信息錯誤:', error);
    res.status(500).json({ 
      message: '服務器錯誤' 
    });
  }
});

// 發送重置密碼郵件
const sendResetEmail = async (email, resetToken) => {
  const transporter = createTransporter();
  const brand = getEmailBrand();
  const resetUrl = `${brand.siteUrl}/reset-password/${resetToken}`;
  const year = new Date().getFullYear();

  const mailOptions = {
    from: `"${brand.fromName}" <${process.env.GMAIL_USER}>`,
    to: email,
    subject: `${brand.name} - 重置密碼`,
    html: `
      <div style="max-width: 600px; margin: 0 auto; font-family: Arial, sans-serif;">
        <div style="background: #0f172a; padding: 40px 20px; text-align: center;">
          <h1 style="color: #f5d76e; margin: 0; font-size: 28px;">${brand.name}</h1>
          <p style="color: #e2e8f0; margin: 10px 0 0 0; font-size: 16px;">${brand.tagline}</p>
        </div>
        
        <div style="padding: 40px 20px; background: white;">
          <h2 style="color: #333; margin: 0 0 20px 0; font-size: 24px;">重置您的密碼</h2>
          
          <p style="color: #666; font-size: 16px; line-height: 1.6; margin: 0 0 20px 0;">
            您請求重置密碼。請點擊下面的按鈕來重置您的密碼：
          </p>
          
          <div style="text-align: center; margin: 30px 0;">
            <a href="${resetUrl}" 
               style="background: #0f172a; 
                      color: #f5d76e; 
                      text-decoration: none; 
                      padding: 15px 30px; 
                      border-radius: 8px; 
                      font-size: 16px; 
                      font-weight: bold;
                      display: inline-block;">
              重置密碼
            </a>
          </div>
          
          <p style="color: #666; font-size: 14px; line-height: 1.6; margin: 30px 0 0 0;">
            如果按鈕無法點擊，請複製以下鏈接到瀏覽器中：<br>
            <a href="${resetUrl}" style="color: #0f172a; word-break: break-all;">${resetUrl}</a>
          </p>
          
          <div style="margin-top: 30px; padding-top: 20px; border-top: 1px solid #eee;">
            <p style="color: #999; font-size: 12px; margin: 0;">
              ⚠️ 此鏈接將在1小時後過期。如果您沒有請求重置密碼，請忽略此郵件。
            </p>
          </div>
        </div>
        
        <div style="background: #f8f9fa; padding: 20px; text-align: center;">
          <p style="color: #666; font-size: 12px; margin: 0;">
            © ${year} ${brand.name}. 所有權利保留。
            ${brand.supportEmail ? `<br>支援：${brand.supportEmail}` : ''}
          </p>
        </div>
      </div>
    `
  };

  await transporter.sendMail(mailOptions);
};

// @route   POST /api/auth/forgot-password
// @desc    發送重置密碼郵件
// @access  Public
router.post('/forgot-password', forgotPasswordLimiter, [
  body('email').isEmail().withMessage('請提供有效的電子郵件地址')
], async (req, res) => {
  try {
    // 驗證輸入
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ 
        message: errors.array()[0].msg 
      });
    }

    const { email } = req.body;

    // 檢查用戶是否存在
    const user = await User.findOne({ email });
    if (!user) {
      // 為了安全，即使用戶不存在也返回成功
      return res.json({ 
        message: '如果該電子郵件地址存在於我們的系統中，您將收到重置密碼的郵件' 
      });
    }

    // 生成重置token
    const resetToken = crypto.randomBytes(32).toString('hex');
    const resetTokenExpiry = new Date(Date.now() + 60 * 60 * 1000); // 1小時後過期

    // 保存重置token到用戶記錄
    user.resetPasswordToken = resetToken;
    user.resetPasswordExpiry = resetTokenExpiry;
    await user.save();

    // 發送重置郵件
    try {
      await sendResetEmail(email, resetToken);
      res.json({ 
        message: '如果該電子郵件地址存在於我們的系統中，您將收到重置密碼的郵件' 
      });
    } catch (emailError) {
      console.error('發送郵件失敗:', emailError);
      
      // 清除已保存的token
      user.resetPasswordToken = undefined;
      user.resetPasswordExpiry = undefined;
      await user.save();
      
      res.status(500).json({ 
        message: '發送郵件失敗，請稍後再試' 
      });
    }

  } catch (error) {
    console.error('忘記密碼錯誤:', error);
    res.status(500).json({ 
      message: '服務器錯誤' 
    });
  }
});

// @route   GET /api/auth/verify-reset-token/:token
// @desc    驗證重置密碼token
// @access  Public
router.get('/verify-reset-token/:token', async (req, res) => {
  try {
    const { token } = req.params;

    const user = await User.findOne({
      resetPasswordToken: token,
      resetPasswordExpiry: { $gt: new Date() }
    });

    if (!user) {
      return res.status(400).json({ 
        message: '重置鏈接無效或已過期' 
      });
    }

    res.json({ 
      message: 'Token有效' 
    });

  } catch (error) {
    console.error('驗證token錯誤:', error);
    res.status(500).json({ 
      message: '服務器錯誤' 
    });
  }
});

// @route   PUT /api/auth/change-password
// @desc    登入用戶修改密碼
// @access  Private
router.put('/change-password', auth, authLimiter, [
  body('currentPassword').notEmpty().withMessage('請輸入當前密碼'),
  body('newPassword')
    .isLength({ min: 8 }).withMessage('新密碼至少需要8個字符')
    .matches(/^(?=.*[a-zA-Z])(?=.*\d)/).withMessage('新密碼必須包含至少一個字母和一個數字')
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ message: errors.array()[0].msg });
    }

    const { currentPassword, newPassword } = req.body;
    const user = await User.findById(req.user.id).select('+password');
    if (!user) {
      return res.status(404).json({ message: '用戶不存在' });
    }

    const isMatch = await user.comparePassword(currentPassword);
    if (!isMatch) {
      return res.status(400).json({ message: '當前密碼不正確' });
    }

    user.password = newPassword;
    await user.save();

    res.json({ message: '密碼已更新，請使用新密碼登入' });
  } catch (error) {
    console.error('修改密碼錯誤:', error);
    res.status(500).json({ message: '服務器錯誤' });
  }
});

// @route   POST /api/auth/reset-password
// @desc    重置密碼
// @access  Public
router.post('/reset-password', resetPasswordLimiter, [
  body('token').notEmpty().withMessage('重置token是必需的'),
  body('password')
    .isLength({ min: 8 }).withMessage('密碼至少需要8個字符')
    .matches(/^(?=.*[a-zA-Z])(?=.*\d)/).withMessage('密碼必須包含至少一個字母和一個數字')
], async (req, res) => {
  try {
    // 驗證輸入
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ 
        message: errors.array()[0].msg 
      });
    }

    const { token, password } = req.body;

    // 查找有效的重置token
    const user = await User.findOne({
      resetPasswordToken: token,
      resetPasswordExpiry: { $gt: new Date() }
    });

    if (!user) {
      return res.status(400).json({ 
        message: '重置鏈接無效或已過期' 
      });
    }

    // 更新密碼並清除重置token
    user.password = password; // 直接設置密碼，讓User模型的pre-save中間件處理加密
    user.resetPasswordToken = undefined;
    user.resetPasswordExpiry = undefined;
    await user.save();

    res.json({ 
      message: '密碼重置成功' 
    });

  } catch (error) {
    console.error('重置密碼錯誤:', error);
    res.status(500).json({ 
      message: '服務器錯誤' 
    });
  }
});

module.exports = router;