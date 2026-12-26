const express = require('express');
const mongoose = require('mongoose');
const { body, validationResult } = require('express-validator');
const MonthlyPassPlan = require('../models/MonthlyPassPlan');
const UserEntitlement = require('../models/UserEntitlement');
const User = require('../models/User');
const PaymentLink = require('../models/PaymentLink');
const PaymentLinkPayment = require('../models/PaymentLinkPayment');
const { auth, adminAuth } = require('../middleware/auth');
const {
  isValidHhMm,
  normalizeAllowedWeekdays,
  ensureDefaultPlans,
  grantOrExtendEntitlement,
  getActiveEntitlementsForUser,
} = require('../services/monthlyPassService');

const router = express.Router();

const PLAN_TYPES = ['reclub_unlimited', 'off_peak'];

function emptyPlanBucket() {
  return {
    paymentCount: 0,
    adminCount: 0,
    purchaseCount: 0,
    expiresAt: null,
    isActive: false,
    entitlementId: null,
    history: [],
  };
}

// 確保預設兩種方案存在
router.use(async (req, res, next) => {
  try {
    await ensureDefaultPlans();
  } catch (e) {
    console.warn('ensureDefaultPlans:', e.message);
  }
  next();
});

// @route   GET /api/monthly-pass-plans
// @desc    啟用中的月卡方案（公開／賣卡下拉）
router.get('/', async (req, res) => {
  try {
    const plans = await MonthlyPassPlan.find({ isActive: true })
      .sort({ sortOrder: 1, createdAt: 1 })
      .lean();
    res.json({ plans });
  } catch (error) {
    console.error('list monthly pass plans:', error);
    res.status(500).json({ message: '服務器錯誤' });
  }
});

// @route   GET /api/monthly-pass-plans/admin
router.get('/admin', [auth, adminAuth], async (req, res) => {
  try {
    const plans = await MonthlyPassPlan.find()
      .sort({ sortOrder: 1, createdAt: -1 })
      .populate('createdBy', 'name email')
      .lean();
    res.json({ plans });
  } catch (error) {
    console.error('admin list monthly pass plans:', error);
    res.status(500).json({ message: '服務器錯誤' });
  }
});

// @route   GET /api/monthly-pass-plans/me
// @desc    當前登入用戶嘅月卡權益
router.get('/me', auth, async (req, res) => {
  try {
    const userId = req.user.id || req.user._id;
    const entitlements = await UserEntitlement.find({ user: userId })
      .populate(
        'plan',
        'name type durationDays offPeakStart offPeakEnd allowedWeekdays excludeHolidays description'
      )
      .sort({ planType: 1 })
      .lean();
    const now = new Date();
    const items = entitlements.map((e) => ({
      planType: e.planType,
      name: e.plan?.name || (e.planType === 'reclub_unlimited' ? '任打 Reclub 月卡' : '非繁忙時間月卡'),
      description: e.plan?.description || '',
      expiresAt: e.expiresAt,
      isActive: new Date(e.expiresAt) > now,
      offPeakStart: e.planType === 'off_peak' ? e.plan?.offPeakStart || '10:00' : null,
      offPeakEnd: e.planType === 'off_peak' ? e.plan?.offPeakEnd || '16:00' : null,
      allowedWeekdays:
        e.planType === 'off_peak'
          ? normalizeAllowedWeekdays(e.plan?.allowedWeekdays)
          : null,
      excludeHolidays: e.planType === 'off_peak' ? e.plan?.excludeHolidays !== false : null,
    }));
    res.json({
      entitlements: items,
      active: items.filter((i) => i.isActive),
    });
  } catch (error) {
    console.error('my monthly pass entitlements:', error);
    res.status(500).json({ message: '服務器錯誤' });
  }
});

