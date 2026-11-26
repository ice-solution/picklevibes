import React from 'react';
import { MapPinIcon } from '@heroicons/react/24/outline';
import { formatDisplayPrice, storeAreaDisplay } from '../../constants/venueFeatureTags';
import { pickVenueFeatureChips, type VenueFacilities } from '../../constants/venueFacilities';

type Props = {
  areaLabel?: string | null;
  district?: string | null;
  displayListPrice?: number | null;
  displayPromoPrice?: number | null;
  venueFacilities?: VenueFacilities | null;
  chipLimit?: number;
  className?: string;
};

/** 列表／店卡：大概範圍 + 展示價 + 特色 chip（唔出門牌） */
const StoreListingMeta: React.FC<Props> = ({
  areaLabel,
  district,
  displayListPrice,
  displayPromoPrice,
  venueFacilities,
  chipLimit = 4,
  className = '',
}) => {
  const area = storeAreaDisplay({ areaLabel, district });
  const list = formatDisplayPrice(displayListPrice);
  const promo = formatDisplayPrice(displayPromoPrice);
  const chips = pickVenueFeatureChips(venueFacilities, chipLimit);

  if (!area && !list && !promo && chips.length === 0) return null;

  return (
    <div className={`space-y-2 ${className}`}>
      {area ? (
        <p className="text-sm text-slate-600 flex items-start gap-1.5">
          <MapPinIcon className="h-4 w-4 shrink-0 mt-0.5 text-slate-400" aria-hidden />
          <span>{area}</span>
        </p>
      ) : null}

      {(list || promo) && (
        <p className="text-sm flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
          {promo ? (
            <span className="font-bold text-pickcourt-navy">
              優惠價 {promo}
              <span className="font-medium text-slate-500"> 起/小時</span>
            </span>
          ) : null}
          {list && promo ? (
            <span className="text-slate-400 line-through text-xs">正價 {list}</span>
          ) : null}
          {list && !promo ? (
            <span className="font-bold text-pickcourt-navy">
              {list}
              <span className="font-medium text-slate-500"> 起/小時</span>
            </span>
          ) : null}
        </p>
      )}

      {chips.length > 0 ? (
        <ul className="flex flex-wrap gap-1.5">
          {chips.map((c) => (
            <li
              key={c.id}
              className="text-[11px] font-medium px-2 py-0.5 rounded-md bg-slate-100 text-pickcourt-navy"
            >
              {c.label}
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
};

export default StoreListingMeta;
