const Store = require('../models/Store');
const Court = require('../models/Court');
const Booking = require('../models/Booking');
const {
  isValidBookingDateYmd,
  evaluateBookingDateWindow,
  getMaxAdvanceDaysForRole,
  buildBookingUrls,
} = require('./bookingDeepLink');
const {
  buildDistrictAddressFilter,
  districtsForRegion,
  regionOfDistrict,
} = require('./hkDistricts');
const { typeCountsForCourts, effectiveCourtSlug } = require('./courtSlug');
const { getPickleVibesApiConfig, isPickleVibesRemoteEnabled } = require('../config/picklevibesApi');
const {
  PickleVibesApiError,
  fetchStoreAvailabilityMap,
  mapWithConcurrency,
} = require('../services/picklevibesAvailabilityClient');
const { isBookingStartInPast } = require('./bookingDateTime');
const { resolveStoreBookingPolicies } = require('./storeBookingPolicies');
const { estimatePricingFromCourtDoc } = require('./courtPricing');

function addMinutesToTime(startTime, minutes) {
  const [h, m] = startTime.split(':').map(Number);
  const total = h * 60 + m + minutes;
  const endH = Math.floor(total / 60);
  const endM = total % 60;
  if (endH > 24 || (endH === 24 && endM > 0)) return null;
  if (endH === 24 && endM === 0) return '24:00';
  return `${String(endH).padStart(2, '0')}:${String(endM).padStart(2, '0')}`;
}

/**
 * 標準場=competition、非標準場=training、單人場／發球機=solo+dink
 */
function resolveCourtTypes(courtType) {
  const t = String(courtType || '').trim();
  if (!t) return null;
  if (t === 'solo' || t === 'machine' || t === 'solo_machine') return ['solo', 'dink'];
  if (t === 'standard') return ['competition'];
  if (t === 'non_standard' || t === 'non-standard') return ['training'];
  return [t];
}

function firstCourtImage(court) {
  const img = Array.isArray(court?.images) ? court.images[0] : null;
  if (!img) return null;
  if (typeof img === 'string') return img;
  return img.url || img.path || null;
}

async function findStoresForDistrict(district) {
  const baseFilter = { isActive: true, allianceEnabled: true };
  const keyword = String(district || '').trim();
  if (!keyword) {
    return Store.find(baseFilter).sort({ sortOrder: 1, name: 1 }).lean();
  }

  const regionDistricts = districtsForRegion(keyword);
  if (regionDistricts) {
    const withDistrict = await Store.find({
      ...baseFilter,
      district: { $in: regionDistricts },
    })
      .sort({ sortOrder: 1, name: 1 })
      .lean();

    const legacyFilter = {
      ...baseFilter,
      $or: [{ district: null }, { district: { $exists: false } }],
    };
    const addressOr = regionDistricts
      .map((d) => buildDistrictAddressFilter(d))
      .filter(Boolean)
      .flatMap((f) => f.$or || []);
    const legacy =
      addressOr.length > 0
        ? await Store.find({ ...legacyFilter, $or: addressOr })
            .sort({ sortOrder: 1, name: 1 })
            .lean()
        : [];

    const merged = new Map();
    for (const s of [...withDistrict, ...legacy]) {
      merged.set(String(s._id), s);
    }
    return Array.from(merged.values()).sort(
      (a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0) || String(a.name).localeCompare(String(b.name))
    );
  }

  const withDistrict = await Store.find({ ...baseFilter, district: keyword })
    .sort({ sortOrder: 1, name: 1 })
    .lean();

  const legacyFilter = {
    ...baseFilter,
    $or: [{ district: null }, { district: { $exists: false } }],
  };
  const addressFilter = buildDistrictAddressFilter(keyword);
  const legacy = addressFilter
    ? await Store.find({ ...legacyFilter, ...addressFilter })
        .sort({ sortOrder: 1, name: 1 })
        .lean()
    : [];

  const merged = new Map();
  for (const s of [...withDistrict, ...legacy]) {
    merged.set(String(s._id), s);
  }
  return Array.from(merged.values()).sort(
    (a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0) || String(a.name).localeCompare(String(b.name))
  );
}

