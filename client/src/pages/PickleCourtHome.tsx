import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { useTranslation } from 'react-i18next';
import apiConfig from '../config/api';
import SEO from '../components/SEO/SEO';
import {
  DEFAULT_SEO_DESCRIPTION,
  DEFAULT_SEO_KEYWORDS,
  DEFAULT_SEO_TITLE,
} from '../constants/platformBrand';
import PickleCourtNav from '../components/PickleCourt/PickleCourtNav';
import PickleCourtFooter from '../components/PickleCourt/PickleCourtFooter';
import PickleCourtCourtSearch from '../components/PickleCourt/PickleCourtCourtSearch';
import NearbySoonStores from '../components/PickleCourt/NearbySoonStores';
import PickCourtPremium from '../components/PickleCourt/PickCourtPremium';
import PickCourtAllianceActivities from '../components/PickleCourt/PickCourtAllianceActivities';
import { resolveMediaUrl } from '../utils/storeBrandUtils';
import {
  BuildingStorefrontIcon,
  ArrowRightIcon,
} from '@heroicons/react/24/outline';
import StoreListingMeta from '../components/PickleCourt/StoreListingMeta';
import type { VenueFacilities } from '../constants/venueFacilities';

const fadeUp = {
  initial: { opacity: 0, y: 20 },
  whileInView: { opacity: 1, y: 0 },
  viewport: { once: true, margin: '-48px' },
  transition: { duration: 0.45 },
};

const platformValueCards = [
  { titleKey: 'pc.home.card1Title', descKey: 'pc.home.card1Desc', image: '/images/platform/1.jpg', panel: 'bg-[#dbe4f0]' },
  { titleKey: 'pc.home.card2Title', descKey: 'pc.home.card2Desc', image: '/images/platform/2.jpg', panel: 'bg-[#f3ebd0]' },
  { titleKey: 'pc.home.card3Title', descKey: 'pc.home.card3Desc', image: '/images/platform/3.jpg', panel: 'bg-[#f0ddd4]' },
  { titleKey: 'pc.home.card4Title', descKey: 'pc.home.card4Desc', image: '/images/platform/4.jpg', panel: 'bg-[#d8ebe0]' },
] as const;

const steps = [
  { step: '1', titleKey: 'pc.home.step1Title', descKey: 'pc.home.step1Desc' },
  { step: '2', titleKey: 'pc.home.step2Title', descKey: 'pc.home.step2Desc' },
  { step: '3', titleKey: 'pc.home.step3Title', descKey: 'pc.home.step3Desc' },
] as const;

type AllianceStore = {
  id: string;
  name: string;
  slug: string;
  address: string;
  district?: string | null;
  areaLabel?: string | null;
  displayListPrice?: number | null;
  displayPromoPrice?: number | null;
  venueFacilities?: VenueFacilities | null;
  courtCount: number;
  tagline?: string | null;
  logoUrl?: string | null;
};

