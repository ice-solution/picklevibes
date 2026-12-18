import React from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRightIcon,
  UserGroupIcon,
  CheckCircleIcon,
  BuildingStorefrontIcon,
} from '@heroicons/react/24/outline';
import { resolveMediaUrl } from '../../utils/storeBrandUtils';
import { formatDisplayPrice } from '../../constants/venueFeatureTags';
import { suggestCourtSlug } from '../../constants/courtSlug';
import type { PricingTimeSlot } from '../../constants/courtPricing';

const COURT_TYPE_LABEL: Record<string, string> = {
  competition: '標準場',
  training: '非標準場',
  solo: '單人場',
  dink: '發球機場',
};

export type OfferCourt = {
  id: string;
  name: string;
  slug: string;
  number: number | string;
  type: string;
  capacity: number;
  description?: string;
  images?: Array<string | { url?: string; path?: string }>;
  pricing?: {
    timeSlots?: PricingTimeSlot[];
    peakHour?: number;
    offPeak?: number;
  } | null;
};

type Props = {
  storeSlug: string;
  courts: OfferCourt[];
  displayListPrice?: number | null;
  displayPromoPrice?: number | null;
  primaryColor: string;
};

function courtImage(court: OfferCourt): string | null {
  const raw = Array.isArray(court.images) ? court.images[0] : null;
  if (!raw) return null;
  if (typeof raw === 'string') return resolveMediaUrl(raw);
  return resolveMediaUrl(raw.url || raw.path || '');
}

function numOrNull(v: unknown): number | null {
  if (v === null || v === undefined || v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) && n >= 0 ? n : null;
}

/** 由時段推「起」價：最低正價、最低優惠（有填先計） */
function pricesFromSlots(slots?: PricingTimeSlot[]): {
  list: number | null;
  promo: number | null;
} {
  if (!Array.isArray(slots) || slots.length === 0) {
    return { list: null, promo: null };
  }
  const lists: number[] = [];
  const promos: number[] = [];
  slots.forEach((s) => {
    const list = numOrNull(s.price);
    if (list != null) lists.push(list);
    const promoRaw = s.promoPrice;
    if (promoRaw !== null && promoRaw !== undefined && String(promoRaw).trim() !== '') {
      const promo = numOrNull(promoRaw);
      if (promo != null) promos.push(promo);
    }
  });
  return {
    list: lists.length ? Math.min(...lists) : null,
    promo: promos.length ? Math.min(...promos) : null,
  };
}

/**
 * 優先店鋪手填展示價；否則用該場時段價。
 * 顯示：有優惠 → 大字優惠 + 正價刪除線；冇 → 大字正價。
 */
function resolveDisplayPrices(
  court: OfferCourt,
  storeList: number | null,
  storePromo: number | null
): { list: number | null; promo: number | null } {
  if (storeList != null || storePromo != null) {
    return { list: storeList, promo: storePromo };
  }
  const fromSlots = pricesFromSlots(court.pricing?.timeSlots);
  if (fromSlots.list != null || fromSlots.promo != null) return fromSlots;
  const off = numOrNull(court.pricing?.offPeak);
  const peak = numOrNull(court.pricing?.peakHour);
  if (off != null || peak != null) {
    const vals = [off, peak].filter((n): n is number => n != null);
    return { list: vals.length ? Math.min(...vals) : null, promo: null };
  }
  return { list: null, promo: null };
}

