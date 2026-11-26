/** 店鋪公開設施（Trip.com 式清單 + 固定標籤） */

import {
  VENUE_FEATURE_TAG_GROUPS,
  VENUE_FEATURE_TAG_LABEL,
  sanitizeFeatureTags,
} from './venueFeatureTags';

export type FacilityTriState = '' | 'yes' | 'no';

export type VenueFacilityExtra = {
  label: string;
  category?: string;
  highlight?: boolean;
};

export type VenueFacilities = {
  hasBathroom?: FacilityTriState;
  hasChangingRoom?: FacilityTriState;
  ceilingHeightMeters?: number | null;
  ceilingHeightLabel?: string;
  featureTags?: string[];
  parkingMapUrl?: string;
  parkingMapLabel?: string;
  extras?: VenueFacilityExtra[];
};

export type VenueFacilityDisplayItem = {
  key: string;
  label: string;
  highlight?: boolean;
  icon: 'bathroom' | 'locker' | 'ceiling' | 'check';
  href?: string;
};

export type VenueFacilityDisplayGroup = {
  title: string;
  items: VenueFacilityDisplayItem[];
};

export function normalizeVenueFacilities(raw?: VenueFacilities | null): VenueFacilities {
  const extras = Array.isArray(raw?.extras)
    ? raw!.extras!
        .filter((e) => e && String(e.label || '').trim())
        .map((e) => ({
          label: String(e.label).trim().slice(0, 40),
          category: String(e.category || '').trim().slice(0, 40),
          highlight: e.highlight === true,
        }))
    : [];
  const meters =
    raw?.ceilingHeightMeters != null && Number.isFinite(Number(raw.ceilingHeightMeters))
      ? Number(raw.ceilingHeightMeters)
      : null;
  return {
    hasBathroom: raw?.hasBathroom === 'yes' || raw?.hasBathroom === 'no' ? raw.hasBathroom : '',
    hasChangingRoom:
      raw?.hasChangingRoom === 'yes' || raw?.hasChangingRoom === 'no' ? raw.hasChangingRoom : '',
    ceilingHeightMeters: meters,
    ceilingHeightLabel: String(raw?.ceilingHeightLabel || '').trim().slice(0, 40),
    featureTags: sanitizeFeatureTags(raw?.featureTags),
    parkingMapUrl: String(raw?.parkingMapUrl || '').trim().slice(0, 500),
    parkingMapLabel: String(raw?.parkingMapLabel || '').trim().slice(0, 80),
    extras,
  };
}

function ceilingLabel(vf: VenueFacilities): string | null {
  const custom = String(vf.ceilingHeightLabel || '').trim();
  if (custom) return custom.startsWith('樓底') ? custom : `樓底 ${custom}`;
  if (vf.ceilingHeightMeters != null && Number.isFinite(vf.ceilingHeightMeters)) {
    const n = vf.ceilingHeightMeters;
    const text = Number.isInteger(n) ? String(n) : String(n);
    return `樓底約 ${text} 米`;
  }
  return null;
}

/** 卡上精選 chip（最多 limit） */
export function pickVenueFeatureChips(
  raw?: VenueFacilities | null,
  limit = 4
): Array<{ id: string; label: string }> {
  const vf = normalizeVenueFacilities(raw);
  const chips: Array<{ id: string; label: string }> = [];
  const tags = vf.featureTags || [];

  // 優先交通／停車／高度感
  const priority = [
    'metro_0',
    'metro_3',
    'metro_5',
    'metro_15',
    'parking_on_site',
    'parking_nearby',
    'parking_meter_nearby',
    'open_24h',
    'height_4_5_plus',
    'height_reasonable',
    'atp_friendly',
    'erne_friendly',
  ];
  priority.forEach((id) => {
    if (tags.includes(id) && chips.length < limit) {
      chips.push({ id, label: VENUE_FEATURE_TAG_LABEL[id] || id });
    }
  });
  tags.forEach((id) => {
    if (chips.length >= limit) return;
    if (chips.some((c) => c.id === id)) return;
    chips.push({ id, label: VENUE_FEATURE_TAG_LABEL[id] || id });
  });

  if (chips.length < limit && vf.hasBathroom === 'yes') {
    chips.push({ id: 'bathroom-yes', label: '有浴室' });
  }
  if (chips.length < limit) {
    const ceil = ceilingLabel(vf);
    if (ceil) chips.push({ id: 'ceiling', label: ceil });
  }
  return chips.slice(0, limit);
}

/** 組成公開頁展示用分組（有內容先出） */
export function buildVenueFacilityGroups(raw?: VenueFacilities | null): VenueFacilityDisplayGroup[] {
  const vf = normalizeVenueFacilities(raw);
  const core: VenueFacilityDisplayItem[] = [];

  if (vf.hasBathroom === 'yes') {
    core.push({ key: 'bathroom-yes', label: '有浴室', icon: 'bathroom', highlight: true });
  } else if (vf.hasBathroom === 'no') {
    core.push({ key: 'bathroom-no', label: '無浴室', icon: 'bathroom' });
  }

  if (vf.hasChangingRoom === 'yes') {
    core.push({ key: 'locker-yes', label: '有更衣室', icon: 'locker', highlight: true });
  } else if (vf.hasChangingRoom === 'no') {
    core.push({ key: 'locker-no', label: '無更衣室', icon: 'locker' });
  }

  const ceil = ceilingLabel(vf);
  if (ceil) {
    core.push({ key: 'ceiling', label: ceil, icon: 'ceiling', highlight: true });
  }

  const groups: VenueFacilityDisplayGroup[] = [];
  if (core.length > 0) {
    groups.push({ title: '設施重點', items: core });
  }

  VENUE_FEATURE_TAG_GROUPS.forEach((group) => {
    const items: VenueFacilityDisplayItem[] = [];
    group.tags.forEach((t) => {
      if (!(vf.featureTags || []).includes(t.id)) return;
      const item: VenueFacilityDisplayItem = {
        key: t.id,
        label: t.label,
        icon: 'check',
        highlight: group.id === 'transit' || t.id.startsWith('height_') || t.id.includes('friendly'),
      };
      if (t.id === 'parking_nearby' && vf.parkingMapUrl) {
        item.href = vf.parkingMapUrl;
        if (vf.parkingMapLabel) {
          item.label = `${t.label}（${vf.parkingMapLabel}）`;
        }
      }
      items.push(item);
    });
    if (items.length > 0) {
      groups.push({ title: group.label, items });
    }
  });

  const byCategory = new Map<string, VenueFacilityDisplayItem[]>();
  (vf.extras || []).forEach((extra, i) => {
    const cat = extra.category?.trim() || '';
    const list = byCategory.get(cat) || [];
    list.push({
      key: `extra-${i}-${extra.label}`,
      label: extra.label,
      icon: 'check',
      highlight: extra.highlight,
    });
    byCategory.set(cat, list);
  });

  const untitled = byCategory.get('') || [];
  if (untitled.length > 0) {
    groups.push({ title: '其他', items: untitled });
  }

  Array.from(byCategory.entries()).forEach(([cat, items]) => {
    if (!cat) return;
    groups.push({ title: cat, items });
  });

  return groups;
}

export function hasVenueFacilitiesToShow(raw?: VenueFacilities | null): boolean {
  return buildVenueFacilityGroups(raw).some((g) => g.items.length > 0);
}