const PickleCourtHome: React.FC = () => {
  const { t } = useTranslation();
  const [allianceStores, setAllianceStores] = useState<AllianceStore[]>([]);
  const [allianceLoading, setAllianceLoading] = useState(true);
  const [allianceError, setAllianceError] = useState('');

  useEffect(() => {
    const base = apiConfig.API_BASE_URL.replace(/\/$/, '');
    setAllianceLoading(true);
    setAllianceError('');
    fetch(`${base}/platform/alliance/stores`)
      .then(async (r) => {
        const data = await r.json();
        if (!r.ok) throw new Error(data.message || '載入場地失敗');
        setAllianceStores(data.stores || []);
      })
      .catch((e) => {
        setAllianceStores([]);
        setAllianceError(e instanceof Error ? e.message : '載入場地失敗');
      })
      .finally(() => setAllianceLoading(false));
  }, []);

  return (
    <div id="top" className="min-h-screen bg-slate-50 text-pickcourt-navy pb-24 lg:pb-0">
      <SEO
        title={DEFAULT_SEO_TITLE}
        description={DEFAULT_SEO_DESCRIPTION}
        keywords={DEFAULT_SEO_KEYWORDS}
        url="/"
      />

      <PickleCourtNav />

      <PickleCourtCourtSearch embedded syncUrl />

      <NearbySoonStores />

      <PickCourtAllianceActivities />

      {/* 聯盟合作場地 */}
      <section id="alliance" className="py-10 lg:py-14 bg-white border-b border-slate-100">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-end justify-between gap-3 mb-6">
            <div>
              <h2 className="text-xl lg:text-2xl font-bold text-pickcourt-navy">{t('pc.home.allianceTitle')}</h2>
              <p className="mt-1 text-sm text-slate-500">{t('pc.home.allianceDesc')}</p>
            </div>
            <Link
              to="/book"
              className="text-sm font-semibold text-pickcourt-navy/70 hover:text-pickcourt-navy shrink-0"
            >
              {t('pc.home.allianceAll')}
            </Link>
          </div>

          {allianceLoading && (
            <p className="text-slate-500 text-sm py-8">{t('pc.home.allianceLoading')}</p>
          )}
          {allianceError && !allianceLoading && (
            <div className="text-sm text-red-700 py-6">
              {allianceError}
              <button
                type="button"
                className="ml-2 underline"
                onClick={() => window.location.reload()}
              >
                {t('pc.home.allianceRetry')}
              </button>
            </div>
          )}
          {!allianceLoading && !allianceError && allianceStores.length === 0 ? (
            <p className="text-slate-500 text-sm">{t('pc.home.allianceEmpty')}</p>
          ) : null}

          {!allianceLoading && allianceStores.length > 0 ? (
            <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-5 lg:gap-6">
              {allianceStores.map((s, i) => {
                const logoSrc = resolveMediaUrl(s.logoUrl);
                return (
                  <motion.article
                    key={s.id}
                    {...fadeUp}
                    transition={{ delay: i * 0.04 }}
                    className="rounded-2xl border border-slate-200/80 overflow-hidden bg-white hover:shadow-[0_8px_28px_rgba(15,23,42,0.08)] transition-shadow flex flex-col"
                  >
                    <div className="relative flex items-center justify-center min-h-[140px] lg:min-h-[160px] px-6 py-8 bg-gradient-to-br from-emerald-50 via-slate-50 to-sky-50">
                      {logoSrc ? (
                        <img
                          src={logoSrc}
                          alt={s.name}
                          className="max-h-20 max-w-[80%] w-auto object-contain"
                        />
                      ) : (
                        <div className="w-16 h-16 rounded-2xl bg-white/80 border border-slate-200 flex items-center justify-center">
                          <BuildingStorefrontIcon className="h-8 w-8 text-pickcourt-navy/35" />
                        </div>
                      )}
                      <span className="absolute top-3 right-3 text-xs font-bold bg-pickcourt-navy text-white rounded-lg px-2.5 py-1">
                        {t('pc.home.courtsCount', { count: s.courtCount })}
                      </span>
                    </div>
                    <div className="p-5 flex flex-col flex-1">
                      <h3 className="font-bold text-lg text-pickcourt-navy leading-snug">
                        {s.name}
                      </h3>
                      <StoreListingMeta
                        className="mt-2"
                        areaLabel={s.areaLabel}
                        district={s.district}
                        displayListPrice={s.displayListPrice}
                        displayPromoPrice={s.displayPromoPrice}
                        venueFacilities={s.venueFacilities}
                      />
                      {s.tagline && (
                        <p className="mt-1.5 text-sm text-pickcourt-gold-dark">{s.tagline}</p>
                      )}
                      <div className="mt-auto pt-4 flex gap-2">
                        <Link
                          to={`/book?store=${encodeURIComponent(s.slug)}`}
                          className="flex-1 inline-flex items-center justify-center gap-1 text-sm font-bold bg-pickcourt-navy text-white rounded-xl py-2.5 hover:opacity-90"
                        >
                          {t('pc.home.bookNow')}
                          <ArrowRightIcon className="h-4 w-4" />
                        </Link>
                        <Link
                          to={`/${s.slug}`}
                          className="inline-flex items-center justify-center px-3 text-sm font-medium text-pickcourt-navy/70 hover:text-pickcourt-gold rounded-xl border border-slate-200"
                        >
                          {t('pc.home.details')}
                        </Link>
                      </div>
                    </div>
                  </motion.article>
                );
              })}
            </div>
          ) : null}
        </div>
      </section>

      <PickCourtPremium />

      <section id="how-it-works" className="py-10 lg:py-14 bg-slate-50">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <motion.div {...fadeUp} className="mb-8">
            <h2 className="text-xl lg:text-2xl font-bold text-pickcourt-navy">{t('pc.home.howTitle')}</h2>
            <p className="mt-1 text-sm text-slate-500">{t('pc.home.howDesc')}</p>
          </motion.div>

          <div className="grid sm:grid-cols-3 gap-6 lg:gap-10">
            {steps.map((s, i) => (
              <motion.div key={s.step} {...fadeUp} transition={{ delay: i * 0.08 }}>
                <span className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-pickcourt-gold text-pickcourt-navy-dark text-sm font-bold">
                  {s.step}
                </span>
                <h3 className="mt-3 text-base font-bold text-pickcourt-navy">{t(s.titleKey)}</h3>
                <p className="mt-1.5 text-sm text-slate-600 leading-relaxed">{t(s.descKey)}</p>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      <section id="platform" className="py-12 lg:py-16 bg-white border-y border-slate-200">
        <div id="venues" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <motion.div {...fadeUp} className="mb-8 lg:mb-10 max-w-2xl">
            <h2 className="text-2xl lg:text-3xl font-bold tracking-tight text-pickcourt-navy">
              {t('pc.home.platformTitle')}
            </h2>
            <p className="mt-2 text-sm lg:text-base text-slate-600 leading-relaxed">
              {t('pc.home.platformDesc')}
            </p>
          </motion.div>

          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 lg:gap-5">
            {platformValueCards.map((card, i) => (
              <motion.article
                key={card.titleKey}
                {...fadeUp}
                transition={{ delay: i * 0.06, duration: 0.4 }}
                className={`group ${card.panel} rounded-2xl p-4 sm:p-5 flex flex-col`}
              >
                <div className="aspect-[4/3] rounded-xl overflow-hidden mb-4 bg-white/40">
                  <img
                    src={card.image}
                    alt=""
                    className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.02]"
                    loading="lazy"
                    decoding="async"
                  />
                </div>
                <h3 className="text-base sm:text-lg font-bold tracking-tight text-pickcourt-navy">
                  {t(card.titleKey)}
                </h3>
                <p className="mt-2 text-sm text-pickcourt-navy/75 leading-relaxed flex-1">
                  {t(card.descKey)}
                </p>
              </motion.article>
            ))}
          </div>
        </div>
      </section>

      <section id="contact" className="py-10 lg:py-12 bg-slate-100">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 text-center">
          <motion.div {...fadeUp}>
            <h2 className="text-lg font-bold text-pickcourt-navy">{t('pc.home.contactTitle')}</h2>
            <p className="mt-2 text-sm text-slate-600">{t('pc.home.contactDesc')}</p>
            <div className="mt-5 flex flex-col sm:flex-row gap-3 justify-center">
              <a
                href="mailto:info@pickcourt.hk?subject=PickCourt%20Venue%20Partnership"
                className="inline-flex items-center justify-center gap-2 border border-pickcourt-navy/30 text-pickcourt-navy font-semibold px-6 py-2.5 rounded-xl hover:bg-white transition-colors text-sm"
              >
                {t('pc.home.contactEmail')}
              </a>
              <Link
                to="/register"
                className="inline-flex items-center justify-center gap-2 bg-pickcourt-navy text-white font-semibold px-6 py-2.5 rounded-xl hover:opacity-90 transition-colors text-sm"
              >
                {t('pc.home.contactRegister')}
              </Link>
            </div>
          </motion.div>
        </div>
      </section>

      <PickleCourtFooter />
    </div>
  );
};

export default PickleCourtHome;
