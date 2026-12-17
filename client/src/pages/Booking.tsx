import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { motion } from 'framer-motion';
import { useParams, useNavigate, useLocation, Navigate } from 'react-router-dom';
import axios from 'axios';
import { useBooking } from '../contexts/BookingContext';
import { useAuth } from '../contexts/AuthContext';
import api from '../services/api';
import BookingPicker from '../components/Booking/BookingPicker';
import PickCourtBookingPicker from '../components/Booking/PickCourtBookingPicker';
import BookingSummary from '../components/Booking/BookingSummary';
import BackToTop from '../components/Common/BackToTop';
import PickleCourtNav from '../components/PickleCourt/PickleCourtNav';
import PickleCourtFooter from '../components/PickleCourt/PickleCourtFooter';
import { useStoreTenantHost } from '../contexts/StoreTenantHostContext';
import { isPickCourtBookingPath, isPickCourtPresetBooking } from '../utils/pickcourtRoutes';
import { suggestCourtSlug } from '../constants/courtSlug';
import { useDocumentStoreBrand } from '../hooks/useDocumentStoreBrand';
import { storePrimaryColor } from '../utils/storeBrandUtils';
import { CalendarDaysIcon, ClockIcon } from '@heroicons/react/24/outline';
import {
  buildBookingUrl,
  pickBookingPrefillSearch,
  parseBookingParams,
  parseBookingSection,
  scrollToBookingSectionWhenReady,
  sectionToProgressStep,
  inferBookingSection,
  parseBookingSearchPrefill,
  addMinutesToTimeHHmm,
  isBookingSectionReady,
  type BookingPathParams,
  type BookingSection,
} from '../utils/bookingRoutes';
import type { StoreSummary } from '../contexts/BookingContext';

