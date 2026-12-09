import React, { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { Link, useParams } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import SEO from '../components/SEO/SEO';
import PickleCourtNav from '../components/PickleCourt/PickleCourtNav';
import { 
  CalendarIcon, 
  MapPinIcon, 
  UsersIcon, 
  ClockIcon,
  CurrencyDollarIcon,
  UserPlusIcon,
  ArrowLeftIcon,
  ExclamationTriangleIcon,
  PhoneIcon,
  CalendarDaysIcon,
  BuildingStorefrontIcon,
  ArrowRightIcon,
} from '@heroicons/react/24/outline';
import { resolveMediaUrl } from '../utils/storeBrandUtils';
import { PICKCOURT_ACCOUNT } from '../utils/pickcourtRoutes';

interface ActivityStore {
  _id: string;
  name: string;
  slug: string;
  phone?: string;
  district?: string | null;
  address?: string;
  branding?: {
    displayName?: string;
    logoUrl?: string;
    tagline?: string;
  };
}

interface Activity {
  _id: string;
  title: string;
  description: string;
  poster?: string;
  maxParticipants: number;
  currentParticipants: number;
  price: number;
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
  store?: ActivityStore | null;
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
  waitlistedCount?: number;
  waitlistCapacity?: number;
  waitlistSpots?: number;
  origin?: string;
  skillLevel?: string | null;
  requiresApproval?: boolean;
  userRegistration?: {
    id: string;
    status?: string;
    participantCount: number;
    totalCost: number;
    createdAt: string;
  } | null;
}

const ActivityDetail: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const { user } = useAuth();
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
      const token = localStorage.getItem('token');
      const response = await fetch(
        `${process.env.REACT_APP_API_URL || 'http://localhost:5001/api'}/activities/${id}`,
        {
          headers: token ? { Authorization: `Bearer ${token}` } : undefined,
        }
      );
      
      if (!response.ok) {
        throw new Error('活動不存在');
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
    return new Date(dateString).toLocaleDateString('zh-TW', {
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
        return '即將開始';
      case 'ongoing':
        return '進行中';
      case 'completed':
        return '已完結';
      case 'cancelled':
        return '已取消';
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

  const canRegister = () => {
    if (!user) return false;
    if (!activity) return false;
    if (activity.userRegistration) return false;
    const derived = getDerivedStatus(activity);
    if (derived !== 'upcoming') return false;
    if (activity.isExpired) return false;
    if (activity.availableSpots > 0) return true;
    return (activity.waitlistSpots || 0) > 0;
  };

  const getRegisterButtonText = () => {
    if (!activity) return '';
    const regStatus = activity.userRegistration?.status;
    if (regStatus === 'pending_approval') return '待主揪審核';
    if (regStatus === 'waitlisted') return '已加入候補';
    if (activity.userRegistration) return '你已報名';
    const derived = getDerivedStatus(activity);
    if (derived === 'completed') return '已完結';
    if (derived === 'ongoing') return '進行中';
    if (activity.isExpired) return '報名已截止';
    if (activity.availableSpots <= 0 && (activity.waitlistSpots || 0) > 0) return '加入候補';
    if (activity.isFull || activity.availableSpots <= 0) return '人數已滿';
    if (activity.requiresApproval) return '申請報名';
    return '立即報名';
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 pb-24 lg:pb-0">
        <PickleCourtNav />
        <div className="pt-28 flex items-center justify-center">
          <div className="text-center">
            <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-pickcourt-gold mx-auto"></div>
            <p className="mt-4 text-gray-600">載入活動詳情中...</p>
          </div>
        </div>
      </div>
    );
  }

  if (error || !activity) {
    return (
      <div className="min-h-screen bg-slate-50 pb-24 lg:pb-0">
        <PickleCourtNav />
        <div className="pt-28 flex items-center justify-center px-4">
          <div className="text-center">
            <ExclamationTriangleIcon className="h-16 w-16 text-red-500 mx-auto mb-4" />
            <h2 className="text-2xl font-bold text-gray-900 mb-2">活動不存在</h2>
            <p className="text-gray-600 mb-6">{error || '找不到指定的活動'}</p>
            <Link
              to="/activities"
              className="inline-flex items-center px-4 py-2 bg-pickcourt-navy text-white rounded-lg hover:opacity-90 transition-colors"
            >
              <ArrowLeftIcon className="h-4 w-4 mr-2" />
              返回活動列表
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const activityImage = activity.poster || (activity as any).posterThumb || '/logo512.png';
  const activityImageUrl = getImageUrl(activityImage);
  const store = activity.store || null;
  const storeName =
    store?.branding?.displayName?.trim() || store?.name?.trim() || activity.organizer?.name || '場地';
  const storeSlug = store?.slug || '';
  const storePath = storeSlug ? `/${storeSlug}` : '';
  const storeLogo = resolveMediaUrl(store?.branding?.logoUrl || null);
  const storePhone = store?.phone?.trim() || '';

  return (
    <div className="min-h-screen bg-slate-50 pb-24 lg:pb-0">
      <PickleCourtNav />
      <SEO
        title={`${activity.title} | PickCourt 活動詳情`}
        description={`${activity.description.substring(0, 150)}... 活動時間：${formatDate(activity.startDate)}，地點：${activity.location}，費用：${activity.price} 積分/人。立即報名參加！`}
        keywords={`${activity.title},匹克球活動,活動報名,${activity.location},${storeName},PickCourt活動`}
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
            name: activity.location || storeName,
            address: {
              '@type': 'PostalAddress',
              streetAddress: store?.address || activity.location,
              addressRegion: '香港',
              addressCountry: 'HK'
            }
          },
          organizer: {
            '@type': 'Organization',
            name: storeName,
            url: storePath ? `https://pickcourt.hk${storePath}` : 'https://pickcourt.hk'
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
      <div className="pt-20 lg:pt-24">
        {/* Header */}
        <div className="bg-white shadow-sm">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
          <div className="flex items-center justify-between">
            <Link
              to="/activities"
              className="inline-flex items-center text-gray-600 hover:text-gray-900 transition-colors"
            >
              <ArrowLeftIcon className="h-5 w-5 mr-2" />
              返回活動列表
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
                aria-label="放大檢視活動圖片"
                title="點擊放大"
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
                      aria-label="關閉預覽"
                      onClick={(e) => {
                        e.stopPropagation();
                        setShowImagePreview(false);
                      }}
                      className="absolute top-3 right-3 inline-flex items-center justify-center rounded-full bg-white/90 hover:bg-white text-gray-700 w-9 h-9 shadow"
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
                    <h3 className="font-semibold text-gray-900">活動時間</h3>
                    <p className="text-gray-600">
                      {formatDate(activity.startDate)} - {formatDate(activity.endDate)}
                    </p>
                  </div>
                </div>

                <div className="flex items-start">
                  <MapPinIcon className="h-6 w-6 text-primary-600 mr-3 mt-1" />
                  <div>
                    <h3 className="font-semibold text-gray-900">活動地點</h3>
                    <p className="text-gray-600">{activity.location}</p>
                  </div>
                </div>

                <div className="flex items-start">
                  <UsersIcon className="h-6 w-6 text-primary-600 mr-3 mt-1" />
                  <div>
                    <h3 className="font-semibold text-gray-900">人數限制</h3>
                    <p className="text-gray-600">
                      {activity.totalRegistered}/{activity.maxParticipants} 人
                    </p>
                    <p className="text-sm text-gray-500">
                      剩餘 {activity.availableSpots} 個名額
                    </p>
                  </div>
                </div>
              </div>

              <div className="space-y-4">
                <div className="flex items-start">
                  <CurrencyDollarIcon className="h-6 w-6 text-primary-600 mr-3 mt-1" />
                  <div>
                    <h3 className="font-semibold text-gray-900">費用</h3>
                    <p className="text-gray-600">{activity.price} 積分/人</p>
                  </div>
                </div>

                <div className="flex items-start">
                  <ClockIcon className="h-6 w-6 text-primary-600 mr-3 mt-1" />
                  <div>
                    <h3 className="font-semibold text-gray-900">報名截止</h3>
                    <p className="text-gray-600">{formatDate(activity.registrationDeadline)}</p>
                  </div>
                </div>

                {activity.coaches && activity.coaches.length > 0 && (
                  <div className="flex items-start">
                    <UsersIcon className="h-6 w-6 text-primary-600 mr-3 mt-1" />
                    <div>
                      <h3 className="font-semibold text-gray-900">負責教練</h3>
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

            {/* Progress Bar */}
            <div className="mb-8">
              <div className="flex justify-between text-sm text-gray-600 mb-2">
                <span>報名進度</span>
                <span>{activity.availableSpots} 個名額</span>
              </div>
              <div className="w-full bg-gray-200 rounded-full h-3">
                <div
                  className="bg-primary-600 h-3 rounded-full transition-all duration-300"
                  style={{
                    width: `${Math.min(100, (activity.totalRegistered / activity.maxParticipants) * 100)}%`
                  }}
                ></div>
              </div>
            </div>

            {/* Requirements */}
            {activity.requirements && (
              <div className="mb-8">
                <h3 className="text-lg font-semibold text-gray-900 mb-3">活動要求</h3>
                <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-4">
                  <p className="text-yellow-800 whitespace-pre-line">
                    {activity.requirements}
                  </p>
                </div>
              </div>
            )}

            {/* 主辦場地 */}
            {store && (
              <div className="mb-8 rounded-xl border border-slate-200 bg-slate-50 p-4 sm:p-5">
                <div className="flex items-start gap-3">
                  {storeLogo ? (
                    <img
                      src={storeLogo}
                      alt=""
                      className="h-12 w-12 rounded-xl object-cover bg-white border border-slate-200 shrink-0"
                    />
                  ) : (
                    <div className="h-12 w-12 rounded-xl bg-pickcourt-navy/10 flex items-center justify-center shrink-0">
                      <BuildingStorefrontIcon className="h-6 w-6 text-pickcourt-navy" />
                    </div>
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-medium text-slate-500 mb-0.5">主辦場地</p>
                    <p className="font-semibold text-pickcourt-navy truncate">{storeName}</p>
                    {(store.district || store.address) && (
                      <p className="text-sm text-slate-600 mt-0.5 line-clamp-2">
                        {[store.district, store.address].filter(Boolean).join(' · ')}
                      </p>
                    )}
                    {storePhone && (
                      <a
                        href={`tel:${storePhone}`}
                        className="inline-flex items-center gap-1 text-sm text-pickcourt-navy mt-1 hover:underline"
                      >
                        <PhoneIcon className="h-3.5 w-3.5" />
                        {storePhone}
                      </a>
                    )}
                  </div>
                  {storePath && (
                    <Link
                      to={storePath}
                      className="shrink-0 inline-flex items-center gap-1 text-sm font-semibold text-pickcourt-navy hover:text-pickcourt-gold"
                    >
                      場地頁
                      <ArrowRightIcon className="h-4 w-4" />
                    </Link>
                  )}
                </div>
              </div>
            )}

            {/* Action Buttons */}
            <div className="flex flex-col gap-3">
              <div className="flex flex-col sm:flex-row gap-3">
                {canRegister() ? (
                  <Link
                    to={`/activities/${activity._id}/register`}
                    className="flex-1 flex items-center justify-center px-6 py-3 bg-pickcourt-navy text-white rounded-lg hover:opacity-90 transition-colors font-medium"
                  >
                    <UserPlusIcon className="h-5 w-5 mr-2" />
                    立即報名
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

                {!user && !activity.userRegistration && (
                  <Link
                    to={`/login?redirect=${encodeURIComponent(`/activities/${activity._id}/register`)}`}
                    className="flex-1 flex items-center justify-center px-6 py-3 border border-pickcourt-navy text-pickcourt-navy rounded-lg hover:bg-slate-50 transition-colors font-medium"
                  >
                    登入後報名
                  </Link>
                )}
              </div>

              <div className="flex flex-col sm:flex-row gap-3">
                {storePath && (
                  <Link
                    to={`/book?store=${encodeURIComponent(storeSlug)}`}
                    className="flex-1 flex items-center justify-center px-6 py-3 border border-slate-300 text-slate-800 rounded-lg hover:bg-slate-50 transition-colors font-medium"
                  >
                    <CalendarDaysIcon className="h-5 w-5 mr-2" />
                    訂場（{storeName}）
                  </Link>
                )}
                {storePhone ? (
                  <a
                    href={`tel:${storePhone}`}
                    className="flex-1 flex items-center justify-center px-6 py-3 border border-slate-300 text-slate-800 rounded-lg hover:bg-slate-50 transition-colors font-medium"
                  >
                    <PhoneIcon className="h-5 w-5 mr-2" />
                    致電場地
                  </a>
                ) : storePath ? (
                  <Link
                    to={storePath}
                    className="flex-1 flex items-center justify-center px-6 py-3 border border-slate-300 text-slate-800 rounded-lg hover:bg-slate-50 transition-colors font-medium"
                  >
                    <BuildingStorefrontIcon className="h-5 w-5 mr-2" />
                    查看場地
                  </Link>
                ) : null}
              </div>

              {storeSlug && (
                <p className="text-xs text-slate-500 text-center sm:text-left">
                  需要本店積分？
                  <Link
                    to={`${PICKCOURT_ACCOUNT.recharge}?store=${encodeURIComponent(storeSlug)}`}
                    className="underline ml-1 hover:text-pickcourt-navy"
                  >
                    充值此店
                  </Link>
                </p>
              )}
            </div>

            {/* Warning Messages */}
            {activity.isExpired && (
              <div className="mt-4 bg-red-50 border border-red-200 rounded-lg p-4">
                <div className="flex">
                  <ExclamationTriangleIcon className="h-5 w-5 text-red-400 mr-2 mt-0.5" />
                  <p className="text-red-800 text-sm">
                    報名已截止，無法再報名此活動
                  </p>
                </div>
              </div>
            )}

            {activity.isFull && !activity.isExpired && (activity.waitlistSpots || 0) <= 0 && (
              <div className="mt-4 bg-yellow-50 border border-yellow-200 rounded-lg p-4">
                <div className="flex">
                  <ExclamationTriangleIcon className="h-5 w-5 text-yellow-400 mr-2 mt-0.5" />
                  <p className="text-yellow-800 text-sm">
                    活動人數已滿，無法再報名
                  </p>
                </div>
              </div>
            )}
            {activity.isFull && !activity.isExpired && (activity.waitlistSpots || 0) > 0 && !activity.userRegistration && (
              <div className="mt-4 bg-amber-50 border border-amber-200 rounded-lg p-4">
                <div className="flex">
                  <ExclamationTriangleIcon className="h-5 w-5 text-amber-500 mr-2 mt-0.5" />
                  <p className="text-amber-900 text-sm">
                    正額已滿，仍可加入候補（剩餘 {activity.waitlistSpots} 位）
                  </p>
                </div>
              </div>
            )}
            {activity.userRegistration?.status === 'pending_approval' && (
              <div className="mt-4 bg-sky-50 border border-sky-200 rounded-lg p-4 text-sm text-sky-900">
                已提交報名，等待主揪審核
              </div>
            )}
            {activity.userRegistration?.status === 'waitlisted' && (
              <div className="mt-4 bg-violet-50 border border-violet-200 rounded-lg p-4 text-sm text-violet-900">
                你已在候補名單
                {(activity.waitlistedCount || 0) > 0
                  ? `（目前候補 ${activity.waitlistedCount} 人）`
                  : ''}
              </div>
            )}
          </div>
        </motion.div>
      </div>
    </div>
    </div>
  );
};

export default ActivityDetail;
