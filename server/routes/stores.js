const express = require('express');
const crypto = require('crypto');
const { body, validationResult } = require('express-validator');
const Store = require('../models/Store');
const Court = require('../models/Court');
const { auth, adminAuth, platformAdminAuth } = require('../middleware/auth');
const path = require('path');
const { canAccessStore } = require('../utils/tenantAccess');
const { normalizeDomain } = require('../utils/tenantResolver');
const { HK_DISTRICTS, isValidDistrict } = require('../utils/hkDistricts');
const {
  storeLogoUpload,
  processStoreLogo,
  storeBannerUpload,
  processStoreBanner,
  deleteFile,
} = require('../middleware/upload');

const router = express.Router();

function duplicateKeyMessage(error) {
  const key = Object.keys(error.keyPattern || {})[0] || '';
  if (key === 'adminDomain') return '後台域名已被其他店鋪使用';
  if (key === 'consumerDomain') return '前台域名已被其他店鋪使用';
  if (key === 'slug') return 'slug 已存在';
  if (key.includes('openApi')) return 'Open API 金鑰衝突，請重新產生';
  return '資料與現有店鋪衝突（可能是 slug 或域名重複）';
}

/** 空域名改為 unset，避免 sparse unique 把 null 當成可碰撞值 */
function applyDomainFields(update, unset = {}) {
  if (Object.prototype.hasOwnProperty.call(update, 'adminDomain')) {
    const v = update.adminDomain ? normalizeDomain(update.adminDomain) : null;
    if (v) update.adminDomain = v;
    else {
      delete update.adminDomain;
      unset.adminDomain = 1;
    }
  }
  if (Object.prototype.hasOwnProperty.call(update, 'consumerDomain')) {
    const v = update.consumerDomain ? normalizeDomain(update.consumerDomain) : null;
    if (v) update.consumerDomain = v;
    else {
      delete update.consumerDomain;
      unset.consumerDomain = 1;
    }
  }
  if (Object.prototype.hasOwnProperty.call(update, 'openApiKey')) {
    const key = update.openApiKey ? String(update.openApiKey).trim() : '';
    if (key) update.openApiKey = key;
    else {
      delete update.openApiKey;
      unset.openApiKey = 1;
    }
  }
  return unset;
}

// @route   GET /api/stores
// @desc    取得上線店鋪（預約選店用）
// @access  Public
router.get('/', async (req, res) => {
  try {
    const stores = await Store.find({ isActive: true })
      .sort({ sortOrder: 1, name: 1 })
      .select('name slug address phone district operatingHours sortOrder enableHikAccess enableRecharge enableVipDiscount enableSoloAddon isChainStore allianceEnabled bookingPolicies platformFeePercent playerReviews');
    res.json({ stores });
  } catch (error) {
    console.error('獲取店鋪列表錯誤:', error);
    res.status(500).json({ message: '服務器錯誤，請稍後再試' });
  }
});

// @route   GET /api/stores/admin/all
// @desc    管理員取得全部店鋪
// @access  Private (Admin)
router.get('/admin/all', [auth, adminAuth], async (req, res) => {
  try {
    const filter = {};
    if (!req.tenantAccess?.isPlatformAdmin) {
      const ids = req.tenantAccess?.managedStoreIds || [];
      filter._id = { $in: ids };
    }
    const stores = await Store.find(filter).sort({ sortOrder: 1, name: 1 });
    res.json({ stores });
  } catch (error) {
    console.error('獲取店鋪列表錯誤:', error);
    res.status(500).json({ message: '服務器錯誤，請稍後再試' });
  }
});

