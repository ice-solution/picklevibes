import React, { useState, useEffect, useMemo } from 'react';
import { motion } from 'framer-motion';
import { Link, useParams, useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { useTranslation } from 'react-i18next';
import {
  CalendarIcon,
  MapPinIcon,
  UsersIcon,
  CurrencyDollarIcon,
  ArrowLeftIcon,
  ExclamationTriangleIcon,
  CheckCircleIcon,
} from '@heroicons/react/24/outline';
import RedeemCodeInput from '../components/Common/RedeemCodeInput';

interface ActivitySession {
  _id: string;
  startAt: string;
  endAt: string;
  maxParticipants: number;
  minToConfirm?: number;
  currentParticipants?: number;
  availableSpots?: number;
  status?: 'open' | 'confirmed' | 'cancelled';
}

interface Activity {
  _id: string;
  title: string;
  description: string;
  poster?: string;
  maxParticipants: number;
  currentParticipants: number;
  price: number;
  pricePerSession?: number | null;
  courseMode?: 'single' | 'multi_session';
  sessions?: ActivitySession[];
  startDate: string;
  endDate: string;
  registrationDeadline: string;
  location: string;
  status: 'upcoming' | 'ongoing' | 'completed' | 'cancelled';
  organizer: {
    _id: string;
    name: string;
    email: string;
  };
  requirements?: string;
  canRegister: boolean;
  isExpired: boolean;
  isFull: boolean;
  totalRegistered: number;
  availableSpots: number;
  userRegistration?: {
    id: string;
    participantCount: number;
    totalCost: number;
    selectedSessionIds?: string[];
    createdAt: string;
  } | null;
}

interface RegistrationForm {
  participantCount: number;
  contactInfo: {
    email: string;
    phone: string;
  };
  notes: string;
}

const ActivityRegister: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { t, i18n } = useTranslation();
  const [activity, setActivity] = useState<Activity | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);
  const [redeemData, setRedeemData] = useState<any>(null);
  const [selectedSessionIds, setSelectedSessionIds] = useState<string[]>([]);
  const [registrationData, setRegistrationData] = useState<RegistrationForm>({
    participantCount: 1,
    contactInfo: {
      email: user?.email || '',
      phone: user?.phone || '',
    },
    notes: '',
  });

  const isMulti = activity?.courseMode === 'multi_session';
  const isMultiUpdate = Boolean(isMulti && activity?.userRegistration);
  const previouslySelectedIds = useMemo(
    () => (activity?.userRegistration?.selectedSessionIds || []).map(String),
    [activity?.userRegistration?.selectedSessionIds]
  );
  const unitPrice = isMulti
    ? Number(activity?.pricePerSession ?? activity?.price ?? 0)
    : Number(activity?.price ?? 0);

  const openSessions = useMemo(() => {
    if (!activity?.sessions) return [];
    return activity.sessions.filter((s) => s.status !== 'cancelled');
  }, [activity]);

  const sessionSpots = (session: ActivitySession) => {
    const raw =
      session.availableSpots ??
      Math.max(0, (session.maxParticipants || 0) - (session.currentParticipants || 0));
    // 已持有該堂：名額應加回自己佔用的人數
    if (previouslySelectedIds.includes(session._id)) {
      const held = activity?.userRegistration?.participantCount || 0;
      return raw + held;
    }
    return raw;
  };

  const maxParticipantsSelectable = useMemo(() => {
    if (!activity) return 1;
    if (!isMulti) {
      return Math.min(10, Math.max(1, activity.availableSpots || 1));
    }
    if (isMultiUpdate) {
      return Math.max(1, activity.userRegistration?.participantCount || 1);
    }
    if (selectedSessionIds.length === 0) return 10;
    const spots = selectedSessionIds.map((sid) => {
      const s = openSessions.find((x) => x._id === sid);
      return s ? sessionSpots(s) : 0;
    });
    return Math.min(10, Math.max(1, Math.min(...spots)));
  }, [activity, isMulti, isMultiUpdate, selectedSessionIds, openSessions, previouslySelectedIds]);

  useEffect(() => {
    if (!user) {
      navigate('/login');
      return;
    }

    if (id) {
      fetchActivityDetail();
    }
  }, [id, user, navigate]);

  useEffect(() => {
    if (registrationData.participantCount > maxParticipantsSelectable) {
      setRegistrationData((prev) => ({
        ...prev,
        participantCount: maxParticipantsSelectable,
      }));
    }
  }, [maxParticipantsSelectable, registrationData.participantCount]);

  const fetchActivityDetail = async () => {
    try {
      setLoading(true);
      const response = await fetch(
        `${process.env.REACT_APP_API_URL || 'http://localhost:5001/api'}/activities/${id}`,
        {
          headers: {
            Authorization: `Bearer ${localStorage.getItem('token') || ''}`,
          },
        }
      );

      if (!response.ok) {
        throw new Error(t('activityRegister.errors.activityNotFound'));
      }

      const data = await response.json();
      setActivity(data);

      const multi = data.courseMode === 'multi_session';
      const existingIds = (data.userRegistration?.selectedSessionIds || []).map(String);
      if (multi && existingIds.length) {
        const openIds = new Set(
          (data.sessions || [])
            .filter((s: ActivitySession) => s.status !== 'cancelled')
            .map((s: ActivitySession) => String(s._id))
        );
        setSelectedSessionIds(existingIds.filter((id: string) => openIds.has(id)));
        setRegistrationData((prev) => ({
          ...prev,
          participantCount: data.userRegistration?.participantCount || prev.participantCount,
          contactInfo: {
            email: prev.contactInfo.email || user?.email || '',
            phone: prev.contactInfo.phone || user?.phone || '',
          },
        }));
      }

      if (!data.canRegister && !(multi && data.userRegistration)) {
        if (data.isExpired) {
          setError(t('activityRegister.errors.cannotRegister.expired'));
        } else if (data.isFull) {
          setError(t('activityRegister.errors.cannotRegister.full'));
        } else {
          setError(t('activityRegister.errors.cannotRegister.general'));
        }
      }
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleInputChange = (field: string, value: any) => {
    if (field.includes('.')) {
      const [parent, child] = field.split('.');
      setRegistrationData((prev) => ({
        ...prev,
        [parent]: {
          ...(prev[parent as keyof RegistrationForm] as object),
          [child]: value,
        },
      }));
    } else {
      setRegistrationData((prev) => ({
        ...prev,
        [field]: value,
      }));
    }
  };

  const sessionStarted = (session: ActivitySession) =>
    new Date(session.startAt).getTime() <= Date.now();

  const toggleSession = (sessionId: string) => {
    const session = openSessions.find((s) => s._id === sessionId);
    if (session && sessionStarted(session)) return;
    setSelectedSessionIds((prev) =>
      prev.includes(sessionId) ? prev.filter((id) => id !== sessionId) : [...prev, sessionId]
    );
    setRedeemData(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!activity) return;

    if (registrationData.participantCount < 1) {
      setError(t('activityRegister.errors.participantsMin'));
      return;
    }

    if (isMulti) {
      if (selectedSessionIds.length === 0) {
        setError('請至少選擇一堂課');
        return;
      }
      for (const sid of selectedSessionIds) {
        const s = openSessions.find((x) => x._id === sid);
        const spots = s ? sessionSpots(s) : 0;
        if (!s || registrationData.participantCount > spots) {
          setError(`所選課堂名額不足（剩餘 ${spots} 人）`);
          return;
        }
      }
    } else if (registrationData.participantCount > activity.availableSpots) {
      setError(t('activityRegister.errors.participantsLimit', { n: activity.availableSpots }));
      return;
    }

    if (!registrationData.contactInfo.email || !registrationData.contactInfo.phone) {
      setError(t('activityRegister.errors.contactMissing'));
      return;
    }

    try {
      setSubmitting(true);
      setError(null);

      const response = await fetch(
        `${process.env.REACT_APP_API_URL || 'http://localhost:5001/api'}/activities/${id}/register`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${localStorage.getItem('token')}`,
          },
          body: JSON.stringify({
            ...registrationData,
            redeemCodeId: redeemData?.id || undefined,
            selectedSessionIds: isMulti ? selectedSessionIds : undefined,
          }),
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || t('activityRegister.errors.submitFailed'));
      }

      setSuccess(true);

      setTimeout(() => {
        navigate('/my-activities');
      }, 3000);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const formatDate = (dateString: string) => {
    const locale = i18n.language?.toLowerCase().startsWith('en') ? 'en-US' : 'zh-TW';
    return new Date(dateString).toLocaleDateString(locale, {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  const addedSessionCount = isMulti
    ? selectedSessionIds.filter((id) => !previouslySelectedIds.includes(id)).length
    : 0;
  const removedSessionCount = isMulti
    ? previouslySelectedIds.filter((id) => !selectedSessionIds.includes(id)).length
    : 0;
  const sessionCount = isMulti
    ? isMultiUpdate
      ? addedSessionCount
      : Math.max(selectedSessionIds.length, 0)
    : 1;
  const baseCost = activity
    ? unitPrice * registrationData.participantCount * sessionCount
    : 0;
  const refundEstimate =
    isMultiUpdate && removedSessionCount > 0
      ? unitPrice * registrationData.participantCount * removedSessionCount
      : 0;
  const totalCost = redeemData ? redeemData.finalAmount : baseCost;

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary-600 mx-auto"></div>
          <p className="mt-4 text-gray-600">{t('activityRegister.loading')}</p>
        </div>
      </div>
    );
  }

  if (error && !activity) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-center">
          <ExclamationTriangleIcon className="h-16 w-16 text-red-500 mx-auto mb-4" />
          <h2 className="text-2xl font-bold text-gray-900 mb-2">{t('activityRegister.invalid.title')}</h2>
          <p className="text-gray-600 mb-6">{error}</p>
          <Link
            to="/activities"
            className="inline-flex items-center px-4 py-2 bg-primary-600 text-white rounded-lg hover:bg-primary-700 transition-colors"
          >
            <ArrowLeftIcon className="h-4 w-4 mr-2" />
            {t('activityRegister.invalid.backToList')}
          </Link>
        </div>
      </div>
    );
  }

  if (success) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-center">
          <CheckCircleIcon className="h-16 w-16 text-green-500 mx-auto mb-4" />
          <h2 className="text-2xl font-bold text-gray-900 mb-2">
            {isMultiUpdate ? '課堂已更新' : t('activityRegister.success.title')}
          </h2>
          <p className="text-gray-600 mb-6">
            {isMultiUpdate
              ? `已更新活動「${activity?.title || ''}」的課堂選擇`
              : t('activityRegister.success.message', { title: activity?.title })}
            <br />
            {t('activityRegister.success.redirect')}
          </p>
          <Link
            to="/my-activities"
            className="inline-flex items-center px-4 py-2 bg-primary-600 text-white rounded-lg hover:bg-primary-700 transition-colors"
          >
            {t('activityRegister.success.cta')}
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50">
      <div className="bg-white shadow-sm">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
          <div className="flex items-center justify-between">
            <Link
              to={`/activities/${id}`}
              className="inline-flex items-center text-gray-600 hover:text-gray-900 transition-colors"
            >
              <ArrowLeftIcon className="h-5 w-5 mr-2" />
              {t('activityRegister.header.backToDetail')}
            </Link>
            <h1 className="text-xl font-semibold text-gray-900">{t('activityRegister.header.title')}</h1>
          </div>
        </div>
      </div>

      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          <div className="lg:col-span-1">
            <motion.div
              initial={{ opacity: 0, x: -20 }}
              animate={{ opacity: 1, x: 0 }}
              className="bg-white rounded-xl shadow-lg p-6 sticky top-8"
            >
              <h2 className="text-xl font-bold text-gray-900 mb-4">{activity?.title}</h2>

              <div className="space-y-3">
                {!isMulti && (
                  <div className="flex items-center text-sm text-gray-600">
                    <CalendarIcon className="h-4 w-4 mr-2" />
                    <span>{formatDate(activity?.startDate || '')}</span>
                  </div>
                )}
                <div className="flex items-center text-sm text-gray-600">
                  <MapPinIcon className="h-4 w-4 mr-2" />
                  <span>{activity?.location}</span>
                </div>
                {!isMulti && (
                  <div className="flex items-center text-sm text-gray-600">
                    <UsersIcon className="h-4 w-4 mr-2" />
                    <span>
                      {activity?.totalRegistered}/{activity?.maxParticipants} {t('common.people')}
                    </span>
                  </div>
                )}
                <div className="flex items-center text-sm text-gray-600">
                  <CurrencyDollarIcon className="h-4 w-4 mr-2" />
                  <span>
                    {isMulti
                      ? `每堂 ${unitPrice} 積分／人`
                      : t('activityRegister.sidebar.pointsPerPerson', { n: activity?.price })}
                  </span>
                </div>
              </div>

              {!isMulti && (
                <div className="mt-4 pt-4 border-t border-gray-200">
                  <div className="flex justify-between text-sm">
                    <span className="text-gray-600">{t('activityRegister.sidebar.remaining')}:</span>
                    <span className="font-semibold text-gray-900">
                      {activity?.availableSpots} {t('common.people')}
                    </span>
                  </div>
                </div>
              )}
            </motion.div>
          </div>

          <div className="lg:col-span-2">
            <motion.div
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              className="bg-white rounded-xl shadow-lg p-6"
            >
              <h2 className="text-xl font-bold text-gray-900 mb-6">
                {isMultiUpdate ? '更改／加選課堂' : t('activityRegister.form.fillInfo')}
              </h2>
              {isMultiUpdate && (
                <p className="mb-4 text-sm text-gray-600">
                  你可以補選尚未開始而又有位的課堂（只收新增部分），或取消尚未開始的已選課堂（將退回該堂積分）。已開始的課堂不能更改。人數沿用首次報名設定。
                </p>
              )}

              {error && (
                <div className="mb-6 bg-red-50 border border-red-200 rounded-lg p-4">
                  <div className="flex">
                    <ExclamationTriangleIcon className="h-5 w-5 text-red-400 mr-2 mt-0.5" />
                    <p className="text-red-800 text-sm">{error}</p>
                  </div>
                </div>
              )}

              <form onSubmit={handleSubmit} className="space-y-6">
                {isMulti && (
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      選擇課堂 <span className="text-red-500">*</span>
                    </label>
                    <p className="text-xs text-gray-500 mb-3">
                      {isMultiUpdate
                        ? '可加選或取消課堂；本次只計算新增堂費用，取消堂將退款'
                        : '可任選一堂或多堂；費用＝每堂 × 堂數 × 人數'}
                    </p>
                    <div className="space-y-2">
                      {openSessions.map((session) => {
                        const spots = sessionSpots(session);
                        const alreadyHeld = previouslySelectedIds.includes(session._id);
                        const started = sessionStarted(session);
                        const disabled = started || (spots < 1 && !alreadyHeld);
                        const checked = selectedSessionIds.includes(session._id);
                        return (
                          <label
                            key={session._id}
                            className={`flex items-start gap-3 rounded-lg border p-3 cursor-pointer transition-colors ${
                              checked
                                ? 'border-primary-500 bg-primary-50'
                                : disabled
                                  ? 'border-gray-100 bg-gray-50 opacity-60 cursor-not-allowed'
                                  : 'border-gray-200 hover:border-primary-300'
                            }`}
                          >
                            <input
                              type="checkbox"
                              className="mt-1"
                              checked={checked}
                              disabled={disabled}
                              onChange={() => toggleSession(session._id)}
                            />
                            <div className="flex-1 min-w-0">
                              <div className="text-sm font-medium text-gray-900">
                                {formatDate(session.startAt)} –{' '}
                                {new Date(session.endAt).toLocaleTimeString(
                                  i18n.language?.toLowerCase().startsWith('en') ? 'en-US' : 'zh-TW',
                                  { hour: '2-digit', minute: '2-digit' }
                                )}
                              </div>
                              <div className="text-xs text-gray-500 mt-0.5">
                                剩餘 {spots} 位
                                {alreadyHeld ? ' · 已報名' : ''}
                                {started ? ' · 已開始' : ''}
                                {session.status === 'confirmed' ? ' · 已成團' : ''}
                                {session.minToConfirm
                                  ? ` · 成團 ${session.minToConfirm} 人`
                                  : ''}
                              </div>
                            </div>
                            <div className="text-sm font-semibold text-gray-800 whitespace-nowrap">
                              {unitPrice} 積分／人
                            </div>
                          </label>
                        );
                      })}
                      {openSessions.length === 0 && (
                        <p className="text-sm text-gray-500">暫無可選課堂</p>
                      )}
                    </div>
                  </div>
                )}

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    {t('activityRegister.form.participantCount')} <span className="text-red-500">*</span>
                  </label>
                  <select
                    value={registrationData.participantCount}
                    onChange={(e) =>
                      handleInputChange('participantCount', parseInt(e.target.value, 10))
                    }
                    disabled={isMultiUpdate}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-primary-500 disabled:bg-gray-100"
                  >
                    {Array.from({ length: maxParticipantsSelectable }, (_, i) => i + 1).map(
                      (num) => (
                        <option key={num} value={num}>
                          {num} {t('common.people')}
                        </option>
                      )
                    )}
                  </select>
                  <p className="text-xs text-gray-500 mt-1">
                    {isMultiUpdate
                      ? '更改課堂時人數不可修改'
                      : isMulti && selectedSessionIds.length === 0
                        ? '請先選擇課堂，再確認可報名人數'
                        : t('activityRegister.form.maxSelectable', {
                            n: maxParticipantsSelectable,
                          })}
                  </p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      {t('activityRegister.form.email')} <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="email"
                      value={registrationData.contactInfo.email}
                      onChange={(e) => handleInputChange('contactInfo.email', e.target.value)}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-primary-500"
                      placeholder={t('activityRegister.form.email')}
                      required
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      {t('activityRegister.form.phone')} <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="tel"
                      value={registrationData.contactInfo.phone}
                      onChange={(e) => handleInputChange('contactInfo.phone', e.target.value)}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-primary-500"
                      placeholder={t('activityRegister.form.phone')}
                      required
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    {t('activityRegister.form.notes')}
                  </label>
                  <textarea
                    value={registrationData.notes}
                    onChange={(e) => handleInputChange('notes', e.target.value)}
                    rows={3}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-primary-500"
                    placeholder={t('activityRegister.form.notesPlaceholder')}
                    maxLength={200}
                  />
                  <p className="text-xs text-gray-500 mt-1">
                    {t('activityRegister.form.charCount', { n: registrationData.notes.length })}
                  </p>
                </div>

                <RedeemCodeInput
                  amount={baseCost}
                  orderType="activity"
                  onRedeemApplied={(data) => setRedeemData(data)}
                  onRedeemRemoved={() => setRedeemData(null)}
                  restrictedCode="activity"
                />

                <div className="bg-gray-50 rounded-lg p-4">
                  <h3 className="font-semibold text-gray-900 mb-3">{t('activityRegister.cost.title')}</h3>
                  <div className="space-y-2">
                    <div className="flex justify-between text-sm">
                      <span className="text-gray-600">
                        {isMulti ? '每堂單價：' : `${t('activityRegister.cost.unitPrice')}:`}
                      </span>
                      <span className="text-gray-900">
                        {isMulti
                          ? `${unitPrice} 積分／人`
                          : t('activityRegister.sidebar.pointsPerPerson', {
                              n: activity?.price,
                            })}
                      </span>
                    </div>
                    {isMulti && (
                      <div className="flex justify-between text-sm">
                        <span className="text-gray-600">
                          {isMultiUpdate ? '本次新增堂數：' : '已選堂數：'}
                        </span>
                        <span className="text-gray-900">{sessionCount} 堂</span>
                      </div>
                    )}
                    {isMultiUpdate && (
                      <div className="flex justify-between text-sm">
                        <span className="text-gray-600">目前合共選堂：</span>
                        <span className="text-gray-900">{selectedSessionIds.length} 堂</span>
                      </div>
                    )}
                    <div className="flex justify-between text-sm">
                      <span className="text-gray-600">{t('activityRegister.cost.peopleCount')}:</span>
                      <span className="text-gray-900">
                        {registrationData.participantCount} {t('common.people')}
                      </span>
                    </div>
                    {redeemData && (
                      <>
                        <div className="flex justify-between text-sm">
                          <span className="text-gray-600">{t('activityRegister.cost.original')}:</span>
                          <span className="text-gray-900">
                            {baseCost} {t('common.currency')}
                          </span>
                        </div>
                        <div className="flex justify-between text-sm text-green-600">
                          <span>{t('activityRegister.cost.discount')}:</span>
                          <span>
                            -{redeemData.discountAmount.toFixed(0)} {t('common.currency')}
                          </span>
                        </div>
                      </>
                    )}
                    {refundEstimate > 0 && (
                      <div className="flex justify-between text-sm text-green-600">
                        <span>預計退款：</span>
                        <span>
                          {refundEstimate} {t('common.currency')}
                        </span>
                      </div>
                    )}
                    <div className="border-t border-gray-200 pt-2">
                      <div className="flex justify-between font-semibold">
                        <span className="text-gray-900">
                          {isMultiUpdate ? '本次需付' : t('activityRegister.cost.total')}:
                        </span>
                        <span className="text-primary-600">
                          {totalCost} {t('common.currency')}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="flex space-x-4">
                  <Link
                    to={`/activities/${id}`}
                    className="flex-1 flex items-center justify-center px-6 py-3 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50 transition-colors"
                  >
                    {t('activityRegister.buttons.cancel')}
                  </Link>
                  <button
                    type="submit"
                    disabled={
                      submitting ||
                      !activity?.canRegister ||
                      (isMulti && selectedSessionIds.length === 0)
                    }
                    className="flex-1 flex items-center justify-center px-6 py-3 bg-primary-600 text-white rounded-lg hover:bg-primary-700 disabled:bg-gray-300 disabled:cursor-not-allowed transition-colors"
                  >
                    {submitting
                      ? t('activityRegister.buttons.submitting')
                      : isMultiUpdate
                        ? totalCost > 0
                          ? `確認更新（加收 ${totalCost} 積分）`
                          : refundEstimate > 0
                            ? `確認更新（退回 ${refundEstimate} 積分）`
                            : '確認更新課堂'
                        : t('activityRegister.buttons.submit', { totalPts: totalCost })}
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default ActivityRegister;
