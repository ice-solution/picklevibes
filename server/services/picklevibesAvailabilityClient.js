const { getPickleVibesApiConfig } = require('../config/picklevibesApi');

class PickleVibesApiError extends Error {
  constructor(message, { status, code, path } = {}) {
    super(message);
    this.name = 'PickleVibesApiError';
    this.status = status;
    this.code = code;
    this.path = path;
  }
}

function buildUrl(baseUrl, path, query = {}) {
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  const url = new URL(`${baseUrl}${normalizedPath}`);
  for (const [key, value] of Object.entries(query)) {
    if (value === undefined || value === null || value === '') continue;
    url.searchParams.set(key, String(value));
  }
  return url;
}

async function picklevibesRequest(path, { query, method = 'GET', headers = {}, useBotKey = false } = {}) {
  const config = getPickleVibesApiConfig();
  if (!config.baseUrl) {
    throw new PickleVibesApiError('PICKLEVIBES_API_BASE_URL 未設定');
  }

  const url = buildUrl(config.baseUrl, path, query);
  const requestHeaders = {
    Accept: 'application/json',
    ...headers,
  };

  if (useBotKey) {
    if (!config.botApiKey) {
      throw new PickleVibesApiError('PICKLEVIBES_BOT_API_KEY 未設定');
    }
    requestHeaders['X-Bot-Key'] = config.botApiKey;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), config.requestTimeoutMs);

  try {
    const response = await fetch(url, {
      method,
      headers: requestHeaders,
      signal: controller.signal,
    });

    const text = await response.text();
    let payload = null;
    if (text) {
      try {
        payload = JSON.parse(text);
      } catch {
        payload = { message: text };
      }
    }

    if (!response.ok) {
      const message =
        payload?.message ||
        payload?.error ||
        `PickleVibes API ${response.status} ${response.statusText}`;
      throw new PickleVibesApiError(message, {
        status: response.status,
        code: payload?.code,
        path: url.pathname,
      });
    }

    return payload;
  } catch (error) {
    if (error.name === 'AbortError') {
      throw new PickleVibesApiError(`PickleVibes API 逾時 (${config.requestTimeoutMs}ms)`, {
        path: url.pathname,
      });
    }
    if (error instanceof PickleVibesApiError) throw error;
    throw new PickleVibesApiError(error.message || 'PickleVibes API 請求失敗', {
      path: url.pathname,
    });
  } finally {
    clearTimeout(timer);
  }
}

/** slug → PV ObjectId 快取（跨 DB 兩邊 store _id 唔同，必須用 slug 對） */
let storeSlugIdCache = null;
let storeSlugIdCacheAt = 0;
const STORE_CACHE_TTL_MS = 60_000;

function looksLikeObjectId(value) {
  return /^[a-fA-F0-9]{24}$/.test(String(value || '').trim());
}

/**
 * PickleVibes production `/courts?store=` 目前只接受 ObjectId（slug 會 CastError 500）。
 * 用 /stores 列表把 slug resolve 成 PV 嘅 store _id。
 */
async function resolvePickleVibesStoreId(storeRef) {
  const raw = String(storeRef || '').trim();
  if (!raw) {
    throw new PickleVibesApiError('缺少店鋪識別');
  }
  if (looksLikeObjectId(raw)) return raw;

  const slug = raw.toLowerCase();
  const now = Date.now();
  if (!storeSlugIdCache || now - storeSlugIdCacheAt > STORE_CACHE_TTL_MS) {
    const payload = await picklevibesRequest('/stores');
    const stores = Array.isArray(payload?.stores) ? payload.stores : [];
    storeSlugIdCache = new Map(
      stores
        .filter((s) => s && s.slug && (s._id || s.id))
        .map((s) => [String(s.slug).toLowerCase(), String(s._id || s.id)])
    );
    storeSlugIdCacheAt = now;
  }

  const id = storeSlugIdCache.get(slug);
  if (!id) {
    throw new PickleVibesApiError(`PickleVibes 找不到店鋪 slug=${slug}`, { status: 404 });
  }
  return id;
}

/**
 * GET /api/courts?store=
 */