// @route   POST /api/stores
// @desc    建立店鋪
// @access  Private (Admin)
router.post('/', [
  auth,
  platformAdminAuth,
  body('name').trim().notEmpty().withMessage('店鋪名稱不能為空'),
  body('slug').trim().notEmpty().withMessage('slug 不能為空'),
  body('address').trim().notEmpty().withMessage('地址不能為空'),
  body('district').optional({ nullable: true }).custom((v) => {
    if (!isValidDistrict(v)) throw new Error('請選擇有效的香港區域');
    return true;
  }),
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ message: '輸入驗證失敗', errors: errors.array() });
    }
    const payload = { ...req.body, slug: String(req.body.slug).trim().toLowerCase() };
    if (!payload.district) payload.district = null;
    if (payload.allianceEnabled && !payload.district) {
      return res.status(400).json({ message: '加盟店鋪必須設定地區（香港 18 區）' });
    }
    if (payload.adminDomain) payload.adminDomain = normalizeDomain(payload.adminDomain);
    else delete payload.adminDomain;
    if (payload.consumerDomain) payload.consumerDomain = normalizeDomain(payload.consumerDomain);
    else delete payload.consumerDomain;
    if (!payload.openApiKey) delete payload.openApiKey;
    const store = await Store.create(payload);
    res.status(201).json({ message: '店鋪建立成功', store });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(400).json({ message: duplicateKeyMessage(error) });
    }
    console.error('建立店鋪錯誤:', error);
    res.status(500).json({ message: '服務器錯誤，請稍後再試' });
  }
});

// @route   POST /api/stores/:id/regenerate-open-api-key
// @desc    重新產生店鋪 Open API 金鑰（暫停：需 OPEN_API_ENABLED=true）
// @access  Private (Admin)
router.post('/:id/regenerate-open-api-key', [auth, platformAdminAuth], async (req, res) => {
  try {
    const { openApiEnabled } = require('../config/platformFeatures');
    if (!openApiEnabled) {
      return res.status(503).json({
        message: 'Open API 暫未開放',
        code: 'OPEN_API_DISABLED',
      });
    }
    const openApiKey = `pk_${crypto.randomBytes(24).toString('base64url')}`;
    const store = await Store.findByIdAndUpdate(
      req.params.id,
      { openApiKey, openApiEnabled: true },
      { new: true, runValidators: true }
    );
    if (!store) return res.status(404).json({ message: '店鋪不存在' });
    res.json({
      message: 'Open API 金鑰已重新產生',
      openApiKey,
      store,
    });
  } catch (error) {
    console.error('產生 Open API 金鑰錯誤:', error);
    res.status(500).json({ message: '服務器錯誤，請稍後再試' });
  }
});

