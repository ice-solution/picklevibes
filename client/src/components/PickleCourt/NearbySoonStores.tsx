import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  ArrowRightIcon,
  MapPinIcon,
  ClockIcon,
  BuildingStorefrontIcon,
} from '@heroicons/react/24/outline';
import apiConfig from '../../config/api';
import { resolveMediaUrl } from '../../utils/storeBrandUtils';
import { COURT_TYPE_BADGE_LABEL } from '../../constants/hkDistricts';

/** 比賽場一組；單人場／特別場（training、solo、dink）另一組 */
function offerBucket(courtType?: string | null): 'match' | 'special' {
  return courtType === 'competition' ? 'match' : 'special';
}

type NearbyStoreCard = {
  store: {
    id: string;
    name: string;
    slug: string;
    district?: string | null;
    areaLabel?: string | null;
    logoUrl?: string | null;
    coverImage?: string | null;
    bannerUrl?: string | null;
  };
  /** competition | training | solo（solo 含 dink） */
  courtType?: string | null;
  courtName?: string | null;
  availableCourtCount: number;
  priceFrom: number | null;
  distanceKm: number | null;
  nextSlot: { date: string; startTime: string; endTime: string | null };
  bookingUrl?: string | null;
};

type NearbyResponse = {
  byStore: NearbyStoreCard[];
  meta: { sortedByDistance?: boolean; availableStoreCount?: number; scannedSlots?: string[] };
};