// @route   GET /api/monthly-pass-plans/holders
// @desc    全部曾買過／獲發月卡用戶（付款 + 管理員），含次數、狀態、購買史
router.get('/holders', [auth, adminAuth], async (req, res) => {
  try {
    const sellPassLinks = await PaymentLink.find({ purpose: 'sell_pass' })
      .select('_id passPlan')
      .populate('passPlan', 'type name')
      .lean();
    const linkMeta = new Map(
      sellPassLinks.map((l) => [
        String(l._id),
        {
          planType: l.passPlan?.type || null,
          planName: l.passPlan?.name || '',
        },
      ])
    );
    const sellPassLinkIds = sellPassLinks.map((l) => l._id);

    const payments =
      sellPassLinkIds.length === 0
        ? []
        : await PaymentLinkPayment.find({
            link: { $in: sellPassLinkIds },
            status: 'completed',
            entitlementGranted: true,
            user: { $ne: null },
          })
            .select('user link amount method payment refundedAt createdAt')
            .populate('user', 'name email phone')
            .sort({ 'payment.paidAt': -1, createdAt: -1 })
            .lean();

    const entitlements = await UserEntitlement.find()
      .populate('user', 'name email phone')
      .populate('plan', 'name type')
      .populate('adjustedBy', 'name email')
      .lean();

    /** @type {Map<string, any>} */
    const byUser = new Map();

    const ensureHolder = (userDoc) => {
      if (!userDoc?._id) return null;
      const uid = String(userDoc._id);
      let row = byUser.get(uid);
      if (!row) {
        row = {
          user: {
            _id: uid,
            name: userDoc.name || '',
            email: userDoc.email || '',
            phone: userDoc.phone || '',
          },
          plans: {
            reclub_unlimited: emptyPlanBucket(),
            off_peak: emptyPlanBucket(),
          },
        };
        byUser.set(uid, row);
      }
      return row;
    };

    for (const pay of payments) {
      const meta = linkMeta.get(String(pay.link));
      const planType = meta?.planType;
      if (!planType || !PLAN_TYPES.includes(planType)) continue;
      const row = ensureHolder(pay.user);
      if (!row) continue;
      const bucket = row.plans[planType];
      bucket.paymentCount += 1;
      bucket.history.push({
        at: pay.payment?.paidAt || pay.createdAt,
        source: 'payment',
        amount: pay.amount,
        method: pay.method,
        planType,
        planName: meta?.planName || '',
        paymentId: String(pay._id),
        refunded: Boolean(pay.refundedAt),
      });
    }

    const now = new Date();
    for (const ent of entitlements) {
      if (!ent.user?._id || !PLAN_TYPES.includes(ent.planType)) continue;
      const row = ensureHolder(ent.user);
      if (!row) continue;
      const bucket = row.plans[ent.planType];
      bucket.expiresAt = ent.expiresAt;
      bucket.isActive = new Date(ent.expiresAt) > now;
      bucket.planName = ent.plan?.name || '';
      bucket.entitlementId = String(ent._id);

      // 管理員發／調：無完整審計日誌，最多以最新一筆代表（adjustedBy 或純權益無付款）
      const hasAdminTouch = Boolean(ent.adjustedBy);
      const noPayments = bucket.paymentCount === 0;
      if (hasAdminTouch || noPayments) {
        bucket.adminCount = 1;
        bucket.history.push({
          at: hasAdminTouch ? ent.updatedAt || ent.createdAt : ent.createdAt,
          source: 'admin',
          planType: ent.planType,
          planName: ent.plan?.name || '',
          note: ent.note || (noPayments && !hasAdminTouch ? '權益紀錄（非付款連結）' : ''),
          adjustedByName: ent.adjustedBy?.name || ent.adjustedBy?.email || '',
        });
      }
    }

    const holders = Array.from(byUser.values())
      .map((row) => {
        for (const planType of PLAN_TYPES) {
          const bucket = row.plans[planType];
          bucket.purchaseCount = bucket.paymentCount + bucket.adminCount;
          bucket.history.sort(
            (a, b) => new Date(b.at).getTime() - new Date(a.at).getTime()
          );
        }
        const totalPurchases =
          row.plans.reclub_unlimited.purchaseCount +
          row.plans.off_peak.purchaseCount;
        const anyActive =
          row.plans.reclub_unlimited.isActive || row.plans.off_peak.isActive;
        const latestAt = Math.max(
          0,
          ...PLAN_TYPES.flatMap((t) =>
            row.plans[t].history.map((h) => new Date(h.at).getTime() || 0)
          )
        );
        return { ...row, totalPurchases, anyActive, latestAt };
      })
      .filter((row) => row.totalPurchases > 0 || row.plans.reclub_unlimited.expiresAt || row.plans.off_peak.expiresAt)
      .sort((a, b) => {
        if (a.anyActive !== b.anyActive) return a.anyActive ? -1 : 1;
        return (b.latestAt || 0) - (a.latestAt || 0);
      });

    res.json({ holders, total: holders.length });
  } catch (error) {
    console.error('list monthly pass holders:', error);
    res.status(500).json({ message: '服務器錯誤' });
  }
});