// @route   PUT /api/stores/:id
// @desc    更新店鋪
// @access  Private (Admin)
router.put('/:id', [auth, adminAuth], async (req, res) => {
  try {
    const existing = await Store.findById(req.params.id);
    if (!existing) return res.status(404).json({ message: '店鋪不存在' });
    if (!canAccessStore(req.tenantAccess, existing._id)) {
      return res.status(403).json({ message: '無權限編輯此店鋪' });
    }

    const update = { ...req.body };
    // 前端表單多餘欄位，勿寫入 Store schema
    delete update.brandingDisplayName;
    delete update.brandingTagline;
    delete update.brandingIntro;
    delete update.brandingLogoUrl;
    delete update.brandingBannerUrl;
    delete update.brandingPrimaryColor;

    if (!req.tenantAccess?.isPlatformAdmin) {
      delete update.allianceEnabled;
      delete update.subscriptionPlan;
      delete update.adminDomain;
      delete update.consumerDomain;
      delete update.openApiKey;
      delete update.openApiEnabled;
      delete update.premiumListing;
    }
    if (update.slug) update.slug = String(update.slug).trim().toLowerCase();

    const unset = applyDomainFields(update);

    if (update.district !== undefined) {
      if (!isValidDistrict(update.district)) {
        return res.status(400).json({ message: '請選擇有效的香港區域' });
      }
      update.district = update.district || null;
    }
    if (update.areaLabel !== undefined) {
      update.areaLabel = String(update.areaLabel || '').trim().slice(0, 60);
    }
    if (update.displayListPrice !== undefined) {
      const n = update.displayListPrice;
      update.displayListPrice =
        n === '' || n == null || Number.isNaN(Number(n)) ? null : Math.max(0, Number(n));
    }
    if (update.displayPromoPrice !== undefined) {
      const n = update.displayPromoPrice;
      update.displayPromoPrice =
        n === '' || n == null || Number.isNaN(Number(n)) ? null : Math.max(0, Number(n));
    }
    if (update.venueFacilities && typeof update.venueFacilities === 'object') {
      const { sanitizeFeatureTags } = require('../constants/venueFeatureTags');
      update.venueFacilities = {
        ...update.venueFacilities,
        featureTags: sanitizeFeatureTags(update.venueFacilities.featureTags),
        parkingMapUrl: String(update.venueFacilities.parkingMapUrl || '').trim().slice(0, 500),
        parkingMapLabel: String(update.venueFacilities.parkingMapLabel || '').trim().slice(0, 80),
      };
    }
    if (update.branding && typeof update.branding === 'object' && update.branding.galleryImages !== undefined) {
      const imgs = Array.isArray(update.branding.galleryImages)
        ? update.branding.galleryImages
            .map((u) => String(u || '').trim())
            .filter(Boolean)
            .slice(0, 12)
        : [];
      update.branding = { ...update.branding, galleryImages: imgs };
    }
    if (update.allianceEnabled === true || (update.allianceEnabled === undefined && existing.allianceEnabled)) {
      const merged = { ...existing.toObject(), ...update };
      if (Object.keys(unset).length) {
        for (const k of Object.keys(unset)) merged[k] = null;
      }
      if (merged.allianceEnabled && !merged.district) {
        return res.status(400).json({ message: '加盟店鋪必須設定地區（香港 18 區）' });
      }
    }
    if (update.allianceEnabled === false && existing.allianceEnabled) {
      const hasDomains =
        update.adminDomain ||
        existing.adminDomain ||
        update.consumerDomain ||
        existing.consumerDomain;
      if (hasDomains && !unset.adminDomain && !unset.consumerDomain) {
        return res.status(400).json({
          message: '已設定 SaaS 域名的加盟店鋪不可直接退出聯盟，請先清除域名設定',
        });
      }
    }

    const mongoUpdate = { $set: update };
    if (Object.keys(unset).length) mongoUpdate.$unset = unset;

    const store = await Store.findByIdAndUpdate(req.params.id, mongoUpdate, {
      new: true,
      runValidators: true,
    });
    if (!store) return res.status(404).json({ message: '店鋪不存在' });
    res.json({ message: '店鋪更新成功', store });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(400).json({ message: duplicateKeyMessage(error) });
    }
    if (error.name === 'ValidationError') {
      const first = Object.values(error.errors || {})[0];
      return res.status(400).json({ message: first?.message || '輸入驗證失敗' });
    }
    console.error('更新店鋪錯誤:', error);
    res.status(500).json({ message: '服務器錯誤，請稍後再試' });
  }
});

// @route   POST /api/stores/:id/upload-logo
// @desc    上傳店鋪 Logo
// @access  Private (Admin)
router.post('/:id/upload-logo', [
  auth,
  adminAuth,
  storeLogoUpload.single('logo'),
  processStoreLogo,
], async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ message: '請選擇要上傳的 Logo 圖片' });
    }

    const store = await Store.findById(req.params.id);
    if (!store) {
      await deleteFile(req.file.path);
      return res.status(404).json({ message: '店鋪不存在' });
    }
    if (!canAccessStore(req.tenantAccess, store._id)) {
      await deleteFile(req.file.path);
      return res.status(403).json({ message: '無權限編輯此店鋪' });
    }

    const oldLogoUrl = store.branding?.logoUrl || '';
    const logoUrl = `/uploads/stores/${req.file.filename}`;

    if (!store.branding) store.branding = {};
    store.branding.logoUrl = logoUrl;
    await store.save();

    if (oldLogoUrl.startsWith('/uploads/stores/')) {
      const oldPath = path.join(__dirname, '../..', oldLogoUrl);
      await deleteFile(oldPath);
    }

    res.json({
      message: 'Logo 上傳成功',
      logoUrl,
      store,
    });
  } catch (error) {
    console.error('上傳店鋪 Logo 錯誤:', error);
    if (req.file) {
      await deleteFile(req.file.path);
    }
    res.status(500).json({ message: '服務器錯誤，請稍後再試' });
  }
});

