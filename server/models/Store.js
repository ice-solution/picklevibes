const mongoose = require('mongoose');
const { HK_DISTRICTS } = require('../utils/hkDistricts');
const { VENUE_FEATURE_TAG_IDS } = require('../constants/venueFeatureTags');

const dayHoursSchema = {
  start: { type: String, default: '08:00' },
  end: { type: String, default: '23:00' },
  isOpen: { type: Boolean, default: true },
};

const storeSchema = new mongoose.Schema({
  name: {
    type: String,
    required: [true, '店鋪名稱為必填項目'],
    trim: true,
    maxlength: [80, '店鋪名稱不能超過80個字符'],
  },
  slug: {
    type: String,
    required: true,
    unique: true,
    trim: true,
    lowercase: true,
  },
  address: {
    type: String,
    required: [true, '地址為必填項目'],
    trim: true,
    maxlength: [200, '地址不能超過200個字符'],
  },
  /** 可選：搜尋距離排序用（WGS84） */
  latitude: {
    type: Number,
    default: null,
    min: [-90, '緯度無效'],
    max: [90, '緯度無效'],
  },
  longitude: {
    type: Number,
    default: null,
    min: [-180, '經度無效'],
    max: [180, '經度無效'],
  },
  /** 香港 18 區（PickCourt 聯盟搜尋用） */
  district: {
    type: String,
    trim: true,
    default: null,
    validate: {
      validator(value) {
        return value == null || value === '' || HK_DISTRICTS.includes(value);
      },
      message: '請選擇有效的香港區域',
    },
  },
  phone: {
    type: String,
    trim: true,
    default: '',
  },
  operatingHours: {
    monday: dayHoursSchema,
    tuesday: dayHoursSchema,
    wednesday: dayHoursSchema,
    thursday: dayHoursSchema,
    friday: dayHoursSchema,
    saturday: dayHoursSchema,
    sunday: dayHoursSchema,
  },
  sortOrder: {
    type: Number,
    default: 0,
  },
  isActive: {
    type: Boolean,
    default: true,
  },
  /** 外部 Open Booking API（每店獨立金鑰） */
  openApiEnabled: {
    type: Boolean,
    default: false,
  },
  openApiKey: {
    type: String,
    default: null,
    trim: true,
  },
  /** PickCourt 聯盟：是否在聯盟平台展示／供應預約 */
  allianceEnabled: {
    type: Boolean,
    default: false,
  },
  /** SaaS：店鋪後台域名（例 admin.venue.com） */
  adminDomain: {
    type: String,
    default: null,
    trim: true,
    lowercase: true,
  },
  /** SaaS：店鋪前台域名（可選） */
  consumerDomain: {
    type: String,
    default: null,
    trim: true,
    lowercase: true,
  },
  /** SaaS 訂閱方案 */
  subscriptionPlan: {
    type: String,
    enum: ['starter', 'pro', 'enterprise'],
    default: 'starter',
  },
  branding: {
    displayName: { type: String, trim: true, default: '' },
    tagline: { type: String, trim: true, default: '' },
    intro: { type: String, trim: true, default: '' },
    logoUrl: { type: String, trim: true, default: '' },
    /** 公開頁 /:slug hero banner */
    bannerUrl: { type: String, trim: true, default: '' },
    primaryColor: { type: String, trim: true, default: '' },
    /** 公開頁 Banner 下方圖片列表（最多 12 張） */
    galleryImages: {
      type: [{ type: String, trim: true }],
      default: [],
      validate: {
        validator(arr) {
          return !arr || arr.length <= 12;
        },
        message: '圖片列表最多 12 張',
      },
    },
  },
  /**
   * 公開列表用「大概位置」（唔出門牌；詳情頁先顯示 address）
   */
  areaLabel: {
    type: String,
    trim: true,
    maxlength: [60, '大概位置不能超過60個字符'],
    default: '',
  },
  /** 店主手填展示價（HK$／小時起）；非即時格價 */
  displayListPrice: {
    type: Number,
    min: 0,
    default: null,
  },
  displayPromoPrice: {
    type: Number,
    min: 0,
    default: null,
  },
  /**
   * 公開場地設施（Trip.com 式圖示清單 + 固定特色標籤）
   * 三大重點：浴室、更衣室、樓底；featureTags 為可篩選分類；extras 進階自訂。
   */
  venueFacilities: {
    hasBathroom: {
      type: String,
      enum: ['', 'yes', 'no'],
      default: '',
    },
    hasChangingRoom: {
      type: String,
      enum: ['', 'yes', 'no'],
      default: '',
    },
    ceilingHeightMeters: {
      type: Number,
      min: 0,
      max: 50,
      default: null,
    },
    /** 自由文案（有則優於數字顯示，例「約 7–8 米」） */
    ceilingHeightLabel: {
      type: String,
      trim: true,
      maxlength: [40, '樓底說明不能超過40個字符'],
      default: '',
    },
    featureTags: [
      {
        type: String,
        enum: VENUE_FEATURE_TAG_IDS,
      },
    ],
    /** 鄰近停車場：地圖／place 連結（詳情頁可點） */
    parkingMapUrl: {
      type: String,
      trim: true,
      maxlength: [500, '停車場地圖連結過長'],
      default: '',
    },
    parkingMapLabel: {
      type: String,
      trim: true,
      maxlength: [80, '停車場說明不能超過80個字符'],
      default: '',
    },
    extras: [
      {
        label: {
          type: String,
          trim: true,
          maxlength: [40, '設施名稱不能超過40個字符'],
        },
        category: {
          type: String,
          trim: true,
          maxlength: [40, '分類名稱不能超過40個字符'],
          default: '',
        },
        highlight: { type: Boolean, default: false },
      },
    ],
  },
  enableHikAccess: {
    type: Boolean,
    default: false,
  },
  /** 是否開放會員自助充值到該店積分（平台充值／管理員手動充值不受影響） */
  enableRecharge: {
    type: Boolean,
    default: true,
  },
  /**
   * @deprecated PickCourt 結帳已全面停用 VIP 8 折；此旗標保留相容，唔再生效。
   * 價錢改由時段正價／優惠價（唔填優惠＝收正價）。
   */
  enableVipDiscount: {
    type: Boolean,
    default: false,
  },
  /** 是否開放比賽場加購單人場（額外服務） */
  enableSoloAddon: {
    type: Boolean,
    default: false,
  },
  /**
   * PickCourt Premium：付費廣告位（首頁橫滑／搜尋置頂標）
   */
  premiumListing: {
    enabled: { type: Boolean, default: false },
    until: { type: Date, default: null },
    sortOrder: { type: Number, default: 0 },
    badge: { type: String, trim: true, default: '廣告' },
    headline: { type: String, trim: true, default: '' },
  },
  /**
   * 連鎖店：店鋪 admin 用戶管理可看全部會員，
   * 不受「必須曾在本店預約」限制；
   * 遠端價目視為已含 VIP，唔再套 8 折。
   */
  isChainStore: {
    type: Boolean,
    default: false,
  },
  /** 預約確認頁／電郵：取消政策、重要提醒、場地使用須知（可後台編輯） */
  bookingPolicies: {
    cancellationText: { type: String, trim: true, default: '' },
    importantRemindersText: { type: String, trim: true, default: '' },
    usageNoticeText: { type: String, trim: true, default: '' },
  },
  /**
   * 球員評價（Admin／店主填寫；會員自行評分日後再開）
   * 評分 UI 暫可隱藏；有資料先顯示。
   */
  playerReviews: {
    overallScore: { type: Number, min: 0, max: 10, default: null },
    overallLabel: { type: String, trim: true, default: '' },
    categories: [
      {
        key: { type: String, trim: true },
        label: { type: String, trim: true },
        score: { type: Number, min: 0, max: 10 },
      },
    ],
    summaryText: { type: String, trim: true, default: '' },
    categorySummaries: [
      {
        title: { type: String, trim: true },
        reviewCount: { type: Number, default: 0 },
        text: { type: String, trim: true, default: '' },
      },
    ],
    updatedAt: { type: Date, default: null },
  },
  /**
   * 平台向該店收取的抽成％（店充值 + 積分預約場地）
   * 同時用作消費者「平台服務費」％（基數＝優惠後場租）
   * 0 = 不抽成／不收服務費
   */
  platformFeePercent: {
    type: Number,
    default: 0,
    min: 0,
    max: 100,
  },
  /** 門禁廠商：hik（海康）| dahua（大華） */
  accessControlVendor: {
    type: String,
    enum: ['hik', 'dahua'],
    default: 'hik',
  },
  hikKey: { type: String, default: null },
  hikSecret: { type: String, default: null },
  hikAccessLevelId: { type: String, default: null },
  /** 大華門禁（本機 CGI + HTTP 自動上傳，型號如 DHI-ASI3213A-W） */
  dahuaDeviceModel: { type: String, default: 'DHI-ASI3213A-W' },
  dahuaDeviceHost: { type: String, default: null },
  dahuaDeviceUser: { type: String, default: 'admin' },
  dahuaDevicePassword: { type: String, default: null },
  dahuaHttpPort: { type: Number, default: 80 },
  dahuaUseHttps: { type: Boolean, default: false },
  /** openDoor CGI channel（通常 1） */
  dahuaDoorChannel: { type: Number, default: 1 },
  /** 用戶門權限 Doors[0] 索引（此型號通常 0） */
  dahuaDoorIndex: { type: Number, default: 0 },
  /** 設備序號，webhook 用 SN 對應店鋪 */
  dahuaDeviceSerial: { type: String, default: null },
  dahuaPreBufferMinutes: { type: Number, default: 15 },
  dahuaPostBufferMinutes: { type: Number, default: 15 },
  /** 預約時是否 CGI 寫入限時密碼（QR webhook 為主；密碼作後備） */
  dahuaEnrollPassword: { type: Boolean, default: true },
  /** 可選：覆寫 QR HMAC secret（預設 DAHUA_QR_SECRET / JWT_SECRET） */
  dahuaQrSecret: { type: String, default: null },
  /** @deprecated 舊 openapi 欄位，保留相容 */
  dahuaClientId: { type: String, default: null },
  dahuaClientSecret: { type: String, default: null },
  /** Tuya 智能家居（店鋪級 API 憑證，設備綁在 Court） */
  enableTuyaAutomation: {
    type: Boolean,
    default: false,
  },
  tuyaAccessKey: { type: String, default: null },
  tuyaSecretKey: { type: String, default: null },
  tuyaBaseUrl: {
    type: String,
    default: 'https://openapi.tuyacn.com',
  },
  /** 預約自動開關參數（Phase 2 排程用） */
  tuyaPreBufferMinutes: { type: Number, default: 15, min: 0, max: 120 },
  tuyaPostBufferMinutes: { type: Number, default: 15, min: 0, max: 120 },
  tuyaMergeGapMinutes: { type: Number, default: 0, min: 0, max: 60 },
  /**
   * Tuya 控制區：設備綁在控制區，場地指派到控制區。
   * 任一關聯場地有預約燈光時段 → 控制區內設備應開（OR 邏輯）。
   */
  tuyaZones: [{
    name: {
      type: String,
      trim: true,
      default: '控制區',
    },
    enabled: {
      type: Boolean,
      default: true,
    },
    devices: [{
      deviceId: { type: String, required: true, trim: true },
      label: { type: String, trim: true, default: '設備' },
      switchCode: { type: String, trim: true, default: 'switch_1' },
      enabled: { type: Boolean, default: true },
    }],
    courtIds: [{
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Court',
    }],
  }],
}, {
  timestamps: true,
});

