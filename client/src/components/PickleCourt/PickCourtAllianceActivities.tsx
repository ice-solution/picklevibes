import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import apiConfig from '../../config/api';
import { i18nDateLocale } from '../../i18n';
import { resolveMediaUrl } from '../../utils/storeBrandUtils';
import { CalendarDaysIcon, MapPinIcon } from '@heroicons/react/24/outline';

type AllianceActivity = {
  id: string;
  title: string;
  startDate: string;
  location: string;
  store: {
    name: string;
    district?: string | null;
    logoUrl?: string | null;
  } | null;
};

function formatWhen(dateString: string, locale: string) {
  return new Date(dateString).toLocaleDateString(locale, {
    month: 'short',
    day: 'numeric',
    weekday: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

/** 首頁近期活動：橫向卡片（跟 mockup）；報名留喺詳情頁 */
const PickCourtAllianceActivities: React.FC = () => {
  const { t } = useTranslation();
  const [activities, setActivities] = useState<AllianceActivity[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = () => {
    const base = apiConfig.API_BASE_URL.replace(/\/$/, '');
    setLoading(true);
    setError('');
    fetch(`${base}/platform/alliance/activities?limit=8`)
      .then(async (r) => {
        const data = await r.json();
        if (!r.ok) throw new Error(data.message || t('pc.activities.loadFail'));
        setActivities(data.activities || []);
      })
      .catch((e) => {
        setActivities([]);
        setError(e instanceof Error ? e.message : t('pc.activities.loadFail'));
      })
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
  }, []);

  return (
    <section id="activities" className="py-10 lg:py-12 bg-slate-50 border-b border-slate-100">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex flex-wrap items-end justify-between gap-3 mb-5">
          <div>
            <h2 className="text-xl lg:text-2xl font-bold text-pickcourt-navy">{t('pc.activities.teaserTitle')}</h2>
            <p className="mt-1 text-sm text-slate-500">想報名先睇詳情；唔急都可以慢慢揀。</p>
          </div>
          <Link
            to="/activities"
            className="text-sm font-semibold text-pickcourt-navy/70 hover:text-pickcourt-navy"
          >
            {t('pc.activities.teaserMore')}
          </Link>
        </div>

        {loading && (
          <div className="flex gap-4 overflow-hidden" aria-busy="true" aria-label={t('pc.activities.loading')}>
            {[0, 1, 2].map((i) => (
              <div
                key={i}
                className="shrink-0 w-[260px] h-44 rounded-2xl bg-slate-200/70 animate-pulse"
              />
            ))}
          </div>
        )}

        {error && !loading && (
          <p className="text-sm text-red-700">
            {error}
            <button type="button" className="ml-2 underline" onClick={load}>
              {t('pc.activities.retry')}
            </button>
          </p>
        )}

        {!loading && !error && activities.length === 0 && (
          <p className="text-sm text-slate-500 py-6">{t('pc.activities.teaserEmpty')}</p>
        )}

        {!loading && !error && activities.length > 0 && (
          <ul className="flex gap-4 overflow-x-auto pb-2 -mx-1 px-1 snap-x snap-mandatory">
            {activities.map((activity) => {
              const logoSrc = resolveMediaUrl(activity.store?.logoUrl);
              return (
                <li key={activity.id} className="snap-start shrink-0 w-[min(78vw,280px)] lg:w-[300px]">
                  <Link
                    to={`/activities/${activity.id}`}
                    className="block h-full rounded-2xl border border-slate-200 bg-white overflow-hidden hover:shadow-[0_8px_24px_rgba(15,23,42,0.08)] transition-shadow"
                  >
                    <div className="h-28 flex items-center justify-center bg-gradient-to-br from-pickcourt-navy/90 to-pickcourt-navy-light px-4">
                      {logoSrc ? (
                        <img
                          src={logoSrc}
                          alt=""
                          loading="lazy"
                          decoding="async"
                          className="max-h-16 max-w-[70%] object-contain brightness-0 invert opacity-95"
                        />
                      ) : (
                        <span className="text-pickcourt-gold font-bold text-sm tracking-wide">
                          {activity.store?.name || 'PickCourt'}
                        </span>
                      )}
                    </div>
                    <div className="p-4">
                      <p className="font-bold text-pickcourt-navy leading-snug line-clamp-2">
                        {activity.title}
                      </p>
                      {activity.store?.name && (
                        <p className="mt-1 text-xs font-medium text-pickcourt-gold-dark truncate">
                          {activity.store.name}
                        </p>
                      )}
                      <p className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-xs text-slate-500">
                        <span className="inline-flex items-center gap-0.5">
                          <CalendarDaysIcon className="h-3.5 w-3.5" />
                          {formatWhen(activity.startDate, i18nDateLocale())}
                        </span>
                        {activity.location && (
                          <span className="inline-flex items-center gap-0.5 truncate">
                            <MapPinIcon className="h-3.5 w-3.5 shrink-0" />
                            {activity.location}
                          </span>
                        )}
                      </p>
                    </div>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </section>
  );
};

export default PickCourtAllianceActivities;