const NearbySoonStores: React.FC = () => {
  const { t } = useTranslation();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [data, setData] = useState<NearbyResponse | null>(null);
  const [usedGeo, setUsedGeo] = useState(false);

  const load = useCallback(async (geo: { lat: number; lng: number } | null) => {
    setLoading(true);
    setError('');
    const params = new URLSearchParams({ horizonHours: '2', duration: '60' });
    if (geo) {
      params.set('lat', String(geo.lat));
      params.set('lng', String(geo.lng));
    }
    try {
      const res = await fetch(
        `${apiConfig.API_BASE_URL}/platform/search/nearby-soon?${params.toString()}`
      );
      const json = await res.json();
      if (!res.ok) throw new Error(json.message || t('pc.nearbySoon.loadFail'));
      setData(json);
      setUsedGeo(Boolean(geo) && Boolean(json.meta?.sortedByDistance));
    } catch (e) {
      setData(null);
      setError(e instanceof Error ? e.message : t('pc.nearbySoon.loadFail'));
    } finally {
      setLoading(false);
    }
  }, [t]);

  useEffect(() => {
    let cancelled = false;
    const run = (geo: { lat: number; lng: number } | null) => {
      if (!cancelled) void load(geo);
    };

    if (!navigator.geolocation) {
      run(null);
      return () => {
        cancelled = true;
      };
    }

    navigator.geolocation.getCurrentPosition(
      (pos) => run({ lat: pos.coords.latitude, lng: pos.coords.longitude }),
      () => run(null),
      { enableHighAccuracy: false, timeout: 5000, maximumAge: 300000 }
    );

    return () => {
      cancelled = true;
    };
  }, [load]);

  const items = data?.byStore || [];

  const typeLabel = (type?: string | null) => {
    if (!type) return '';
    return COURT_TYPE_BADGE_LABEL[type] || type;
  };

  const grouped = useMemo(() => {
    const match: NearbyStoreCard[] = [];
    const special: NearbyStoreCard[] = [];
    for (const item of items) {
      if (offerBucket(item.courtType) === 'match') match.push(item);
      else special.push(item);
    }
    return [
      { key: 'match' as const, titleKey: 'pc.nearbySoon.groupMatch', items: match },
      { key: 'special' as const, titleKey: 'pc.nearbySoon.groupSpecial', items: special },
    ].filter((g) => g.items.length > 0);
  }, [items]);

  const renderCard = (item: NearbyStoreCard) => {
    const cover =
      resolveMediaUrl(item.store.coverImage || item.store.bannerUrl || item.store.logoUrl) || '';
    const href =
      item.bookingUrl ||
      `/booking/${item.store.slug}/${item.nextSlot.date}?startTime=${item.nextSlot.startTime}&duration=60`;
    const label = typeLabel(item.courtType);
    const cardKey = `${item.store.id}:${item.courtType || 'any'}:${item.nextSlot.startTime}`;
    return (
      <li
        key={cardKey}
        className="min-w-[260px] max-w-[300px] lg:min-w-0 lg:max-w-none snap-start"
      >
        <Link
          to={href.startsWith('http') ? href.replace(/^https?:\/\/[^/]+/, '') : href}
          className="flex gap-3 h-full rounded-xl border border-slate-200 bg-white p-3 hover:border-pickcourt-gold/50 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-pickcourt-gold"
        >
          <div className="w-16 h-16 shrink-0 rounded-lg overflow-hidden bg-slate-100">
            {cover ? (
              <img src={cover} alt="" className="w-full h-full object-cover" />
            ) : (
              <div className="w-full h-full flex items-center justify-center">
                <BuildingStorefrontIcon className="h-7 w-7 text-slate-300" />
              </div>
            )}
          </div>
          <div className="min-w-0 flex-1 flex flex-col">
            <p className="font-semibold text-pickcourt-navy text-sm line-clamp-1">
              {item.store.name}
            </p>
            {label && (
              <p className="mt-0.5">
                <span className="inline-flex items-center rounded-md bg-slate-100 px-1.5 py-0.5 text-[11px] font-semibold text-slate-700">
                  {label}
                  {item.courtName ? ` · ${item.courtName}` : ''}
                </span>
              </p>
            )}
            <p className="mt-0.5 text-[11px] text-slate-500 flex flex-wrap gap-x-2">
              {item.distanceKm != null ? (
                <span className="inline-flex items-center gap-0.5">
                  <MapPinIcon className="h-3 w-3" />
                  {item.distanceKm} km
                </span>
              ) : (
                (item.store.areaLabel || item.store.district) && (
                  <span className="inline-flex items-center gap-0.5">
                    <MapPinIcon className="h-3 w-3" />
                    {item.store.areaLabel || item.store.district}
                  </span>
                )
              )}
              <span className="inline-flex items-center gap-0.5">
                <ClockIcon className="h-3 w-3" />
                {item.nextSlot.startTime}
                {item.nextSlot.endTime ? `–${item.nextSlot.endTime}` : ''}
              </span>
            </p>
            <p className="mt-1 text-xs text-slate-600">
              {t('pc.nearbySoon.courtsAvailable', {
                count: item.availableCourtCount,
              })}
              {item.priceFrom != null && item.priceFrom > 0
                ? ` · ${t('pc.nearbySoon.priceFrom', { price: item.priceFrom })}`
                : ''}
            </p>
            <span className="mt-auto pt-2 inline-flex items-center gap-0.5 text-xs font-semibold text-[#0062E3]">
              {t('pc.nearbySoon.bookNow')}
              <ArrowRightIcon className="h-3.5 w-3.5" />
            </span>
          </div>
        </Link>
      </li>
    );
  };

  return (
    <section
      id="nearby-soon"
      className="py-10 lg:py-12 bg-slate-50 border-b border-slate-100"
      aria-labelledby="nearby-soon-heading"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-end justify-between gap-3 mb-5">
          <div>
            <h2
              id="nearby-soon-heading"
              className="text-xl lg:text-2xl font-bold text-pickcourt-navy"
            >
              {usedGeo ? t('pc.nearbySoon.titleNearby') : t('pc.nearbySoon.titleAllHk')}
            </h2>
            <p className="mt-1 text-sm text-slate-500">{t('pc.nearbySoon.subtitle')}</p>
          </div>
          <a
            href="#search"
            className="text-sm font-semibold text-pickcourt-navy/70 hover:text-pickcourt-navy shrink-0"
          >
            {t('pc.nearbySoon.searchLink')}
          </a>
        </div>

        {loading && (
          <div className="space-y-3" aria-busy="true" aria-label={t('pc.nearbySoon.loading')}>
            <p className="text-sm text-slate-500">{t('pc.nearbySoon.loading')}</p>
            <div className="flex gap-3 overflow-hidden">
              {[0, 1, 2].map((i) => (
                <div
                  key={i}
                  className="min-w-[260px] h-28 rounded-xl bg-slate-200/80 animate-pulse"
                />
              ))}
            </div>
          </div>
        )}

        {error && !loading && (
          <div className="rounded-xl border border-red-100 bg-red-50 px-4 py-3 text-sm text-red-700">
            {error}
            <button
              type="button"
              className="ml-2 underline font-medium"
              onClick={() => void load(null)}
            >
              {t('pc.nearbySoon.retry')}
            </button>
          </div>
        )}

        {!loading && !error && items.length === 0 && (
          <div className="rounded-xl border border-slate-200 bg-white px-4 py-8 text-center">
            <BuildingStorefrontIcon className="h-9 w-9 text-slate-300 mx-auto mb-2" />
            <p className="text-sm font-medium text-slate-800">{t('pc.nearbySoon.emptyTitle')}</p>
            <p className="text-xs text-slate-500 mt-1 mb-4">{t('pc.nearbySoon.emptyDesc')}</p>
            <div className="flex flex-wrap justify-center gap-3">
              <a href="#search" className="text-sm font-semibold text-pickcourt-navy underline">
                {t('pc.nearbySoon.searchLink')}
              </a>
              <Link to="/book" className="text-sm font-semibold text-slate-600 underline">
                {t('pc.nearbySoon.bookLink')}
              </Link>
            </div>
          </div>
        )}

        {!loading && !error && grouped.length > 0 && (
          <div className="space-y-8">
            {grouped.map((group) => (
              <div key={group.key}>
                <h3 className="text-sm font-bold text-pickcourt-navy tracking-wide mb-3">
                  {t(group.titleKey)}
                  <span className="ml-2 font-medium text-slate-400">{group.items.length}</span>
                </h3>
                <ul className="flex gap-3 overflow-x-auto pb-1 snap-x snap-mandatory lg:grid lg:grid-cols-3 lg:overflow-visible">
                  {group.items.slice(0, 6).map((item) => renderCard(item))}
                </ul>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
};

export default NearbySoonStores;