// @route   GET /api/monthly-pass-plans/users/:userId/entitlements
router.get('/users/:userId/entitlements', [auth, adminAuth], async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.userId)) {
      return res.status(400).json({ message: '無效用戶 ID' });
    }
    const entitlements = await UserEntitlement.find({ user: req.params.userId })
      .populate('plan', 'name type durationDays offPeakStart offPeakEnd')
      .sort({ planType: 1 })
      .lean();
    const active = await getActiveEntitlementsForUser(req.params.userId);
    res.json({
      entitlements,
      activePlanTypes: active.map((e) => e.planType),
    });
  } catch (error) {
    console.error('list user entitlements:', error);
    res.status(500).json({ message: '服務器錯誤' });
  }
});

// @route   PUT /api/monthly-pass-plans/users/:userId/entitlements
// @desc    Admin 手動發放／延長／設定到期
router.put(
  '/users/:userId/entitlements',
  [
    auth,
    adminAuth,
    body('planType').isIn(['reclub_unlimited', 'off_peak']).withMessage('無效月卡類型'),
    body('durationDays').optional().isInt({ min: 1, max: 3660 }),
    body('expiresAt').optional().isISO8601(),
    body('note').optional().trim().isLength({ max: 200 }),
  ],
  async (req, res) => {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        return res.status(400).json({ message: errors.array()[0].msg });
      }
      if (!mongoose.isValidObjectId(req.params.userId)) {
        return res.status(400).json({ message: '無效用戶 ID' });
      }
      const user = await User.findById(req.params.userId);
      if (!user) return res.status(404).json({ message: '用戶不存在' });

      const planType = req.body.planType;
      const plan = await MonthlyPassPlan.findOne({ type: planType });
      const adminId = req.user.id || req.user._id;
      const note = String(req.body.note || '管理員手動調整').trim();

      if (req.body.expiresAt) {
        const expiresAt = new Date(req.body.expiresAt);
        if (Number.isNaN(expiresAt.getTime())) {
          return res.status(400).json({ message: '到期日無效' });
        }
        let ent = await UserEntitlement.findOne({ user: user._id, planType });
        if (!ent) {
          ent = new UserEntitlement({
            user: user._id,
            planType,
            plan: plan?._id || null,
            expiresAt,
            note,
            adjustedBy: adminId,
          });
        } else {
          ent.expiresAt = expiresAt;
          ent.note = note;
          ent.adjustedBy = adminId;
          if (plan) ent.plan = plan._id;
        }
        await ent.save();
        return res.json({ message: '已設定月卡到期日', entitlement: ent });
      }

      const durationDays =
        req.body.durationDays != null
          ? Number(req.body.durationDays)
          : plan?.durationDays || 30;

      const result = await grantOrExtendEntitlement({
        userId: user._id,
        planType,
        durationDays,
        planId: plan?._id || null,
        note,
        adjustedBy: adminId,
      });

      res.json({
        message: '已發放／延長月卡',
        entitlement: result.entitlement,
      });
    } catch (error) {
      console.error('put user entitlement:', error);
      res.status(500).json({ message: error.message || '服務器錯誤' });
    }
  }
);