// @route   POST /api/stores/:id/upload-banner
// @desc    上傳店鋪公開頁 Banner
// @access  Private (Admin／店鋪 admin)
router.post('/:id/upload-banner', [
  auth,
  adminAuth,
  storeBannerUpload.single('banner'),
  processStoreBanner,
], async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ message: '請選擇要上傳的 Banner 圖片' });
    }

    const store = await Store.findById(req.params.id);
    if (!store) {
      await deleteFile(req.file.path);
      return res.status(404).json({ message: '店鋪不存在' });
    }
    if (!canAccessStore(req.tenantAccess, store._id)) {
      await deleteFile(req.file.path);
      return res.status(403).json({ message: '無權限編輯此店鋪' });
    }

    const oldBannerUrl = store.branding?.bannerUrl || '';
    const bannerUrl = `/uploads/stores/${req.file.filename}`;

    if (!store.branding) store.branding = {};
    store.branding.bannerUrl = bannerUrl;
    await store.save();

    if (oldBannerUrl.startsWith('/uploads/stores/')) {
      const oldPath = path.join(__dirname, '../..', oldBannerUrl);
      await deleteFile(oldPath);
    }

    res.json({
      message: 'Banner 上傳成功',
      bannerUrl,
      store,
    });
  } catch (error) {
    console.error('上傳店鋪 Banner 錯誤:', error);
    if (req.file) {
      await deleteFile(req.file.path);
    }
    res.status(500).json({ message: '服務器錯誤，請稍後再試' });
  }
});

// @route   POST /api/stores/:id/upload-gallery
// @desc    上傳店鋪公開頁圖片列表（追加一張，最多 12）
// @access  Private (Admin／店鋪 admin)
router.post('/:id/upload-gallery', [
  auth,
  adminAuth,
  storeBannerUpload.single('gallery'),
  processStoreBanner,
], async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ message: '請選擇要上傳的圖片' });
    }

    const store = await Store.findById(req.params.id);
    if (!store) {
      await deleteFile(req.file.path);
      return res.status(404).json({ message: '店鋪不存在' });
    }
    if (!canAccessStore(req.tenantAccess, store._id)) {
      await deleteFile(req.file.path);
      return res.status(403).json({ message: '無權限編輯此店鋪' });
    }

    if (!store.branding) store.branding = {};
    const list = Array.isArray(store.branding.galleryImages)
      ? [...store.branding.galleryImages]
      : [];
    if (list.length >= 12) {
      await deleteFile(req.file.path);
      return res.status(400).json({ message: '圖片列表最多 12 張' });
    }

    const imageUrl = `/uploads/stores/${req.file.filename}`;
    list.push(imageUrl);
    store.branding.galleryImages = list;
    await store.save();

    res.json({
      message: '圖片已加入列表',
      imageUrl,
      galleryImages: list,
      store,
    });
  } catch (error) {
    console.error('上傳店鋪 Gallery 錯誤:', error);
    if (req.file) {
      await deleteFile(req.file.path);
    }
    res.status(500).json({ message: '服務器錯誤，請稍後再試' });
  }
});

// @route   DELETE /api/stores/:id/gallery
// @desc    從圖片列表移除一張（body: { imageUrl }）
// @access  Private (Admin／店鋪 admin)
router.delete('/:id/gallery', [auth, adminAuth], async (req, res) => {
  try {
    const imageUrl = String(req.body?.imageUrl || req.query?.imageUrl || '').trim();
    if (!imageUrl) {
      return res.status(400).json({ message: '請提供 imageUrl' });
    }

    const store = await Store.findById(req.params.id);
    if (!store) return res.status(404).json({ message: '店鋪不存在' });
    if (!canAccessStore(req.tenantAccess, store._id)) {
      return res.status(403).json({ message: '無權限編輯此店鋪' });
    }

    if (!store.branding) store.branding = {};
    const list = Array.isArray(store.branding.galleryImages)
      ? store.branding.galleryImages.filter((u) => u !== imageUrl)
      : [];
    store.branding.galleryImages = list;
    await store.save();

    if (imageUrl.startsWith('/uploads/stores/')) {
      const filePath = path.join(__dirname, '../..', imageUrl);
      await deleteFile(filePath);
    }

    res.json({
      message: '已移除圖片',
      galleryImages: list,
      store,
    });
  } catch (error) {
    console.error('移除店鋪 Gallery 錯誤:', error);
    res.status(500).json({ message: '服務器錯誤，請稍後再試' });
  }
});

