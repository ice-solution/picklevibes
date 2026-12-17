const TIME_RE = /^((?:[0-1]?[0-9]|2[0-3]):[0-5][0-9]|24:00)$/;

const SLOT_NAME_OPTIONS = ['貓頭鷹時間', '非繁忙時間', '繁忙時間', '紅日'];

/** 收費：有填優惠價用優惠；唔填／空白用正價 */
function effectiveSlotPrice(slot) {
  const list = Number(slot?.price);
  if (Number.isNaN(list) || list < 0) return 0;
  const raw = slot?.promoPrice;
  if (raw === null || raw === undefined || raw === '') return list;
  const promo = Number(raw);
  if (Number.isNaN(promo) || promo < 0) return list;
  return promo;
}

function normalizeTimeSlots(rawSlots) {
  if (!Array.isArray(rawSlots) || rawSlots.length === 0) {
    throw new Error('至少需要一個時段');
  }

  return rawSlots.map((slot, index) => {
    const startTime = String(slot.startTime || '').trim();
    const endTime = String(slot.endTime || '').trim();
    const name = String(slot.name || '').trim();
    const price = Number(slot.price);
    const promoRaw = slot.promoPrice;

    if (!TIME_RE.test(startTime)) {
      throw new Error(`第 ${index + 1} 個時段開始時間格式無效`);
    }
    if (!TIME_RE.test(endTime)) {
      throw new Error(`第 ${index + 1} 個時段結束時間格式無效`);
    }
    if (!name) {
      throw new Error(`第 ${index + 1} 個時段名稱不能為空`);
    }
    if (Number.isNaN(price) || price < 0) {
      throw new Error(`第 ${index + 1} 個時段正價不能為負數`);
    }

    let promoPrice = null;
    if (promoRaw !== null && promoRaw !== undefined && promoRaw !== '') {
      const promo = Number(promoRaw);
      if (Number.isNaN(promo) || promo < 0) {
        throw new Error(`第 ${index + 1} 個時段優惠價不能為負數`);
      }
      promoPrice = promo;
    }

    return { startTime, endTime, name, price, promoPrice };
  });
}

/** 從 timeSlots 同步舊版 peakHour / offPeak（相容列表顯示；用實收價） */
function syncLegacyPricingFromSlots(timeSlots) {
  const findFirst = (name) => {
    const slot = timeSlots.find((s) => s.name === name);
    return slot ? effectiveSlotPrice(slot) : undefined;
  };
  const peak =
    findFirst('繁忙時間') ??
    findFirst('紅日') ??
    Math.max(...timeSlots.map((s) => effectiveSlotPrice(s)));
  const offPeak =
    findFirst('非繁忙時間') ?? Math.min(...timeSlots.map((s) => effectiveSlotPrice(s)));
  return {
    peakHour: peak,
    offPeak: offPeak,
  };
}

function getDefaultTimeSlotsForType(courtType) {
  if (courtType === 'solo') {
    return [
      { startTime: '08:00', endTime: '16:00', price: 250, name: '非繁忙時間' },
      { startTime: '16:00', endTime: '23:00', price: 380, name: '繁忙時間' },
    ];
  }
  return [
    { startTime: '00:00', endTime: '07:00', price: 320, name: '貓頭鷹時間' },
    { startTime: '07:00', endTime: '16:00', price: 380, name: '非繁忙時間' },
    { startTime: '16:00', endTime: '23:00', price: 600, name: '繁忙時間' },
    { startTime: '23:00', endTime: '24:00', price: 320, name: '貓頭鷹時間' },
  ];
}

function parseHmToMinutes(hm) {
  if (hm === '24:00') return 24 * 60;
  const [h, m] = String(hm || '0:0').split(':').map(Number);
  return h * 60 + (m || 0);
}

function isStartTimeInPricingSlot(startTime, slot) {
  const st = slot?.startTime;
  const et = slot?.endTime;
  if (!startTime || st == null || et == null || st === et) return false;
  if (st < et) return startTime >= st && startTime < et;
  return startTime >= st || startTime < et;
}

/**
 * 用 plain court.pricing 估時段價（遠端 PV court / 無 mongoose methods）
 * 無匹配 timeSlots → null（唔亂用 0 當有價）
 */
function estimatePricingFromCourtDoc(pricing, startTime, endTime, { isWeekend = false } = {}) {
  if (!pricing || !startTime) return null;

  const slots = Array.isArray(pricing.timeSlots) ? pricing.timeSlots : [];
  const priceAt = (hm) => {
    if (slots.length === 0) {
      const hour = parseInt(String(hm).split(':')[0], 10);
      const peak = Number(pricing.peakHour) || 0;
      const off = Number(pricing.offPeak) || 0;
      if (!peak && !off) return 0;
      const isPeak = isWeekend || (hour >= 18 && hour < 23);
      return isPeak ? peak || off : off || peak;
    }
    if (isWeekend) {
      const holiday = slots.find((s) => s.name === '紅日');
      if (holiday) return effectiveSlotPrice(holiday);
    }
    for (const slot of slots) {
      if (slot.name === '紅日') continue;
      if (isStartTimeInPricingSlot(hm, slot)) return effectiveSlotPrice(slot);
    }
    return 0;
  };

  const startMinutes = parseHmToMinutes(startTime);
  let endMinutes = parseHmToMinutes(endTime || startTime);
  if (endMinutes <= startMinutes) endMinutes += 24 * 60;
  const hourCount = Math.max(1, Math.round((endMinutes - startMinutes) / 60));
  let total = 0;
  let basePrice = 0;
  let slotName = '標準時段';
  for (let i = 0; i < hourCount; i += 1) {
    const mins = startMinutes + i * 60;
    const h = Math.floor((mins % (24 * 60)) / 60);
    const m = mins % 60;
    const hm = `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
    const p = priceAt(hm);
    if (i === 0) {
      basePrice = p;
      if (slots.length) {
        if (isWeekend) {
          const holiday = slots.find((s) => s.name === '紅日');
          if (holiday) slotName = '紅日';
        }
        if (slotName === '標準時段') {
          const hit = slots.find((s) => s.name !== '紅日' && isStartTimeInPricingSlot(hm, s));
          if (hit?.name) slotName = hit.name;
        }
      }
    }
    total += p;
  }

  if (!total || total <= 0) return null;
  return { basePrice, totalPrice: total, slotName };
}

module.exports = {
  TIME_RE,
  SLOT_NAME_OPTIONS,
  effectiveSlotPrice,
  normalizeTimeSlots,
  syncLegacyPricingFromSlots,
  getDefaultTimeSlotsForType,
  isStartTimeInPricingSlot,
  estimatePricingFromCourtDoc,
};
