import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { CalendarDaysIcon, MapPinIcon, ArrowRightIcon, PlusIcon } from '@heroicons/react/24/outline';
import apiConfig from '../../config/api';
import { i18nDateLocale } from '../../i18n';
import PickleCourtNav from '../../components/PickleCourt/PickleCourtNav';
import PickleCourtFooter from '../../components/PickleCourt/PickleCourtFooter';
import SEO from '../../components/SEO/SEO';
import { PICKCOURT_BOOK } from '../../utils/pickcourtRoutes';
import { useAuth } from '../../contexts/AuthContext';

type OriginTab = 'all' | 'store' | 'player_meetup';

type ActivityRow = {
  id: string;
  title: string;
  startDate: string;
  location: string;
  price?: number;
  origin?: string;
  skillLevel?: string | null;
  maxParticipants?: number;
  totalRegistered?: number;
  waitlistedCount?: number;
  availableSpots?: number;
  store: {
    name: string;
    district?: string | null;
  } | null;
  organizer?: { name?: string } | null;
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

const PickCourtActivities: React.FC = () => {
  const { t } = useTranslation();
  const { user } = useAuth();
  const [tab, setTab] = useState<OriginTab>('all');
  const [skill, setSkill] = useState('');
  const [items, setItems] = useState<ActivityRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(() => {
    const base = apiConfig.API_BASE_URL.replace(/\/$/, '');
    const params = new URLSearchParams({ limit: '30' });
    if (tab === 'store' || tab === 'player_meetup') params.set('origin', tab);
    if (skill) params.set('skillLevel', skill);
    setLoading(true);
    setError('');
    fetch(`${base}/platform/alliance/activities?${params.toString()}`)
      .then(async (r) => {
        const data = await r.json();
        if (!r.ok) throw new Error(data.message || t('pc.activities.loadFail'));
        setItems(data.activities || []);
      })
      .catch((e) => {
        setItems([]);
        setError(e instanceof Error ? e.message : t('pc.activities.loadFail'));
      })
      .finally(() => setLoading(false));
  }, [t, tab, skill]);

  useEffect(() => {
    load();
  }, [load]);

  const skillLabel = (level?: string | null) => {
    if (!level) return null;
    const map: Record<string, string> = {
      casual: t('pc.meetup.skillCasual'),
      intermediate: t('pc.meetup.skillIntermediate'),
      advanced: t('pc.meetup.skillAdvanced'),
      open: t('pc.meetup.skillOpen'),
    };
    return map[level] || level;
  };

  const tabs: { id: OriginTab; label: string }[] = [
    { id: 'all', label: t('pc.meetup.tabAll') },
    { id: 'store', label: t('pc.meetup.tabStore') },
    { id: 'player_meetup', label: t('pc.meetup.tabMeetup') },
  ];

  return (
    <div className="min-h-screen bg-slate-50 pb-24 lg:pb-0 flex flex-col">
      <SEO title={t('pc.activities.seoTitle')} description={t('pc.activities.seoDesc')} url="/activities" />
      <PickleCourtNav />

      <div className="flex-1 max-w-lg mx-auto w-full px-4 pt-24 lg:pt-28 pb-10">
        <div className="flex items-start justify-between gap-3 mb-4">
          <div>
            <h1 className="text-2xl font-bold text-pickcourt-navy">{t('pc.activities.title')}</h1>
            <p className="mt-1 text-sm text-slate-500">{t('pc.activities.intro')}</p>
          </div>
          <Link
            to={user ? '/activities/new' : '/login'}
            state={!user ? { from: { pathname: '/activities/new' } } : undefined}
            className="shrink-0 inline-flex items-center gap-1 rounded-full bg-pickcourt-navy text-white text-sm font-semibold px-3 py-2"
          >
            <PlusIcon className="h-4 w-4" />
            {t('pc.meetup.createCta')}
          </Link>
        </div>

        <div className="flex gap-1 p-1 rounded-xl bg-slate-200/70 mb-3">
          {tabs.map((x) => (
            <button
              key={x.id}
              type="button"
              onClick={() => setTab(x.id)}
              className={`flex-1 rounded-lg text-xs sm:text-sm font-semibold py-2 transition-colors ${
                tab === x.id ? 'bg-white text-pickcourt-navy shadow-sm' : 'text-slate-600'
              }`}
            >
              {x.label}
            </button>
          ))}
        </div>

        <div className="mb-5">
          <select
            className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm bg-white"
            value={skill}
            onChange={(e) => setSkill(e.target.value)}
          >
            <option value="">{t('pc.meetup.filterSkillAll')}</option>
            <option value="casual">{t('pc.meetup.skillCasual')}</option>
            <option value="intermediate">{t('pc.meetup.skillIntermediate')}</option>
            <option value="advanced">{t('pc.meetup.skillAdvanced')}</option>
            <option value="open">{t('pc.meetup.skillOpen')}</option>
          </select>
        </div>

        {loading && (
          <div className="space-y-2" aria-busy="true">
            <p className="text-sm text-slate-500">{t('pc.activities.loading')}</p>
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="h-20 rounded-xl bg-slate-200/70 animate-pulse" />
            ))}
          </div>
        )}

        {error && !loading && (
          <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
            {error}
            <button type="button" className="ml-2 underline" onClick={load}>
              {t('pc.activities.retry')}
            </button>
          </div>
        )}

        {!loading && !error && items.length === 0 && (
          <div className="py-10 text-center">
            <CalendarDaysIcon className="h-10 w-10 text-slate-300 mx-auto mb-3" />
            <p className="text-slate-700 font-medium">{t('pc.activities.emptyTitle')}</p>
            <p className="text-sm text-slate-500 mt-1 mb-5">{t('pc.activities.emptyDesc')}</p>
            <div className="flex flex-wrap justify-center gap-3">
              <Link
                to={user ? '/activities/new' : '/login'}
                state={!user ? { from: { pathname: '/activities/new' } } : undefined}
                className="inline-flex items-center gap-1 text-sm font-semibold text-pickcourt-navy underline underline-offset-2"
              >
                {t('pc.meetup.createCta')}
                <ArrowRightIcon className="h-4 w-4" />
              </Link>
              <Link
                to={PICKCOURT_BOOK}
                className="inline-flex items-center gap-1 text-sm font-semibold text-slate-600 underline underline-offset-2"
              >
                {t('pc.activities.goBook')}
                <ArrowRightIcon className="h-4 w-4" />
              </Link>
            </div>
          </div>
        )}

        {!loading && !error && items.length > 0 && (
          <ul className="space-y-2">
            {items.map((a) => {
              const level = skillLabel(a.skillLevel);
              const filled = a.totalRegistered ?? 0;
              const max = a.maxParticipants;
              return (
                <li key={a.id}>
                  <Link
                    to={`/activities/${a.id}`}
                    className="block rounded-xl bg-white border border-slate-200 px-4 py-3.5 hover:border-pickcourt-gold/40 transition-colors"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <p className="font-semibold text-pickcourt-navy">{a.title}</p>
                      {a.origin === 'player_meetup' && (
                        <span className="shrink-0 text-[10px] font-semibold uppercase tracking-wide px-1.5 py-0.5 rounded bg-teal-50 text-teal-800">
                          {t('pc.meetup.badge')}
                        </span>
                      )}
                    </div>
                    <p className="mt-1 text-xs text-slate-500 flex flex-wrap gap-x-3 gap-y-1">
                      {a.store?.name && <span>{a.store.name}</span>}
                      {a.origin === 'player_meetup' && a.organizer?.name && (
                        <span>{t('pc.meetup.host', { name: a.organizer.name })}</span>
                      )}
                      <span className="inline-flex items-center gap-0.5">
                        <CalendarDaysIcon className="h-3.5 w-3.5" />
                        {formatWhen(a.startDate, i18nDateLocale())}
                      </span>
                      {a.location && (
                        <span className="inline-flex items-center gap-0.5">
                          <MapPinIcon className="h-3.5 w-3.5" />
                          {a.location}
                        </span>
                      )}
                    </p>
                    <p className="mt-2 text-xs text-slate-600 flex flex-wrap gap-2">
                      {max != null && (
                        <span className="font-medium text-pickcourt-navy">
                          {filled}/{max}
                          {(a.waitlistedCount || 0) > 0
                            ? ` · ${t('pc.meetup.waitlisted', { count: a.waitlistedCount })}`
                            : ''}
                        </span>
                      )}
                      {level && (
                        <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-700">{level}</span>
                      )}
                      {a.price != null && a.price > 0 && <span>${a.price}</span>}
                      {a.price === 0 && <span>{t('pc.meetup.free')}</span>}
                    </p>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </div>
      <PickleCourtFooter />
    </div>
  );
};

export default PickCourtActivities;