/** Trip.com 式：左場資訊 + 右價／預訂欄 */
const StoreCourtOfferRows: React.FC<Props> = ({
  storeSlug,
  courts,
  displayListPrice,
  displayPromoPrice,
  primaryColor,
}) => {
  if (courts.length === 0) return null;

  const storeList = numOrNull(displayListPrice);
  const storePromo = numOrNull(displayPromoPrice);

  return (
    <section>
      <div className="flex items-end justify-between gap-3 mb-5">
        <div>
          <h2 className="text-xl font-bold text-gray-900">可預約場地</h2>
          <p className="mt-1 text-sm text-slate-500">共 {courts.length} 個場 · 對照價錢後即訂</p>
        </div>
      </div>

      <ul className="space-y-4">
        {courts.map((court) => {
          const img = courtImage(court);
          const typeLabel = COURT_TYPE_LABEL[court.type];
          const bookPath = `/booking/${storeSlug}/${
            court.slug || suggestCourtSlug(court.type, court.number)
          }#date`;

          const { list, promo } = resolveDisplayPrices(court, storeList, storePromo);
          const hasPromo = promo != null && (list == null || promo !== list);
          const mainPrice = hasPromo ? promo : list;
          const mainLabel = formatDisplayPrice(mainPrice);
          const strikeLabel = hasPromo && list != null ? formatDisplayPrice(list) : null;

          const amenityItems = [
            typeLabel ? { label: typeLabel } : null,
            { label: `最多 ${court.capacity} 人` },
            court.description
              ? {
                  label:
                    court.description.slice(0, 28) +
                    (court.description.length > 28 ? '…' : ''),
                }
              : null,
          ].filter(Boolean) as Array<{ label: string }>;

          return (
            <li
              key={court.id}
              className="rounded-2xl border border-slate-200 bg-white overflow-hidden shadow-[0_4px_16px_rgba(15,23,42,0.04)]"
            >
              <div className="lg:flex lg:min-h-[200px]">
                <div className="lg:w-[300px] xl:w-[320px] shrink-0 border-b lg:border-b-0 lg:border-r border-slate-100 p-4 sm:p-5 flex gap-3">
                  <div className="relative w-24 h-24 sm:w-28 sm:h-28 shrink-0 rounded-xl overflow-hidden bg-slate-100">
                    {img ? (
                      <img
                        src={img}
                        alt={court.name}
                        className="absolute inset-0 w-full h-full object-cover"
                      />
                    ) : (
                      <div className="absolute inset-0 flex items-center justify-center text-slate-300">
                        <BuildingStorefrontIcon className="h-8 w-8" />
                      </div>
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <h3 className="font-bold text-lg text-pickcourt-navy leading-snug">
                      {court.name}
                    </h3>
                    <p className="mt-0.5 text-xs text-slate-400">#{court.number}</p>
                    <ul className="mt-3 grid grid-cols-1 gap-1.5">
                      {amenityItems.map((a) => (
                        <li
                          key={a.label}
                          className="flex items-start gap-1.5 text-xs text-slate-600"
                        >
                          <CheckCircleIcon className="h-3.5 w-3.5 shrink-0 mt-0.5 text-slate-400" />
                          <span className="line-clamp-2">{a.label}</span>
                        </li>
                      ))}
                      <li className="flex items-center gap-1.5 text-xs text-slate-500">
                        <UserGroupIcon className="h-3.5 w-3.5 shrink-0" />
                        可線上預約時段
                      </li>
                    </ul>
                    <Link
                      to={bookPath}
                      className="mt-3 inline-flex text-xs font-semibold text-pickcourt-navy underline underline-offset-2"
                    >
                      場地詳情／揀時段
                    </Link>
                  </div>
                </div>

                <div className="flex-1 min-w-0 flex">
                  <div className="w-full sm:max-w-[280px] p-4 sm:p-5 flex flex-col border-slate-100">
                    <span
                      className={`inline-flex self-start text-[11px] font-bold px-2 py-0.5 rounded ${
                        hasPromo
                          ? 'bg-pickcourt-gold/20 text-pickcourt-gold-dark'
                          : 'bg-sky-50 text-sky-800'
                      }`}
                    >
                      {hasPromo ? '優惠價' : mainLabel ? '正價' : '即時查位'}
                    </span>
                    <div className="mt-4 flex-1">
                      {mainLabel ? (
                        <>
                          <p
                            className="text-2xl font-bold tracking-tight"
                            style={{ color: hasPromo ? primaryColor : '#0f1f3d' }}
                          >
                            {mainLabel}
                          </p>
                          <p className="text-xs text-slate-500 mt-0.5">起／小時</p>
                          {strikeLabel ? (
                            <p className="mt-1 text-xs text-slate-400 line-through">
                              正價 {strikeLabel}
                            </p>
                          ) : null}
                        </>
                      ) : (
                        <>
                          <p className="text-xl font-bold text-pickcourt-navy">查看時段</p>
                          <p className="text-xs text-slate-500 mt-0.5">進場後可見各鐘價</p>
                        </>
                      )}
                      <ul className="mt-3 space-y-1.5 text-xs text-slate-600">
                        <li className="flex items-center gap-1.5">
                          <CheckCircleIcon className="h-3.5 w-3.5 text-emerald-600" />
                          線上即時睇位
                        </li>
                        <li className="flex items-center gap-1.5">
                          <CheckCircleIcon className="h-3.5 w-3.5 text-emerald-600" />
                          登入後付款鎖定
                        </li>
                      </ul>
                    </div>
                    <Link
                      to={bookPath}
                      className="mt-4 inline-flex items-center justify-center gap-1.5 rounded-xl px-4 py-2.5 text-sm font-bold text-white hover:opacity-90 transition-opacity"
                      style={{ backgroundColor: primaryColor }}
                    >
                      預訂
                      <ArrowRightIcon className="h-4 w-4" />
                    </Link>
                  </div>
                </div>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
};

export default StoreCourtOfferRows;