function serializeStore(store, court = null) {
  const b = store.branding || {};
  const policies = resolveStoreBookingPolicies(store);
  const coverImage = b.bannerUrl || b.logoUrl || firstCourtImage(court) || null;
  const amenities = Array.isArray(court?.amenities)
    ? court.amenities.filter(Boolean)
    : [];
  return {
    id: String(store._id),
    name: b.displayName || store.name,
    slug: store.slug,
    address: store.address,
    district: store.district || null,
    areaLabel: String(store.areaLabel || '').trim() || null,
    displayListPrice:
      store.displayListPrice != null && Number.isFinite(Number(store.displayListPrice))
        ? Number(store.displayListPrice)
        : null,
    displayPromoPrice:
      store.displayPromoPrice != null && Number.isFinite(Number(store.displayPromoPrice))
        ? Number(store.displayPromoPrice)
        : null,
    region: regionOfDistrict(store.district),
    allianceEnabled: Boolean(store.allianceEnabled),
    latitude:
      store.latitude != null && Number.isFinite(Number(store.latitude))
        ? Number(store.latitude)
        : null,
    longitude:
      store.longitude != null && Number.isFinite(Number(store.longitude))
        ? Number(store.longitude)
        : null,
    logoUrl: b.logoUrl || null,
    bannerUrl: b.bannerUrl || null,
    tagline: b.tagline || null,
    intro: b.intro || null,
    coverImage,
    amenities,
    venueFacilities: store.venueFacilities || null,
    policySnippet: policies.importantRemindersLines[0] || policies.cancellationLines[0] || null,
    platformFeePercent: Number(store.platformFeePercent) || 0,
    enableVipDiscount: store.enableVipDiscount === true && !store.isChainStore,
    premium: (() => {
      const p = store.premiumListing || {};
      const enabled = p.enabled === true;
      const until = p.until ? new Date(p.until) : null;
      const active = enabled && (!until || until.getTime() > Date.now());
      if (!active) return null;
      return {
        badge: p.badge || '廣告',
        headline: p.headline || '',
      };
    })(),
  };
}

function buildSearchResult(store, court, effectiveSlug, check, { date, startTime, durationNum }) {
  const courtId = String(court._id || court.id);
  return {
    store: serializeStore(store, court),
    court: {
      id: courtId,
      name: court.name,
      slug: effectiveSlug,
      number: court.number,
      type: court.type,
      amenities: Array.isArray(court.amenities) ? court.amenities : [],
      image: firstCourtImage(court),
    },
    ...check,
  };
}

async function checkCourtSlotLocal(court, store, { date, startTime, duration }, courtSlug) {
  const endTime = addMinutesToTime(startTime, duration);
  if (!endTime) {
    return { available: false, reason: '超出可預約時段' };
  }

  if (!court.isAvailable()) {
    return { available: false, reason: '場地維護或停用' };
  }

  const bookingDate = new Date(`${date}T12:00:00+08:00`);
  if (!court.isOpenAt(bookingDate, startTime, endTime)) {
    return { available: false, reason: '非營業時段' };
  }

  const hasConflict = await Booking.checkTimeConflict(court._id, date, startTime, endTime);
  if (hasConflict) {
    return { available: false, reason: '已預約' };
  }

  // 無匹配價錢時段時 getPriceForTime=0 → 唔當可預約（避免搜尋顯示「—」）
  const totalPrice = court.calculateRangePrice(startTime, endTime, bookingDate);
  const basePrice = court.getPriceForTime(startTime, bookingDate);
  if (!totalPrice || totalPrice <= 0 || !basePrice || basePrice <= 0) {
    return { available: false, reason: '該時段未設定價錢' };
  }

  const slug = courtSlug || court.slug;
  const urls = buildBookingUrls(store.slug, slug, date, court._id);

  return {
    available: true,
    startTime,
    endTime,
    duration,
    pricing: {
      basePrice,
      totalPrice,
      slotName: court.getTimeSlotName(startTime, bookingDate),
    },
    bookingUrl: urls.booking,
    deepLink: urls.deepLink,
  };
}

