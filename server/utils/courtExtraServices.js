/**
 * 場地級額外服務（掛在 Court.extraServices）
 * - kind: addon = 純加價（教練、發球機…）
 * - kind: court = 同時佔用另一個場；須設 targetCourt，訂場時先查該場可用性
 * unit: per_booking | per_hour
 */

const mongoose = require('mongoose');

function durationHours(durationMinutes) {
  const m = Number(durationMinutes) || 0;
  return m > 0 ? m / 60 : 0;
}

function normalizeCourtExtraServicesInput(raw) {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((item, index) => {
      if (!item || typeof item !== 'object') return null;
      const title = String(item.title || item.name || '').trim();
      if (!title) return null;
      const price = Math.max(0, Number(item.price) || 0);
      const unit = item.unit === 'per_hour' ? 'per_hour' : 'per_booking';
      const kind = item.kind === 'court' ? 'court' : 'addon';
      let targetCourt = null;
      if (kind === 'court') {
        const tid = item.targetCourt?._id || item.targetCourt || item.targetCourtId;
        if (!tid || !mongoose.Types.ObjectId.isValid(String(tid))) {
          return null;
        }
        targetCourt = String(tid);
      }
      const row = {
        title: title.slice(0, 80),
        price,
        unit,
        kind,
        targetCourt,
        isActive: item.isActive !== false && item.isActive !== 'false',
        sortOrder: Number.isFinite(Number(item.sortOrder))
          ? Number(item.sortOrder)
          : index,
      };
      if (item._id && mongoose.Types.ObjectId.isValid(String(item._id))) {
        row._id = item._id;
      }
      return row;
    })
    .filter(Boolean)
    .sort((a, b) => (a.sortOrder || 0) - (b.sortOrder || 0));
}

/**
 * @param {Array} catalog - court.extraServices
 * @param {string[]} selectedIds
 * @param {number} durationMinutes
 * @returns {{ lines: object[], extrasTotal: number, courtOccupancies: object[] }}
 */
function resolveCourtExtras(catalog, selectedIds, durationMinutes) {
  const ids = Array.isArray(selectedIds)
    ? selectedIds.map((id) => String(id)).filter(Boolean)
    : [];
  const list = Array.isArray(catalog) ? catalog : [];
  const hours = durationHours(durationMinutes);
  const lines = [];
  const courtOccupancies = [];
  let extrasTotal = 0;

  for (const id of ids) {
    const svc = list.find(
      (s) => s && s.isActive !== false && String(s._id) === id
    );
    if (!svc) continue;
    const unit = svc.unit === 'per_hour' ? 'per_hour' : 'per_booking';
    const unitPrice = Math.max(0, Number(svc.price) || 0);
    const quantity = unit === 'per_hour' ? hours : 1;
    const amount = Math.round(unitPrice * quantity);
    const title = String(svc.title || svc.name || '').trim() || '額外服務';
    const kind = svc.kind === 'court' ? 'court' : 'addon';
    lines.push({
      serviceId: svc._id,
      title,
      kind,
      unit,
      unitPrice,
      quantity,
      amount,
      targetCourt: svc.targetCourt || null,
    });
    extrasTotal += amount;
    if (kind === 'court' && svc.targetCourt) {
      courtOccupancies.push({
        serviceId: svc._id,
        title,
        targetCourt: svc.targetCourt,
        amount,
      });
    }
  }

  return { lines, extrasTotal, courtOccupancies };
}

/** 公開／訂場用：只回傳 active，並可帶 targetCourt 名稱 */
function serializePublicExtraServices(catalog) {
  const list = Array.isArray(catalog) ? catalog : [];
  return list
    .filter((s) => s && s.isActive !== false)
    .sort((a, b) => (a.sortOrder || 0) - (b.sortOrder || 0))
    .map((s) => ({
      _id: s._id,
      title: s.title || s.name || '額外服務',
      price: Number(s.price) || 0,
      unit: s.unit === 'per_hour' ? 'per_hour' : 'per_booking',
      kind: s.kind === 'court' ? 'court' : 'addon',
      targetCourt:
        s.targetCourt && typeof s.targetCourt === 'object'
          ? {
              _id: s.targetCourt._id,
              name: s.targetCourt.name,
              type: s.targetCourt.type,
              number: s.targetCourt.number,
            }
          : s.targetCourt
            ? { _id: s.targetCourt }
            : null,
    }));
}

module.exports = {
  durationHours,
  normalizeCourtExtraServicesInput,
  resolveCourtExtras,
  serializePublicExtraServices,
};