async function fetchCourtsForStore(storeRef) {
  const storeId = await resolvePickleVibesStoreId(storeRef);
  const payload = await picklevibesRequest('/courts', {
    query: { store: storeId },
  });
  const courts = Array.isArray(payload?.courts) ? payload.courts : [];
  return courts.filter((court) => court && court.isActive !== false && court.type !== 'full_venue');
}

/**
 * GET /api/courts/:id/availability
 * 傳 phone → PV（main）回 finalCost／totalPrice（會員最終價）
 */
async function fetchCourtAvailability(courtId, { date, startTime, endTime, phone }) {
  return picklevibesRequest(`/courts/${courtId}/availability`, {
    query: {
      date,
      startTime,
      endTime,
      ...(phone ? { phone: String(phone).trim() } : {}),
    },
  });
}

/**
 * GET /api/bot/availability — 單店一次查全部 court
 * 傳 phone → pricing.totalPrice／finalCost 已係會員最終價（VIP／活動由 PV 計）
 */
async function fetchStoreBotAvailability(storeRef, { date, startTime, endTime, courtType, phone }) {
  const storeId = await resolvePickleVibesStoreId(storeRef);
  const query = {
    store: storeId,
    date,
    startTime,
    endTime,
  };
  if (courtType) query.courtType = courtType;
  if (phone) query.phone = String(phone).trim();

  const payload = await picklevibesRequest('/bot/availability', {
    query,
    useBotKey: true,
  });

  if (payload?.success === false) {
    throw new PickleVibesApiError(payload.message || 'Bot availability 失敗');
  }

  return payload?.data || payload;
}

/**
 * 單場：優先公開 availability+phone 攞 final（唔依賴 bot key）；
 * bot 可選作加速／對齊，失敗唔影響。
 */
async function fetchCourtAvailabilityPreferFinal(
  courtId,
  { date, startTime, endTime, phone, storeRef }
) {
  const phoneTrim = phone ? String(phone).trim() : '';

  // 1) 公開 API + phone（main 已支援 final）— PickCourt 主路徑
  try {
    const payload = await fetchCourtAvailability(courtId, {
      date,
      startTime,
      endTime,
      phone: phoneTrim || undefined,
    });
    const normalized = normalizePublicAvailability(payload);
    if (normalized.pricing || normalized.available === false) {
      return {
        available: normalized.available,
        reason: normalized.reason,
        pricing: normalized.pricing,
      };
    }
  } catch (error) {
    console.warn(
      `[picklevibesAvailability] 公開 availability 失敗 court=${courtId}:`,
      error.message || error
    );
  }

  // 2) Fallback bot+phone（舊環境／公開 API 未 deploy）
  if (phoneTrim && storeRef) {
    try {
      const botData = await fetchStoreBotAvailability(storeRef, {
        date,
        startTime,
        endTime,
        phone: phoneTrim,
      });
      const rows = [
        ...(botData.availableCourts || []),
        ...(botData.unavailableCourts || []),
      ];
      const row = rows.find(
        (r) => String(r.courtId || r._id || '') === String(courtId)
      );
      if (row) {
        const normalized = normalizeAvailabilityRow(row);
        return {
          available: normalized.available,
          reason: normalized.reason,
          pricing: normalized.pricing,
        };
      }
    } catch (error) {
      console.warn(
        `[picklevibesAvailability] bot+phone 失敗 court=${courtId}:`,
        error.message || error
      );
    }
  }

  throw new PickleVibesApiError('無法取得場地空缺／價錢');
}

async function mapWithConcurrency(items, limit, mapper) {
  const results = new Array(items.length);
  let index = 0;

  async function worker() {
    while (index < items.length) {
      const current = index;
      index += 1;
      results[current] = await mapper(items[current], current);
    }
  }

  const workers = Array.from({ length: Math.min(limit, items.length) }, () => worker());
  await Promise.all(workers);
  return results;
}

/**
 * 對一間 alliance 店查空缺，回傳 courtId → availability row
 * 跨 DB 時用 store.slug 對 PickleVibes（兩邊 _id 唔同）
 */
