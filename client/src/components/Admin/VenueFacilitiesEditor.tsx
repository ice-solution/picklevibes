import React from 'react';
import type { FacilityTriState, VenueFacilityExtra } from '../../constants/venueFacilities';
import {
  VENUE_FEATURE_TAG_GROUPS,
  sanitizeFeatureTags,
  toggleFeatureTag,
} from '../../constants/venueFeatureTags';

export type VenueFacilitiesFormState = {
  hasBathroom: FacilityTriState;
  hasChangingRoom: FacilityTriState;
  ceilingHeightMeters: string;
  ceilingHeightLabel: string;
  featureTags: string[];
  parkingMapUrl: string;
  parkingMapLabel: string;
  extras: VenueFacilityExtra[];
};

type Props = {
  value: VenueFacilitiesFormState;
  onChange: (next: VenueFacilitiesFormState) => void;
};

const TRI: { value: FacilityTriState; label: string }[] = [
  { value: '', label: '不顯示' },
  { value: 'yes', label: '有' },
  { value: 'no', label: '無' },
];

function TriSelect({
  label,
  value,
  onChange,
}: {
  label: string;
  value: FacilityTriState;
  onChange: (v: FacilityTriState) => void;
}) {
  return (
    <div>
      <p className="block text-sm font-medium text-gray-700 mb-1.5">{label}</p>
      <div className="inline-flex rounded-lg border border-gray-200 overflow-hidden text-sm">
        {TRI.map((o) => (
          <button
            key={o.value || 'unset'}
            type="button"
            onClick={() => onChange(o.value)}
            className={`px-3.5 py-2 font-medium transition-colors ${
              value === o.value
                ? 'bg-pickcourt-navy text-white'
                : 'bg-white text-gray-700 hover:bg-gray-50'
            }`}
          >
            {o.label}
          </button>
        ))}
      </div>
    </div>
  );
}