const Booking: React.FC = () => {
  const params = useParams<{ storeSlug?: string; courtSlug?: string; date?: string }>();
  const navigate = useNavigate();
  const location = useLocation();
  const isDeepLinkRoute = !location.pathname.startsWith('/booking');
  const routeParams = parseBookingParams(params.storeSlug, params.courtSlug, params.date);
  const activeSection = parseBookingSection(location.hash);

  const {
    stores,
    selectedStore,
    selectedCourt,
    selectedDate,
    selectedTimeSlot,
    includeSoloCourt,
    soloCourtAvailable,
    loading,
    error,
    fetchStores,
    fetchCourts,
    setSelectedStore,
    setSelectedCourt,
    setSelectedDate,
    setSelectedTimeSlot,
    setIncludeSoloCourt,
    checkSoloCourtAvailability,
    checkAvailability,
    clearError,
  } = useBooking();

  const { user } = useAuth();
  const { isConsumerHost } = useStoreTenantHost();
  const isPickCourtBooking = isPickCourtBookingPath(location.pathname);
  const isPresetBooking = isPickCourtPresetBooking(location.pathname, routeParams);
  const storePrimary = useMemo(
    () => storePrimaryColor(selectedStore),
    [selectedStore]
  );
  useDocumentStoreBrand(isPickCourtBooking ? storePrimary : null);
  const [availability, setAvailability] = useState<any>(null);
  const [maxAdvanceDaysByRole, setMaxAdvanceDaysByRole] = useState<Record<string, number>>({
    user: 7,
    coach: 14,
    admin: 30,
  });
  const [bookingFormData, setBookingFormData] = useState({
    totalPlayers: 1,
    contactName: '',
    contactEmail: '',
    contactPhone: '',
  });
  const [routeError, setRouteError] = useState<string | null>(null);
  // 深連結首幀就要當 loading，避免 hydrate 前閃「找不到場地」
  const [hydrating, setHydrating] = useState(() => Boolean(routeParams?.storeSlug));
  const hydratedKey = useRef<string>('');
  const hydrateInFlightKey = useRef<string | null>(null);
  const lastAutoScrollKeyRef = useRef('');
  const prefillTimeAppliedRef = useRef(false);

  // 聯絡資料由帳戶自動帶入（合併 details 後確認頁直接用）
  useEffect(() => {
    if (!user) return;
    setBookingFormData((prev) => ({
      ...prev,
      contactName: prev.contactName || user.name || '',
      contactEmail: prev.contactEmail || user.email || '',
      contactPhone: prev.contactPhone || user.phone || '',
    }));
  }, [user]);

  const stableAvailability = useMemo(() => availability, [availability]);
  const progressStep = sectionToProgressStep(activeSection);

  const maxAdvanceDays =
    user?.role && maxAdvanceDaysByRole[user.role] != null
      ? maxAdvanceDaysByRole[user.role]
      : maxAdvanceDaysByRole.user ?? 7;

  const steps = isPresetBooking
    ? [
        { id: 1, name: '選日期時段', icon: CalendarDaysIcon },
        { id: 2, name: '確認扣款', icon: ClockIcon },
      ]
    : [
        { id: 1, name: '選擇預約', icon: CalendarDaysIcon },
        { id: 2, name: '確認扣款', icon: ClockIcon },
      ];

  const courtSlugForUrl = useCallback((court: typeof selectedCourt) => {
    if (!court) return undefined;
    return court.slug || suggestCourtSlug(court.type, court.number);
  }, []);

  const pathParams = useCallback((): BookingPathParams => {
    return {
      storeSlug: selectedStore?.slug,
      courtSlug: courtSlugForUrl(selectedCourt),
      date: selectedDate || undefined,
    };
  }, [selectedStore?.slug, selectedCourt, selectedDate, courtSlugForUrl]);

  const scrollReadiness = useMemo(
    () => ({
      hydrating,
      loading,
      storesLoaded: stores.length > 0,
      selectedStore: Boolean(selectedStore),
      selectedCourt: Boolean(selectedCourt),
      selectedDate: Boolean(selectedDate),
      selectedTimeSlot: Boolean(selectedTimeSlot),
    }),
    [
      hydrating,
      loading,
      stores.length,
      selectedStore,
      selectedCourt,
      selectedDate,
      selectedTimeSlot,
    ]
  );

  const goToSection = useCallback(
    (
      section: BookingSection,
      pathOverride?: BookingPathParams,
      opts?: { courtId?: string | null }
    ) => {
      const p = pathOverride ?? pathParams();
      let courtId: string | null | undefined = opts?.courtId;
      if (courtId === undefined) {
        courtId = selectedCourt?._id ? String(selectedCourt._id) : null;
      }
      // 未揀場地（只有店）時清走 courtId，避免沿用上一間場
      if (!p.courtSlug) {
        courtId = null;
      }
      const search = pickBookingPrefillSearch(location.search, { courtId });
      const url = buildBookingUrl(p, section, { deepLink: isDeepLinkRoute, search });
      const current = `${location.pathname}${location.search}${location.hash}`;
      if (current !== url) {
        navigate(url, { replace: true });
      }
    },
    [
      isDeepLinkRoute,
      location.pathname,
      location.search,
      location.hash,
      navigate,
      pathParams,
      selectedCourt?._id,
    ]
  );

  // hash / 路徑變更時才自動捲動一次（避免 loading 等狀態更新時反覆跳動）
  useEffect(() => {
    const section = parseBookingSection(location.hash);
    const key = `${location.pathname}${location.hash}`;

    if (lastAutoScrollKeyRef.current === key) {
      return;
    }

    if (!isBookingSectionReady(section, scrollReadiness)) {
      return;
    }

    lastAutoScrollKeyRef.current = key;
    return scrollToBookingSectionWhenReady(section, scrollReadiness);
  }, [location.hash, location.pathname, scrollReadiness]);

  useEffect(() => {
    if (!isPresetBooking) {
      fetchStores();
    }
  }, [fetchStores, isPresetBooking]);

  useEffect(() => {
    if (!isPresetBooking && selectedStore?._id) {
      fetchCourts(selectedStore._id);
    }
  }, [selectedStore?._id, fetchCourts, isPresetBooking]);

  useEffect(() => {
    const loadBookingConfig = async () => {
      try {
        const res = await api.get('/config/booking');
        const data = res.data?.data?.maxAdvanceDaysByRole;
        if (data && typeof data === 'object') setMaxAdvanceDaysByRole(data);
      } catch (_) {
        // 預設值
      }
    };
    loadBookingConfig();
  }, []);

  useEffect(() => {
    if (error) {
      const timer = setTimeout(() => clearError(), 5000);
      return () => clearTimeout(timer);
    }
  }, [error, clearError]);

  useEffect(() => {
    if (selectedCourt?.type === 'competition' && selectedDate && selectedTimeSlot) {
      checkSoloCourtAvailability(selectedDate, selectedTimeSlot.start, selectedTimeSlot.end);
    }
  }, [selectedCourt, selectedDate, selectedTimeSlot, checkSoloCourtAvailability]);

  // URL 路徑 → 狀態
  useEffect(() => {
    if (routeParams === null) {
      setRouteError('無效的預約連結');
      return;
    }
    setRouteError(null);

    const courtIdFromSearch = new URLSearchParams(location.search).get('courtId')?.trim() || '';
    const key = `${routeParams.storeSlug || ''}|${routeParams.courtSlug || ''}|${routeParams.date || ''}|${courtIdFromSearch}`;
    if (key === hydratedKey.current) return;

    const courtIdMatches =
      !courtIdFromSearch || String(selectedCourt?._id || '') === courtIdFromSearch;
    const courtSlugMatches =
      !routeParams.courtSlug ||
      selectedCourt?.slug === routeParams.courtSlug ||
      (selectedCourt &&
        suggestCourtSlug(selectedCourt.type, selectedCourt.number) === routeParams.courtSlug);

    const alreadySynced =
      hydratedKey.current !== '' &&
      (!routeParams.storeSlug || selectedStore?.slug === routeParams.storeSlug) &&
      courtIdMatches &&
      (courtIdFromSearch ? true : courtSlugMatches) &&
      (!routeParams.date || selectedDate === routeParams.date);

    if (alreadySynced) {
      hydratedKey.current = key;
      return;
    }

    if (!routeParams.storeSlug) {
      hydratedKey.current = key;
      if (!location.hash) {
        navigate(buildBookingUrl({}, 'store', { deepLink: isDeepLinkRoute }), { replace: true });
      }
      return;
    }

    const hydrate = async () => {
      if (hydrateInFlightKey.current === key) return;
      hydrateInFlightKey.current = key;
      setHydrating(true);
      prefillTimeAppliedRef.current = false;
      try {
        // 1) 店 slug → 店 + 該店場地列表（含 courtId）
        const storeRes = await axios.get(`/stores/by-slug/${routeParams.storeSlug}`);
        const store = storeRes.data.store;
        setSelectedStore(store);
        const courtsList = await fetchCourts(store._id, { silent: isPresetBooking });

        const courtIdParam = new URLSearchParams(location.search).get('courtId')?.trim() || '';
        let resolvedCourt: typeof selectedCourt = null;

        // 2) 優先用 courtId 對場（availability / booking 都靠 id）
        if (courtIdParam) {
          resolvedCourt =
            courtsList.find((c) => String(c._id) === courtIdParam) || null;
          if (!resolvedCourt) {
            const courtRes = await axios.get(`/courts/${courtIdParam}`);
            resolvedCourt = courtRes.data.court;
          }
        } else if (routeParams.courtSlug) {
          // 舊連結 fallback：slug → 列表對場，再打 API
          resolvedCourt =
            courtsList.find(
              (c) =>
                c.slug === routeParams.courtSlug ||
                suggestCourtSlug(c.type, c.number) === routeParams.courtSlug
            ) || null;
          if (!resolvedCourt) {
            const courtRes = await axios.get(
              `/courts?storeSlug=${routeParams.storeSlug}&courtSlug=${routeParams.courtSlug}`
            );
            resolvedCourt = courtRes.data.court;
          }
        }

        if (resolvedCourt) {
          setSelectedCourt(resolvedCourt);
        }

        if (routeParams.date) {
          setSelectedDate(routeParams.date);
        }

        const courtSlugInPath =
          routeParams.courtSlug || (resolvedCourt ? courtSlugForUrl(resolvedCourt) : undefined);
        const resolvedCourtId = resolvedCourt?._id
          ? String(resolvedCourt._id)
          : courtIdParam || null;

        const { startTime: prefillStart, duration: prefillDuration } =
          parseBookingSearchPrefill(location.search);
        if (prefillStart && routeParams.date) {
          const prefillEnd = addMinutesToTimeHHmm(prefillStart, prefillDuration);
          if (prefillEnd) {
            setSelectedTimeSlot({ start: prefillStart, end: prefillEnd });
          }
        }

        const targetSection = inferBookingSection({
          storeSlug: routeParams.storeSlug,
          courtSlug: courtSlugInPath,
          date: routeParams.date,
          hasTime: Boolean(prefillStart),
          hash: location.hash,
        });
        const p: BookingPathParams = {
          storeSlug: routeParams.storeSlug,
          courtSlug: courtSlugInPath,
          date: routeParams.date,
        };
        const search = pickBookingPrefillSearch(location.search, {
          courtId: resolvedCourtId,
        });
        const url = buildBookingUrl(p, targetSection, { deepLink: isDeepLinkRoute, search });
        const currentUrl = `${location.pathname}${location.search}${location.hash}`;
        if (currentUrl !== url) {
          navigate(url, { replace: true });
        }

        hydratedKey.current = key;
      } catch {
        setRouteError('找不到指定的店鋪或場地，請重新選擇');
        hydratedKey.current = key;
      } finally {
        hydrateInFlightKey.current = null;
        setHydrating(false);
      }
    };

    hydrate();
  }, [
    routeParams,
    isPresetBooking,
    setSelectedStore,
    setSelectedCourt,
    setSelectedDate,
    fetchCourts,
    location.hash,
    location.search,
    isDeepLinkRoute,
    navigate,
    courtSlugForUrl,
  ]);

  // 聯盟搜尋深連結：?startTime=&duration= 預選時段（須保留 query，唔好喺 hydrate 剝走）
  useEffect(() => {
    if (prefillTimeAppliedRef.current || hydrating) return;
    if (!selectedStore?.slug || !selectedCourt?._id || !courtSlugForUrl(selectedCourt) || !selectedDate) {
      return;
    }

    const { startTime, duration } = parseBookingSearchPrefill(location.search);
    if (!startTime) return;

    const end = addMinutesToTimeHHmm(startTime, duration);
    if (!end) return;

    prefillTimeAppliedRef.current = true;
    setSelectedTimeSlot({ start: startTime, end });
    // 同步直入確認：唔等 availability（避免 effect 重跑 cancel 後停喺 #time）
    goToSection('confirm', {
      storeSlug: selectedStore.slug,
      courtSlug: courtSlugForUrl(selectedCourt)!,
      date: selectedDate,
    });

    let cancelled = false;
    (async () => {
      try {
        const availability = await checkAvailability(
          selectedCourt._id,
          selectedDate,
          startTime,
          end
        );
        if (!cancelled && availability) {
          setAvailability(availability);
        }
      } catch {
        // 時段已預選；價錢可喺確認頁再查
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [
    hydrating,
    selectedStore,
    selectedCourt,
    selectedDate,
    location.search,
    goToSection,
    checkAvailability,
    setSelectedTimeSlot,
    setAvailability,
  ]);

  const handleSelectStore = (store: StoreSummary) => {
    setSelectedStore(store);
    fetchCourts(store._id);
    goToSection('court', { storeSlug: store.slug }, { courtId: null });
  };

  const handleSelectCourt = (court: NonNullable<typeof selectedCourt>) => {
    setSelectedCourt(court);
    setSelectedDate('');
    setSelectedTimeSlot(null);
    setAvailability(null);
    if (selectedStore?.slug) {
      goToSection(
        'date',
        {
          storeSlug: selectedStore.slug,
          courtSlug: courtSlugForUrl(court),
        },
        { courtId: String(court._id) }
      );
    }
  };

  const handleSelectDate = (date: string) => {
    setSelectedDate(date);
    setSelectedTimeSlot(null);
    setAvailability(null);
    if (selectedStore?.slug && selectedCourt) {
      const slug = courtSlugForUrl(selectedCourt);
      if (slug) {
        goToSection('time', {
          storeSlug: selectedStore.slug,
          courtSlug: slug,
          date,
        });
      }
    }
  };

  const handleSelectTime = (slot: { start: string; end: string } | null) => {
    setSelectedTimeSlot(slot);
    if (slot && selectedStore?.slug && selectedCourt && selectedDate) {
      const slug = courtSlugForUrl(selectedCourt);
      if (slug) {
        goToSection('confirm', {
          storeSlug: selectedStore.slug,
          courtSlug: slug,
          date: selectedDate,
        });
      }
    }
  };

  const goBack = () => {
    if (activeSection === 'confirm' || activeSection === 'details') {
      goToSection('time');
      return;
    }
    if (isPresetBooking) {
      if (activeSection === 'time') goToSection('date');
      return;
    }
    switch (activeSection) {
      case 'time':
        goToSection('date');
        break;
      case 'date':
        goToSection('court');
        break;
      case 'court':
        goToSection('store');
        break;
      default:
        break;
    }
  };

  const resetBooking = () => {
    setSelectedCourt(null);
    setSelectedDate('');
    setSelectedTimeSlot(null);
    setBookingFormData({
      totalPlayers: 1,
      contactName: '',
      contactEmail: '',
      contactPhone: '',
    });
    setAvailability(null);
    if (isPresetBooking && routeParams?.storeSlug && routeParams?.courtSlug) {
      navigate(
        buildBookingUrl(
          { storeSlug: routeParams.storeSlug, courtSlug: routeParams.courtSlug },
          'date',
          { deepLink: false }
        ),
        { replace: true }
      );
      return;
    }
    navigate(buildBookingUrl({}, 'store', { deepLink: false }), { replace: true });
  };

  const handleEditBooking = (field: keyof typeof bookingFormData, value: any) => {
    setBookingFormData((prev) => ({ ...prev, [field]: value }));
  };

  if (routeParams === null) {
    return <Navigate to="/booking#store" replace />;
  }

  const showLoading = loading || hydrating;
  const showConfirm =
    Boolean(selectedStore) &&
    Boolean(selectedCourt) &&
    Boolean(selectedTimeSlot) &&
    !hydrating &&
    (activeSection === 'confirm' || activeSection === 'details');

  return (
    <div className={`min-h-screen ${isPickCourtBooking ? 'bg-slate-50 pb-24 lg:pb-0' : 'bg-gray-50'}`}>
      {isPickCourtBooking && !isConsumerHost && <PickleCourtNav />}
      <div className={`${isPickCourtBooking ? 'pt-20' : ''} py-8`}>
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {!showConfirm && (
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6 }}
            className="text-center mb-8"
          >
            <h1 className="text-3xl md:text-4xl font-bold text-gray-900 mb-3">
              {isPresetBooking && selectedCourt
                ? `預約 ${selectedCourt.name}`
                : '預約場地'}
            </h1>
            <p className="text-lg text-gray-600 max-w-3xl mx-auto">
              {isPresetBooking && selectedStore
                ? `${selectedStore.name} · 揀時段後確認扣款即可`
                : '揀好時段後即可確認並扣款'}
            </p>
          </motion.div>
        )}

        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, delay: 0.1 }}
          className={showConfirm ? 'mb-6' : 'mb-10'}
        >
          <div className="flex items-center justify-center overflow-x-auto pb-1">
            <div className="flex items-center space-x-2 md:space-x-4 min-w-max px-2">
              {steps.map((step, index) => (
                <div key={step.id} className="flex items-center">
                  <div
                    className={`flex items-center justify-center w-9 h-9 rounded-full border-2 ${
                      progressStep >= step.id
                        ? 'bg-[#0f1f3d] border-[#0f1f3d] text-white'
                        : 'bg-white border-gray-300 text-gray-400'
                    }`}
                  >
                    <step.icon className="w-4 h-4" />
                  </div>
                  <span
                    className={`ml-2 text-sm font-medium whitespace-nowrap ${
                      progressStep >= step.id ? 'text-[#0f1f3d]' : 'text-gray-400'
                    }`}
                  >
                    {step.name}
                  </span>
                  {index < steps.length - 1 && (
                    <div
                      className={`w-6 md:w-8 h-0.5 mx-2 md:mx-4 ${
                        progressStep > step.id ? 'bg-[#0f1f3d]' : 'bg-gray-300'
                      }`}
                    />
                  )}
                </div>
              ))}
            </div>
          </div>
        </motion.div>

        {(error || routeError) && (
          <motion.div
            initial={{ opacity: 0, y: -20 }}
            animate={{ opacity: 1, y: 0 }}
            className="mb-6 bg-red-50 border border-red-200 rounded-lg p-4"
          >
            <p className="text-sm text-red-800">{routeError || error}</p>
          </motion.div>
        )}

        {showLoading && (!selectedStore || (isPresetBooking && !selectedCourt)) ? (
          <div className="text-center py-12">
            <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary-600 mx-auto" />
            <p className="mt-4 text-gray-600">載入中...</p>
          </div>
        ) : showConfirm ? (
          <div className="max-w-xl mx-auto">
            <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 sm:p-6">
              <section id="booking-section-confirm" className="scroll-mt-24">
                <BookingSummary
                  court={selectedCourt}
                  date={selectedDate}
                  timeSlot={selectedTimeSlot}
                  bookingData={bookingFormData}
                  availability={stableAvailability}
                  onReset={resetBooking}
                  onPrevStep={goBack}
                  onEditBooking={handleEditBooking}
                  includeSoloCourt={includeSoloCourt}
                  soloCourtAvailable={soloCourtAvailable}
                  onToggleSoloCourt={setIncludeSoloCourt}
                  storeName={selectedStore?.name}
                  storeAddress={selectedStore?.address}
                />
              </section>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
            <div className="lg:col-span-2">
              <div className="bg-white rounded-2xl shadow-lg p-8">
                {isPresetBooking ? (
                  <PickCourtBookingPicker
                    store={selectedStore}
                    court={selectedCourt}
                    selectedDate={selectedDate}
                    selectedTimeSlot={selectedTimeSlot}
                    maxAdvanceDays={maxAdvanceDays}
                    loading={showLoading}
                    onSelectDate={handleSelectDate}
                    onSelectTime={handleSelectTime}
                    onAvailabilityChange={setAvailability}
                  />
                ) : (
                  <BookingPicker
                    stores={stores}
                    selectedStore={selectedStore}
                    selectedCourt={selectedCourt}
                    selectedDate={selectedDate}
                    selectedTimeSlot={selectedTimeSlot}
                    maxAdvanceDays={maxAdvanceDays}
                    loading={loading}
                    onSelectStore={handleSelectStore}
                    onSelectCourt={handleSelectCourt}
                    onSelectDate={handleSelectDate}
                    onSelectTime={handleSelectTime}
                    onAvailabilityChange={setAvailability}
                  />
                )}
              </div>
            </div>

            <div className="lg:col-span-1">
              <div className="bg-white rounded-2xl shadow-lg p-6 sticky top-8">
                <h3 className="text-lg font-bold text-gray-900 mb-4">預約摘要</h3>
                <div className="space-y-4">
                  <div>
                    <span className="text-sm text-gray-500">店鋪</span>
                    <p className="font-medium">{selectedStore?.name || '未選擇'}</p>
                  </div>
                  <div>
                    <span className="text-sm text-gray-500">場地</span>
                    <p className="font-medium">{selectedCourt?.name || '未選擇'}</p>
                  </div>
                  <div>
                    <span className="text-sm text-gray-500">日期</span>
                    <p className="font-medium">
                      {selectedDate
                        ? new Date(selectedDate + 'T12:00:00').toLocaleDateString('zh-TW')
                        : '未選擇'}
                    </p>
                  </div>
                  <div>
                    <span className="text-sm text-gray-500">時間</span>
                    <p className="font-medium">
                      {selectedTimeSlot
                        ? `${selectedTimeSlot.start} - ${selectedTimeSlot.end}`
                        : '未選擇'}
                    </p>
                  </div>
                  <div>
                    <span className="text-sm text-gray-500">人數</span>
                    <p className="font-medium">{bookingFormData.totalPlayers} 人</p>
                  </div>
                  {availability && (
                    <div className="pt-4 border-t border-gray-200">
                      <div className="flex justify-between">
                        <span className="text-sm text-gray-500">總價</span>
                        <span className="font-bold text-lg text-primary-600">
                          {availability.pricing?.totalPrice || 0} 積分
                        </span>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
      <BackToTop />
      </div>
      {isPickCourtBooking && !isConsumerHost && <PickleCourtFooter />}
    </div>
  );
};

export default Booking;