// @route   PATCH /api/monthly-pass-plans/entitlements/:id
// @desc    Admin 修改已購／已發月卡：完結日及／或計劃類型
router.patch(
  '/entitlements/:id',
  [
    auth,
    adminAuth,
    body('planType').optional().isIn(['reclub_unlimited', 'off_peak']).withMessage('無效月卡類型'),
    body('expiresAt').optional().isISO8601().withMessage('到期日無效'),
    body('note').optional().trim().isLength({ max: 200 }),
  ],
  async (req, res) => {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        return res.status(400).json({ message: errors.array()[0].msg });
      }
      if (!mongoose.isValidObjectId(req.params.id)) {
        return res.status(400).json({ message: '無效月卡 ID' });
      }
      if (req.body.planType == null && req.body.expiresAt == null) {
        return res.status(400).json({ message: '請提供新計劃或完結日期' });
      }

      const ent = await UserEntitlement.findById(req.params.id);
      if (!ent) return res.status(404).json({ message: '月卡紀錄不存在' });

      const adminId = req.user.id || req.user._id;
      const fromType = ent.planType;
      let toType = fromType;

      if (req.body.planType && req.body.planType !== fromType) {
        toType = req.body.planType;
        const clash = await UserEntitlement.findOne({
          user: ent.user,
          planType: toType,
          _id: { $ne: ent._id },
        }).select('_id expiresAt');
        if (clash) {
          const label = toType === 'reclub_unlimited' ? '任打 Reclub' : '非繁忙時間';
          return res.status(409).json({
            message: `此用戶已有「${label}」月卡。同一類型只可保留一張，請先調整或終止另一張。`,
          });
        }
        const plan = await MonthlyPassPlan.findOne({ type: toType });
        ent.planType = toType;
        ent.plan = plan?._id || null;
      }

      if (req.body.expiresAt) {
        const expiresAt = new Date(req.body.expiresAt);
        if (Number.isNaN(expiresAt.getTime())) {
          return res.status(400).json({ message: '到期日無效' });
        }
        ent.expiresAt = expiresAt;
      }

      const fromLabel = fromType === 'reclub_unlimited' ? '任打 Reclub' : '非繁忙時間';
      const toLabel = toType === 'reclub_unlimited' ? '任打 Reclub' : '非繁忙時間';
      const autoNote =
        fromType !== toType
          ? `管理員將月卡由「${fromLabel}」改為「${toLabel}」`
          : '管理員修改月卡完結日';
      ent.note = String(req.body.note || autoNote).trim().slice(0, 200);
      ent.adjustedBy = adminId;
      await ent.save();

      const populated = await UserEntitlement.findById(ent._id)
        .populate('plan', 'name type')
        .populate('user', 'name email')
        .lean();

      res.json({ message: '已更新月卡', entitlement: populated });
    } catch (error) {
      console.error('patch entitlement:', error);
      res.status(500).json({ message: error.message || '服務器錯誤' });
    }
  }
);

// @route   PATCH /api/monthly-pass-plans/:id
router.patch(
  '/:id',
  [
    auth,
    adminAuth,
    body('name').optional().trim().isLength({ min: 1, max: 80 }),
    body('description').optional().trim().isLength({ max: 500 }),
    body('price').optional().isFloat({ min: 0 }),
    body('durationDays').optional().isInt({ min: 1, max: 3660 }),
    body('offPeakStart').optional().trim(),
    body('offPeakEnd').optional().trim(),
    body('allowedWeekdays').optional().isArray(),
    body('excludeHolidays').optional().isBoolean(),
    body('isActive').optional().isBoolean(),
    body('sortOrder').optional().isInt({ min: 0 }),
  ],
  async (req, res) => {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        return res.status(400).json({ message: errors.array()[0].msg });
      }
      if (!mongoose.isValidObjectId(req.params.id)) {
        return res.status(400).json({ message: '無效 ID' });
      }
      const plan = await MonthlyPassPlan.findById(req.params.id);
      if (!plan) return res.status(404).json({ message: '月卡方案不存在' });

      if (req.body.name != null) plan.name = String(req.body.name).trim();
      if (req.body.description != null) {
        plan.description = String(req.body.description).trim();
      }
      if (req.body.price != null) plan.price = Number(req.body.price);
      if (req.body.durationDays != null) {
        plan.durationDays = Number(req.body.durationDays);
      }
      if (req.body.sortOrder != null) plan.sortOrder = Number(req.body.sortOrder);
      if (typeof req.body.isActive === 'boolean') plan.isActive = req.body.isActive;

      if (plan.type === 'off_peak') {
        if (req.body.offPeakStart != null) {
          const v = String(req.body.offPeakStart).trim();
          if (!isValidHhMm(v)) {
            return res.status(400).json({ message: '非繁忙開始時間格式須為 HH:mm' });
          }
          plan.offPeakStart = v;
        }
        if (req.body.offPeakEnd != null) {
          const v = String(req.body.offPeakEnd).trim();
          if (!isValidHhMm(v)) {
            return res.status(400).json({ message: '非繁忙結束時間格式須為 HH:mm' });
          }
          plan.offPeakEnd = v;
        }
        if (req.body.allowedWeekdays != null) {
          const days = normalizeAllowedWeekdays(req.body.allowedWeekdays);
          if (!days.length) {
            return res.status(400).json({ message: '請至少勾選一個可用星期' });
          }
          plan.allowedWeekdays = days;
        }
        if (typeof req.body.excludeHolidays === 'boolean') {
          plan.excludeHolidays = req.body.excludeHolidays;
        }
      }

      await plan.save();
      res.json({ plan, message: '已更新月卡方案' });
    } catch (error) {
      console.error('update monthly pass plan:', error);
      res.status(500).json({ message: '服務器錯誤' });
    }
  }
);

module.exports = router;
