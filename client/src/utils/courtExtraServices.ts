export type CourtExtraUnit = 'per_booking' | 'per_hour';
export type CourtExtraKind = 'addon' | 'court';

export interface CourtExtraService {
  _id: string;
  title: string;
  price: number;
  unit: CourtExtraUnit;
  kind: CourtExtraKind;
  targetCourt?: {
    _id: string;
    name?: string;
    type?: string;
    number?: number;
    isActive?: boolean;
  } | string | null;
  isActive?: boolean;
  sortOrder?: number;
}

export function durationHoursFromSlot(
  startTime?: string,
  endTime?: string
): number {
  if (!startTime || !endTime) return 1;
  const [sh, sm] = startTime.split(':').map(Number);
  let [eh, em] = endTime.split(':').map(Number);
  if (endTime === '24:00') {
    eh = 24;
    em = 0;
  }
  let start = sh * 60 + (sm || 0);
  let end = eh * 60 + (em || 0);
  if (end <= start) end += 24 * 60;
  const hours = (end - start) / 60;
  return hours > 0 ? hours : 1;
}

export function calcExtraLineAmount(
  svc: Pick<CourtExtraService, 'price' | 'unit'>,
  hours: number
): number {
  const unitPrice = Math.max(0, Number(svc.price) || 0);
  const qty = svc.unit === 'per_hour' ? hours : 1;
  return Math.round(unitPrice * qty);
}

export function calcExtrasTotal(
  catalog: CourtExtraService[] | undefined,
  selectedIds: string[],
  hours: number
): number {
  if (!catalog?.length || !selectedIds?.length) return 0;
  const idSet = new Set(selectedIds.map(String));
  let total = 0;
  for (const svc of catalog) {
    if (!svc || svc.isActive === false) continue;
    if (!idSet.has(String(svc._id))) continue;
    total += calcExtraLineAmount(svc, hours);
  }
  return total;
}

export function formatExtraPriceLabel(
  svc: Pick<CourtExtraService, 'price' | 'unit'>,
  hours?: number
): string {
  const price = Math.max(0, Number(svc.price) || 0);
  if (svc.unit === 'per_hour') {
    if (hours != null && hours > 0) {
      return `${Math.round(price * hours)} 積分（每小時 ${price}）`;
    }
    return `每小時 ${price} 積分`;
  }
  return `${price} 積分`;
}

export function targetCourtIdOf(
  svc: CourtExtraService | undefined
): string | null {
  if (!svc?.targetCourt) return null;
  if (typeof svc.targetCourt === 'string') return svc.targetCourt;
  return svc.targetCourt._id || null;
}
