import React, { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate, type Location } from 'react-router-dom';
import { motion } from 'framer-motion';
import { useAuth } from '../contexts/AuthContext';
import { getPostAuthRedirectPath } from '../utils/authRedirect';
import PickCourtAuthLayout from '../layouts/PickCourtAuthLayout';

/** Google 首次登入後補填電話 */
const CompletePhone: React.FC = () => {
  const { user, loading, updateProfile, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const redirectFrom = (location.state as { from?: Location } | null)?.from;
  const [phone, setPhone] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (loading) return;
    if (!user) {
      navigate('/login', { replace: true, state: redirectFrom ? { from: redirectFrom } : undefined });
      return;
    }
    if (!user.needsPhone) {
      navigate(getPostAuthRedirectPath(redirectFrom, user), { replace: true });
    }
  }, [loading, user, navigate, redirectFrom]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = phone.trim();
    if (!/^[0-9]{8,15}$/.test(trimmed)) {
      setError('請輸入有效電話號碼（8–15 位數字）');
      return;
    }
    setSaving(true);
    setError('');
    try {
      await updateProfile({ phone: trimmed });
      navigate(getPostAuthRedirectPath(redirectFrom, user || undefined), { replace: true });
    } catch (err: unknown) {
      const e2 = err as { message?: string };
      setError(e2.message || '儲存失敗');
    } finally {
      setSaving(false);
    }
  };

  if (loading || !user) {
    return (
      <div className="min-h-screen flex items-center justify-center text-slate-500">載入中…</div>
    );
  }

  return (
    <PickCourtAuthLayout
      title="補填電話號碼"
      subtitle="訂場／通知需要聯絡電話；完成後即可繼續。"
    >
      <motion.form
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        className="space-y-6"
        onSubmit={handleSubmit}
      >
        <div>
          <p className="text-sm text-slate-600 mb-4">
            已用 Google 登入為 <span className="font-medium text-slate-900">{user.email}</span>
          </p>
          <label htmlFor="phone" className="block text-sm font-medium text-slate-700">
            電話號碼
          </label>
          <input
            id="phone"
            type="tel"
            inputMode="numeric"
            autoComplete="tel"
            value={phone}
            onChange={(e) => setPhone(e.target.value.replace(/[^\d]/g, ''))}
            className="mt-1 input-field focus:ring-pickcourt-gold focus:border-pickcourt-gold"
            placeholder="例如 91234567"
          />
          {error ? <p className="mt-1 text-sm text-red-600">{error}</p> : null}
        </div>

        <button
          type="submit"
          disabled={saving}
          className={`w-full flex justify-center py-3 px-4 rounded-lg text-sm font-semibold ${
            saving
              ? 'bg-gray-400 text-white cursor-not-allowed'
              : 'bg-pickcourt-gold text-pickcourt-navy-dark hover:bg-pickcourt-gold-light'
          }`}
        >
          {saving ? '儲存中…' : '完成並繼續'}
        </button>

        <p className="text-center text-xs text-slate-500">
          <button type="button" onClick={() => logout()} className="underline hover:text-slate-800">
            登出
          </button>
          {' · '}
          <Link to="/" className="underline hover:text-slate-800">
            回首頁
          </Link>
        </p>
      </motion.form>
    </PickCourtAuthLayout>
  );
};

export default CompletePhone;