/** 店主／Admin：編輯公開場地設施與特色標籤 */
const VenueFacilitiesEditor: React.FC<Props> = ({ value, onChange }) => {
  const updateExtra = (idx: number, patch: Partial<VenueFacilityExtra>) => {
    const extras = value.extras.map((e, i) => (i === idx ? { ...e, ...patch } : e));
    onChange({ ...value, extras });
  };

  const showParkingMap = value.featureTags.includes('parking_nearby');

  return (
    <div className="space-y-4">
      <div>
        <h3 className="text-base font-semibold text-gray-900">場地設施與特色</h3>
        <p className="text-xs text-gray-500 mt-1">
          固定標籤可多選（地鐵分鐘只可揀一個）。公開頁以圖示清單顯示；店卡最多 4 粒 chip。
        </p>
      </div>

      <div className="grid sm:grid-cols-2 gap-4">
        <TriSelect
          label="浴室"
          value={value.hasBathroom}
          onChange={(hasBathroom) => onChange({ ...value, hasBathroom })}
        />
        <TriSelect
          label="更衣室"
          value={value.hasChangingRoom}
          onChange={(hasChangingRoom) => onChange({ ...value, hasChangingRoom })}
        />
      </div>

      <div className="grid sm:grid-cols-2 gap-3">
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">樓底高度（米）</label>
          <input
            type="number"
            min={0}
            max={50}
            step={0.1}
            className="w-full border rounded-md px-3 py-2"
            placeholder="例如 7"
            value={value.ceilingHeightMeters}
            onChange={(e) => onChange({ ...value, ceilingHeightMeters: e.target.value })}
          />
        </div>
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">樓底說明（可選）</label>
          <input
            className="w-full border rounded-md px-3 py-2"
            placeholder="例如 約 7–8 米"
            maxLength={40}
            value={value.ceilingHeightLabel}
            onChange={(e) => onChange({ ...value, ceilingHeightLabel: e.target.value })}
          />
        </div>
      </div>

      <div className="space-y-4">
        {VENUE_FEATURE_TAG_GROUPS.map((group) => (
          <div key={group.id}>
            <p className="text-sm font-medium text-gray-700 mb-2">
              {group.label}
              {group.exclusive ? (
                <span className="ml-1 text-xs font-normal text-gray-500">（只選一個）</span>
              ) : null}
            </p>
            <div className="flex flex-wrap gap-2">
              {group.tags.map((tag) => {
                const on = value.featureTags.includes(tag.id);
                return (
                  <button
                    key={tag.id}
                    type="button"
                    onClick={() =>
                      onChange({
                        ...value,
                        featureTags: toggleFeatureTag(value.featureTags, tag.id, []),
                      })
                    }
                    className={`rounded-lg px-3 py-1.5 text-sm font-medium transition-colors ${
                      on
                        ? 'bg-pickcourt-navy text-white'
                        : 'bg-white text-gray-700 border border-gray-200 hover:bg-gray-50'
                    }`}
                  >
                    {tag.label}
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </div>

      {showParkingMap ? (
        <div className="rounded-lg border border-amber-200 bg-amber-50/60 p-3 space-y-2">
          <p className="text-sm font-medium text-gray-800">鄰近停車場位置（詳情頁可點）</p>
          <input
            className="w-full border rounded-md px-3 py-2 text-sm"
            placeholder="地圖連結（Google Maps／Apple Maps）"
            value={value.parkingMapUrl}
            onChange={(e) => onChange({ ...value, parkingMapUrl: e.target.value })}
          />
          <input
            className="w-full border rounded-md px-3 py-2 text-sm"
            placeholder="顯示名稱（例如：XX 停車場 B2）"
            maxLength={80}
            value={value.parkingMapLabel}
            onChange={(e) => onChange({ ...value, parkingMapLabel: e.target.value })}
          />
        </div>
      ) : null}

      <div>
        <div className="flex items-center justify-between gap-2 mb-2">
          <p className="text-sm font-medium text-gray-700">其他自訂項目（可選）</p>
          <button
            type="button"
            className="text-sm font-semibold text-pickcourt-navy hover:underline"
            onClick={() =>
              onChange({
                ...value,
                extras: [...value.extras, { label: '', category: '', highlight: false }],
              })
            }
          >
            ＋ 新增
          </button>
        </div>
        {value.extras.length === 0 ? (
          <p className="text-xs text-gray-500">多數情況用上面標籤即可；需要先再加自訂。</p>
        ) : (
          <ul className="space-y-2">
            {value.extras.map((extra, idx) => (
              <li
                key={idx}
                className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center border border-gray-100 rounded-lg p-2.5 bg-slate-50/80"
              >
                <input
                  className="sm:col-span-4 border rounded-md px-2.5 py-1.5 text-sm"
                  placeholder="設施名稱"
                  maxLength={40}
                  value={extra.label}
                  onChange={(e) => updateExtra(idx, { label: e.target.value })}
                />
                <input
                  className="sm:col-span-3 border rounded-md px-2.5 py-1.5 text-sm"
                  placeholder="分類（可空）"
                  maxLength={40}
                  value={extra.category || ''}
                  onChange={(e) => updateExtra(idx, { category: e.target.value })}
                />
                <label className="sm:col-span-3 inline-flex items-center gap-2 text-sm text-gray-700">
                  <input
                    type="checkbox"
                    checked={extra.highlight === true}
                    onChange={(e) => updateExtra(idx, { highlight: e.target.checked })}
                  />
                  重點標示
                </label>
                <button
                  type="button"
                  className="sm:col-span-2 text-sm text-red-600 hover:underline justify-self-start sm:justify-self-end"
                  onClick={() =>
                    onChange({
                      ...value,
                      extras: value.extras.filter((_, i) => i !== idx),
                    })
                  }
                >
                  刪除
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
};

export function emptyVenueFacilitiesForm(): VenueFacilitiesFormState {
  return {
    hasBathroom: '',
    hasChangingRoom: '',
    ceilingHeightMeters: '',
    ceilingHeightLabel: '',
    featureTags: [],
    parkingMapUrl: '',
    parkingMapLabel: '',
    extras: [],
  };
}

export function venueFacilitiesFormFromStore(
  vf?: {
    hasBathroom?: string;
    hasChangingRoom?: string;
    ceilingHeightMeters?: number | null;
    ceilingHeightLabel?: string;
    featureTags?: string[];
    parkingMapUrl?: string;
    parkingMapLabel?: string;
    extras?: Array<{ label?: string; category?: string; highlight?: boolean }>;
  } | null
): VenueFacilitiesFormState {
  return {
    hasBathroom: vf?.hasBathroom === 'yes' || vf?.hasBathroom === 'no' ? vf.hasBathroom : '',
    hasChangingRoom:
      vf?.hasChangingRoom === 'yes' || vf?.hasChangingRoom === 'no' ? vf.hasChangingRoom : '',
    ceilingHeightMeters:
      vf?.ceilingHeightMeters != null && Number.isFinite(Number(vf.ceilingHeightMeters))
        ? String(vf.ceilingHeightMeters)
        : '',
    ceilingHeightLabel: vf?.ceilingHeightLabel || '',
    featureTags: sanitizeFeatureTags(vf?.featureTags),
    parkingMapUrl: vf?.parkingMapUrl || '',
    parkingMapLabel: vf?.parkingMapLabel || '',
    extras: Array.isArray(vf?.extras)
      ? vf!.extras!.map((e) => ({
          label: e.label || '',
          category: e.category || '',
          highlight: e.highlight === true,
        }))
      : [],
  };
}

export function venueFacilitiesPayload(form: VenueFacilitiesFormState) {
  const meters =
    form.ceilingHeightMeters.trim() === '' ? null : Number(form.ceilingHeightMeters);
  return {
    hasBathroom: form.hasBathroom,
    hasChangingRoom: form.hasChangingRoom,
    ceilingHeightMeters:
      meters != null && Number.isFinite(meters) && meters >= 0 ? meters : null,
    ceilingHeightLabel: form.ceilingHeightLabel.trim().slice(0, 40),
    featureTags: sanitizeFeatureTags(form.featureTags),
    parkingMapUrl: form.parkingMapUrl.trim().slice(0, 500),
    parkingMapLabel: form.parkingMapLabel.trim().slice(0, 80),
    extras: form.extras
      .filter((e) => e.label.trim())
      .map((e) => ({
        label: e.label.trim().slice(0, 40),
        category: (e.category || '').trim().slice(0, 40),
        highlight: e.highlight === true,
      })),
  };
}

export default VenueFacilitiesEditor;
