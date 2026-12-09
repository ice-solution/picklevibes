import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import axios from 'axios';
import PickleCourtNav from '../../components/PickleCourt/PickleCourtNav';
import PickleCourtFooter from '../../components/PickleCourt/PickleCourtFooter';
import SEO from '../../components/SEO/SEO';
import { useAuth } from '../../contexts/AuthContext';
import { PICKCOURT_ACTIVITIES } from '../../utils/pickcourtRoutes';
import apiConfig from '../../config/api';

type AllianceStore = { id?: string; _id?: string; name: string; slug: string };

const SKILL_OPTIONS = [
  { value: '', labelKey: 'pc.meetup.skillOpen' },
  { value: 'casual', labelKey: 'pc.meetup.skillCasual' },
  { value: 'intermediate', labelKey: 'pc.meetup.skillIntermediate' },
  { value: 'advanced', labelKey: 'pc.meetup.skillAdvanced' },
] as const;

function toLocalInputValue(d: Date) {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

const PickCourtCreateMeetup: React.FC = () => {
  const { t } = useTranslation();
  const { user, loading: authLoading } = useAuth();
  const navigate = useNavigate();
  const [stores, setStores] = useState<AllianceStore[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const defaultStart = (() => {
    const d = new Date();
    d.setHours(d.getHours() + 2, 0, 0, 0);
    return d;
  })();
  const defaultEnd = new Date(defaultStart.getTime() + 2 * 60 * 60 * 1000);

  const [form, setForm] = useState({
    title: '',
    description: '',
    startDate: toLocalInputValue(defaultStart),
    endDate: toLocalInputValue(defaultEnd),
    storeSlug: '',
    location: '',
    maxParticipants: 8,
    waitlistCapacity: 2,
    price: 0,
    skillLevel: '',
    requiresApproval: false,
    repeatWeeks: 1,
  });

  useEffect(() => {
    if (!authLoading && !user) {
      navigate('/login', { state: { from: { pathname: '/activities/new' } } });
    }
  }, [authLoading, user, navigate]);

  useEffect(() => {
    const base = apiConfig.API_BASE_URL.replace(/\/$/, '');
    fetch(`${base}/platform/alliance/stores`)
      .then((r) => r.json())
      .then((data) => setStores(data.stores || data || []))
      .catch(() => setStores([]));
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const payload = {
        title: form.title.trim(),
        description: form.description.trim() || form.title.trim(),
        startDate: new Date(form.startDate).toISOString(),
        endDate: new Date(form.endDate).toISOString(),
        storeSlug: form.storeSlug || undefined,
        location: form.location.trim() || undefined,
        maxParticipants: Number(form.maxParticipants),
        waitlistCapacity: Number(form.waitlistCapacity) || 0,
        price: Number(form.price) || 0,
        skillLevel: form.skillLevel || undefined,
        requiresApproval: form.requiresApproval,
        repeatWeeks: Math.min(8, Math.max(1, Number(form.repeatWeeks) || 1)),
      };
      const res = await axios.post('/platform/meetups', payload);
      const firstId = res.data?.activities?.[0]?.id;
      navigate(firstId ? `/activities/${firstId}` : PICKCOURT_ACTIVITIES);
    } catch (err: unknown) {
      const e2 = err as { response?: { data?: { message?: string } } };
      setError(e2.response?.data?.message || t('pc.meetup.createFail'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 pb-24 lg:pb-0 flex flex-col">
      <SEO title={t('pc.meetup.createSeo')} description={t('pc.meetup.createSeoDesc')} url="/activities/new" />
      <PickleCourtNav />
      <div className="flex-1 max-w-lg mx-auto w-full px-4 pt-24 lg:pt-28 pb-10">
        <Link to={PICKCOURT_ACTIVITIES} className="text-sm text-pickcourt-navy/70 hover:text-pickcourt-navy">
          ← {t('pc.meetup.back')}
        </Link>
        <h1 className="mt-3 text-2xl font-bold text-pickcourt-navy">{t('pc.meetup.createTitle')}</h1>
        <p className="mt-1 text-sm text-slate-500 mb-6">{t('pc.meetup.createIntro')}</p>

        <form onSubmit={handleSubmit} className="space-y-4 bg-white border border-slate-200 rounded-2xl p-5">
          {error && (
            <div className="rounded-lg bg-red-50 border border-red-100 text-red-700 text-sm px-3 py-2">
              {error}
            </div>
          )}
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">{t('pc.meetup.title')}</label>
            <input
              required
              className="w-full border border-slate-200 rounded-lg px-3 py-2"
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              maxLength={100}
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">{t('pc.meetup.description')}</label>
            <textarea
              className="w-full border border-slate-200 rounded-lg px-3 py-2 min-h-[80px]"
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              maxLength={1000}
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">{t('pc.meetup.start')}</label>
              <input
                type="datetime-local"
                required
                className="w-full border border-slate-200 rounded-lg px-3 py-2"
                value={form.startDate}
                onChange={(e) => setForm({ ...form, startDate: e.target.value })}
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">{t('pc.meetup.end')}</label>
              <input
                type="datetime-local"
                required
                className="w-full border border-slate-200 rounded-lg px-3 py-2"
                value={form.endDate}
                onChange={(e) => setForm({ ...form, endDate: e.target.value })}
              />
            </div>
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">{t('pc.meetup.store')}</label>
            <select
              className="w-full border border-slate-200 rounded-lg px-3 py-2"
              value={form.storeSlug}
              onChange={(e) => setForm({ ...form, storeSlug: e.target.value })}
            >
              <option value="">{t('pc.meetup.storeNone')}</option>
              {stores.map((s) => (
                <option key={s.slug} value={s.slug}>
                  {s.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">{t('pc.meetup.location')}</label>
            <input
              className="w-full border border-slate-200 rounded-lg px-3 py-2"
              placeholder={t('pc.meetup.locationPlaceholder')}
              value={form.location}
              onChange={(e) => setForm({ ...form, location: e.target.value })}
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">{t('pc.meetup.max')}</label>
              <input
                type="number"
                min={1}
                max={100}
                required
                className="w-full border border-slate-200 rounded-lg px-3 py-2"
                value={form.maxParticipants}
                onChange={(e) => setForm({ ...form, maxParticipants: Number(e.target.value) || 1 })}
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">{t('pc.meetup.waitlist')}</label>
              <input
                type="number"
                min={0}
                max={50}
                className="w-full border border-slate-200 rounded-lg px-3 py-2"
                value={form.waitlistCapacity}
                onChange={(e) => setForm({ ...form, waitlistCapacity: Number(e.target.value) || 0 })}
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">{t('pc.meetup.price')}</label>
              <input
                type="number"
                min={0}
                className="w-full border border-slate-200 rounded-lg px-3 py-2"
                value={form.price}
                onChange={(e) => setForm({ ...form, price: Number(e.target.value) || 0 })}
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">{t('pc.meetup.skill')}</label>
              <select
                className="w-full border border-slate-200 rounded-lg px-3 py-2"
                value={form.skillLevel}
                onChange={(e) => setForm({ ...form, skillLevel: e.target.value })}
              >
                {SKILL_OPTIONS.map((o) => (
                  <option key={o.value || 'open'} value={o.value}>
                    {t(o.labelKey)}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">{t('pc.meetup.repeatWeeks')}</label>
            <input
              type="number"
              min={1}
              max={8}
              className="w-full border border-slate-200 rounded-lg px-3 py-2"
              value={form.repeatWeeks}
              onChange={(e) => setForm({ ...form, repeatWeeks: Number(e.target.value) || 1 })}
            />
            <p className="mt-1 text-xs text-slate-500">{t('pc.meetup.repeatHint')}</p>
          </div>
          <label className="flex items-center gap-2 text-sm text-slate-700">
            <input
              type="checkbox"
              checked={form.requiresApproval}
              onChange={(e) => setForm({ ...form, requiresApproval: e.target.checked })}
            />
            {t('pc.meetup.requiresApproval')}
          </label>
          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded-xl bg-pickcourt-navy text-white font-semibold py-3 disabled:opacity-60"
          >
            {submitting ? t('pc.meetup.creating') : t('pc.meetup.createSubmit')}
          </button>
        </form>
      </div>
      <PickleCourtFooter />
    </div>
  );
};

export default PickCourtCreateMeetup;