// @route   GET /api/stores/login-brand-by-host
// @desc    依自訂域名取得登入頁白標（admin / consumer domain）
// @access  Public
router.get('/login-brand-by-host', async (req, res) => {
  try {
    const host = normalizeDomain(req.query.host);
    if (!host) {
      return res.status(400).json({ message: '請提供 host' });
    }
    const store = await Store.findOne({
      $or: [{ adminDomain: host }, { consumerDomain: host }],
    })
      .select('name slug branding isActive')
      .lean();
    if (!store) {
      return res.status(404).json({ message: '店鋪不存在' });
    }
    const b = store.branding || {};
    res.json({
      store: {
        name: store.name,
        slug: store.slug,
        branding: {
          displayName: b.displayName || store.name,
          logoUrl: b.logoUrl || '',
          primaryColor: b.primaryColor || '',
        },
      },
    });
  } catch (error) {
    console.error('依域名獲取店鋪登入品牌錯誤:', error);
    res.status(500).json({ message: '服務器錯誤，請稍後再試' });
  }
});

// @route   GET /api/stores/by-slug/:slug/login-brand
// @desc    登入頁白標（displayName、logo、主色）
// @access  Public
router.get('/by-slug/:slug/login-brand', async (req, res) => {
  try {
    const slug = String(req.params.slug).trim().toLowerCase();
    const store = await Store.findOne({ slug })
      .select('name slug branding')
      .lean();
    if (!store) {
      return res.status(404).json({ message: '店鋪不存在' });
    }
    const b = store.branding || {};
    res.json({
      store: {
        name: store.name,
        slug: store.slug,
        branding: {
          displayName: b.displayName || store.name,
          logoUrl: b.logoUrl || '',
          primaryColor: b.primaryColor || '',
        },
      },
    });
  } catch (error) {
    console.error('獲取店鋪登入品牌錯誤:', error);
    res.status(500).json({ message: '服務器錯誤，請稍後再試' });
  }
});

// @route   GET /api/stores/by-slug/:slug
// @desc    以 slug 取得上線店鋪
// @access  Public
router.get('/by-slug/:slug', async (req, res) => {
  try {
    const slug = String(req.params.slug).trim().toLowerCase();
    const forLogin = req.query.forLogin === '1' || req.query.forLogin === 'true';
    const filter = { slug };
    if (!forLogin) filter.isActive = true;
    const store = await Store.findOne(filter)
      .select(
        'name slug address latitude longitude phone district areaLabel displayListPrice displayPromoPrice allianceEnabled branding operatingHours sortOrder enableHikAccess enableRecharge enableVipDiscount enableSoloAddon isChainStore bookingPolicies platformFeePercent playerReviews venueFacilities'
      );
    if (!store) {
      return res.status(404).json({ message: '店鋪不存在' });
    }
    res.json({ store });
  } catch (error) {
    console.error('獲取店鋪錯誤:', error);
    res.status(500).json({ message: '服務器錯誤，請稍後再試' });
  }
});

// @route   GET /api/stores/:id
// @desc    單一店鋪
// @access  Public
router.get('/:id', async (req, res) => {
  try {
    const store = await Store.findById(req.params.id);
    if (!store || !store.isActive) {
      return res.status(404).json({ message: '店鋪不存在' });
    }
    res.json({ store });
  } catch (error) {
    res.status(500).json({ message: '服務器錯誤，請稍後再試' });
  }
});

module.exports = router;
