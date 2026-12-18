import React, { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { motion } from 'framer-motion';
import apiConfig from '../config/api';
import { i18nDateLocale } from '../i18n';
import SEO from '../components/SEO/SEO';
import PickleCourtNav from '../components/PickleCourt/PickleCourtNav';
import PickleCourtFooter from '../components/PickleCourt/PickleCourtFooter';
import { resolveMediaUrl, storeBrandStyles, storePrimaryColor } from '../utils/storeBrandUtils';
import { PICKCOURT_HOME, PICKCOURT_ACCOUNT, pickcourtHomeHash } from '../utils/pickcourtRoutes';
import { useStoreTenantHost } from '../contexts/StoreTenantHostContext';
import {
  MapPinIcon,
  PhoneIcon,
  CalendarDaysIcon,
  ArrowRightIcon,
  TrophyIcon,
} from '@heroicons/react/24/outline';
import StoreVenueFacilities from '../components/PickleCourt/StoreVenueFacilities';
import StoreListingMeta from '../components/PickleCourt/StoreListingMeta';
import StoreGalleryStrip from '../components/PickleCourt/StoreGalleryStrip';
import StoreCourtOfferRows from '../components/PickleCourt/StoreCourtOfferRows';
import { hasVenueFacilitiesToShow, type VenueFacilities } from '../constants/venueFacilities';
import { storeAreaDisplay } from '../constants/venueFeatureTags';

type StoreCourt = {
  id: string;
  name: string;
  slug: string;
  number: number | string;
  type: string;
  capacity: number;
  description?: string;
  images?: Array<string | { url?: string; path?: string }>;
  operatingHours?: any;
  pricing?: {
    timeSlots?: Array<{
      startTime: string;
      endTime: string;
      price: number;
      promoPrice?: number | null;
      name: string;
    }>;
    peakHour?: number;
    offPeak?: number;
  } | null;
};

type GameHall = {
  id: string;
  name: string;
  description?: string;
  seasonKey: string;
};

type StorePublicData = {
  id: string;
  name: string;
  slug: string;
  address: string;
  district?: string | null;
  phone?: string;
  intro?: string;
  tagline?: string | null;
  areaLabel?: string | null;
  displayListPrice?: number | null;
  displayPromoPrice?: number | null;
  logoUrl?: string | null;
  bannerUrl?: string | null;
  galleryImages?: string[];
  primaryColor?: string | null;
  enableRecharge?: boolean;
  courtCount?: number;
  courts?: StoreCourt[];
  gameHalls?: GameHall[];
  bookingPoliciesResolved?: {
    cancellationLines: string[];
    importantRemindersLines: string[];
    usageNoticeText: string;
  };
  playerReviews?: {
    overallScore: number | null;
    overallLabel?: string;
    categories: Array<{ key: string; label: string; score: number }>;
    summaryText?: string;
    categorySummaries: Array<{ title: string; reviewCount: number; text: string }>;
  } | null;
  venueFacilities?: VenueFacilities | null;
};

const fadeUp = {
  initial: { opacity: 0, y: 16 },
  whileInView: { opacity: 1, y: 0 },
  viewport: { once: true, margin: '-40px' },
  transition: { duration: 0.4 },
};

const StorePublic: React.FC = () => {
  const { t } = useTranslation();
  const { storeSlug = '' } = useParams<{ storeSlug: string }>();
  const { isConsumerHost } = useStoreTenantHost();
  const [store, setStore] = useState<StorePublicData | null>(null);
  const [loading, setLoading] = useState(true);
  const [storeActivities, setStoreActivities] = useState<
    Array<{ id: string; title: string; startDate: string; location?: string; price?: number }>
  >([]);

  useEffect(() => {
    const base = apiConfig.API_BASE_URL.replace(/\/$/, '');
    fetch(`${base}/platform/stores/${encodeURIComponent(storeSlug)}`)
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((data) => setStore(data.store))
      .catch(() => setStore(null))
      .finally(() => setLoading(false));
  }, [storeSlug]);

  useEffect(() => {
    if (!storeSlug) return;
    const base = apiConfig.API_BASE_URL.replace(/\/$/, '');
    fetch(
      `${base}/platform/alliance/activities?store=${encodeURIComponent(storeSlug)}&limit=6`
    )
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((data) => setStoreActivities(data.activities || []))
      .catch(() => setStoreActivities([]));
  }, [storeSlug]);

  const primary = useMemo(
    () => storePrimaryColor(store ? { branding: { primaryColor: store.primaryColor || undefined } } : null),
    [store]
  );
  const brandStyle = useMemo(() => storeBrandStyles(primary), [primary]);

  if (loading) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-slate-50 gap-3">
        <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-pickcourt-gold" />
        <p className="text-sm text-gray-500">{t('pc.store.loading')}</p>
      </div>
    );
  }

  if (!store) {
    return (
      <div className="min-h-screen flex flex-col bg-slate-50">
        {!isConsumerHost && <PickleCourtNav />}
        <div className="flex-1 flex flex-col items-center justify-center px-4 pt-24">
          <h1 className="text-2xl font-bold text-gray-900">{t('pc.store.notFoundTitle')}</h1>
          <p className="mt-2 text-gray-500 text-sm">{t('pc.store.notFoundDesc')}</p>
          <Link to={PICKCOURT_HOME} className="mt-6 text-pickcourt-navy font-medium hover:text-pickcourt-gold">
            {t('pc.store.backHome')}
          </Link>
        </div>
        {!isConsumerHost && <PickleCourtFooter />}
      </div>
    );
  }

  const courts = store.courts || [];
  const gameHalls = store.gameHalls || [];

  return (
    <div className="min-h-screen bg-slate-50 pb-24 lg:pb-0" style={brandStyle}>
      <SEO
        title={`${store.name} | PickCourt 聯盟場地`}
        description={store.tagline || store.intro?.slice(0, 120) || `${store.name} — PickCourt 聯盟匹克球場地`}
        url={`/${store.slug}`}
      />

      {!isConsumerHost && <PickleCourtNav />}

      <header
        className={`relative text-white overflow-hidden ${isConsumerHost ? 'pt-8' : 'pt-24 lg:pt-28'}`}
        style={
          store.bannerUrl
            ? undefined
            : {
                background: `linear-gradient(135deg, color-mix(in srgb, ${primary} 88%, black) 0%, ${primary} 45%, color-mix(in srgb, ${primary} 70%, #c9a227) 100%)`,
              }
        }
      >
        {store.bannerUrl ? (
          <>
            <img
              src={resolveMediaUrl(store.bannerUrl) || ''}
              alt=""
              className="absolute inset-0 w-full h-full object-cover"
            />
            {/* 輕量暗角方便讀白字，唔用品牌主色蓋住 banner */}
            <div className="absolute inset-0 bg-gradient-to-t from-black/55 via-black/25 to-black/20" />
          </>
        ) : (
          <div className="absolute inset-0 opacity-20 pointer-events-none">
            <div
              className="absolute inset-0"
              style={{
                backgroundImage: `radial-gradient(circle at 15% 40%, rgba(255,255,255,0.35) 0%, transparent 45%),
                radial-gradient(circle at 85% 20%, rgba(201,162,39,0.4) 0%, transparent 40%)`,
              }}
            />
          </div>
        )}

        <div className="relative max-w-5xl mx-auto px-4 sm:px-6 py-12 sm:py-16">
          {!isConsumerHost && (
            <Link to={PICKCOURT_HOME} className="text-sm text-white/70 hover:text-white">
              ← PickCourt
            </Link>
          )}

          <div className={`flex flex-col sm:flex-row gap-6 items-start ${isConsumerHost ? '' : 'mt-6'}`}>
            {store.logoUrl ? (
              <img
                src={resolveMediaUrl(store.logoUrl) || ''}
                alt=""
                className="w-24 h-24 sm:w-28 sm:h-28 rounded-2xl object-contain bg-white/15 p-2 shadow-lg"
              />
            ) : (
              <div className="w-24 h-24 rounded-2xl bg-white/15 flex items-center justify-center text-3xl font-bold">
                {store.name.charAt(0)}
              </div>
            )}
            <div className="flex-1 min-w-0">
              <h1 className="text-3xl sm:text-4xl font-bold tracking-tight">{store.name}</h1>
              {store.tagline && (
                <p className="mt-2 text-lg text-white/90 font-medium">{store.tagline}</p>
              )}
              <div className="mt-4 space-y-1.5 text-sm text-white/80">
                {storeAreaDisplay(store) ? (
                  <p className="flex items-start gap-2">
                    <MapPinIcon className="w-4 h-4 shrink-0 mt-0.5" />
                    {storeAreaDisplay(store)}
                  </p>
                ) : null}
                {store.address ? (
                  <p className="flex items-start gap-2 text-white/70">
                    <MapPinIcon className="w-4 h-4 shrink-0 mt-0.5 opacity-0" aria-hidden />
                    <span>
                      <span className="text-white/50">{t('pc.store.addressDetail')}</span>
                      {store.address}
                    </span>
                  </p>
                ) : null}
                {store.phone && (
                  <p className="flex items-center gap-2">
                    <PhoneIcon className="w-4 h-4 shrink-0" />
                    <a href={`tel:${store.phone}`} className="hover:text-white">
                      {store.phone}
                    </a>
                  </p>
                )}
              </div>
              <div className="mt-3">
                <StoreListingMeta
                  areaLabel={null}
                  district={null}
                  displayListPrice={store.displayListPrice}
                  displayPromoPrice={store.displayPromoPrice}
                  venueFacilities={store.venueFacilities}
                  chipLimit={6}
                  className="[&_p]:text-white/85 [&_span]:text-white/90 [&_li]:bg-white/15 [&_li]:text-white"
                />
              </div>
            </div>
          </div>

          <div className="mt-8 flex flex-wrap items-center gap-3">
            <Link
              to={`/book?store=${encodeURIComponent(store.slug)}`}
              className="inline-flex items-center gap-2 bg-white font-bold px-6 py-3 rounded-xl shadow-md hover:bg-white/95 transition-colors"
              style={{ color: primary }}
            >
              <CalendarDaysIcon className="w-5 h-5" />
              {t('pc.store.bookNow')}
            </Link>
            <Link
              to={pickcourtHomeHash('search')}
              className="inline-flex items-center gap-2 border border-white/40 text-white font-semibold px-6 py-3 rounded-xl hover:bg-white/10 transition-colors"
            >
              {t('pc.store.searchOther')}
              <ArrowRightIcon className="w-4 h-4" />
            </Link>
          </div>
          {store.enableRecharge !== false && (
            <p className="mt-3 text-xs text-white/70">
              {t('pc.store.needCredits')}
              <Link
                to={`${PICKCOURT_ACCOUNT.recharge}?store=${encodeURIComponent(store.slug)}`}
                className="underline ml-1 hover:text-white"
              >
                {t('pc.store.rechargeStore')}
              </Link>
              {' · '}
              <Link to={PICKCOURT_ACCOUNT.vouchers} className="underline hover:text-white">
                {t('pc.store.platformVoucher')}
              </Link>
            </p>
          )}
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 sm:px-6 py-8 sm:py-12 space-y-8 sm:space-y-10">
        {/* 1. 圖片列表（Banner 已在 header） */}
        {(store.galleryImages || []).length > 0 ? (
          <motion.div {...fadeUp}>
            <StoreGalleryStrip images={store.galleryImages || []} storeName={store.name} />
          </motion.div>
        ) : null}

        {/* 2. 場地列表（Trip.com 式對照欄） */}
        {courts.length > 0 ? (
          <motion.div {...fadeUp}>
            <StoreCourtOfferRows
              storeSlug={store.slug}
              courts={courts}
              displayListPrice={store.displayListPrice}
              displayPromoPrice={store.displayPromoPrice}
              primaryColor={primary}
            />
          </motion.div>
        ) : null}

        {/* 本店活動 */}
        {storeActivities.length > 0 ? (
          <motion.section {...fadeUp} className="bg-white rounded-2xl shadow-sm border border-slate-200 p-6 sm:p-8">
            <div className="flex items-end justify-between gap-3 mb-5">
              <div>
                <h2 className="text-xl font-bold text-gray-900">{t('pc.store.storeActivities')}</h2>
                <p className="text-sm text-gray-500 mt-1">{t('pc.store.storeActivitiesDesc')}</p>
              </div>
              <Link
                to="/activities"
                className="text-sm font-semibold shrink-0 hover:underline"
                style={{ color: primary }}
              >
                {t('pc.store.allActivities')}
              </Link>
            </div>
            <ul className="space-y-2">
              {storeActivities.map((a) => (
                <li key={a.id}>
                  <Link
                    to={`/activities/${a.id}`}
                    className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 px-4 py-3 hover:border-slate-300 transition-colors"
                  >
                    <div className="min-w-0">
                      <p className="font-semibold text-gray-900 truncate">{a.title}</p>
                      <p className="mt-0.5 text-xs text-gray-500">
                        {new Date(a.startDate).toLocaleDateString(i18nDateLocale(), {
                          month: 'short',
                          day: 'numeric',
                          weekday: 'short',
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                        {a.location ? ` · ${a.location}` : ''}
                      </p>
                    </div>
                    <ArrowRightIcon className="h-4 w-4 text-gray-400 shrink-0" />
                  </Link>
                </li>
              ))}
            </ul>
          </motion.section>
        ) : null}

        {/* 3. 簡單介紹 + 設施 + 政策 */}
        {store.intro ? (
          <motion.section {...fadeUp} className="bg-white rounded-2xl shadow-sm border border-slate-200 p-6 sm:p-8">
            <h2 className="text-xl font-bold text-gray-900 mb-4">{t('pc.store.intro')}</h2>
            <p className="text-gray-700 leading-relaxed whitespace-pre-line">{store.intro}</p>
          </motion.section>
        ) : null}

        {hasVenueFacilitiesToShow(store.venueFacilities) ? (
          <motion.section
            {...fadeUp}
            className="bg-white rounded-2xl shadow-sm border border-slate-200 p-6 sm:p-8"
          >
            <StoreVenueFacilities venueFacilities={store.venueFacilities} />
          </motion.section>
        ) : null}

        {store.playerReviews &&
          (store.playerReviews.summaryText ||
            store.playerReviews.overallLabel ||
            (store.playerReviews.categorySummaries || []).some((b) => b.text)) && (
          <motion.section {...fadeUp} className="bg-white rounded-2xl shadow-sm border border-slate-200 p-6 sm:p-8">
            <h2 className="text-xl font-bold text-gray-900 mb-4">{t('pc.store.reviews')}</h2>
            <div className="space-y-4">
              {store.playerReviews.overallLabel && (
                <p className="text-sm font-medium text-pickcourt-navy">{store.playerReviews.overallLabel}</p>
              )}
              {store.playerReviews.summaryText && (
                <div className="rounded-xl bg-slate-50 border border-slate-200 p-4">
                  <p className="text-sm text-gray-700 leading-relaxed whitespace-pre-line">
                    {store.playerReviews.summaryText}
                  </p>
                </div>
              )}
              {(store.playerReviews.categorySummaries || [])
                .filter((block) => block.text)
                .map((block) => (
                  <div key={block.title} className="border-b border-slate-100 pb-3 last:border-0">
                    <p className="text-sm font-semibold text-gray-900">{block.title}</p>
                    <p className="text-sm text-gray-600 mt-1 leading-relaxed">{block.text}</p>
                  </div>
                ))}
            </div>
          </motion.section>
        )}

        {store.bookingPoliciesResolved && (
          <motion.section {...fadeUp} className="bg-white rounded-2xl shadow-sm border border-slate-200 p-6 sm:p-8">
            <h2 className="text-xl font-bold text-gray-900 mb-6">{t('pc.store.policy')}</h2>
            <div className="space-y-6">
              <div>
                <h3 className="font-semibold text-gray-900 mb-2">{t('pc.store.cancelWeather')}</h3>
                <ul className="list-disc list-inside text-sm text-gray-700 space-y-1">
                  {store.bookingPoliciesResolved.cancellationLines.map((line) => (
                    <li key={line}>{line}</li>
                  ))}
                </ul>
              </div>
              <div>
                <h3 className="font-semibold text-gray-900 mb-2">{t('pc.store.reminders')}</h3>
                <ul className="list-disc list-inside text-sm text-gray-700 space-y-1">
                  {store.bookingPoliciesResolved.importantRemindersLines.map((line) => (
                    <li key={line}>{line}</li>
                  ))}
                </ul>
              </div>
              {store.bookingPoliciesResolved.usageNoticeText && (
                <div>
                  <h3 className="font-semibold text-gray-900 mb-2">場地使用須知</h3>
                  <p className="text-sm text-gray-700 leading-relaxed whitespace-pre-line">
                    {store.bookingPoliciesResolved.usageNoticeText}
                  </p>
                </div>
              )}
            </div>
          </motion.section>
        )}

        {gameHalls.length > 0 && (
          <motion.section {...fadeUp} className="bg-white rounded-2xl shadow-sm border border-slate-200 p-6 sm:p-8">
            <div className="flex items-center gap-3 mb-6">
              <TrophyIcon className="w-7 h-7 text-pickcourt-gold" />
              <div>
                <h2 className="text-xl font-bold text-gray-900">計分廳 · 比賽</h2>
                <p className="text-sm text-gray-500">場內比賽與排行榜</p>
              </div>
            </div>
            <ul className="space-y-3">
              {gameHalls.map((hall) => (
                <li
                  key={hall.id}
                  className="rounded-xl border border-slate-200 px-4 py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2"
                >
                  <div>
                    <p className="font-semibold text-gray-900">{hall.name}</p>
                    {hall.description && (
                      <p className="text-sm text-gray-500 mt-0.5">{hall.description}</p>
                    )}
                  </div>
                  <span className="text-xs text-gray-400 shrink-0">賽季 {hall.seasonKey}</span>
                </li>
              ))}
            </ul>
          </motion.section>
        )}

        {!store.intro && courts.length === 0 && (store.galleryImages || []).length === 0 && (
          <section className="bg-white rounded-2xl border border-dashed border-slate-300 p-8 text-center text-gray-500">
            場地資訊整理中，請直接按「立即預約」查看可選時段
          </section>
        )}
      </main>

      {!isConsumerHost && <PickleCourtFooter />}
    </div>
  );
};

export default StorePublic;
