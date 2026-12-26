import React, { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { Link, useParams, useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { useTranslation } from 'react-i18next';
import SEO from '../components/SEO/SEO';
import { 
  CalendarIcon, 
  MapPinIcon, 
  UsersIcon, 
  ClockIcon,
  CurrencyDollarIcon,
  UserPlusIcon,
  ArrowLeftIcon,
  ExclamationTriangleIcon
} from '@heroicons/react/24/outline';

// Instagram Icon Component
const InstagramIcon: React.FC<{ className?: string }> = ({ className }) => (
  <svg className={className} fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="2">
    <rect x="2" y="2" width="20" height="20" rx="5" ry="5"/>
    <path d="m16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z"/>
    <line x1="17.5" y1="6.5" x2="17.51" y2="6.5"/>
  </svg>
);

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
  category?: 'regular' | 'trial' | null;
  status: 'upcoming' | 'ongoing' | 'completed' | 'cancelled';
  organizer: {
    _id: string;
    name: string;
    email: string;
  };
  coaches?: Array<{
    _id: string;
    name: string;
    email: string;
  }>;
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

const ActivityDetail: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { t, i18n } = useTranslation();
  const [activity, setActivity] = useState<Activity | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showImagePreview, setShowImagePreview] = useState(false);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setShowImagePreview(false);
      }
    };
    if (showImagePreview) {
      window.addEventListener('keydown', onKeyDown);
    }
    return () => {
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [showImagePreview]);

  useEffect(() => {
    if (id) {
      fetchActivityDetail();
    }
  }, [id]);

  const fetchActivityDetail = async () => {
    try {
      setLoading(true);
      const response = await fetch(`${process.env.REACT_APP_API_URL || 'http://localhost:5001/api'}/activities/${id}`);
      
      if (!response.ok) {
        throw new Error(t('activityDetail.errors.notFoundTitle'));
      }
      
      const data = await response.json();
      setActivity(data);
    } catch (error: any) {
      setError(error.message);
    } finally {
      setLoading(false);
    }
  };

  const formatDate = (dateString: string) => {
    const locale = i18n.language?.toLowerCase().startsWith('en') ? 'en-US' : 'zh-TW';
    return new Date(dateString).toLocaleDateString(locale, {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  };

  const getImageUrl = (imagePath: string) => {
    if (!imagePath) return '';
    if (imagePath.startsWith('http')) return imagePath;
    
    const apiUrl = process.env.REACT_APP_API_URL || 'http://localhost:5001/api';
    const base = apiUrl.replace(/\/$/, '');
    return `${base}${imagePath}`;
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'upcoming':
        return 'bg-blue-100 text-blue-800';
      case 'ongoing':
        return 'bg-green-100 text-green-800';
      case 'completed':
        return 'bg-gray-100 text-gray-800';
      case 'cancelled':
        return 'bg-red-100 text-red-800';
      default:
        return 'bg-gray-100 text-gray-800';
    }
  };

  const getStatusText = (status: string) => {
    switch (status) {
      case 'upcoming':
        return t('activityDetail.status.upcoming');
      case 'ongoing':
        return t('activityDetail.status.ongoing');
      case 'completed':
        return t('activityDetail.status.completed');
      case 'cancelled':
        return t('activityDetail.status.cancelled');
      default:
        return status;
    }
  };

  // 以前端時間動態判斷顯示狀態：現在 >= endDate -> 已完結；start <= 現在 < end -> 進行中；否則即將開始
  const getDerivedStatus = (a: Activity) => {
    try {
      const now = new Date();
      const start = new Date(a.startDate);
      const end = new Date(a.endDate);
      if (now >= end) return 'completed';
      if (now >= start && now < end) return 'ongoing';
      return 'upcoming';
    } catch {
      return a.status;
    }
  };

  const isMulti = activity?.courseMode === 'multi_session';

  const canRegister = () => {
    if (!user) return false;
    if (!activity) return false;
    // 單次活動：已報名不可再報；多分堂：允許加堂／改選
    if (activity.userRegistration && !isMulti) return false;
    // 已報名的多分堂：只要仍有未開始、可補選的堂，就可以再入去 tick
    if (activity.userRegistration && isMulti) {
      return Boolean(activity.canRegister);
    }
    // 以前端時間動態判斷：非 upcoming 一律不可報名
    const derived = getDerivedStatus(activity);
    if (derived !== 'upcoming') return false;
    if (activity.isExpired) return false;
    if (isMulti) {
      return Boolean(activity.canRegister);
    }
    return activity.canRegister && activity.availableSpots > 0;
  };

  const getRegisterButtonText = () => {
    if (!activity) return '';
    if (activity.userRegistration && isMulti && canRegister()) {
      return t('activityDetail.actions.updateSessions');
    }
    if (activity.userRegistration) return t('activityDetail.registration.yourRegistered');
    const derived = getDerivedStatus(activity);
    if (derived === 'completed') return t('activityDetail.registration.completed');
    if (derived === 'ongoing') return t('activityDetail.registration.ongoing');
    if (activity.isExpired) return t('activityDetail.registration.registrationClosed');
    if (activity.isFull) return t('activityDetail.registration.full');
    if (activity.availableSpots <= 0) return t('activityDetail.registration.maxReached');
    return t('activityDetail.registration.registerNow');
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary-600 mx-auto"></div>
          <p className="mt-4 text-gray-600">{t('activityDetail.loading')}</p>
        </div>
      </div>
    );
  }

  if (error || !activity) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-center">
          <ExclamationTriangleIcon className="h-16 w-16 text-red-500 mx-auto mb-4" />
          <h2 className="text-2xl font-bold text-gray-900 mb-2">{t('activityDetail.errors.notFoundTitle')}</h2>
          <p className="text-gray-600 mb-6">{error || t('activityDetail.errors.notFoundDesc')}</p>
          <Link
            to="/activities"
            className="inline-flex items-center px-4 py-2 bg-primary-600 text-white rounded-lg hover:bg-primary-700 transition-colors"
          >
            <ArrowLeftIcon className="h-4 w-4 mr-2" />
            {t('activityDetail.backToList')}
          </Link>
        </div>
      </div>
    );
  }

  const activityImage = activity.poster || (activity as any).posterThumb || '/logo512.png';
  const activityImageUrl = getImageUrl(activityImage);

  return (
    <>
      <SEO
        title={`${activity.title} | Picklevibes ${i18n.language?.toLowerCase().startsWith('en') ? 'Activity Details' : '活動詳情'}`}
        description={
          `${activity.description.substring(0, 150)}... ` +
          (i18n.language?.toLowerCase().startsWith('en')
            ? `Time: ${formatDate(activity.startDate)} - ${formatDate(activity.endDate)}, Location: ${activity.location}, Fee: ${activity.price} ${t('common.currency')} per person. Register now!`
            : `活動時間：${formatDate(activity.startDate)}，地點：${activity.location}，費用：${activity.price} 積分/人。立即報名參加！`)
        }
        keywords={
          i18n.language?.toLowerCase().startsWith('en')
            ? `${activity.title}, Pickleball, activity registration, ${activity.location}, Picklevibes`
            : `${activity.title},匹克球活動,活動報名,${activity.location},Picklevibes活動`
        }
        url={`/activities/${activity._id}`}
        image={activityImageUrl}
        structuredData={{
          '@context': 'https://schema.org',
          '@type': 'SportsEvent',
          name: activity.title,
          description: activity.description,
          startDate: activity.startDate,
          endDate: activity.endDate,
          location: {
            '@type': 'Place',
            name: activity.location,
            address: {
              '@type': 'PostalAddress',
              addressLocality: '荔枝角',
              addressRegion: '香港',
              addressCountry: 'HK'
            }
          },
          organizer: {
            '@type': 'Organization',
            name: 'Picklevibes',
            url: 'https://picklevibes.hk'
          },
          offers: {
            '@type': 'Offer',
            price: activity.price,
            priceCurrency: 'HKD',
            availability: activity.availableSpots > 0 ? 'https://schema.org/InStock' : 'https://schema.org/SoldOut'
          },
          maximumAttendeeCapacity: activity.maxParticipants,
          eventAttendanceMode: 'https://schema.org/OfflineEventAttendanceMode'
        }}
      />
      <div className="min-h-screen bg-gray-50">
        {/* Header */}
        <div className="bg-white shadow-sm">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
          <div className="flex items-center justify-between">
            <Link
              to="/activities"
              className="inline-flex items-center text-gray-600 hover:text-gray-900 transition-colors"
            >
              <ArrowLeftIcon className="h-5 w-5 mr-2" />
              {t('activityDetail.backToList')}
            </Link>
            <span className={`inline-flex items-center px-3 py-1 rounded-full text-sm font-medium ${getStatusColor(getDerivedStatus(activity))}`}>
              {getStatusText(getDerivedStatus(activity))}
            </span>
          </div>
        </div>
      </div>

      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="bg-white rounded-xl shadow-lg overflow-hidden"
        >
          {/* Poster */}
          {(activity as any).posterThumb || activity.poster ? (
            <div className="relative">
              <button
                type="button"
                className="block w-full h-64 md:h-80 overflow-hidden focus:outline-none focus:ring-2 focus:ring-primary-600 rounded"
                onClick={() => setShowImagePreview(true)}
                aria-label={t('activityDetail.imagePreview.openAriaLabel')}
                title={t('activityDetail.imagePreview.openTitle')}
              >
                <img
                  src={getImageUrl(((activity as any).posterThumb || activity.poster || '') as string)}
                  alt={activity.title}
                  className="w-full h-full object-cover"
                />
              </button>
              {showImagePreview && (
                <div
                  className="fixed inset-0 z-50 flex items-center justify-center bg-black bg-opacity-80 p-4 overflow-auto"
                  role="dialog"
                  aria-modal="true"
                  onClick={() => setShowImagePreview(false)}
                >
                  <div className="relative w-full flex items-center justify-center">
                    <img
                      src={getImageUrl((activity.poster || (activity as any).posterThumb || '') as string)}
                      alt={activity.title}
                      className="max-w-[90vw] max-h-[90vh] object-contain rounded shadow-2xl"
                    />
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setShowImagePreview(false);
                      }}
                      className="absolute top-3 right-3 inline-flex items-center justify-center rounded-full bg-white/90 hover:bg-white text-gray-700 w-9 h-9 shadow"
                      aria-label={t('activityDetail.imagePreview.closeAriaLabel')}
                    >
                      <svg
                        xmlns="http://www.w3.org/2000/svg"
                        fill="none"
                        viewBox="0 0 24 24"
                        stroke="currentColor"
                        className="h-5 w-5"
                        aria-hidden="true"
                      >
                        <path d="M6 18L18 6M6 6l12 12" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                      </svg>
                    </button>
                  </div>
                </div>
              )}
            </div>
          ) : null}

          <div className="p-6 md:p-8">
            {/* Title */}
            <h1 className="text-3xl font-bold text-gray-900 mb-4">
              {activity.title}
            </h1>
            {activity.category && (
              <p className="mb-4">
                <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-indigo-50 text-indigo-700">
                  {t(`activitiesPage.categories.${activity.category}`)}
                </span>
              </p>
            )}

            {/* Description */}
            <div className="prose max-w-none mb-8">
              <p className="text-gray-700 text-lg leading-relaxed whitespace-pre-line">
                {activity.description}
              </p>
            </div>

            {/* Activity Details */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-8">
              <div className="space-y-4">
                <div className="flex items-start">
                  <CalendarIcon className="h-6 w-6 text-primary-600 mr-3 mt-1" />
                  <div>
                    <h3 className="font-semibold text-gray-900">{t('activityDetail.labels.time')}</h3>
                    {activity.courseMode === 'multi_session' ? (
                      <p className="text-gray-600">
                        多分堂課程 · 共{' '}
                        {(activity.sessions || []).filter((s) => s.status !== 'cancelled').length}{' '}
                        堂可選
                      </p>
                    ) : (
                      <p className="text-gray-600">
                        {formatDate(activity.startDate)} - {formatDate(activity.endDate)}
                      </p>
                    )}
                  </div>
                </div>

                <div className="flex items-start">
                  <MapPinIcon className="h-6 w-6 text-primary-600 mr-3 mt-1" />
                  <div>
                    <h3 className="font-semibold text-gray-900">{t('activityDetail.labels.location')}</h3>
                    <p className="text-gray-600">{activity.location}</p>
                  </div>
                </div>

                {activity.courseMode !== 'multi_session' && (
                  <div className="flex items-start">
                    <UsersIcon className="h-6 w-6 text-primary-600 mr-3 mt-1" />
                    <div>
                      <h3 className="font-semibold text-gray-900">{t('activityDetail.labels.limit')}</h3>
                      <p className="text-gray-600">
                        {activity.totalRegistered}/{activity.maxParticipants} {t('common.people')}
                      </p>
                      <p className="text-sm text-gray-500">
                        {t('activityDetail.labels.spots', { n: activity.availableSpots })}
                      </p>
                    </div>
                  </div>
                )}
              </div>

              <div className="space-y-4">
                <div className="flex items-start">
                  <CurrencyDollarIcon className="h-6 w-6 text-primary-600 mr-3 mt-1" />
                  <div>
                    <h3 className="font-semibold text-gray-900">{t('activityDetail.labels.fee')}</h3>
                    <p className="text-gray-600">
                      {activity.courseMode === 'multi_session'
                        ? `每堂 ${activity.pricePerSession ?? activity.price} 積分／人（可任選堂數）`
                        : t('activityRegister.sidebar.pointsPerPerson', { n: activity.price })}
                    </p>
                  </div>
                </div>

                <div className="flex items-start">
                  <ClockIcon className="h-6 w-6 text-primary-600 mr-3 mt-1" />
                  <div>
                    <h3 className="font-semibold text-gray-900">{t('activityDetail.labels.deadline')}</h3>
                    <p className="text-gray-600">{formatDate(activity.registrationDeadline)}</p>
                  </div>
                </div>

                <div className="flex items-start">
                  <UsersIcon className="h-6 w-6 text-primary-600 mr-3 mt-1" />
                  <div>
                    <h3 className="font-semibold text-gray-900">{t('activityDetail.labels.organizer')}</h3>
                    <p className="text-gray-600">{activity.organizer.name}</p>
                  </div>
                </div>

                {activity.coaches && activity.coaches.length > 0 && (
                  <div className="flex items-start">
                    <UsersIcon className="h-6 w-6 text-primary-600 mr-3 mt-1" />
                    <div>
                      <h3 className="font-semibold text-gray-900">{t('activityDetail.labels.coach')}</h3>
                      <div className="text-gray-600">
                        {activity.coaches.map((coach, index) => (
                          <span key={coach._id}>
                            {coach.name}
                            {index < (activity.coaches?.length || 0) - 1 && ', '}
                          </span>
                        ))}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>

            {activity.courseMode === 'multi_session' &&
              Array.isArray(activity.sessions) &&
              activity.sessions.length > 0 && (
                <div className="mb-8">
                  <h3 className="text-lg font-semibold text-gray-900 mb-3">課堂時段</h3>
                  <ul className="space-y-2">
                    {activity.sessions
                      .filter((s) => s.status !== 'cancelled')
                      .map((s) => {
                        const spots =
                          s.availableSpots ??
                          Math.max(
                            0,
                            (s.maxParticipants || 0) - (s.currentParticipants || 0)
                          );
                        return (
                          <li
                            key={s._id}
                            className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-gray-100 bg-gray-50 px-3 py-2 text-sm"
                          >
                            <span className="text-gray-800">
                              {formatDate(s.startAt)} –{' '}
                              {new Date(s.endAt).toLocaleTimeString(
                                i18n.language?.toLowerCase().startsWith('en')
                                  ? 'en-US'
                                  : 'zh-TW',
                                { hour: '2-digit', minute: '2-digit' }
                              )}
                              {s.status === 'confirmed' ? ' · 已成團' : ''}
                            </span>
                            <span className="text-gray-500">剩餘 {spots} 位</span>
                          </li>
                        );
                      })}
                  </ul>
                </div>
              )}

            {activity.courseMode !== 'multi_session' && (
              <div className="mb-8">
                <div className="flex justify-between text-sm text-gray-600 mb-2">
                  <span>{t('activityDetail.labels.progress')}</span>
                  <span>{t('activityDetail.labels.spots', { n: activity.availableSpots })}</span>
                </div>
                <div className="w-full bg-gray-200 rounded-full h-3">
                  <div
                    className="bg-primary-600 h-3 rounded-full transition-all duration-300"
                    style={{
                      width: `${Math.min(100, (activity.totalRegistered / activity.maxParticipants) * 100)}%`,
                    }}
                  ></div>
                </div>
              </div>
            )}

            {/* Requirements */}
            {activity.requirements && (
              <div className="mb-8">
                <h3 className="text-lg font-semibold text-gray-900 mb-3">{t('activityDetail.labels.requirements')}</h3>
                <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-4">
                  <p className="text-yellow-800 whitespace-pre-line">
                    {activity.requirements}
                  </p>
                </div>
              </div>
            )}

            {/* Action Buttons */}
            <div className="flex flex-col sm:flex-row gap-4">
              <div className="flex flex-col sm:flex-row gap-4 w-full sm:w-auto sm:flex-1">
                {canRegister() ? (
                  <Link
                    to={`/activities/${activity._id}/register`}
                    className="flex-1 flex items-center justify-center px-6 py-3 bg-primary-600 text-white rounded-lg hover:bg-primary-700 transition-colors font-medium"
                  >
                    <UserPlusIcon className="h-5 w-5 mr-2" />
                    {activity.userRegistration && isMulti
                      ? t('activityDetail.actions.updateSessions')
                      : t('activityDetail.actions.registerNow')}
                  </Link>
                ) : activity.userRegistration ? (
                  <button
                    disabled
                    className="flex-1 flex items-center justify-center px-6 py-3 bg-green-100 text-green-800 rounded-lg cursor-not-allowed font-medium border border-green-200"
                  >
                    <UserPlusIcon className="h-5 w-5 mr-2" />
                    {getRegisterButtonText()}
                  </button>
                ) : (
                  <button
                    disabled
                    className="flex-1 flex items-center justify-center px-6 py-3 bg-gray-300 text-gray-500 rounded-lg cursor-not-allowed font-medium"
                  >
                    <UserPlusIcon className="h-5 w-5 mr-2" />
                    {getRegisterButtonText()}
                  </button>
                )}
                
                {/* IG 查詢按鈕 */}
                <a
                  href="https://ig.me/m/picklevibes.hk"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex-1 flex items-center justify-center px-6 py-3 bg-gradient-to-r from-purple-500 to-pink-500 text-white rounded-lg hover:from-purple-600 hover:to-pink-600 transition-colors font-medium"
                >
                  <InstagramIcon className="h-5 w-5 mr-2" />
                  {t('activityDetail.actions.igQuery')}
                </a>
              </div>
              
              {!user && (
                <Link
                  to="/login"
                  className="flex-1 flex items-center justify-center px-6 py-3 border border-primary-600 text-primary-600 rounded-lg hover:bg-primary-50 transition-colors font-medium"
                >
                  {t('activityDetail.registration.loginToRegister')}
                </Link>
              )}
            </div>

            {/* Warning Messages */}
            {activity.isExpired && (
              <div className="mt-4 bg-red-50 border border-red-200 rounded-lg p-4">
                <div className="flex">
                  <ExclamationTriangleIcon className="h-5 w-5 text-red-400 mr-2 mt-0.5" />
                  <p className="text-red-800 text-sm">
                    {t('activityDetail.registration.cannotRegister.deadline')}
                  </p>
                </div>
              </div>
            )}

            {activity.isFull && !activity.isExpired && (
              <div className="mt-4 bg-yellow-50 border border-yellow-200 rounded-lg p-4">
                <div className="flex">
                  <ExclamationTriangleIcon className="h-5 w-5 text-yellow-400 mr-2 mt-0.5" />
                  <p className="text-yellow-800 text-sm">
                    {t('activityDetail.registration.cannotRegister.full')}
                  </p>
                </div>
              </div>
            )}
          </div>
        </motion.div>
      </div>
    </div>
    </>
  );
};

export default ActivityDetail;