async function fetchStoreAvailabilityMap(store, { date, startTime, endTime, courtTypeFilter }) {
  const config = getPickleVibesApiConfig();
  const storeRef = String(store.slug || store._id || '').trim();
  if (!storeRef) {
    return { courts: [], availabilityByCourtId: new Map() };
  }

  const courts = await fetchCourtsForStore(storeRef);
  const filteredCourts = filterCourtsByType(courts, courtTypeFilter);

  if (filteredCourts.length === 0) {
    return { courts: [], availabilityByCourtId: new Map() };
  }

  const availabilityByCourtId = new Map();

  if (config.botEnabled) {
    try {
      const botData = await fetchStoreBotAvailability(storeRef, {
        date,
        startTime,
        endTime,
      });
      const rows = [
        ...(botData.availableCourts || []),
        ...(botData.unavailableCourts || []),
      ];
      for (const row of rows) {
        const courtId = String(row.courtId || row._id || '');
        if (!courtId) continue;
        availabilityByCourtId.set(courtId, normalizeAvailabilityRow(row));
      }
      return { courts: filteredCourts, availabilityByCourtId };
    } catch (error) {
      // Bot key 錯／暫斷：改打公開 availability，唔好跌去本地 DB（價錢／紅日會同 PV 唔一致）
      console.warn(
        `[picklevibesAvailability] bot 失敗，fallback 公開 API store=${storeRef}:`,
        error.message || error
      );
    }
  }

  const rows = await mapWithConcurrency(filteredCourts, config.maxConcurrentCourts, async (court) => {
    const courtId = String(court._id || court.id);
    const payload = await fetchCourtAvailability(courtId, { date, startTime, endTime });
    return { courtId, payload };
  });

  for (const { courtId, payload } of rows) {
    availabilityByCourtId.set(courtId, normalizePublicAvailability(payload));
  }

  return { courts: filteredCourts, availabilityByCourtId };
}

function filterCourtsByType(courts, courtTypeFilter) {
  if (!courtTypeFilter || courtTypeFilter.length === 0) return courts;
  const allowed = new Set(courtTypeFilter);
  return courts.filter((court) => allowed.has(court.type));
}

/** PickCourt 一律用 final；有 listPrice 就保留做明細 */
function normalizePricingPayload(pricing) {
  if (!pricing) return null;
  const listPrice = Number(pricing.listPrice);
  const finalCost = Number(pricing.finalCost);
  const totalPrice = Number(pricing.totalPrice);
  const final = Number.isFinite(finalCost)
    ? finalCost
    : Number.isFinite(totalPrice)
      ? totalPrice
      : 0;
  return {
    basePrice: pricing.basePrice,
    listPrice: Number.isFinite(listPrice) ? listPrice : undefined,
    finalCost: Number.isFinite(finalCost) ? finalCost : undefined,
    // 對外 totalPrice = 最終應付（PickCourt 唔再本地重算活動）
    totalPrice: final,
    vipRatePrice: pricing.vipRatePrice,
    vipDiscount: pricing.vipDiscount,
    extraOff: pricing.extraOff,
    memberMatched: pricing.memberMatched,
    hasMemberDiscount: pricing.hasMemberDiscount,
    discountLabel: pricing.discountLabel,
    duration: pricing.duration,
    isPeakHour: pricing.isPeakHour,
    slotName: pricing.slotName,
  };
}

function normalizeAvailabilityRow(row) {
  return {
    available: Boolean(row.available),
    reason: row.reason || null,
    pricing: normalizePricingPayload(row.pricing),
  };
}

function normalizePublicAvailability(payload) {
  if (!payload?.available) {
    return {
      available: false,
      reason: payload?.reason || '不可用',
      pricing: null,
    };
  }
  return {
    available: true,
    reason: null,
    pricing: normalizePricingPayload(payload.pricing),
  };
}

module.exports = {
  PickleVibesApiError,
  picklevibesRequest,
  resolvePickleVibesStoreId,
  fetchCourtsForStore,
  fetchCourtAvailability,
  fetchCourtAvailabilityPreferFinal,
  fetchStoreBotAvailability,
  fetchStoreAvailabilityMap,
  mapWithConcurrency,
};
