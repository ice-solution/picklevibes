/** 場地 slug 前綴（與 server/utils/courtSlug.js 對應） */
export const COURT_TYPE_SLUG_PREFIX: Record<string, string> = {
  competition: 'match-court',
  training: 'training-court',
  solo: 'solo-court',
  dink: 'dink-court',
  full_venue: 'full-venue',
};

export function suggestCourtSlug(type: string, number?: number | string): string {
  const prefix = COURT_TYPE_SLUG_PREFIX[type] || 'court';
  if (number == null || number === '') return prefix;
  const raw = String(number)
    .trim()
    .toLowerCase()
    .replace(/\s+/g, '-')
    .replace(/[^a-z0-9-]/g, '');
  if (!raw) return prefix;
  const asNum = Number(raw);
  if (Number.isFinite(asNum) && asNum <= 1 && String(asNum) === raw) return prefix;
  return `${prefix}-${raw}`;
}

export function normalizeCourtSlugInput(raw: string): string {
  return raw.trim().toLowerCase().replace(/\s+/g, '-');
}

export function isValidCourtSlugInput(slug: string): boolean {
  return /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug);
}
