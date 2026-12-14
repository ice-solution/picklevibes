export const VIP_BOOKING_DISCOUNT_RATE = 0.8;
export const ATHLETE_PAYMENT_LINK_RATE = 0.5;

/** 付費級額外倍率（疊在 VIP 0.8 之上） */
const PAID_TIER_EXTRA_RATE: Record<string, number> = {
  silver: 0.95,
  gold: 0.9,
  platinum: 0.85,
};

const BOOKING_DISCOUNT_RATE_BY_LEVEL: Record<string, number> = {
  basic: 1,
  vip: VIP_BOOKING_DISCOUNT_RATE,
  silver: VIP_BOOKING_DISCOUNT_RATE * PAID_TIER_EXTRA_RATE.silver,
  gold: VIP_BOOKING_DISCOUNT_RATE * PAID_TIER_EXTRA_RATE.gold,
  platinum: VIP_BOOKING_DISCOUNT_RATE * PAID_TIER_EXTRA_RATE.platinum,
};

const MAX_ADVANCE_DAYS_BY_MEMBERSHIP: Record<string, number> = {
  basic: 0,
  vip: 0,
  silver: 21,
  gold: 28,
  platinum: 60,
};

const BOOKING_DISCOUNT_LABELS_ZH: Record<string, string> = {
  basic: '無折扣',
  vip: 'VIP會員8折',
  silver: '會員折扣（VIP價再9.5折）',
  gold: '會員折扣（VIP價再9折）',
  platinum: '會員折扣（VIP價再8.5折）',
  athlete: '選手／VIP 8折',
};

/**
 * 限時：第二小時按正價半價（需同 server/utils/memberBenefits.js 對齊）
 * 第 1／3／4… 小時維持 VIP 價；2026-11-19 起取代每小時 −88。
 */
const DEFAULT_VIP_EXTRA_OFF_FROM = '2026-11-19T00:00:00+08:00';
const DEFAULT_VIP_EXTRA_OFF_UNTIL = '';
export const EXTRA_OFF_LABEL_ZH = '租用2小時半價優惠';

type DiscountUser = {
  role?: string | null;
  roles?: string[] | null;
  membershipLevel?: string | null;
} | null | undefined;

function parseCampaignDate(
  raw: string | undefined,
  fallbackIso: string,
  endOfDay = false
): Date | null {
  const s = String(raw || '').trim();
  if (!s) {
    if (!fallbackIso) return null;
    return new Date(fallbackIso);
  }
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) {
    return new Date(`${s}T${endOfDay ? '23:59:59.999' : '00:00:00'}+08:00`);
  }
  const d = new Date(s);
  if (Number.isNaN(d.getTime())) {
    return fallbackIso ? new Date(fallbackIso) : null;
  }
  return d;
}

function isExtraOffDisabledByEnv(): boolean {
  const disabled = String(process.env.REACT_APP_VIP_BOOKING_EXTRA_OFF_DISABLED || '')
    .trim()
    .toLowerCase();
  if (disabled === '1' || disabled === 'true' || disabled === 'yes') return true;
  const rawPoints = process.env.REACT_APP_VIP_BOOKING_EXTRA_OFF_POINTS;
  if (rawPoints !== undefined && rawPoints !== '') {
    const points = Number(rawPoints);
    if (Number.isFinite(points) && points <= 0) return true;
  }
  return false;
}

export function getVipBookingExtraFlatOffConfig(now: Date = new Date()): {
  active: boolean;
  mode: 'second_hour_half';
} {
  if (isExtraOffDisabledByEnv()) {
    return { active: false, mode: 'second_hour_half' };
  }
  const from = parseCampaignDate(
    process.env.REACT_APP_VIP_BOOKING_EXTRA_OFF_FROM,
    DEFAULT_VIP_EXTRA_OFF_FROM,
    false
  );
  const untilRaw = process.env.REACT_APP_VIP_BOOKING_EXTRA_OFF_UNTIL;
  const until = parseCampaignDate(
    untilRaw === undefined || untilRaw === '' ? DEFAULT_VIP_EXTRA_OFF_UNTIL : untilRaw,
    DEFAULT_VIP_EXTRA_OFF_UNTIL,
    true
  );
  const afterFrom = !from || now >= from;
  const beforeUntil = !until || now <= until;
  return { active: afterFrom && beforeUntil, mode: 'second_hour_half' };
}

/**
 * 「第二小時正價半價」相對全單 VIP 價嘅減額。
 * vipAmount = 倍率後總價；listAmount = 正價總價。
 */
export function getVipBookingExtraFlatOff(
  user: DiscountUser,
  now: Date = new Date(),
  durationMinutes: number = 60,
  vipAmount: number = 0,
  listAmount: number = 0
): number {
  if (!hasBookingVipDiscount(user)) return 0;
  if (!getVipBookingExtraFlatOffConfig(now).active) return 0;

  const minutes = Number(durationMinutes);
  const list = Number(listAmount);
  const vip = Number(vipAmount);
  if (!(minutes > 0) || !(list > 0) || !(vip > 0)) return 0;

  const secondMins = Math.min(60, Math.max(0, minutes - 60));
  if (secondMins <= 0) return 0;

  const ratio = secondMins / minutes;
  const vipSecond = vip * ratio;
  const halfListSecond = list * ratio * 0.5;
  return Math.max(0, Math.round(vipSecond - halfListSecond));
}

export function isAthleteRole(user: DiscountUser): boolean {
  if (!user) return false;
  if (Array.isArray(user.roles) && user.roles.map((r) => String(r).toLowerCase()).includes('athlete')) {
    return true;
  }
  return String(user?.role || '').toLowerCase() === 'athlete';
}

