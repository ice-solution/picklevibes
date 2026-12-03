export type ExtraServiceUnit = 'per_booking' | 'per_hour';

export type StoreExtraService = {
  _id: string;
  name: string;
  price: number;
  unit: ExtraServiceUnit;
  isActive?: boolean;
  sortOrder?: number;
};

export type BookingExtraLine = {
  serviceId: string;
  name: string;
  unit: ExtraServiceUnit;
  unitPrice: number;
  quantity: number;
  amount: number;
};

export function durationHoursFromMinutes(durationMinutes: number): number {
  const m = Number(durationMinutes) || 0;
  return m > 0 ? m / 60 : 0;
}

/** 計算已選額外服務合計（不享 VIP） */
export function calculateExtrasTotal(
  services: StoreExtraService[] | undefined | null,
  selectedIds: string[],
  durationMinutes: number
): { lines: BookingExtraLine[]; extrasTotal: number } {
  const catalog = Array.isArray(services) ? services : [];
  const ids = new Set((selectedIds || []).map(String));
  const hours = durationHoursFromMinutes(durationMinutes);
  const lines: BookingExtraLine[] = [];
  let extrasTotal = 0;

  for (const svc of catalog) {
    if (!svc || !ids.has(String(svc._id))) continue;
    if (svc.isActive === false) continue;
    const unit: ExtraServiceUnit = svc.unit === 'per_hour' ? 'per_hour' : 'per_booking';
    const unitPrice = Math.max(0, Number(svc.price) || 0);
    const quantity = unit === 'per_hour' ? hours : 1;
    const amount = Math.round(unitPrice * quantity);
    lines.push({
      serviceId: String(svc._id),
      name: svc.name,
      unit,
      unitPrice,
      quantity,
      amount,
    });
    extrasTotal += amount;
  }

  return { lines, extrasTotal };
}

export function extraServiceUnitLabel(unit: ExtraServiceUnit): string {
  return unit === 'per_hour' ? '／小時' : '／次';
}
