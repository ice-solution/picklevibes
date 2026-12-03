/**
 * 店鋪可設定額外服務計價（純加價，唔佔另一個場）。
 * unit: per_booking = 每單固定價；per_hour = 價 × 預約小時數
 */

function durationHours(durationMinutes) {
  const m = Number(durationMinutes) || 0;
  return m > 0 ? m / 60 : 0;
}

/**
 * @param {Array} storeServices - store.extraServices
 * @param {string[]} selectedIds - 用戶勾選的 service _id
 * @param {number} durationMinutes
 * @returns {{ lines: object[], extrasTotal: number }}
 */
function resolveBookingExtras(storeServices, selectedIds, durationMinutes) {
  const ids = Array.isArray(selectedIds)
    ? selectedIds.map((id) => String(id)).filter(Boolean)
    : [];
  const catalog = Array.isArray(storeServices) ? storeServices : [];
  const hours = durationHours(durationMinutes);
  const lines = [];
  let extrasTotal = 0;

  for (const id of ids) {
    const svc = catalog.find(
      (s) => s && s.isActive !== false && String(s._id) === id
    );
    if (!svc) continue;
    const unit = svc.unit === 'per_hour' ? 'per_hour' : 'per_booking';
    const unitPrice = Math.max(0, Number(svc.price) || 0);
    const quantity = unit === 'per_hour' ? hours : 1;
    const amount = Math.round(unitPrice * quantity);
    if (amount < 0) continue;
    lines.push({
      serviceId: svc._id,
      name: String(svc.name || '').trim() || '額外服務',
      unit,
      unitPrice,
      quantity,
      amount,
    });
    extrasTotal += amount;
  }

  return { lines, extrasTotal };
}

/**
 * 正規化後台送來的 extraServices 陣列
 */
function normalizeExtraServicesInput(raw) {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((item, index) => {
      if (!item || typeof item !== 'object') return null;
      const name = String(item.name || '').trim();
      if (!name) return null;
      const price = Math.max(0, Number(item.price) || 0);
      const unit = item.unit === 'per_hour' ? 'per_hour' : 'per_booking';
      const row = {
        name: name.slice(0, 80),
        price,
        unit,
        isActive: item.isActive !== false && item.isActive !== 'false',
        sortOrder: Number.isFinite(Number(item.sortOrder))
          ? Number(item.sortOrder)
          : index,
      };
      if (item._id) row._id = item._id;
      return row;
    })
    .filter(Boolean)
    .sort((a, b) => (a.sortOrder || 0) - (b.sortOrder || 0));
}

module.exports = {
  resolveBookingExtras,
  normalizeExtraServicesInput,
  durationHours,
};