function resolveBookingDiscountLevel(user: DiscountUser): string {
  if (!user) return 'basic';
  if (isAthleteRole(user)) return 'athlete';
  const level = String(user.membershipLevel || 'basic');
  if (level === 'vip' || level === 'silver' || level === 'gold' || level === 'platinum') {
    return level;
  }
  return 'basic';
}

export function getBookingDiscountRate(user: DiscountUser): number {
  const level = resolveBookingDiscountLevel(user);
  if (level === 'athlete') return VIP_BOOKING_DISCOUNT_RATE;
  return BOOKING_DISCOUNT_RATE_BY_LEVEL[level] ?? 1;
}

export function hasBookingVipDiscount(user: DiscountUser): boolean {
  if (!user) return false;
  return getBookingDiscountRate(user) < 1;
}

/** 僅倍率，未扣限時固定減額 */
export function applyBookingVipRateOnly(amount: number, user: DiscountUser): number {
  const n = Number(amount) || 0;
  if (!hasBookingVipDiscount(user) || n <= 0) return n;
  return Math.round(n * getBookingDiscountRate(user));
}

export function applyBookingVipDiscount(
  amount: number,
  user: DiscountUser,
  now: Date = new Date(),
  durationMinutes: number = 60
): number {
  const n = Number(amount) || 0;
  if (!hasBookingVipDiscount(user) || n <= 0) return n;
  const afterRate = applyBookingVipRateOnly(n, user);
  const extra = getVipBookingExtraFlatOff(user, now, durationMinutes, afterRate, n);
  return Math.max(0, afterRate - extra);
}

export function applyAthletePaymentLinkPrice(amount: number, user: DiscountUser): number {
  const n = Number(amount) || 0;
  if (!isAthleteRole(user) || n <= 0) return n;
  return Math.round(n * ATHLETE_PAYMENT_LINK_RATE * 100) / 100;
}

const BOOKING_ADVANCE_ROLES = new Set(['user', 'coach', 'athlete', 'admin']);

export function resolveMaxAdvanceDays(
  user: DiscountUser,
  maxAdvanceDaysByRole: Record<string, number> = {}
): number {
  const roles =
    Array.isArray(user?.roles) && user!.roles!.length
      ? user!.roles!.map((r) => String(r).toLowerCase())
      : [String(user?.role || 'user').toLowerCase()];
  let roleDays = Number(maxAdvanceDaysByRole.user ?? 7) || 7;
  for (const role of roles) {
    if (!BOOKING_ADVANCE_ROLES.has(role)) continue;
    const d = Number(maxAdvanceDaysByRole[role] ?? 0) || 0;
    if (d > roleDays) roleDays = d;
  }
  const level = String(user?.membershipLevel || 'basic');
  const membershipDays = Number(MAX_ADVANCE_DAYS_BY_MEMBERSHIP[level] || 0) || 0;
  return Math.min(365, Math.max(1, Math.max(roleDays, membershipDays)));
}

export function membershipLevelLabelZh(level?: string | null): string {
  switch (level) {
    case 'vip':
      return 'VIP會員';
    case 'silver':
      return 'SILVER 銀級';
    case 'gold':
      return 'GOLD 金級';
    case 'platinum':
      return 'PLATINUM 白金級';
    case 'premium':
      return '高級會員';
    default:
      return '普通會員';
  }
}

export function bookingMembershipDiscountLabelZh(user: DiscountUser, durationMinutes = 60): string {
  const level = resolveBookingDiscountLevel(user);
  const base = BOOKING_DISCOUNT_LABELS_ZH[level] || BOOKING_DISCOUNT_LABELS_ZH.basic;
  if (
    hasBookingVipDiscount(user) &&
    getVipBookingExtraFlatOffConfig(new Date()).active &&
    Number(durationMinutes) > 60
  ) {
    return `${base}，${EXTRA_OFF_LABEL_ZH}`;
  }
  return base;
}

export function membershipDiscountLabelZh(level?: string | null): string {
  switch (level) {
    case 'vip':
      return '場租 VIP 8 折';
    case 'silver':
      return '場租：VIP 價再 9.5 折';
    case 'gold':
      return '場租：VIP 價再 9 折';
    case 'platinum':
      return '場租：VIP 價再 8.5 折';
    default:
      return '無場租折扣';
  }
}

/** 會籍權益說明（給「我的」顯示） */
export function getMembershipPerkLines(level?: string | null): string[] {
  const days = MAX_ADVANCE_DAYS_BY_MEMBERSHIP[String(level || 'basic')] || 0;
  const lines = [membershipDiscountLabelZh(level)];
  if (days > 0) {
    lines.push(`可提前 ${days} 日預約`);
  } else if (level === 'vip') {
    lines.push('預約天數跟一般會員身份（可再升級銀／金／白金延長）');
  }
  if (level === 'silver' || level === 'gold' || level === 'platinum') {
    lines.push('到期後自動回到 VIP 常駐');
  } else if (level === 'vip') {
    lines.push('註冊 VIP；到期前系統會自動續期');
  }
  return lines;
}

export function formatMembershipExpiryZh(
  expiry?: string | Date | null,
  level?: string | null
): string {
  if (!expiry) {
    if (level === 'vip') return '有效（自動續期）';
    if (level === 'silver' || level === 'gold' || level === 'platinum') return '未設定到期日';
    return '—';
  }
  const d = new Date(expiry);
  if (Number.isNaN(d.getTime())) return '—';
  const dateStr = d.toLocaleDateString('zh-TW', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  const now = new Date();
  if (d < now) return `已於 ${dateStr} 到期`;
  if (level === 'vip') return `有效至 ${dateStr}（到期前自動續期）`;
  return `有效至 ${dateStr}`;
}