function buildCheckFromRemoteAvailability(
  availability,
  { date, startTime, durationNum, storeSlug, courtSlug, courtId, court }
) {
  const endTime = addMinutesToTime(startTime, durationNum);
  const urls = buildBookingUrls(storeSlug, courtSlug, date, courtId);

  if (!availability?.available) {
    return {
      available: false,
      reason: availability?.reason || '不可用',
    };
  }

  const remoteTotal = Number(availability.pricing?.totalPrice);
  let pricing = availability.pricing || undefined;
  if (!Number.isFinite(remoteTotal) || remoteTotal <= 0) {
    // PV 有時 available 但 totalPrice=0；用場地 timeSlots 再估一次
    const bookingDate = new Date(`${date}T12:00:00+08:00`);
    const isWeekend =
      typeof court?.isWeekend === 'function'
        ? court.isWeekend(bookingDate)
        : bookingDate.getDay() === 0 || bookingDate.getDay() === 6;
    pricing = estimatePricingFromCourtDoc(court?.pricing, startTime, endTime, { isWeekend });
    if (!pricing) {
      return { available: false, reason: '該時段未設定價錢' };
    }
  }

  return {
    available: true,
    startTime,
    endTime,
    duration: durationNum,
    pricing,
    bookingUrl: urls.booking,
    deepLink: urls.deepLink,
  };
}

async function searchViaLocalDb({
  stores,
  districtKey,
  date,
  startTime,
  durationNum,
  courtType,
}) {
  const storeIds = stores.map((s) => s._id);
  const storeMap = Object.fromEntries(stores.map((s) => [String(s._id), s]));

  const courtFilter = {
    store: { $in: storeIds },
    isActive: true,
    type: { $ne: 'full_venue' },
  };
  const types = resolveCourtTypes(courtType);
  if (types) {
    courtFilter.type = { $in: types };
  }

  const courts = await Court.find(courtFilter).sort({ store: 1, number: 1 });

  const courtsByStore = new Map();
  for (const court of courts) {
    const sid = String(court.store);
    if (!courtsByStore.has(sid)) courtsByStore.set(sid, []);
    courtsByStore.get(sid).push(court);
  }

  const results = [];
  for (const court of courts) {
    const store = storeMap[String(court.store)];
    if (!store) continue;
    const storeCourts = courtsByStore.get(String(court.store)) || [court];
    const typeCounts = typeCountsForCourts(storeCourts);
    const effectiveSlug = effectiveCourtSlug(court, typeCounts);
    const check = await checkCourtSlotLocal(
      court,
      store,
      { date, startTime, duration: durationNum },
      effectiveSlug
    );
    results.push(
      buildSearchResult(store, court, effectiveSlug, check, {
        date,
        startTime,
        durationNum,
      })
    );
  }

  return finalizeSearchResponse({
    districtKey,
    date,
    startTime,
    durationNum,
    courtType,
    stores,
    courtCount: courts.length,
    results,
    availabilitySource: 'local',
  });
}

async function searchViaPickleVibesApi({
  stores,
  districtKey,
  date,
  startTime,
  durationNum,
  courtType,
}) {
  const config = getPickleVibesApiConfig();
  const endTime = addMinutesToTime(startTime, durationNum);
  if (!endTime) {
    const err = new Error('超出可預約時段');
    err.status = 400;
    throw err;
  }

  const types = resolveCourtTypes(courtType);
  const storeResults = await mapWithConcurrency(
    stores,
    config.maxConcurrentStores,
    async (store) => {
      try {
        const { courts, availabilityByCourtId } = await fetchStoreAvailabilityMap(store, {
          date,
          startTime,
          endTime,
          courtTypeFilter: types,
        });

        const typeCounts = typeCountsForCourts(courts);
        const rows = [];

        for (const court of courts) {
          const courtId = String(court._id || court.id);
          const effectiveSlug = effectiveCourtSlug(court, typeCounts);
          const availability = availabilityByCourtId.get(courtId) || {
            available: false,
            reason: 'PickleVibes 未返回此場地',
          };
          const check = buildCheckFromRemoteAvailability(availability, {
            date,
            startTime,
            durationNum,
            storeSlug: store.slug,
            courtSlug: effectiveSlug,
            courtId,
            court,
          });
          rows.push(
            buildSearchResult(store, court, effectiveSlug, check, {
              date,
              startTime,
              durationNum,
            })
          );
        }

        return rows;
      } catch (error) {
        // 連鎖店遠端失敗：預設改查本地，避免整次搜尋全滅（UAT 未 deploy slug／暫斷線）
        console.warn(
          `[allianceCourtSearch] PickleVibes API 失敗，fallback 本地查詢 store=${store.slug}:`,
          error.message
        );
        return searchLocalStore(store, {
          date,
          startTime,
          durationNum,
          courtType,
        });
      }
    }
  );

  const results = storeResults.flat();

  return finalizeSearchResponse({
    districtKey,
    date,
    startTime,
    durationNum,
    courtType,
    stores,
    courtCount: results.length,
    results,
    availabilitySource: config.botEnabled ? 'picklevibes-bot' : 'picklevibes-courts',
  });
}

