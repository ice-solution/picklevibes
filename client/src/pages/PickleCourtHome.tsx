import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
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
  {
    title: '球館更容易被見到',
    desc: '上架聯盟後，球友一搜空缺就見到你嘅場館，唔使靠單店口碑慢慢傳。',
    image: '/images/platform/1.jpg',
    panel: 'bg-[#dbe4f0]',
  },
  {
    title: '球友掌握更多資訊',
    desc: '價錢、設施、政策同簡介集中睇，落場前心中有數，少啲來回查詢。',
    image: '/images/platform/2.jpg',
    panel: 'bg-[#f3ebd0]',
  },
  {
    title: '立刻知道邊度有場',
    desc: '揀地區、日期同時長，即時睇全港可訂空缺，唔使一間間問。',
    image: '/images/platform/3.jpg',
    panel: 'bg-[#f0ddd4]',
  },
  {
    title: '了解球館內容',
    desc: '標準場／練習場、地址與場館介紹一目了然，揀適合自己嘅地方。',
    image: '/images/platform/4.jpg',
    panel: 'bg-[#d8ebe0]',
  },
] as const;

const steps = [
  {
    step: '1',
    title: '搵場或揀店',
    desc: '用首頁快捷搜跨店搵空缺，或者去「訂場」揀熟店睇全日格。',
  },
  {
    step: '2',
    title: '揀時段',
    desc: '確認日期、1／2 小時同價錢；未登入都可以先睇位。',
  },
  {
    step: '3',
    title: '登入付款',
    desc: '鎖定時段後先登入／註冊，完成付款即訂場成功。',
  },
];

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

      <PickCourtAllianceActivities />

      {/* 聯盟合作場地 */}
      <section id="alliance" className="py-10 lg:py-14 bg-white border-b border-slate-100">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-end justify-between gap-3 mb-6">
            <div>
              <h2 className="text-xl lg:text-2xl font-bold text-pickcourt-navy">聯盟合作場地</h2>
              <p className="mt-1 text-sm text-slate-500">
                識店直接訂；唔識店用上面搜尋。
              </p>
            </div>
            <Link
              to="/book"
              className="text-sm font-semibold text-pickcourt-navy/70 hover:text-pickcourt-navy shrink-0"
            >
              全部
            </Link>
          </div>

          {allianceLoading && (
            <p className="text-slate-500 text-sm py-8">搵緊聯盟場地…</p>
          )}
          {allianceError && !allianceLoading && (
            <div className="text-sm text-red-700 py-6">
              {allianceError}
              <button
                type="button"
                className="ml-2 underline"
                onClick={() => window.location.reload()}
              >
                再試
              </button>
            </div>
          )}
          {!allianceLoading && !allianceError && allianceStores.length === 0 ? (
            <p className="text-slate-500 text-sm">
              暫時未有上架場地，請稍後再睇，或者先用上面搜尋試下。
            </p>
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
                        {s.courtCount} 個場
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
                          立即預約
                          <ArrowRightIcon className="h-4 w-4" />
                        </Link>
                        <Link
                          to={`/${s.slug}`}
                          className="inline-flex items-center justify-center px-3 text-sm font-medium text-pickcourt-navy/70 hover:text-pickcourt-gold rounded-xl border border-slate-200"
                        >
                          詳情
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
            <h2 className="text-xl lg:text-2xl font-bold text-pickcourt-navy">點樣訂場</h2>
            <p className="mt-1 text-sm text-slate-500">三步完成；付款前先登入就得。</p>
          </motion.div>

          <div className="grid sm:grid-cols-3 gap-6 lg:gap-10">
            {steps.map((s, i) => (
              <motion.div key={s.step} {...fadeUp} transition={{ delay: i * 0.08 }}>
                <span className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-pickcourt-gold text-pickcourt-navy-dark text-sm font-bold">
                  {s.step}
                </span>
                <h3 className="mt-3 text-base font-bold text-pickcourt-navy">{s.title}</h3>
                <p className="mt-1.5 text-sm text-slate-600 leading-relaxed">{s.desc}</p>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      <section id="platform" className="py-12 lg:py-16 bg-white border-y border-slate-200">
        <div id="venues" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <motion.div {...fadeUp} className="mb-8 lg:mb-10 max-w-2xl">
            <h2 className="text-2xl lg:text-3xl font-bold tracking-tight text-pickcourt-navy">
              平台介紹
            </h2>
            <p className="mt-2 text-sm lg:text-base text-slate-600 leading-relaxed">
              PickCourt 連接聯盟球館同球友：場館被見到，球友搵到位、睇到內容。
            </p>
          </motion.div>

          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 lg:gap-5">
            {platformValueCards.map((card, i) => (
              <motion.article
                key={card.title}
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
                  {card.title}
                </h3>
                <p className="mt-2 text-sm text-pickcourt-navy/75 leading-relaxed flex-1">
                  {card.desc}
                </p>
              </motion.article>
            ))}
          </div>
        </div>
      </section>

      <section id="contact" className="py-10 lg:py-12 bg-slate-100">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 text-center">
          <motion.div {...fadeUp}>
            <h2 className="text-lg font-bold text-pickcourt-navy">場地合作</h2>
            <p className="mt-2 text-sm text-slate-600">
              場館上架、產品演示：電郵聯絡即可。球友直接用上方搜尋或訂場。
            </p>
            <div className="mt-5 flex flex-col sm:flex-row gap-3 justify-center">
              <a
                href="mailto:info@pickcourt.hk?subject=PickCourt%20場地合作"
                className="inline-flex items-center justify-center gap-2 border border-pickcourt-navy/30 text-pickcourt-navy font-semibold px-6 py-2.5 rounded-xl hover:bg-white transition-colors text-sm"
              >
                電郵洽詢
              </a>
              <Link
                to="/register"
                className="inline-flex items-center justify-center gap-2 bg-pickcourt-navy text-white font-semibold px-6 py-2.5 rounded-xl hover:opacity-90 transition-colors text-sm"
              >
                球友註冊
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
