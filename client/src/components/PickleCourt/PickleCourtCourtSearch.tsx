import React, { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { i18nDateLocale } from '../../i18n';
import {
  MagnifyingGlassIcon,
  MapPinIcon,
  CalendarDaysIcon,
  ClockIcon,
  ArrowRightIcon,
  BuildingStorefrontIcon,
} from '@heroicons/react/24/outline';
import apiConfig from '../../config/api';
import {
  COURT_TYPE_BADGE_LABEL,
  COURT_TYPE_DESCRIPTIONS,
  COURT_TYPE_OPTIONS,
  HK_REGIONS,
  HK_REGION_OPTIONS,
  areaSearchKey,
  districtShortLabel,
  parseAreaParam,
  type HkRegion,
} from '../../constants/hkDistricts';
import { suggestCourtSlug } from '../../constants/courtSlug';
import { isValidBookingDate } from '../../utils/bookingRoutes';
import { resolveMediaUrl } from '../../utils/storeBrandUtils';

type SearchResult = {
  store: {
    id: string;
    name: string;
    slug: string;
    address: string;
    district?: string | null;
    areaLabel?: string | null;
    region?: string | null;
    tagline?: string | null;
    intro?: string | null;
    coverImage?: string | null;
    logoUrl?: string | null;
    bannerUrl?: string | null;
    amenities?: string[];
    policySnippet?: string | null;
    enableVipDiscount?: boolean;
    premium?: { badge?: string; headline?: string } | null;
    latitude?: number | null;
    longitude?: number | null;
  };
  court: {
    id: string;
    name: string;
    slug: string;
    number: number | string;
    type: string;
    amenities?: string[];
    image?: string | null;
  };
  available: boolean;
  startTime?: string;
  endTime?: string;
  pricing?: { totalPrice: number; slotName: string };
  bookingUrl?: string;
};

type StoreSearchGroup = {
  store: SearchResult['store'] & { latitude?: number | null; longitude?: number | null };
  availableCourtCount: number;
  priceFrom: number | null;
  distanceKm: number | null;
  courts: SearchResult[];
};

type SearchResponse = {
  query: {
    district: string;
    region: string;
    date: string;
    startTime: string;
    duration: number;
    courtType: string;
    lat?: number | null;
    lng?: number | null;
  };
  available: SearchResult[];
  byStore?: StoreSearchGroup[];
  meta: {
    storeCount: number;
    courtCount: number;
    availableCount: number;
    availableStoreCount?: number;
    sortedByDistance?: boolean;
  };
};

/** 全日 00:00–23:00（支援 24 小時店；實際營業再由後端／場地過濾） */
const ALL_TIME_OPTIONS = Array.from({ length: 24 }, (_, i) => {
  return `${String(i).padStart(2, '0')}:00`;
});

/** 香港日曆 YYYY-MM-DD（與後端 bookingDateTime 一致） */
function hkYmdFromDate(d: Date) {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Hong_Kong',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(d);
}

function todayYmd() {
  return hkYmdFromDate(new Date());
}

function maxDateYmd(days = 30) {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return hkYmdFromDate(d);
}

/** 首頁日期橫列：今日起 N 日 */
function buildDateStrip(
  days: number,
  locale: string,
  todayLabel: string
): { ymd: string; weekday: string; dayLabel: string; isToday: boolean }[] {
  const today = todayYmd();
  const out: { ymd: string; weekday: string; dayLabel: string; isToday: boolean }[] = [];
  for (let i = 0; i < days; i += 1) {
    const d = new Date();
    d.setDate(d.getDate() + i);
    const ymd = hkYmdFromDate(d);
    const parts = new Intl.DateTimeFormat(locale, {
      timeZone: 'Asia/Hong_Kong',
      weekday: 'short',
      month: 'numeric',
      day: 'numeric',
    }).formatToParts(d);
    const weekday = parts.find((p) => p.type === 'weekday')?.value || '';
    const month = parts.find((p) => p.type === 'month')?.value || '';
    const day = parts.find((p) => p.type === 'day')?.value || '';
    out.push({
      ymd,
      weekday: i === 0 ? todayLabel : weekday,
      dayLabel: `${month}/${day}`,
      isToday: ymd === today,
    });
  }
  return out;
}

/** 與 TimeSlotSelector／後端一致：開始前 15 分鐘內視作已過 */
function isStartTimePast(dateYmd: string, startTime: string, now = new Date()) {
  if (dateYmd !== hkYmdFromDate(now)) return false;
  const [hour, minute] = startTime.split(':').map(Number);
  const startMs = new Date(`${dateYmd}T${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}:00+08:00`).getTime();
  return startMs <= now.getTime() + 15 * 60 * 1000;
}

function availableTimeOptions(dateYmd: string, now = new Date()) {
  return ALL_TIME_OPTIONS.filter((t) => !isStartTimePast(dateYmd, t, now));
}

function hkHourMinute(now = new Date()) {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Hong_Kong',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(now);
  return {
    hour: Number(parts.find((p) => p.type === 'hour')?.value ?? '0'),
    minute: Number(parts.find((p) => p.type === 'minute')?.value ?? '0'),
  };
}

/** 下一個整點：16:09 → 17:00；剛好 17:00 → 17:00；23:30 → null（今日已盡） */
function nextUpcomingHour(now = new Date()): string | null {
  const { hour, minute } = hkHourMinute(now);
  const h = minute === 0 ? hour : hour + 1;
  if (h >= 24) return null;
  return `${String(h).padStart(2, '0')}:00`;
}

function firstAvailableStartTime(dateYmd: string, preferred?: string | null) {
  const opts = availableTimeOptions(dateYmd);
  if (preferred && opts.includes(preferred)) return preferred;
  return opts[0] || '';
}

/** 打開頁面預設：今日 → 而家起下一個整點；其他日期 → 10:00 */
function defaultStartTime(dateYmd: string, preferredFromUrl?: string | null) {
  if (preferredFromUrl && availableTimeOptions(dateYmd).includes(preferredFromUrl)) {
    return preferredFromUrl;
  }
  if (dateYmd === todayYmd()) {
    return firstAvailableStartTime(dateYmd, nextUpcomingHour());
  }
  if (preferredFromUrl && ALL_TIME_OPTIONS.includes(preferredFromUrl)) {
    return preferredFromUrl;
  }
  return '10:00';
}

function searchCourtSlug(item: SearchResult): string {
  if (item.court.slug?.trim()) return item.court.slug.trim().toLowerCase();
  return suggestCourtSlug(item.court.type, item.court.number);
}

/** 後端 bookingUrl 缺 court slug 時會變成 /booking/store/date（3 段），不可直接用 */
function isBrokenSearchBookingPath(pathname: string): boolean {
  const parts = pathname.replace(/^\/+/, '').split('/').filter(Boolean);
  if (parts[0] !== 'booking' || parts.length !== 3) return false;
  return isValidBookingDate(parts[2]);
}

function allianceBookingPath(item: SearchResult, query: SearchResponse['query']): string {
  const params = new URLSearchParams();
  if (query.startTime) params.set('startTime', query.startTime);
  if (query.duration) params.set('duration', String(query.duration));
  params.set('courtId', item.court.id);
  const qs = params.toString();
  const qSuffix = qs ? `?${qs}` : '';

  const courtSlug = searchCourtSlug(item);
  const canonical = `/booking/${item.store.slug}/${courtSlug}/${query.date}${qSuffix}#confirm`;

  if (item.bookingUrl) {
    try {
      const u = new URL(item.bookingUrl);
      if (!isBrokenSearchBookingPath(u.pathname)) {
        return `${u.pathname}${qs ? `?${qs}` : u.search}#confirm`;
      }
    } catch {
      if (item.bookingUrl.startsWith('/') && !isBrokenSearchBookingPath(item.bookingUrl.split('?')[0])) {
        const base = item.bookingUrl.split('?')[0];
        return `${base}${qSuffix}#confirm`;
      }
    }
  }
  return canonical;
}

/** 封面／logo 404 時顯示預設佔位，唔出破碎圖示 */
function SearchResultThumb({
  cover,
  logo,
  storeName,
}: {
  cover: string;
  logo: string;
  storeName: string;
}) {
  const { t } = useTranslation();
  const [coverFailed, setCoverFailed] = useState(false);
  const [logoFailed, setLogoFailed] = useState(false);
  const showCover = Boolean(cover) && !coverFailed;
  const noImageLabel = t('pc.searchExtra.noImage');

  return (
    <div className="relative w-[88px] h-[88px] sm:w-28 sm:h-28 shrink-0 rounded-xl overflow-hidden bg-slate-100">
      {showCover ? (
        <img
          src={cover}
          alt=""
          className="absolute inset-0 w-full h-full object-cover"
          onError={() => setCoverFailed(true)}
        />
      ) : (
        <div
          className="absolute inset-0 flex flex-col items-center justify-center gap-1 px-1.5 text-center"
          aria-label={noImageLabel}
        >
          <BuildingStorefrontIcon className="h-7 w-7 text-slate-300" />
          <span className="text-[10px] leading-tight text-slate-400">{noImageLabel}</span>
        </div>
      )}
      {logo && !logoFailed && (
        <img
          src={logo}
          alt={`${storeName} logo`}
          className="absolute top-1.5 left-1.5 h-7 w-7 rounded-full object-contain bg-white border border-white shadow-sm"
          onError={() => setLogoFailed(true)}
        />
      )}
    </div>
  );
}

type Props = {
  /** 嵌入首頁時顯示精簡標題 */
  embedded?: boolean;
  /** 是否同步 URL 查詢參數 */
  syncUrl?: boolean;
};

const PickleCourtCourtSearch: React.FC<Props> = ({ embedded = false, syncUrl = false }) => {
  const { t } = useTranslation();
  const [searchParams, setSearchParams] = useSearchParams();

  const initialArea = parseAreaParam(syncUrl ? searchParams.get('district') : '');
  const [region, setRegion] = useState<'' | HkRegion>(initialArea.region);
  const [district, setDistrict] = useState(initialArea.district);
  const [date, setDate] = useState(syncUrl ? searchParams.get('date') || todayYmd() : todayYmd());
  const [startTime, setStartTime] = useState(() => {
    const d = syncUrl ? searchParams.get('date') || todayYmd() : todayYmd();
    const urlTime = syncUrl ? searchParams.get('startTime') : null;
    return defaultStartTime(d, urlTime);
  });
  // 預設搵而家起 2 小時；URL 有 duration 先跟 URL
  const [duration, setDuration] = useState(syncUrl ? searchParams.get('duration') || '120' : '120');
  const [courtType, setCourtType] = useState(syncUrl ? searchParams.get('courtType') || '' : '');

  const [loading, setLoading] = useState(false);
  const [searched, setSearched] = useState(false);
  const [error, setError] = useState('');
  const [data, setData] = useState<SearchResponse | null>(null);
  const [expandedStoreId, setExpandedStoreId] = useState<string | null>(null);
  const [userGeo, setUserGeo] = useState<{ lat: number; lng: number } | null>(null);
  /** Step B：搜尋後或主動展開先顯示場類型 */
  const [showMoreFilters, setShowMoreFilters] = useState(
    () => Boolean(syncUrl && searchParams.get('courtType'))
  );

  const timeOptions = availableTimeOptions(date);
  const regionDistricts = region ? HK_REGIONS[region] : [];
  const areaKey = areaSearchKey(region, district);

  const selectRegion = (next: '' | HkRegion) => {
    setRegion(next);
    setDistrict('');
  };

  const selectDistrict = (next: string) => {
    // 再撳同一細區 → 退回只揀大區
    setDistrict((prev) => (prev === next ? '' : next));
  };

  // 改日期後：若目前開始時間已過，自動跳去下一個可選時段
  useEffect(() => {
    const opts = availableTimeOptions(date);
    if (!opts.includes(startTime)) {
      setStartTime(date === todayYmd() ? defaultStartTime(date) : opts[0] || '10:00');
    }
  }, [date, startTime]);

  useEffect(() => {
    if (!navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setUserGeo({ lat: pos.coords.latitude, lng: pos.coords.longitude });
      },
      () => {
        /* 拒絕定位則沿用價錢／地區排序 */
      },
      { enableHighAccuracy: false, timeout: 8000, maximumAge: 300000 }
    );
  }, []);

  const runSearch = useCallback(
    async (
      overrides?: Partial<{
        district: string;
        region: '' | HkRegion;
        date: string;
        startTime: string;
        duration: string;
        courtType: string;
      }>
    ) => {
      const nextRegion = overrides?.region !== undefined ? overrides.region : region;
      const nextDistrict = overrides?.district !== undefined ? overrides.district : district;
      const q = {
        district: areaSearchKey(nextRegion, nextDistrict),
        date: overrides?.date ?? date,
        startTime: overrides?.startTime ?? startTime,
        duration: overrides?.duration ?? duration,
        courtType: overrides?.courtType ?? courtType,
      };

      if (isStartTimePast(q.date, q.startTime)) {
        setSearched(true);
        setData(null);
        setError(t('pc.searchExtra.pastSlot'));
        return;
      }

      setLoading(true);
      setError('');
      setSearched(true);
      setExpandedStoreId(null);

      const params = new URLSearchParams({
        district: q.district,
        date: q.date,
        startTime: q.startTime,
        duration: q.duration,
      });
      if (q.courtType) params.set('courtType', q.courtType);
      if (userGeo) {
        params.set('lat', String(userGeo.lat));
        params.set('lng', String(userGeo.lng));
      }
      if (syncUrl) setSearchParams(params, { replace: true });

      try {
        const res = await fetch(
          `${apiConfig.API_BASE_URL}/platform/search/courts?${params.toString()}`
        );
        const json = await res.json();
        if (!res.ok) throw new Error(json.message || t('pc.searchExtra.fail'));
        setData(json);
      } catch (e) {
        setData(null);
        setError(e instanceof Error ? e.message : t('pc.searchExtra.fail'));
      } finally {
        setLoading(false);
      }
    },
    [region, district, date, startTime, duration, courtType, syncUrl, setSearchParams, t, userGeo]
  );

  useEffect(() => {
    if (!syncUrl) return;
    if (searchParams.get('date') && searchParams.get('startTime')) {
      const d = searchParams.get('date') || todayYmd();
      const t = defaultStartTime(d, searchParams.get('startTime'));
      const area = parseAreaParam(searchParams.get('district'));
      setRegion(area.region);
      setDistrict(area.district);
      runSearch({
        region: area.region,
        district: area.district,
        date: d,
        startTime: t,
        duration: searchParams.get('duration') || '120',
        courtType: searchParams.get('courtType') || '',
      });
    }
    if (window.location.hash === '#search') {
      document.getElementById('search')?.scrollIntoView({ behavior: 'smooth' });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    runSearch();
  };

  const handleDateChange = (nextDate: string) => {
    setDate(nextDate);
    setStartTime(defaultStartTime(nextDate));
  };

  const courtOptionLabel = (value: string, fallback?: string) => {
    if (!value) return t('pc.search.courtAll');
    if (value === 'competition') return t('pc.search.courtStandard');
    if (value === 'training') return t('pc.search.courtNonStandard');
    if (value === 'solo') return t('pc.search.courtSolo');
    return fallback || value;
  };

  const regionButtonLabel = (value: string) => {
    if (!value || value === '全港') return t('pc.search.allHk');
    if (value === '香港') return t('pc.search.hongKong');
    if (value === '九龍') return t('pc.search.kowloon');
    if (value === '新界') return t('pc.search.newTerritories');
    return value;
  };

  const courtTypeLabel = courtOptionLabel(
    data?.query.courtType || courtType,
    COURT_TYPE_OPTIONS.find((o) => o.value === (data?.query.courtType || courtType))?.label
  );

  const dateStrip = buildDateStrip(14, i18nDateLocale(), t('pc.search.today'));

  const searchForm = (
            <form
              onSubmit={handleSubmit}
              className="space-y-4 min-w-0 bg-white rounded-2xl shadow-[0_12px_40px_rgba(0,0,0,0.28)] p-4 sm:p-5 lg:p-6"
            >
              {/* 地區 */}
              <div>
                <div className="flex items-center gap-1.5 mb-2">
                  <MapPinIcon className="h-4 w-4 text-pickcourt-navy/50 shrink-0" />
                  <p className="text-xs font-semibold text-slate-500">{t('pc.search.district')}</p>
                </div>
                <div className="flex flex-wrap gap-2">
                  {HK_REGION_OPTIONS.map((o) => {
                    const active = region === o.value && !district;
                    const regionActive = o.value !== '' && region === o.value;
                    return (
                      <button
                        key={o.value || 'all'}
                        type="button"
                        onClick={() => selectRegion(o.value)}
                        className={`rounded-lg px-3.5 py-2 text-sm font-semibold transition-colors ${
                          active || regionActive
                            ? 'bg-pickcourt-navy text-white'
                            : 'bg-slate-100 text-pickcourt-navy hover:bg-slate-200'
                        }`}
                      >
                        {regionButtonLabel(o.value)}
                      </button>
                    );
                  })}
                </div>
                {region && regionDistricts.length > 0 && (
                  <div className="mt-2.5 flex flex-wrap gap-1.5">
                    {regionDistricts.map((d) => {
                      const active = district === d;
                      return (
                        <button
                          key={d}
                          type="button"
                          onClick={() => selectDistrict(d)}
                          className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                            active
                              ? 'bg-pickcourt-gold/25 text-pickcourt-navy ring-1 ring-pickcourt-gold'
                              : 'bg-slate-50 text-slate-600 hover:bg-slate-100'
                          }`}
                        >
                          {districtShortLabel(d)}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* 日期橫列 */}
              <div>
                <div className="flex items-center justify-between gap-2 mb-2">
                  <div className="flex items-center gap-1.5">
                    <CalendarDaysIcon className="h-4 w-4 text-pickcourt-navy/50 shrink-0" />
                    <p className="text-xs font-semibold text-slate-500">{t('pc.search.date')}</p>
                  </div>
                  <input
                    type="date"
                    value={date}
                    min={todayYmd()}
                    max={maxDateYmd(30)}
                    onChange={(e) => handleDateChange(e.target.value)}
                    className="text-xs text-slate-500 bg-transparent outline-none"
                    aria-label={t('pc.search.otherDate')}
                  />
                </div>
                <div className="flex gap-2 overflow-x-auto pb-1 -mx-1 px-1 scrollbar-thin">
                  {dateStrip.map((d) => {
                    const active = date === d.ymd;
                    return (
                      <button
                        key={d.ymd}
                        type="button"
                        onClick={() => handleDateChange(d.ymd)}
                        className={`shrink-0 min-w-[4.25rem] rounded-xl px-2.5 py-2 text-center transition-colors ${
                          active
                            ? 'bg-pickcourt-navy text-white'
                            : 'bg-slate-100 text-pickcourt-navy hover:bg-slate-200'
                        }`}
                      >
                        <span className="block text-[11px] font-medium opacity-80">{d.weekday}</span>
                        <span className="block text-sm font-bold mt-0.5">{d.dayLabel}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* 時長 1h / 2h（PRODUCT：無 1.5h） */}
              <div>
                <p className="text-xs font-semibold text-slate-500 mb-2">{t('pc.search.duration')}</p>
                <div className="inline-flex w-full sm:w-auto rounded-xl border border-slate-200 overflow-hidden text-sm">
                  <button
                    type="button"
                    onClick={() => setDuration('60')}
                    className={`flex-1 sm:min-w-[7rem] px-4 py-2.5 font-semibold transition-colors ${
                      duration === '60'
                        ? 'bg-pickcourt-navy text-white'
                        : 'bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    {t('pc.search.1h')}
                  </button>
                  <button
                    type="button"
                    onClick={() => setDuration('120')}
                    className={`flex-1 sm:min-w-[7rem] px-4 py-2.5 font-semibold transition-colors border-l border-slate-200 ${
                      duration === '120'
                        ? 'bg-pickcourt-navy text-white'
                        : 'bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    {t('pc.search.2h')}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={loading || timeOptions.length === 0}
                className="w-full flex items-center justify-center gap-2 rounded-xl bg-pickcourt-gold hover:bg-pickcourt-gold-dark disabled:opacity-60 text-pickcourt-navy-dark font-bold text-base sm:text-lg px-6 py-3.5 transition-colors"
              >
                <MagnifyingGlassIcon className="h-5 w-5 sm:h-6 sm:w-6" />
                {loading ? t('pc.search.searching') : t('pc.search.submit')}
              </button>

              <p className="text-xs text-slate-500 flex items-center gap-1.5">
                <ClockIcon className="h-3.5 w-3.5 shrink-0" />
                {t('pc.search.defaultStart', { time: startTime || '—' })}
                {timeOptions.length === 0
                  ? t('pc.search.noSlotsToday')
                  : t('pc.search.canExpand')}
              </p>

              {/* Step B */}
              <div className="space-y-3 border-t border-slate-100 pt-3">
                {(showMoreFilters || searched) && (
                  <div>
                    <p className="text-xs font-semibold text-slate-500 mb-2">{t('pc.search.startTime')}</p>
                    <div className="flex gap-2 overflow-x-auto pb-1">
                      {timeOptions.length === 0 ? (
                        <span className="text-sm text-slate-500">{t('pc.search.noSlots')}</span>
                      ) : (
                        timeOptions.map((slot) => (
                          <button
                            key={slot}
                            type="button"
                            onClick={() => setStartTime(slot)}
                            className={`shrink-0 rounded-lg px-3.5 py-1.5 text-sm font-semibold transition-colors ${
                              startTime === slot
                                ? 'bg-pickcourt-navy text-white'
                                : 'bg-slate-100 text-pickcourt-navy hover:bg-slate-200'
                            }`}
                          >
                            {slot}
                          </button>
                        ))
                      )}
                    </div>
                  </div>
                )}

                {!showMoreFilters ? (
                  <button
                    type="button"
                    onClick={() => setShowMoreFilters(true)}
                    className="text-sm text-pickcourt-navy/70 hover:text-pickcourt-navy underline underline-offset-2"
                  >
                    {t('pc.search.moreFilters')}
                  </button>
                ) : (
                  <div>
                    <label className="block text-xs font-semibold text-slate-500 mb-1.5">
                      {t('pc.search.courtType')}
                    </label>
                    <select
                      value={courtType}
                      onChange={(e) => setCourtType(e.target.value)}
                      className="w-full rounded-lg border border-slate-200 text-sm font-medium text-pickcourt-navy px-3 py-2.5 bg-white"
                    >
                      {COURT_TYPE_OPTIONS.map((o) => (
                        <option key={o.value || 'all'} value={o.value}>
                          {courtOptionLabel(o.value, o.label)}
                        </option>
                      ))}
                    </select>
                    {courtType && COURT_TYPE_DESCRIPTIONS[courtType] && (
                      <p className="mt-1.5 text-xs text-slate-500">
                        {COURT_TYPE_DESCRIPTIONS[courtType]}
                      </p>
                    )}
                  </div>
                )}
              </div>
            </form>
  );

  return (
    <div id="search">
      {embedded ? (
        <section className="relative overflow-hidden pt-20 lg:pt-24 scroll-mt-20 lg:scroll-mt-24">
          <div className="absolute inset-0 bg-pickcourt-navy" />
          <div
            className="absolute inset-0 opacity-[0.12]"
            style={{
              backgroundImage: `radial-gradient(ellipse at 15% 40%, #c9a227 0%, transparent 55%),
                radial-gradient(ellipse at 85% 10%, #c9a227 0%, transparent 45%)`,
            }}
          />
          <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 lg:py-16">
            <div className="max-w-2xl mb-8">
              <h2 className="text-2xl lg:text-3xl font-bold tracking-tight text-white">
                {t('pc.search.title')}
              </h2>
              <p className="mt-2 text-sm sm:text-base text-sky-200/90 leading-relaxed">
                {t('pc.search.subtitle')}
              </p>
            </div>
            <div className="max-w-xl">{searchForm}</div>
          </div>
        </section>
      ) : (
        <div className="relative pt-10 lg:pt-14 pb-10 lg:pb-14 overflow-hidden">
          <div className="absolute inset-0 bg-pickcourt-navy" />
          <div
            className="absolute inset-0 opacity-[0.12]"
            style={{
              backgroundImage: `radial-gradient(ellipse at 15% 40%, #c9a227 0%, transparent 55%),
                radial-gradient(ellipse at 85% 10%, #c9a227 0%, transparent 45%)`,
            }}
          />
          <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="max-w-2xl lg:max-w-none">
              <h1 className="text-[1.65rem] sm:text-3xl lg:text-4xl xl:text-[2.5rem] font-bold text-white leading-[1.25] tracking-tight max-w-3xl">
                {t('pc.search.titleStandalone')}
              </h1>
              <p className="mt-3 text-sky-200/90 text-sm sm:text-base lg:text-lg">
                {t('pc.search.subtitleStandalone')}
              </p>
            </div>
            <div className="mt-6 lg:mt-8 lg:grid lg:grid-cols-12 lg:gap-8 lg:items-start">
              <div className="lg:col-span-7 xl:col-span-6">{searchForm}</div>
              <aside className="hidden lg:block lg:col-span-5 xl:col-span-6 lg:pl-2 lg:pt-2">
                <p className="text-white/55 text-sm leading-relaxed max-w-sm">
                  {t('pc.search.aside')}
                </p>
                <p className="mt-4 text-pickcourt-gold/90 text-sm font-medium">
                  {t('pc.search.durationHint')}
                </p>
              </aside>
            </div>
          </div>
        </div>
      )}

      {/* Results：嵌入首頁時未搜唔顯示空狀態佔位 */}
      {(error || loading || searched || !embedded) && (
      <div className="bg-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 lg:py-16">
          {error && (
            <div className="mb-8 p-4 rounded-lg bg-red-50 text-red-700 border border-red-100">
              {error}
            </div>
          )}

          {loading && (
            <div className="py-8 space-y-4" aria-busy="true" aria-label={t('pc.search.loading')}>
              <p className="text-center text-sm text-gray-500">{t('pc.search.loading')}</p>
              {[0, 1, 2].map((i) => (
                <div
                  key={i}
                  className="h-36 rounded-xl border border-gray-100 bg-gradient-to-r from-slate-100 via-slate-50 to-slate-100 animate-pulse"
                />
              ))}
            </div>
          )}

          {!loading && searched && data && (
            <>
              <div className="mb-8">
                <h2 className="text-2xl font-bold text-pickcourt-navy">
                  {data.meta.availableCount > 0
                    ? t('pc.search.foundStores', {
                        stores:
                          data.meta.availableStoreCount ??
                          data.byStore?.length ??
                          data.meta.storeCount,
                        courts: data.meta.availableCount,
                      })
                    : t('pc.search.noneFound')}
                </h2>
                <p className="mt-1 text-gray-500 text-sm">
                  {data.query.date} · {data.query.startTime} {t('pc.searchExtra.summaryFrom')} ·{' '}
                  {Number(data.query.duration) === 120 ? t('pc.search.2h') : t('pc.search.1h')}
                  {(data.query.district || data.query.region)
                    ? ` · ${regionButtonLabel(data.query.district || data.query.region)}`
                    : ` · ${t('pc.search.allHk')}`}
                  {data.query.courtType ? ` · ${courtTypeLabel}` : ''}
                  {' · '}
                  {t('pc.searchExtra.summarySearched', {
                    stores: data.meta.storeCount,
                    courts: data.meta.courtCount,
                  })}
                  {data.meta.sortedByDistance ? ` · ${t('pc.search.sortedByDistance')}` : ''}
                </p>
              </div>

              {data.available.length === 0 ? (
                <div className="text-center py-12 px-4 bg-gray-50 rounded-2xl border border-gray-100">
                  <BuildingStorefrontIcon className="h-12 w-12 text-gray-300 mx-auto mb-4" />
                  <p className="text-gray-800 font-semibold">{t('pc.search.emptyTitle')}</p>
                  <p className="text-sm text-gray-500 mt-1">{t('pc.search.emptyDesc')}</p>
                  <div className="mt-5 flex flex-wrap justify-center gap-2">
                    <button
                      type="button"
                      className="rounded-full border border-gray-300 bg-white px-4 py-2 text-sm font-medium text-pickcourt-navy hover:border-pickcourt-gold"
                      onClick={() => {
                        const d = new Date(`${date}T12:00:00+08:00`);
                        d.setDate(d.getDate() + 1);
                        const next = hkYmdFromDate(d);
                        setDate(next);
                        setStartTime(defaultStartTime(next));
                        void runSearch({ date: next, startTime: defaultStartTime(next) });
                      }}
                    >
                      {t('pc.searchExtra.tryTomorrow')}
                    </button>
                    <button
                      type="button"
                      className="rounded-full border border-gray-300 bg-white px-4 py-2 text-sm font-medium text-pickcourt-navy hover:border-pickcourt-gold"
                      onClick={() => {
                        const next = duration === '60' ? '120' : '60';
                        setDuration(next);
                        void runSearch({ duration: next });
                      }}
                    >
                      {t('pc.searchExtra.tryDuration', { hours: duration === '60' ? 2 : 1 })}
                    </button>
                    {areaKey && (
                      <button
                        type="button"
                        className="rounded-full border border-gray-300 bg-white px-4 py-2 text-sm font-medium text-pickcourt-navy hover:border-pickcourt-gold"
                        onClick={() => {
                          setRegion('');
                          setDistrict('');
                          void runSearch({ region: '', district: '' });
                        }}
                      >
                        {t('pc.searchExtra.tryAllHk')}
                      </button>
                    )}
                    {courtType && (
                      <button
                        type="button"
                        className="rounded-full border border-gray-300 bg-white px-4 py-2 text-sm font-medium text-pickcourt-navy hover:border-pickcourt-gold"
                        onClick={() => {
                          setCourtType('');
                          void runSearch({ courtType: '' });
                        }}
                      >
                        {t('pc.searchExtra.clearCourtType')}
                      </button>
                    )}
                    {!showMoreFilters && (
                      <button
                        type="button"
                        className="rounded-full border border-gray-300 bg-white px-4 py-2 text-sm font-medium text-pickcourt-navy hover:border-pickcourt-gold"
                        onClick={() => setShowMoreFilters(true)}
                      >
                        {t('pc.searchExtra.addCourtType')}
                      </button>
                    )}
                    <Link
                      to="/book"
                      className="rounded-full border border-pickcourt-navy bg-pickcourt-navy px-4 py-2 text-sm font-medium text-white"
                    >
                      {t('pc.searchExtra.useDayGrid')}
                    </Link>
                  </div>
                </div>
              ) : (
                <ul className="divide-y divide-slate-100 border border-slate-200 rounded-2xl bg-white overflow-hidden">
                  {(data.byStore && data.byStore.length > 0
                    ? data.byStore
                    : data.available.reduce<StoreSearchGroup[]>((acc, item) => {
                        const existing = acc.find((g) => g.store.id === item.store.id);
                        if (existing) {
                          existing.availableCourtCount += 1;
                          existing.courts.push(item);
                          const p = Number(item.pricing?.totalPrice);
                          if (Number.isFinite(p) && (existing.priceFrom == null || p < existing.priceFrom)) {
                            existing.priceFrom = p;
                          }
                        } else {
                          acc.push({
                            store: item.store,
                            availableCourtCount: 1,
                            priceFrom: Number(item.pricing?.totalPrice) || null,
                            distanceKm: null,
                            courts: [item],
                          });
                        }
                        return acc;
                      }, [])
                  ).map((group) => {
                    const cover =
                      resolveMediaUrl(
                        group.store.coverImage ||
                          group.courts[0]?.court.image ||
                          group.store.bannerUrl ||
                          group.store.logoUrl
                      ) || '';
                    const logo = resolveMediaUrl(group.store.logoUrl) || '';
                    const expanded = expandedStoreId === group.store.id;
                    const priceFrom = group.priceFrom;
                    return (
                      <li key={group.store.id}>
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedStoreId(expanded ? null : group.store.id)
                          }
                          className="w-full text-left flex gap-3 p-3 sm:p-4 hover:bg-slate-50 transition-colors"
                        >
                          <SearchResultThumb
                            cover={cover}
                            logo={logo}
                            storeName={group.store.name}
                          />
                          <div className="flex-1 min-w-0 flex flex-col">
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0">
                                <p className="font-bold text-pickcourt-navy text-[15px] sm:text-base line-clamp-1">
                                  {group.store.name}
                                </p>
                                <p className="mt-0.5 text-xs text-slate-500">
                                  {t('pc.search.courtsAvailable', {
                                    count: group.availableCourtCount,
                                  })}
                                  {group.distanceKm != null
                                    ? ` · ${group.distanceKm} km`
                                    : ''}
                                </p>
                              </div>
                              <div className="text-right shrink-0">
                                <p className="text-base sm:text-lg font-bold text-[#0062E3]">
                                  {priceFrom != null && priceFrom > 0
                                    ? t('pc.search.priceFrom', { price: priceFrom })
                                    : '—'}
                                </p>
                                <p className="text-[10px] text-slate-400">
                                  {t('pc.searchExtra.timeSlot')}
                                </p>
                              </div>
                            </div>
                            <p className="mt-1.5 text-xs text-slate-600 flex flex-wrap gap-x-2 gap-y-0.5">
                              <span>
                                {data.query.startTime}
                                {group.courts[0]?.endTime
                                  ? `–${group.courts[0].endTime}`
                                  : ''}
                              </span>
                              {(group.store.areaLabel ||
                                group.store.district ||
                                group.store.region) && (
                                <span className="inline-flex items-center gap-0.5">
                                  <MapPinIcon className="h-3 w-3" />
                                  {group.store.areaLabel ||
                                    group.store.district ||
                                    group.store.region}
                                </span>
                              )}
                            </p>
                            <span className="mt-auto pt-2 inline-flex items-center gap-1 text-xs font-semibold text-[#0062E3]">
                              {expanded
                                ? t('pc.search.hideCourts')
                                : t('pc.search.showCourts')}
                              <ArrowRightIcon
                                className={`h-3.5 w-3.5 transition-transform ${
                                  expanded ? 'rotate-90' : ''
                                }`}
                              />
                            </span>
                          </div>
                        </button>
                        {expanded && (
                          <ul className="border-t border-slate-100 bg-slate-50/80">
                            {group.courts.map((item) => {
                              const typeLabel = courtOptionLabel(
                                item.court.type,
                                COURT_TYPE_BADGE_LABEL[item.court.type] ||
                                  COURT_TYPE_OPTIONS.find((o) => o.value === item.court.type)
                                    ?.label ||
                                  ''
                              );
                              const listPrice = Number(item.pricing?.totalPrice) || 0;
                              return (
                                <li key={`${item.court.id}-${item.startTime}`}>
                                  <Link
                                    to={allianceBookingPath(item, data.query)}
                                    className="flex items-center justify-between gap-3 px-4 py-3 sm:pl-[7.5rem] hover:bg-white transition-colors"
                                  >
                                    <div className="min-w-0">
                                      <p className="text-sm font-semibold text-pickcourt-navy truncate">
                                        {item.court.name}
                                        {typeLabel ? ` · ${typeLabel}` : ''}
                                      </p>
                                      <p className="text-xs text-slate-500">
                                        {item.startTime}–{item.endTime}
                                      </p>
                                    </div>
                                    <div className="text-right shrink-0">
                                      <p className="text-sm font-bold text-[#0062E3]">
                                        {listPrice > 0 ? `$${listPrice}` : '—'}
                                      </p>
                                      <span className="text-[11px] font-semibold text-[#0062E3] inline-flex items-center gap-0.5">
                                        {t('pc.search.bookNow')}
                                        <ArrowRightIcon className="h-3 w-3" />
                                      </span>
                                    </div>
                                  </Link>
                                </li>
                              );
                            })}
                          </ul>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}
            </>
          )}

          {!loading && !searched && !embedded && (
            <div className="text-center py-12 text-gray-400">
              <MagnifyingGlassIcon className="h-10 w-10 mx-auto mb-3 opacity-50" />
              <p>{t('pc.search.placeholder')}</p>
            </div>
          )}
        </div>
      </div>
      )}
    </div>
  );
};

export default PickleCourtCourtSearch;