async function searchLocalStore(store, { date, startTime, durationNum, courtType }) {
  const courtFilter = {
    store: store._id,
    isActive: true,
    type: { $ne: 'full_venue' },
  };
  const types = resolveCourtTypes(courtType);
  if (types) {
    courtFilter.type = { $in: types };
  }

  const courts = await Court.find(courtFilter).sort({ number: 1 });
  const typeCounts = typeCountsForCourts(courts);
  const rows = [];

  for (const court of courts) {
    const effectiveSlug = effectiveCourtSlug(court, typeCounts);
    const check = await checkCourtSlotLocal(
      court,
      store,
      { date, startTime, duration: durationNum },
      effectiveSlug
    );
    rows.push(
      buildSearchResult(store, court, effectiveSlug, check, {
        date,
        startTime,
        durationNum,
      })
    );
  }

  return rows;
}

function haversineKm(lat1, lon1, lat2, lon2) {
  const toRad = (d) => (Number(d) * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function buildByStore(available, { userLat = null, userLng = null } = {}) {
  const map = new Map();
  for (const item of available) {
    const sid = item?.store?.id || item?.store?._id;
    if (!sid) continue;
    const key = String(sid);
    if (!map.has(key)) {
      map.set(key, {
        store: item.store,
        availableCourtCount: 0,
        priceFrom: null,
        courts: [],
        distanceKm: null,
      });
    }
    const row = map.get(key);
    row.availableCourtCount += 1;
    row.courts.push(item);
    const price = Number(item.pricing?.totalPrice);
    if (Number.isFinite(price) && price >= 0) {
      if (row.priceFrom == null || price < row.priceFrom) row.priceFrom = price;
    }
  }

  const hasUserGeo =
    userLat != null &&
    userLng != null &&
    Number.isFinite(Number(userLat)) &&
    Number.isFinite(Number(userLng));

  const byStore = [...map.values()].map((row) => {
    const lat = row.store?.latitude;
    const lng = row.store?.longitude;
    if (
      hasUserGeo &&
      lat != null &&
      lng != null &&
      Number.isFinite(Number(lat)) &&
      Number.isFinite(Number(lng))
    ) {
      row.distanceKm = Math.round(haversineKm(userLat, userLng, lat, lng) * 10) / 10;
    }
    row.courts.sort((a, b) => (a.pricing?.totalPrice ?? 999999) - (b.pricing?.totalPrice ?? 999999));
    return row;
  });

  byStore.sort((a, b) => {
    const da = a.distanceKm;
    const db = b.distanceKm;
    if (da != null && db != null && da !== db) return da - db;
    if (da != null && db == null) return -1;
    if (da == null && db != null) return 1;
    const pa = a.priceFrom ?? 999999;
    const pb = b.priceFrom ?? 999999;
    if (pa !== pb) return pa - pb;
    return String(a.store?.name || '').localeCompare(String(b.store?.name || ''), 'zh-Hant');
  });

  return byStore;
}

function finalizeSearchResponse({
  districtKey,
  date,
  startTime,
  durationNum,
  courtType,
  stores,
  courtCount,
  results,
  availabilitySource,
  userLat = null,
  userLng = null,
}) {
  const available = results.filter((r) => r.available);
  const unavailable = results.filter((r) => !r.available);

  available.sort((a, b) => {
    const priceA = a.pricing?.totalPrice ?? 999999;
    const priceB = b.pricing?.totalPrice ?? 999999;
    return priceA - priceB;
  });

  const byStore = buildByStore(available, { userLat, userLng });

  return {
    query: {
      district: districtKey,
      region: districtKey,
      date,
      startTime,
      duration: durationNum,
      courtType,
      lat: userLat,
      lng: userLng,
    },
    results,
    available,
    unavailable,
    byStore,
    meta: {
      storeCount: stores.length,
      courtCount,
      availableCount: available.length,
      availableStoreCount: byStore.length,
      availabilitySource,
      sortedByDistance: userLat != null && userLng != null,
    },
  };
}

function validateSearchParams({ date, startTime, duration }) {
  if (!isValidBookingDateYmd(date)) {
    const err = new Error('請提供有效日期 (YYYY-MM-DD)');
    err.status = 400;
    throw err;
  }
  if (!/^([0-1]?[0-9]|2[0-3]):[0-5][0-9]$/.test(startTime)) {
    const err = new Error('請提供有效開始時間 (HH:mm)');
    err.status = 400;
    throw err;
  }
  const durationNum = Number(duration);
  if (![60, 120].includes(durationNum)) {
    const err = new Error('時長僅支援 60 或 120 分鐘');
    err.status = 400;
    throw err;
  }
  return durationNum;
}

function isChainStoreForRemote(store) {
  return Boolean(store?.isChainStore);
}

/**
 * 聯盟跨店搜尋：地區 + 日期 + 開始時間 + 時長
 * - PickCourt 負責跨店組合
 * - 僅連鎖店（Store.isChainStore）打 PickleVibes API（PICKLEVIBES_API_BASE_URL）
 * - 其餘聯盟店一律查本地 store／court
 */
async function searchAllianceCourtAvailability({
  district = '',
  region = '',
  date,
  startTime,
  duration = 60,
  courtType = '',
  lat = null,
  lng = null,
}) {
  const durationNum = validateSearchParams({ date, startTime, duration });
  const userLat =
    lat != null && lat !== '' && Number.isFinite(Number(lat)) ? Number(lat) : null;
  const userLng =
    lng != null && lng !== '' && Number.isFinite(Number(lng)) ? Number(lng) : null;

  const maxAdvanceDays = await getMaxAdvanceDaysForRole('user');
  const window = evaluateBookingDateWindow(date, maxAdvanceDays);
  if (!window.bookable) {
    const err = new Error(window.reason || '日期不可預約');
    err.status = 400;
    err.code = window.code;
    throw err;
  }

  // 今日已過開始時間：唔應再回傳空缺（避免帶去預約／付款）
  if (isBookingStartInPast(date, startTime)) {
    const err = new Error('不可搜尋已過去的時段，請選擇稍後或明日的時間');
    err.status = 400;
    err.code = 'PAST_SLOT';
    throw err;
  }

  const districtKey = String(district || region || '').trim();
  const stores = await findStoresForDistrict(districtKey);

  if (stores.length === 0) {
    return {
      query: {
        district: districtKey,
        region: districtKey,
        date,
        startTime,
        duration: durationNum,
        courtType,
        lat: userLat,
        lng: userLng,
      },
      results: [],
      available: [],
      unavailable: [],
      byStore: [],
      meta: {
        storeCount: 0,
        courtCount: 0,
        availableCount: 0,
        availableStoreCount: 0,
        availabilitySource: 'none',
        chainStoreCount: 0,
        localStoreCount: 0,
        sortedByDistance: false,
      },
    };
  }

  const remoteEnabled = isPickleVibesRemoteEnabled();
  const chainStores = remoteEnabled ? stores.filter(isChainStoreForRemote) : [];
  const localStores = remoteEnabled
    ? stores.filter((store) => !isChainStoreForRemote(store))
    : stores;

  const resultChunks = [];
  const sources = [];

  if (localStores.length > 0) {
    const localResponse = await searchViaLocalDb({
      stores: localStores,
      districtKey,
      date,
      startTime,
      durationNum,
      courtType,
    });
    resultChunks.push(...(localResponse.results || []));
    sources.push('local');
  }

  if (chainStores.length > 0) {
    try {
      const remoteResponse = await searchViaPickleVibesApi({
        stores: chainStores,
        districtKey,
        date,
        startTime,
        durationNum,
        courtType,
      });
      resultChunks.push(...(remoteResponse.results || []));
      sources.push(remoteResponse.meta?.availabilitySource || 'picklevibes-remote');
    } catch (error) {
      const config = getPickleVibesApiConfig();
      if (config.fallbackLocal) {
        console.warn(
          '[allianceCourtSearch] 連鎖店 PickleVibes API 失敗，fallback 本地查詢:',
          error.message
        );
        const fallbackResponse = await searchViaLocalDb({
          stores: chainStores,
          districtKey,
          date,
          startTime,
          durationNum,
          courtType,
        });
        resultChunks.push(...(fallbackResponse.results || []));
        sources.push('local-fallback');
      } else if (error instanceof PickleVibesApiError) {
        const err = new Error(error.message || 'PickleVibes 場地查詢失敗');
        err.status = error.status && error.status >= 400 ? error.status : 502;
        throw err;
      } else {
        throw error;
      }
    }
  }

  const merged = finalizeSearchResponse({
    districtKey,
    date,
    startTime,
    durationNum,
    courtType,
    stores,
    courtCount: resultChunks.length,
    results: resultChunks,
    availabilitySource: sources.length ? sources.join('+') : 'none',
    userLat,
    userLng,
  });
  merged.meta.chainStoreCount = chainStores.length;
  merged.meta.localStoreCount = localStores.length;
  return merged;
}

/**
 * 主頁「附近即將有空」：由下一個整點起掃描未來 horizonHours 內、duration 分鐘空缺。
 */
async function searchNearbySoonAvailability({
  lat = null,
  lng = null,
  horizonHours = 2,
  duration = 60,
} = {}) {
  const horizon = Math.min(4, Math.max(1, Number(horizonHours) || 2));
  const durationNum = Number(duration) === 120 ? 120 : 60;
  const userLat =
    lat != null && lat !== '' && Number.isFinite(Number(lat)) ? Number(lat) : null;
  const userLng =
    lng != null && lng !== '' && Number.isFinite(Number(lng)) ? Number(lng) : null;

  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Hong_Kong',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(new Date());
  const get = (type) => parts.find((p) => p.type === type)?.value;
  const date = `${get('year')}-${get('month')}-${get('day')}`;
  const hourNow = Number(get('hour'));
  const minuteNow = Number(get('minute'));

  // 全日可掃（含通宵／24h 店）；預設而家起計 horizonHours 內嘅整點
  let startHour = minuteNow === 0 ? hourNow : hourNow + 1;
  let startDayOffset = 0;
  if (startHour >= 24) {
    startHour = 0;
    startDayOffset = 1;
  }

  const addDaysToYmd = (ymd, days) => {
    const [y, m, d] = ymd.split('-').map(Number);
    const dt = new Date(Date.UTC(y, m - 1, d + Number(days || 0)));
    return dt.toISOString().slice(0, 10);
  };

  /** @type {{ date: string, startTime: string }[]} */
  const scannedSlots = [];
  for (let step = 0; scannedSlots.length < horizon && step < 48; step += 1) {
    let hour = startHour + step;
    let dayOffset = startDayOffset;
    while (hour >= 24) {
      hour -= 24;
      dayOffset += 1;
    }
    const minutesFromNow =
      dayOffset * 24 * 60 + hour * 60 - (hourNow * 60 + minuteNow);
    if (minutesFromNow < 0) continue;
    if (minutesFromNow > horizon * 60) break;
    scannedSlots.push({
      date: addDaysToYmd(date, dayOffset),
      startTime: `${String(hour).padStart(2, '0')}:00`,
    });
  }

  if (scannedSlots.length === 0) {
    return {
      query: { date, horizonHours: horizon, duration: durationNum, lat: userLat, lng: userLng },
      byStore: [],
      meta: {
        storeCount: 0,
        availableStoreCount: 0,
        sortedByDistance: false,
        scannedSlots: [],
      },
    };
  }

  /** 搜尋 UI 三類：solo+dink → solo；其餘跟 court.type */
  const typeGroupOf = (courtType) => {
    if (courtType === 'solo' || courtType === 'dink') return 'solo';
    if (courtType === 'training') return 'training';
    if (courtType === 'competition') return 'competition';
    return String(courtType || 'other');
  };

  /** `${storeId}:${typeGroup}` → 按店＋場地類別一張卡 */
  const offerMap = new Map();
  let lastStoreCount = 0;

  for (const slot of scannedSlots) {
    const { date: slotDate, startTime } = slot;
    let data;
    try {
      data = await searchAllianceCourtAvailability({
        district: '',
        date: slotDate,
        startTime,
        duration: durationNum,
        courtType: '',
        lat: userLat,
        lng: userLng,
      });
    } catch (err) {
      if (err.code === 'PAST_SLOT') continue;
      throw err;
    }
    lastStoreCount = data.meta?.storeCount || lastStoreCount;
    for (const group of data.byStore || []) {
      const sid = String(group.store?.id || '');
      if (!sid) continue;

      /** @type {Map<string, any[]>} */
      const byType = new Map();
      for (const item of group.courts || []) {
        if (!item?.available) continue;
        const tg = typeGroupOf(item.court?.type);
        if (!byType.has(tg)) byType.set(tg, []);
        byType.get(tg).push(item);
      }

      for (const [typeGroup, courts] of byType) {
        courts.sort(
          (a, b) => (a.pricing?.totalPrice ?? 999999) - (b.pricing?.totalPrice ?? 999999)
        );
        const cheapest = courts[0];
        const courtId = cheapest?.court?.id;
        const bookingUrl =
          cheapest?.bookingUrl ||
          (cheapest
            ? `/booking/${group.store.slug}/${cheapest.court?.slug || 'court'}/${slotDate}?startTime=${startTime}&duration=${durationNum}${
                courtId ? `&courtId=${encodeURIComponent(String(courtId))}` : ''
              }`
            : null);
        const prices = courts
          .map((c) => Number(c.pricing?.totalPrice))
          .filter((p) => Number.isFinite(p) && p >= 0);
        const priceFrom = prices.length ? Math.min(...prices) : null;
        const key = `${sid}:${typeGroup}`;
        if (!offerMap.has(key)) {
          offerMap.set(key, {
            store: group.store,
            courtType: typeGroup,
            courtName: cheapest?.court?.name || null,
            availableCourtCount: courts.length,
            priceFrom,
            distanceKm: group.distanceKm,
            nextSlot: {
              date: slotDate,
              startTime,
              endTime: cheapest?.endTime || addMinutesToTime(startTime, durationNum),
            },
            bookingUrl,
          });
        }
        // 已有更早時段則保留該類別卡
      }
    }
  }

  let byStore = [...offerMap.values()];
  byStore.sort((a, b) => {
    const distA = a.distanceKm;
    const distB = b.distanceKm;
    if (distA != null && distB != null && distA !== distB) return distA - distB;
    if (distA != null && distB == null) return -1;
    if (distA == null && distB != null) return 1;
    const dateA = a.nextSlot?.date || '';
    const dateB = b.nextSlot?.date || '';
    if (dateA !== dateB) return dateA.localeCompare(dateB);
    const ta = a.nextSlot?.startTime || '99:99';
    const tb = b.nextSlot?.startTime || '99:99';
    if (ta !== tb) return ta.localeCompare(tb);
    const typeOrder = { competition: 0, training: 1, solo: 2 };
    const oa = typeOrder[a.courtType] ?? 9;
    const ob = typeOrder[b.courtType] ?? 9;
    if (oa !== ob) return oa - ob;
    return (a.priceFrom ?? 999999) - (b.priceFrom ?? 999999);
  });
  byStore = byStore.slice(0, 12);

  return {
    query: {
      date,
      horizonHours: horizon,
      duration: durationNum,
      lat: userLat,
      lng: userLng,
    },
    byStore,
    meta: {
      storeCount: lastStoreCount,
      availableStoreCount: new Set(byStore.map((x) => String(x.store?.id || ''))).size,
      availableOfferCount: byStore.length,
      sortedByDistance: userLat != null && userLng != null,
      scannedSlots: scannedSlots.map((s) => `${s.date} ${s.startTime}`),
    },
  };
}

module.exports = {
  searchAllianceCourtAvailability,
  searchNearbySoonAvailability,
  addMinutesToTime,
};