storeSchema.index({ isActive: 1, sortOrder: 1 });
storeSchema.index({ openApiEnabled: 1, openApiKey: 1 }, { sparse: true });
storeSchema.index({ allianceEnabled: 1, isActive: 1 });
storeSchema.index({ district: 1, allianceEnabled: 1, isActive: 1 });
// 僅對真正有值的域名做唯一約束；null / 缺欄位不佔索引（避免多店 adminDomain:null 互撞）
storeSchema.index(
  { adminDomain: 1 },
  {
    unique: true,
    partialFilterExpression: { adminDomain: { $type: 'string' } },
    name: 'adminDomain_1_partial',
  }
);
storeSchema.index(
  { consumerDomain: 1 },
  {
    unique: true,
    partialFilterExpression: { consumerDomain: { $type: 'string' } },
    name: 'consumerDomain_1_partial',
  }
);

storeSchema.pre('save', function normalizeTenantDomains(next) {
  const { normalizeDomain } = require('../utils/tenantResolver');
  if (this.adminDomain) this.adminDomain = normalizeDomain(this.adminDomain);
  if (this.consumerDomain) this.consumerDomain = normalizeDomain(this.consumerDomain);
  if (this.adminDomain === '') this.adminDomain = null;
  if (this.consumerDomain === '') this.consumerDomain = null;
  next();
});

module.exports = mongoose.model('Store', storeSchema);
