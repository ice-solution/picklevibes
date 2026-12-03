import { PLATFORM_DOMAIN, PLATFORM_EMAIL, PLATFORM_NAME, PLATFORM_URL } from './platformBrand';

/** PickCourt 法律／合規公開頁（預留 slug，避免與店鋪衝突） */
export const LEGAL_PATHS = {
  privacy: '/privacy',
  terms: '/terms',
  refund: '/refund',
  cookies: '/cookies',
  safeguards: '/legal',
} as const;

/** nameKey → i18n `pc.legalNav.*` */
export const LEGAL_NAV = [
  { nameKey: 'pc.legalNav.privacy', href: LEGAL_PATHS.privacy },
  { nameKey: 'pc.legalNav.terms', href: LEGAL_PATHS.terms },
  { nameKey: 'pc.legalNav.refund', href: LEGAL_PATHS.refund },
  { nameKey: 'pc.legalNav.cookies', href: LEGAL_PATHS.cookies },
  { nameKey: 'pc.legalNav.safeguards', href: LEGAL_PATHS.safeguards },
] as const;

/** @deprecated 改用 i18n `pc.legalNav.lastUpdatedValue` */
export const LEGAL_LAST_UPDATED = '2026年12月';

/**
 * 平台營運者資訊（對外披露）
 * 若日後有正式商業登記名稱／編號，請只改此檔。
 */
export const PLATFORM_OPERATOR = {
  brandName: PLATFORM_NAME,
  legalName: 'PickCourt',
  tradingAs: 'PickCourt 聯盟式匹克球平台',
  region: '香港特別行政區',
  website: PLATFORM_URL.replace(/\/$/, ''),
  domain: PLATFORM_DOMAIN,
  email: PLATFORM_EMAIL,
  /** 私隱／刪除資料／取消直銷 */
  privacyEmail: PLATFORM_EMAIL,
  supportEmail: PLATFORM_EMAIL,
  unsubscribeMailto: `mailto:${PLATFORM_EMAIL}?subject=${encodeURIComponent('取消直銷／電子通訊')}&body=${encodeURIComponent(
    '請取消向本人發送直接促銷或電子通訊。\n姓名：\n註冊電郵：\n電話：'
  )}`,
  deleteDataMailto: `mailto:${PLATFORM_EMAIL}?subject=${encodeURIComponent('申請刪除個人資料／帳戶')}&body=${encodeURIComponent(
    '本人申請刪除 PickCourt 帳戶及相關個人資料。\n姓名：\n註冊電郵：\n電話：\n備註：'
  )}`,
  jurisdiction: '香港特別行政區法律；香港法院具有專屬管轄權',
} as const;

export const COOKIE_CONSENT_STORAGE_KEY = 'pickcourt_cookie_consent_v1';

export type CookieConsentChoice = 'essential' | 'all' | 'rejected_optional';
