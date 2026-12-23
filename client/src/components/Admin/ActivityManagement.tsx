import React, { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { 
  PlusIcon, 
  PencilIcon, 
  TrashIcon, 
  CalendarIcon,
  MapPinIcon,
  UsersIcon,
  CurrencyDollarIcon,
  ClockIcon,
  XMarkIcon,
  AcademicCapIcon,
  UserPlusIcon,
  ClipboardDocumentIcon,
  BookmarkIcon,
} from '@heroicons/react/24/outline';
import CoachAutocomplete from '../Common/CoachAutocomplete';
import UserAutocomplete from '../Common/UserAutocomplete';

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
  store?: string | { _id: string; name?: string; slug?: string } | null;
  status: 'upcoming' | 'ongoing' | 'completed' | 'cancelled';
  category?: 'regular' | 'trial' | null;
  courseMode?: 'single' | 'multi_session';
  pricePerSession?: number | null;
  sessions?: Array<{
    _id: string;
    startAt: string;
    endAt: string;
    maxParticipants: number;
    minToConfirm: number;
    currentParticipants?: number;
    status?: 'open' | 'confirmed' | 'cancelled';
  }>;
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
  isActive: boolean;
  isPinned?: boolean;
  pinnedAt?: string | null;
  pinnedUntil?: string | null;
  isEffectivelyPinned?: boolean;
  createdAt: string;
  venueHoldMode?: 'full_venue' | 'single_court';
  venueHoldCourtId?: string | { _id: string; name?: string };
  venueHoldCourtIds?: Array<string | { _id: string; name?: string }>;
}

interface StoreOption {
  _id: string;
  name: string;
  slug?: string;
  address?: string;
  isActive?: boolean;
}

interface VenueCourtOption {
  _id: string;
  name: string;
  type: string;
  store?: string | { _id: string };
}

interface ActivityRegistration {
  _id: string;
  user: {
    _id: string;
    name: string;
    email: string;
    phone?: string;
  } | null;
  participantCount: number;
  totalCost: number;
  status: 'registered' | 'cancelled' | 'completed';
  paymentStatus: 'pending' | 'paid' | 'refunded';
  contactInfo: {
    email: string;
    phone: string;
  };
  notes?: string;
  selectedSessionIds?: string[];
  sessionCharges?: Array<{
    sessionId: string;
    amount: number;
    refunded: boolean;
  }>;
  createdAt: string;
  updatedAt: string;
  cancelledAt?: string;
  cancellationReason?: string;
}

interface ParticipantSession {
  _id: string;
  startAt: string;
  endAt: string;
  maxParticipants: number;
  minToConfirm: number;
  currentParticipants: number;
  status: 'open' | 'confirmed' | 'cancelled';
}

const SESSION_STATUS_LABEL: Record<ParticipantSession['status'], string> = {
  open: '未成團',
  confirmed: '已成團',
  cancelled: '已取消',
};

const formatSessionRange = (startAt: string, endAt: string) => {
  const start = new Date(startAt);
  const end = new Date(endAt);
  const date = start.toLocaleDateString('zh-HK', {
    timeZone: 'Asia/Hong_Kong',
    month: 'numeric',
    day: 'numeric',
    weekday: 'short',
  });
  const time = (d: Date) =>
    d.toLocaleTimeString('zh-HK', {
      timeZone: 'Asia/Hong_Kong',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    });
  return `${date} ${time(start)}–${time(end)}`;
};

interface AutocompleteUser {
  _id: string;
  name: string;
  email: string;
  phone?: string;
}

const defaultParticipantStats = {
  totalRegistered: 0,
  availableSpots: 0,
  maxParticipants: 0
};

const CATEGORY_LABEL: Record<string, string> = {
  regular: '恆常班',
  trial: '體驗班',
};

type ParticipantStats = typeof defaultParticipantStats;
type ParticipantCountValue = number | '';

const ActivityManagement: React.FC = () => {
  const apiBaseUrl = process.env.REACT_APP_API_URL || 'http://localhost:5001/api';
  const customLocationOption = '__custom__';
  const [activities, setActivities] = useState<Activity[]>([]);
  const [loading, setLoading] = useState(true);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showEditModal, setShowEditModal] = useState(false);
  const [selectedActivity, setSelectedActivity] = useState<Activity | null>(null);
  const [currentPage, setCurrentPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [statusFilter, setStatusFilter] = useState<string>('');
  const [categoryFilter, setCategoryFilter] = useState<string>('');
  const [storeFilter, setStoreFilter] = useState<string>('');
  const [pinModalActivity, setPinModalActivity] = useState<Activity | null>(null);
  const [pinUntilValue, setPinUntilValue] = useState('');
  const [pinSaving, setPinSaving] = useState(false);
  const [showParticipantsModal, setShowParticipantsModal] = useState(false);
  const [participantsLoading, setParticipantsLoading] = useState(false);
  const [participants, setParticipants] = useState<ActivityRegistration[]>([]);
  const [participantsStats, setParticipantsStats] = useState<ParticipantStats>({ ...defaultParticipantStats });
  const [participantSessions, setParticipantSessions] = useState<ParticipantSession[]>([]);
  const [participantUnitPrice, setParticipantUnitPrice] = useState<number | null>(null);
  const [selectedParticipantActivity, setSelectedParticipantActivity] = useState<Activity | null>(null);
  const [selectedUserForAdd, setSelectedUserForAdd] = useState<AutocompleteUser | null>(null);
  const [addParticipantForm, setAddParticipantForm] = useState<{
    participantCount: ParticipantCountValue;
    contactEmail: string;
    contactPhone: string;
    notes: string;
    deductPoints: boolean;
    selectedSessionIds: string[];
  }>({
    participantCount: 1,
    contactEmail: '',
    contactPhone: '',
    notes: '',
    deductPoints: false,
    selectedSessionIds: []
  });
  const [addingParticipant, setAddingParticipant] = useState(false);
  const [removingParticipantId, setRemovingParticipantId] = useState<string | null>(null);
  const [sendingReminderId, setSendingReminderId] = useState<string | null>(null);
  const [sendingBatchReminders, setSendingBatchReminders] = useState(false);
  const [assigningSessionId, setAssigningSessionId] = useState<string | null>(null);
  const [sessionAssignUser, setSessionAssignUser] = useState<AutocompleteUser | null>(null);
  const [sessionAssignDeduct, setSessionAssignDeduct] = useState(false);
  const [sessionAssigning, setSessionAssigning] = useState(false);

  // 表單狀態
  const [formData, setFormData] = useState({
    title: '',
    description: '',
    poster: '',
    maxParticipants: 10,
    price: 0,
    startDate: '',
    endDate: '',
    registrationDeadline: '',
    location: '',
    requirements: '',
    category: '' as '' | 'regular' | 'trial',
    courseMode: 'single' as 'single' | 'multi_session',
    pricePerSession: 0,
    sessionDrafts: [] as Array<{
      _id?: string;
      startAt: string;
      endAt: string;
      maxParticipants: number;
      minToConfirm: number;
      status?: 'open' | 'confirmed' | 'cancelled';
    }>,
    coaches: [] as any[],
    storeId: '',
    venueHoldMode: 'full_venue' as 'full_venue' | 'single_court',
    venueHoldCourtId: '',
    venueHoldCourtIds: [] as string[]
  });
  /** 活動地點選項：店鋪 _id，或 __custom__ */
  const [locationOption, setLocationOption] = useState<string>('');
  const [customLocation, setCustomLocation] = useState<string>('');
  const [venueCourts, setVenueCourts] = useState<VenueCourtOption[]>([]);
  const [stores, setStores] = useState<StoreOption[]>([]);

  // 圖片上傳狀態
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState<string>('');

  const resolveActivityStoreId = (activity: Activity): string => {
    if (!activity.store) return '';
    if (typeof activity.store === 'object' && activity.store._id) {
      return String(activity.store._id);
    }
    return String(activity.store);
  };

  const activityStoreName = (activity: Activity): string => {
    if (activity.store && typeof activity.store === 'object' && activity.store.name) {
      return activity.store.name;
    }
    const id = resolveActivityStoreId(activity);
    return stores.find((s) => s._id === id)?.name || '';
  };

  /** 可選作活動地點的店鋪（優先啟用中；編輯時保留已選 inactive） */
  const locationStores = (() => {
    const active = stores.filter((s) => s.isActive !== false && s.address);
    if (locationOption && locationOption !== customLocationOption) {
      const selected = stores.find((s) => s._id === locationOption);
      if (selected && selected.address && !active.some((s) => s._id === selected._id)) {
        return [...active, selected];
      }
    }
    return active.length ? active : stores.filter((s) => s.address);
  })();

  const isStoreLocationSelected =
    Boolean(locationOption) && locationOption !== customLocationOption;

  const courtsForSelectedStore = venueCourts.filter((c) => {
    if (!formData.storeId) return true;
    const sid =
      c.store && typeof c.store === 'object' && c.store._id
        ? String(c.store._id)
        : c.store
          ? String(c.store)
          : '';
    return !sid || sid === formData.storeId;
  });

  useEffect(() => {
    fetchActivities();
  }, [currentPage, statusFilter, categoryFilter, storeFilter]);

  useEffect(() => {
    const loadStores = async () => {
      try {
        const res = await fetch(`${apiBaseUrl}/stores/admin/all`, {
          headers: {
            Authorization: `Bearer ${localStorage.getItem('token')}`,
          },
        });
        const data = await res.json();
        setStores((data.stores || []) as StoreOption[]);
      } catch {
        setStores([]);
      }
    };
    loadStores();
  }, [apiBaseUrl]);

  useEffect(() => {
    if (!showCreateModal && !showEditModal) return;
    const loadCourts = async () => {
      try {
        const qs = formData.storeId
          ? `?all=true&store=${encodeURIComponent(formData.storeId)}`
          : '?all=true';
        const res = await fetch(`${apiBaseUrl}/courts${qs}`, {
          headers: {
            Authorization: `Bearer ${localStorage.getItem('token')}`,
          },
        });
        const data = await res.json();
        const list = (data.courts || []) as VenueCourtOption[];
        const allowed = new Set(['competition', 'training', 'solo']);
        setVenueCourts(list.filter((c) => allowed.has(c.type)));
      } catch {
        setVenueCourts([]);
      }
    };
    loadCourts();
  }, [showCreateModal, showEditModal, apiBaseUrl, formData.storeId]);

  // 新建時若尚未選地點，預設第一間啟用店鋪
  useEffect(() => {
    if (!showCreateModal || showEditModal) return;
    if (locationOption) return;
    const first = stores.find((s) => s.isActive !== false && s.address) || stores.find((s) => s.address);
    if (first) {
      setLocationOption(first._id);
      setFormData((prev) => ({
        ...prev,
        storeId: first._id,
        location: first.address || '',
      }));
    }
  }, [stores, showCreateModal, showEditModal, locationOption]);

  const fetchActivities = async () => {
    try {
      setLoading(true);
      const params = new URLSearchParams({
        page: currentPage.toString(),
        limit: '10'
      });
      
      if (statusFilter) {
        params.append('status', statusFilter);
      }
      if (categoryFilter) {
        params.append('category', categoryFilter);
      }
      if (storeFilter) {
        params.append('store', storeFilter);
      }

      const response = await fetch(`${apiBaseUrl}/activities?${params}`, {
        headers: {
          'Authorization': `Bearer ${localStorage.getItem('token')}`
        }
      });
      
      const data = await response.json();
      setActivities(data.activities || []);
      setTotalPages(data.totalPages || 1);
    } catch (error) {
      console.error('獲取活動列表失敗:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleCreateActivity = () => {
    const first = stores.find((s) => s.isActive !== false && s.address) || stores.find((s) => s.address);
    setFormData({
      title: '',
      description: '',
      poster: '',
      maxParticipants: 10,
      price: 0,
      startDate: '',
      endDate: '',
      registrationDeadline: '',
      location: first?.address || '',
      requirements: '',
      category: '',
      courseMode: 'single',
      pricePerSession: 0,
      sessionDrafts: [
        { startAt: '', endAt: '', maxParticipants: 10, minToConfirm: 4 },
        { startAt: '', endAt: '', maxParticipants: 10, minToConfirm: 4 },
      ],
      coaches: [],
      storeId: first?._id || '',
      venueHoldMode: 'full_venue',
      venueHoldCourtId: '',
      venueHoldCourtIds: []
    });
    setSelectedFile(null);
    setImagePreview('');
    setLocationOption(first?._id || customLocationOption);
    setCustomLocation('');
    setShowCreateModal(true);
  };

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      // 檢查文件類型
      if (!file.type.startsWith('image/')) {
        alert('請選擇圖片文件 (PNG, JPG, JPEG)');
        return;
      }
      
      // 檢查文件大小 (5MB)
      if (file.size > 5 * 1024 * 1024) {
        alert('圖片文件大小不能超過 5MB');
        return;
      }
      
      setSelectedFile(file);
      
      // 創建預覽
      const reader = new FileReader();
      reader.onload = (e) => {
        setImagePreview(e.target?.result as string);
      };
      reader.readAsDataURL(file);
    }
  };

  /**
   * 將 UTC 時間轉換為本地時間字符串（用於 datetime-local 輸入框）
   */
  const formatDateTimeLocal = (dateString: string): string => {
    const date = new Date(dateString);
    // 獲取本地時間的年月日時分
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    const hours = String(date.getHours()).padStart(2, '0');
    const minutes = String(date.getMinutes()).padStart(2, '0');
    return `${year}-${month}-${day}T${hours}:${minutes}`;
  };

  /** 活動開始／結束僅允許整點（分鐘為 :00），與場地預約時段一致、避免非整點時間 */
  const formatDateTimeLocalHourOnly = (dateString: string): string => {
    const date = new Date(dateString);
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    const hours = String(date.getHours()).padStart(2, '0');
    return `${year}-${month}-${day}T${hours}:00`;
  };

  const snapDateTimeLocalToHour = (value: string): string => {
    if (!value) return value;
    const m = value.match(/^(\d{4}-\d{2}-\d{2}T\d{2}):\d{2}(?::\d{2})?/);
    if (m) return `${m[1]}:00`;
    return value;
  };

  const handleEditActivity = (activity: Activity) => {
    const courtIds: string[] = [];
    const pushCourtId = (raw: string | { _id: string } | undefined | null) => {
      if (!raw) return;
      const id =
        typeof raw === 'object' && raw._id ? String(raw._id) : String(raw);
      if (id && !courtIds.includes(id)) courtIds.push(id);
    };
    if (Array.isArray(activity.venueHoldCourtIds)) {
      activity.venueHoldCourtIds.forEach(pushCourtId);
    }
    pushCourtId(activity.venueHoldCourtId);
    const courtId = courtIds[0] || '';
    let storeId = resolveActivityStoreId(activity);
    const byAddress = stores.find(
      (s) => s.address && s.address === (activity.location || '').trim()
    );
    if (!storeId && byAddress) {
      storeId = byAddress._id;
    }
    const matchedStore =
      (storeId && stores.find((s) => s._id === storeId)) || byAddress || null;
    const isStoreVenue =
      Boolean(matchedStore?.address) &&
      matchedStore!.address === (activity.location || '').trim();

    setFormData({
      title: activity.title,
      description: activity.description,
      poster: activity.poster || '',
      maxParticipants: activity.maxParticipants,
      price: activity.price,
      startDate: formatDateTimeLocalHourOnly(activity.startDate),
      endDate: formatDateTimeLocalHourOnly(activity.endDate),
      registrationDeadline: formatDateTimeLocal(activity.registrationDeadline),
      location: activity.location,
      requirements: activity.requirements || '',
      category: activity.category === 'trial' || activity.category === 'regular' ? activity.category : '',
      courseMode: activity.courseMode === 'multi_session' ? 'multi_session' : 'single',
      pricePerSession: activity.pricePerSession ?? activity.price ?? 0,
      sessionDrafts:
        activity.courseMode === 'multi_session' && Array.isArray(activity.sessions)
          ? activity.sessions.map((s) => ({
              _id: s._id,
              startAt: formatDateTimeLocalHourOnly(s.startAt),
              endAt: formatDateTimeLocalHourOnly(s.endAt),
              maxParticipants: s.maxParticipants,
              minToConfirm: s.minToConfirm,
              status: s.status || 'open',
            }))
          : [
              { startAt: '', endAt: '', maxParticipants: 10, minToConfirm: 4 },
              { startAt: '', endAt: '', maxParticipants: 10, minToConfirm: 4 },
            ],
      coaches: activity.coaches || [],
      storeId: isStoreVenue ? matchedStore!._id : storeId,
      venueHoldMode: activity.venueHoldMode === 'single_court' ? 'single_court' : 'full_venue',
      venueHoldCourtId: courtId,
      venueHoldCourtIds: courtIds
    });
    setSelectedFile(null);
    setImagePreview(activity.poster ? getImageUrl(activity.poster) : '');
    if (isStoreVenue && matchedStore) {
      setLocationOption(matchedStore._id);
      setCustomLocation('');
    } else {
      setLocationOption(customLocationOption);
      setCustomLocation(activity.location || '');
    }
    setSelectedActivity(activity);
    setShowEditModal(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    try {
      const selectedStore =
        locationOption !== customLocationOption
          ? stores.find((s) => s._id === locationOption) ||
            locationStores.find((s) => s._id === locationOption)
          : null;
      const finalLocation = selectedStore
        ? String(selectedStore.address || '').trim()
        : customLocation.trim();
      const finalStoreId = selectedStore
        ? selectedStore._id
        : formData.storeId || '';
      const isStoreVenue = Boolean(selectedStore?.address);

      if (!finalLocation) {
        alert('請選擇或輸入活動地點');
        return;
      }

      if (!selectedActivity && !selectedFile) {
        alert('沒有poster是不行，請先上傳活動海報');
        return;
      }

      const isMulti = formData.courseMode === 'multi_session';
      if (isMulti) {
        if (!formData.pricePerSession && formData.pricePerSession !== 0) {
          alert('請填寫每堂費用');
          return;
        }
        if (formData.sessionDrafts.length < 2) {
          alert('多分堂課程請至少 2 堂');
          return;
        }
        if (formData.sessionDrafts.some((s) => !s.startAt || !s.endAt)) {
          alert('請填妥每一堂的開始／結束時間');
          return;
        }
      }

      if (isStoreVenue && !isMulti) {
        if (
          formData.venueHoldMode === 'single_court' &&
          formData.venueHoldCourtIds.length === 0
        ) {
          alert('請至少選擇一個要檢查的場地');
          return;
        }
      }

      const url = selectedActivity ? `${apiBaseUrl}/activities/${selectedActivity._id}` : `${apiBaseUrl}/activities`;
      const method = selectedActivity ? 'PUT' : 'POST';

      const sessionStarts = formData.sessionDrafts
        .map((s) => snapDateTimeLocalToHour(s.startAt))
        .filter(Boolean)
        .sort();
      const sessionEnds = formData.sessionDrafts
        .map((s) => snapDateTimeLocalToHour(s.endAt))
        .filter(Boolean)
        .sort();

      const submitPayload = {
        ...formData,
        storeId: finalStoreId,
        price: isMulti ? formData.pricePerSession : formData.price,
        maxParticipants: isMulti
          ? Math.max(...formData.sessionDrafts.map((s) => s.maxParticipants), 1)
          : formData.maxParticipants,
        startDate: isMulti
          ? sessionStarts[0] || formData.startDate
          : snapDateTimeLocalToHour(formData.startDate),
        endDate: isMulti
          ? sessionEnds[sessionEnds.length - 1] || formData.endDate
          : snapDateTimeLocalToHour(formData.endDate),
      };

      const buildFormData = (confirmVenueConflict = false) => {
        const formDataToSend = new FormData();
        Object.keys(submitPayload).forEach(key => {
          if (
            key === 'location' ||
            key === 'venueHoldMode' ||
            key === 'venueHoldCourtId' ||
            key === 'venueHoldCourtIds' ||
            key === 'storeId' ||
            key === 'sessionDrafts'
          ) {
            return;
          }
          const value = submitPayload[key as keyof typeof submitPayload];
          if (value !== '' && value !== null) {
            if (key === 'coaches' && Array.isArray(value)) {
              value.forEach((coach, index) => {
                if (coach && typeof coach === 'object' && coach._id) {
                  formDataToSend.append(`coaches[${index}]`, coach._id);
                }
              });
            } else {
              formDataToSend.append(key, String(value));
            }
          }
        });
        if (isMulti) {
          formDataToSend.set('courseMode', 'multi_session');
          formDataToSend.set('pricePerSession', String(formData.pricePerSession));
          formDataToSend.set(
            'sessions',
            JSON.stringify(
              formData.sessionDrafts.map((s) => ({
                _id: s._id,
                startAt: snapDateTimeLocalToHour(s.startAt),
                endAt: snapDateTimeLocalToHour(s.endAt),
                maxParticipants: s.maxParticipants,
                minToConfirm: s.minToConfirm,
                status: s.status,
              }))
            )
          );
        } else {
          formDataToSend.set('courseMode', 'single');
        }
        formDataToSend.append('location', finalLocation);
        formDataToSend.append('storeId', finalStoreId);
        if (isStoreVenue && !isMulti) {
          formDataToSend.append('venueHoldMode', formData.venueHoldMode);
          if (formData.venueHoldMode === 'single_court') {
            formData.venueHoldCourtIds.forEach((id, index) => {
              formDataToSend.append(`venueHoldCourtIds[${index}]`, id);
            });
            if (formData.venueHoldCourtIds[0]) {
              formDataToSend.append('venueHoldCourtId', formData.venueHoldCourtIds[0]);
            }
          }
        }
        if (confirmVenueConflict) {
          formDataToSend.append('confirmVenueConflict', 'true');
        }
        if (selectedFile) {
          formDataToSend.append('poster', selectedFile);
        }
        return formDataToSend;
      };

      const postOnce = async (confirmVenueConflict: boolean) => {
        const response = await fetch(url, {
          method,
          headers: {
            'Authorization': `Bearer ${localStorage.getItem('token')}`
          },
          body: buildFormData(confirmVenueConflict)
        });
        const data = await response.json();
        return { response, data };
      };

      let { response, data } = await postOnce(false);

      if (response.status === 409 && data?.requiresConfirm) {
        const ok = window.confirm(
          `${data.message || '該時段已有人佔用場地。'} \n\n確認仍要${selectedActivity ? '更新' : '建立'}活動？（不會自動佔用場地）`
        );
        if (!ok) return;
        ({ response, data } = await postOnce(true));
      }

      if (!response.ok) {
        throw new Error(data.message || '操作失敗');
      }

      alert(selectedActivity ? '活動更新成功！' : '活動創建成功！');
      setShowCreateModal(false);
      setShowEditModal(false);
      setSelectedActivity(null);
      setSelectedFile(null);
      setImagePreview('');
      fetchActivities();
    } catch (error: any) {
      alert(error.message);
    }
  };

  const handleDeleteActivity = async (activityId: string, activityTitle: string) => {
    if (!window.confirm(`確定要刪除活動「${activityTitle}」嗎？此操作無法撤銷。`)) {
      return;
    }

    try {
      const response = await fetch(`${apiBaseUrl}/activities/${activityId}`, {
        method: 'DELETE',
        headers: {
          'Authorization': `Bearer ${localStorage.getItem('token')}`
        }
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || '刪除失敗');
      }

      alert('活動刪除成功！');
      fetchActivities();
    } catch (error: any) {
      alert(error.message);
    }
  };

  const formatPinUntil = (pinnedUntil?: string | null) => {
    if (!pinnedUntil) return '直至手動取消';
    return new Date(pinnedUntil).toLocaleString('zh-HK', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    });
  };

  const toDatetimeLocalValue = (iso?: string | null) => {
    if (!iso) return '';
    const d = new Date(iso);
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  };

  const openPinModal = (activity: Activity) => {
    setPinModalActivity(activity);
    setPinUntilValue(toDatetimeLocalValue(activity.pinnedUntil));
  };

  const submitPin = async (pinned: boolean) => {
    if (!pinModalActivity) return;
    try {
      setPinSaving(true);
      const body: { pinned: boolean; pinnedUntil?: string | null } = { pinned };
      if (pinned) {
        body.pinnedUntil = pinUntilValue
          ? new Date(pinUntilValue).toISOString()
          : null;
      }
      const response = await fetch(`${apiBaseUrl}/activities/${pinModalActivity._id}/pin`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${localStorage.getItem('token')}`,
        },
        body: JSON.stringify(body),
      });
      if (!response.ok) {
        const err = await response.json();
        throw new Error(err.message || '置頂設定失敗');
      }
      setPinModalActivity(null);
      setPinUntilValue('');
      setCurrentPage(1);
      fetchActivities();
    } catch (error: any) {
      alert(error.message || '置頂設定失敗');
    } finally {
      setPinSaving(false);
    }
  };

  const handleDuplicateActivity = async (activity: Activity) => {
    if (!window.confirm(`確定要複制活動「${activity.title}」嗎？將建立一個新活動（標題會加上「(複製)」、報名人數歸零）。`)) {
      return;
    }
    try {
      const response = await fetch(`${apiBaseUrl}/activities/${activity._id}/duplicate`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${localStorage.getItem('token')}`
        }
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.message || '複制失敗');
      }
      alert('活動已複制！');
      fetchActivities();
    } catch (error: any) {
      alert(error.message);
    }
  };

  const formatDate = (dateString?: string) => {
    if (!dateString) {
      return '未知時間';
    }
    const date = new Date(dateString);
    if (Number.isNaN(date.getTime())) {
      return '未知時間';
    }
    return date.toLocaleString('zh-TW', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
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

  const getImageUrl = (imagePath: string) => {
    if (!imagePath) return '';
    if (imagePath.startsWith('http')) return imagePath;

    const base = apiBaseUrl.replace(/\/$/, '');
    return `${base}${imagePath}`;
  };

  const resetAddParticipantForm = () => {
    setSelectedUserForAdd(null);
    setAddParticipantForm({
      participantCount: 1,
      contactEmail: '',
      contactPhone: '',
      notes: '',
      deductPoints: false,
      selectedSessionIds: []
    });
  };

  const updateActivityParticipantCountInList = (activityId: string, totalRegistered: number) => {
    setActivities(prev => prev.map(activity =>
      activity._id === activityId
        ? { ...activity, currentParticipants: totalRegistered }
        : activity
    ));

    setSelectedParticipantActivity(prev =>
      prev && prev._id === activityId
        ? { ...prev, currentParticipants: totalRegistered }
        : prev
    );
  };

  const fetchActivityRegistrations = async (activityId: string) => {
    try {
      setParticipantsLoading(true);
      const response = await fetch(`${apiBaseUrl}/activities/${activityId}/registrations`, {
        headers: {
          'Authorization': `Bearer ${localStorage.getItem('token')}`
        }
      });

      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.message || '獲取活動參加者失敗');
      }

      setParticipants((data.registrations || []) as ActivityRegistration[]);
      setParticipantSessions((data.sessions || []) as ParticipantSession[]);
      setParticipantUnitPrice(typeof data.pricePerSession === 'number' ? data.pricePerSession : null);
      setParticipantsStats(data.stats ? { ...defaultParticipantStats, ...data.stats } : { ...defaultParticipantStats });
      updateActivityParticipantCountInList(activityId, data.stats?.totalRegistered ?? 0);
    } catch (error) {
      console.error('獲取活動參加者失敗:', error);
      alert((error as Error).message || '獲取活動參加者失敗');
      setParticipants([]);
      setParticipantSessions([]);
      setParticipantUnitPrice(null);
      setParticipantsStats({ ...defaultParticipantStats });
    } finally {
      setParticipantsLoading(false);
    }
  };

  const handleOpenParticipantsModal = (activity: Activity) => {
    setSelectedParticipantActivity(activity);
    setShowParticipantsModal(true);
    resetAddParticipantForm();
    fetchActivityRegistrations(activity._id);
  };

  const handleCloseParticipantsModal = () => {
    setShowParticipantsModal(false);
    setSelectedParticipantActivity(null);
    setParticipants([]);
    setParticipantSessions([]);
    setParticipantUnitPrice(null);
    setParticipantsStats({ ...defaultParticipantStats });
    resetAddParticipantForm();
    setAssigningSessionId(null);
    setSessionAssignUser(null);
  };

  const toggleAddSession = (sessionId: string) => {
    setAddParticipantForm(prev => ({
      ...prev,
      selectedSessionIds: prev.selectedSessionIds.includes(sessionId)
        ? prev.selectedSessionIds.filter(id => id !== sessionId)
        : [...prev.selectedSessionIds, sessionId]
    }));
  };

  const openSessionAssign = (sessionId: string) => {
    setAssigningSessionId(sessionId);
    setSessionAssignUser(null);
    setSessionAssignDeduct(false);
  };

  const closeSessionAssign = () => {
    setAssigningSessionId(null);
    setSessionAssignUser(null);
    setSessionAssignDeduct(false);
  };

  const handleAssignToSession = async (sessionId: string) => {
    if (!selectedParticipantActivity || !sessionAssignUser) return;
    const existingReg = participants.find(
      reg => reg.status === 'registered' && reg.user?._id === sessionAssignUser._id
    );
    if (existingReg?.selectedSessionIds?.includes(sessionId)) {
      alert('此學員已報呢堂');
      return;
    }
    const email = existingReg?.contactInfo?.email || sessionAssignUser.email;
    const phone = existingReg?.contactInfo?.phone || sessionAssignUser.phone;
    if (!email || !phone) {
      alert('此學員未有電郵或電話，請用下面「新增參加者」表格填寫聯絡資料');
      return;
    }

    try {
      setSessionAssigning(true);
      const response = await fetch(`${apiBaseUrl}/activities/${selectedParticipantActivity._id}/admin/registrations`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${localStorage.getItem('token')}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          userId: sessionAssignUser._id,
          participantCount: existingReg?.participantCount || 1,
          contactInfo: { email, phone },
          deductPoints: sessionAssignDeduct,
          selectedSessionIds: [sessionId]
        })
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.message || '加入課堂失敗');
      }
      closeSessionAssign();
      await fetchActivityRegistrations(selectedParticipantActivity._id);
    } catch (error) {
      console.error('加入課堂失敗:', error);
      alert((error as Error).message || '加入課堂失敗');
    } finally {
      setSessionAssigning(false);
    }
  };

  const isMultiSessionParticipants = participantSessions.length > 0;
  const existingRegForAdd = selectedUserForAdd
    ? participants.find(
        reg => reg.status === 'registered' && reg.user?._id === selectedUserForAdd._id
      ) || null
    : null;
  const bookedSessionIdsForAdd = new Set(existingRegForAdd?.selectedSessionIds || []);
  const addEffectiveCount = existingRegForAdd
    ? existingRegForAdd.participantCount
    : Number(addParticipantForm.participantCount || 0);
  const addSessionCost =
    (participantUnitPrice ?? 0) * addEffectiveCount * addParticipantForm.selectedSessionIds.length;

  const handleSelectUserForAdd = (user: AutocompleteUser | null) => {
    setSelectedUserForAdd(user);
    if (user) {
      setAddParticipantForm(prev => ({
        ...prev,
        contactEmail: user.email || '',
        contactPhone: user.phone || '',
        selectedSessionIds: []
      }));
    } else {
      setAddParticipantForm(prev => ({
        ...prev,
        contactEmail: '',
        contactPhone: '',
        selectedSessionIds: []
      }));
    }
  };

  const handleAddParticipant = async () => {
    if (!selectedParticipantActivity) return;
    if (!selectedUserForAdd) {
      alert('請先選擇用戶');
      return;
    }
    const participantCountValue =
      addParticipantForm.participantCount === ''
        ? 0
        : Number(addParticipantForm.participantCount);

    if (participantCountValue < 1) {
      alert('請輸入有效的參加人數（至少 1 人）');
      return;
    }
    if (!addParticipantForm.contactEmail) {
      alert('請提供聯絡郵箱');
      return;
    }
    if (!addParticipantForm.contactPhone) {
      alert('請提供聯絡電話');
      return;
    }
    if (isMultiSessionParticipants && addParticipantForm.selectedSessionIds.length === 0) {
      alert('請至少選擇一堂課');
      return;
    }

    try {
      setAddingParticipant(true);
      const response = await fetch(`${apiBaseUrl}/activities/${selectedParticipantActivity._id}/admin/registrations`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${localStorage.getItem('token')}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          userId: selectedUserForAdd._id,
          participantCount: participantCountValue,
          contactInfo: {
            email: addParticipantForm.contactEmail,
            phone: addParticipantForm.contactPhone
          },
          notes: addParticipantForm.notes,
          deductPoints: addParticipantForm.deductPoints,
          ...(isMultiSessionParticipants
            ? { selectedSessionIds: addParticipantForm.selectedSessionIds }
            : {})
        })
      });

      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.message || '新增參加者失敗');
      }

      resetAddParticipantForm();
      await fetchActivityRegistrations(selectedParticipantActivity._id);
      if (data.message) alert(data.message);
    } catch (error) {
      console.error('新增活動參加者失敗:', error);
      alert((error as Error).message || '新增活動參加者失敗');
    } finally {
      setAddingParticipant(false);
    }
  };

  const handleRemoveParticipant = async (registrationId: string) => {
    if (!selectedParticipantActivity) return;

    const confirmRemove = window.confirm('確定要移除此參加者嗎？');
    if (!confirmRemove) {
      return;
    }

    const shouldRefund = window.confirm('是否需要退還積分？選擇「確定」將退還積分，選擇「取消」則不退還。');
    const reason = window.prompt('請輸入移除原因（可留空）', '管理員手動移除') || '管理員手動移除';

    try {
      setRemovingParticipantId(registrationId);
      const response = await fetch(`${apiBaseUrl}/activities/${selectedParticipantActivity._id}/admin/registrations/${registrationId}/cancel`, {
        method: 'PATCH',
        headers: {
          'Authorization': `Bearer ${localStorage.getItem('token')}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          refundPoints: shouldRefund,
          reason
        })
      });

      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.message || '移除參加者失敗');
      }

      await fetchActivityRegistrations(selectedParticipantActivity._id);
      if (data.stats?.refundedAmount > 0) {
        alert(`已退還 ${data.stats.refundedAmount} 積分`);
      }
    } catch (error) {
      console.error('移除活動參加者失敗:', error);
      alert((error as Error).message || '移除活動參加者失敗');
    } finally {
      setRemovingParticipantId(null);
    }
  };

  const handleSendReminder = async (registrationId: string) => {
    if (!selectedParticipantActivity) {
      return;
    }

    try {
      setSendingReminderId(registrationId);
      const response = await fetch(
        `${apiBaseUrl}/activities/${selectedParticipantActivity._id}/admin/registrations/${registrationId}/notify`,
        {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${localStorage.getItem('token')}`
          }
        }
      );

      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.message || '發送提醒電郵失敗');
      }

      alert('提醒電郵已發送給參加者');
    } catch (error) {
      console.error('發送活動提醒電郵失敗:', error);
      alert((error as Error).message || '發送提醒電郵失敗');
    } finally {
      setSendingReminderId(null);
    }
  };

  const handleSendBatchReminder = async () => {
    if (!selectedParticipantActivity) {
      return;
    }
    if (participants.length === 0) {
      alert('目前沒有已報名的參加者');
      return;
    }

    const confirmSend = window.confirm('確定要向所有已報名參加者發送通知電郵嗎？');
    if (!confirmSend) {
      return;
    }

    try {
      setSendingBatchReminders(true);
      const response = await fetch(
        `${apiBaseUrl}/activities/${selectedParticipantActivity._id}/admin/registrations/notify-all`,
        {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${localStorage.getItem('token')}`
          }
        }
      );

      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.message || '批量發送通知電郵失敗');
      }

      const summaryMessage = data.failed && data.failed.length > 0
        ? `${data.message}\n未成功的參加者：\n${data.failed.map((item: any) => `- ${item.registrationId}: ${item.reason}`).join('\n')}`
        : data.message;
      alert(summaryMessage);
    } catch (error) {
      console.error('批量發送活動提醒電郵失敗:', error);
      alert((error as Error).message || '批量發送通知電郵失敗');
    } finally {
      setSendingBatchReminders(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-12">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary-600 mx-auto"></div>
          <p className="mt-4 text-gray-600">載入活動中...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold text-gray-900">活動管理</h2>
          <p className="text-gray-600">管理所有活動和報名情況</p>
        </div>
        <button
          onClick={handleCreateActivity}
          className="flex items-center px-4 py-2 bg-primary-600 text-white rounded-lg hover:bg-primary-700 transition-colors"
        >
          <PlusIcon className="h-5 w-5 mr-2" />
          創建活動
        </button>
      </div>

      {/* Filter */}
      <div className="flex flex-wrap items-end gap-4">
        <div>
          <label htmlFor="admin-activity-category" className="block text-xs font-medium text-gray-500 mb-1">
            分類
          </label>
          <select
            id="admin-activity-category"
            value={categoryFilter}
            onChange={(e) => {
              setCategoryFilter(e.target.value);
              setCurrentPage(1);
            }}
            className="min-w-[160px] px-3 py-2 text-sm border border-gray-200 rounded-lg bg-white text-gray-800"
          >
            <option value="">全部分類</option>
            <option value="regular">恆常班</option>
            <option value="trial">體驗班</option>
            <option value="none">未分類</option>
          </select>
        </div>
        <div>
          <label htmlFor="admin-activity-store" className="block text-xs font-medium text-gray-500 mb-1">
            店鋪
          </label>
          <select
            id="admin-activity-store"
            value={storeFilter}
            onChange={(e) => {
              setStoreFilter(e.target.value);
              setCurrentPage(1);
            }}
            className="min-w-[180px] px-3 py-2 text-sm border border-gray-200 rounded-lg bg-white text-gray-800"
          >
            <option value="">全部店鋪</option>
            {stores.map((s) => (
              <option key={s._id} value={s._id}>
                {s.name}
              </option>
            ))}
            <option value="none">未指定店鋪</option>
          </select>
        </div>
        <div className="flex flex-wrap gap-2">
        <button
          onClick={() => {
            setStatusFilter('');
            setCurrentPage(1);
          }}
          className={`px-4 py-2 rounded-lg font-medium transition-colors ${
            statusFilter === '' 
              ? 'bg-primary-600 text-white' 
              : 'bg-white text-gray-700 hover:bg-gray-50'
          }`}
        >
          全部活動
        </button>
        <button
          onClick={() => {
            setStatusFilter('upcoming');
            setCurrentPage(1);
          }}
          className={`px-4 py-2 rounded-lg font-medium transition-colors ${
            statusFilter === 'upcoming' 
              ? 'bg-primary-600 text-white' 
              : 'bg-white text-gray-700 hover:bg-gray-50'
          }`}
        >
          即將開始
        </button>
        <button
          onClick={() => {
            setStatusFilter('ongoing');
            setCurrentPage(1);
          }}
          className={`px-4 py-2 rounded-lg font-medium transition-colors ${
            statusFilter === 'ongoing' 
              ? 'bg-primary-600 text-white' 
              : 'bg-white text-gray-700 hover:bg-gray-50'
          }`}
        >
          進行中
        </button>
        <button
          onClick={() => {
            setStatusFilter('completed');
            setCurrentPage(1);
          }}
          className={`px-4 py-2 rounded-lg font-medium transition-colors ${
            statusFilter === 'completed' 
              ? 'bg-primary-600 text-white' 
              : 'bg-white text-gray-700 hover:bg-gray-50'
          }`}
        >
          已完結
        </button>
        </div>
      </div>

      {/* Activities List */}
      {activities.length === 0 ? (
        <div className="text-center py-12">
          <div className="text-gray-400 mb-4">
            <CalendarIcon className="h-16 w-16 mx-auto" />
          </div>
          <h3 className="text-lg font-medium text-gray-900 mb-2">暫無活動</h3>
          <p className="text-gray-600">點擊「創建活動」按鈕開始創建第一個活動</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 xl:grid-cols-3 gap-6">
          {activities.map((activity, index) => (
            <motion.div
              key={activity._id}
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: index * 0.1 }}
              className={`bg-white rounded-xl shadow-lg overflow-hidden ${
                activity.isEffectivelyPinned ? 'ring-2 ring-amber-400' : ''
              }`}
            >
              {/* Poster */}
              {(activity as any).posterThumb || activity.poster ? (
                <div className="relative h-48 bg-gray-200 overflow-hidden">
                  <img
                    src={getImageUrl(((activity as any).posterThumb || activity.poster) as string)}
                    alt={activity.title}
                    className="w-full h-full object-cover"
                  />
                  {activity.isEffectivelyPinned && (
                    <span className="absolute top-3 left-3 px-2.5 py-1 bg-amber-500 text-white text-xs font-semibold rounded-full shadow">
                      置頂
                    </span>
                  )}
                </div>
              ) : activity.isEffectivelyPinned ? (
                <div className="relative h-12 bg-amber-50 border-b border-amber-200 flex items-center px-4">
                  <span className="px-2.5 py-1 bg-amber-500 text-white text-xs font-semibold rounded-full">
                    置頂
                  </span>
                </div>
              ) : null}

              <div className="p-6">
                {/* Status Badge */}
                <div className="flex items-center justify-between mb-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${getStatusColor(activity.status)}`}>
                      {getStatusText(activity.status)}
                    </span>
                    {activity.category && CATEGORY_LABEL[activity.category] && (
                      <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-indigo-50 text-indigo-700">
                        {CATEGORY_LABEL[activity.category]}
                      </span>
                    )}
                    {activity.courseMode === 'multi_session' && (
                      <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-violet-50 text-violet-700">
                        多分堂 · {(activity.sessions || []).filter((s) => s.status !== 'cancelled').length || 0} 堂
                      </span>
                    )}
                    {activity.isEffectivelyPinned && (
                      <span className="text-xs text-amber-700">{formatPinUntil(activity.pinnedUntil)}</span>
                    )}
                  </div>
                  <span className="text-sm text-gray-500">
                    {formatDate(activity.createdAt)}
                  </span>
                </div>

                {/* Title */}
                <h3 className="text-xl font-bold text-gray-900 mb-2 line-clamp-2">
                  {activity.title}
                </h3>

                {/* Description */}
                <p className="text-gray-600 text-sm mb-4 line-clamp-3">
                  {activity.description}
                </p>

                {/* Details */}
                <div className="space-y-2 mb-4">
                  <div className="flex items-center text-sm text-gray-600">
                    <CalendarIcon className="h-4 w-4 mr-2" />
                    <span>{formatDate(activity.startDate)}</span>
                  </div>
                  <div className="flex items-center text-sm text-gray-600">
                    <MapPinIcon className="h-4 w-4 mr-2" />
                    <span>
                      {activityStoreName(activity)
                        ? `${activityStoreName(activity)} · ${activity.location}`
                        : activity.location}
                    </span>
                  </div>
                  <div className="flex items-center text-sm text-gray-600">
                    <UsersIcon className="h-4 w-4 mr-2" />
                    <span>{activity.currentParticipants}/{activity.maxParticipants} 人</span>
                  </div>
                  <div className="flex items-center text-sm text-gray-600">
                    <CurrencyDollarIcon className="h-4 w-4 mr-2" />
                    <span>
                      {activity.courseMode === 'multi_session'
                        ? `每堂 ${activity.pricePerSession ?? activity.price} 積分/人`
                        : `${activity.price} 積分/人`}
                    </span>
                  </div>
                  {activity.coaches && activity.coaches.length > 0 && (
                    <div className="flex items-center text-sm text-gray-600">
                      <AcademicCapIcon className="h-4 w-4 mr-2" />
                      <span>教練: {activity.coaches.map(coach => coach.name).join(', ')}</span>
                    </div>
                  )}
                </div>

                {/* Progress Bar */}
                <div className="mb-4">
                  <div className="flex justify-between text-sm text-gray-600 mb-1">
                    <span>報名進度</span>
                    <span>{activity.maxParticipants - activity.currentParticipants} 個名額</span>
                  </div>
                  <div className="w-full bg-gray-200 rounded-full h-2">
                    <div
                      className="bg-primary-600 h-2 rounded-full transition-all duration-300"
                      style={{
                        width: `${Math.min(100, (activity.currentParticipants / activity.maxParticipants) * 100)}%`
                      }}
                    ></div>
                  </div>
                </div>

                {/* Actions：上 icon、下文字，避免窄欄位時橫排難讀 */}
                <div className="grid grid-cols-5 gap-2">
                  <button
                    type="button"
                    onClick={() => openPinModal(activity)}
                    className={`flex flex-col items-center justify-center gap-1.5 px-1.5 py-3 border rounded-lg transition-colors min-h-[4.5rem] ${
                      activity.isEffectivelyPinned
                        ? 'text-amber-700 border-amber-400 bg-amber-50'
                        : 'text-gray-600 border-gray-300 hover:bg-gray-50'
                    }`}
                    title="置頂設定"
                  >
                    <BookmarkIcon className="h-5 w-5 shrink-0" />
                    <span className="text-xs text-center leading-snug">置頂</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleOpenParticipantsModal(activity)}
                    className="flex flex-col items-center justify-center gap-1.5 px-1.5 py-3 text-primary-600 border border-primary-300 rounded-lg hover:bg-primary-50 transition-colors min-h-[4.5rem]"
                  >
                    <UserPlusIcon className="h-5 w-5 shrink-0" />
                    <span className="text-xs text-center leading-snug">管理參加者</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDuplicateActivity(activity)}
                    className="flex flex-col items-center justify-center gap-1.5 px-1.5 py-3 text-indigo-600 border border-indigo-300 rounded-lg hover:bg-indigo-50 transition-colors min-h-[4.5rem]"
                    title="複制活動"
                  >
                    <ClipboardDocumentIcon className="h-5 w-5 shrink-0" />
                    <span className="text-xs text-center leading-snug">複制</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleEditActivity(activity)}
                    className="flex flex-col items-center justify-center gap-1.5 px-1.5 py-3 text-gray-600 border border-gray-300 rounded-lg hover:bg-gray-50 transition-colors min-h-[4.5rem]"
                  >
                    <PencilIcon className="h-5 w-5 shrink-0" />
                    <span className="text-xs text-center leading-snug">編輯</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteActivity(activity._id, activity.title)}
                    className="flex flex-col items-center justify-center gap-1.5 px-1.5 py-3 text-red-600 border border-red-300 rounded-lg hover:bg-red-50 transition-colors min-h-[4.5rem]"
                  >
                    <TrashIcon className="h-5 w-5 shrink-0" />
                    <span className="text-xs text-center leading-snug">刪除</span>
                  </button>
                </div>
              </div>
            </motion.div>
          ))}
        </div>
      )}

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="flex justify-center">
          <div className="flex space-x-2">
            <button
              onClick={() => setCurrentPage(Math.max(1, currentPage - 1))}
              disabled={currentPage === 1}
              className="px-3 py-2 border border-gray-300 rounded-lg text-gray-700 hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              上一頁
            </button>
            {Array.from({ length: totalPages }, (_, i) => i + 1).map(page => (
              <button
                key={page}
                onClick={() => setCurrentPage(page)}
                className={`px-3 py-2 border rounded-lg ${
                  currentPage === page
                    ? 'bg-primary-600 text-white border-primary-600'
                    : 'border-gray-300 text-gray-700 hover:bg-gray-50'
                }`}
              >
                {page}
              </button>
            ))}
            <button
              onClick={() => setCurrentPage(Math.min(totalPages, currentPage + 1))}
              disabled={currentPage === totalPages}
              className="px-3 py-2 border border-gray-300 rounded-lg text-gray-700 hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              下一頁
            </button>
          </div>
        </div>
      )}

      {showParticipantsModal && selectedParticipantActivity && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-xl shadow-xl max-w-4xl w-full mx-4 max-h-[90vh] overflow-y-auto">
            <div className="p-6">
              <div className="flex items-center justify-between mb-6">
                <div>
                  <h3 className="text-lg font-semibold text-gray-900">
                    管理參加者 - {selectedParticipantActivity.title}
                  </h3>
                  <p className="text-sm text-gray-500 mt-1">
                    {isMultiSessionParticipants
                      ? `多分堂課程 · 共 ${participantSessions.length} 堂 · 已報名 ${participantsStats.totalRegistered} 人${participantUnitPrice != null ? ` · 每堂 ${participantUnitPrice} 積分／人` : ''}`
                      : `已報名 ${participantsStats.totalRegistered}/${participantsStats.maxParticipants} 人，剩餘 ${participantsStats.availableSpots} 個名額`}
                  </p>
                </div>
                <button
                  onClick={handleCloseParticipantsModal}
                  className="text-gray-400 hover:text-gray-600"
                >
                  <XMarkIcon className="h-6 w-6" />
                </button>
              </div>

              {isMultiSessionParticipants && (
                <div className="mb-6">
                  <div className="flex flex-wrap items-baseline justify-between gap-2 mb-3">
                    <h4 className="text-sm font-semibold text-gray-700">按堂名單</h4>
                    <span className="text-xs text-gray-500">
                      {participantSessions.filter(s => s.status !== 'cancelled' && s.currentParticipants === 0).length} 堂未有學員
                    </span>
                  </div>
                  {participantsLoading ? (
                    <div className="py-6 text-center text-gray-500 text-sm">載入中...</div>
                  ) : (
                    <div className="space-y-2">
                      {participantSessions.map(session => {
                        const students = participants.filter(
                          reg => reg.status === 'registered' && (reg.selectedSessionIds || []).includes(session._id)
                        );
                        const isCancelled = session.status === 'cancelled';
                        const isEmpty = !isCancelled && students.length === 0;
                        const remaining = session.maxParticipants - session.currentParticipants;
                        const isAssigning = assigningSessionId === session._id;
                        return (
                          <div
                            key={session._id}
                            className={`rounded-lg border px-4 py-3 ${
                              isCancelled
                                ? 'border-gray-200 bg-gray-50 opacity-60'
                                : isEmpty
                                  ? 'border-red-200 bg-red-50'
                                  : 'border-gray-200 bg-white'
                            }`}
                          >
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-sm font-medium text-gray-900">
                                {formatSessionRange(session.startAt, session.endAt)}
                              </span>
                              <span className={`text-xs ${isEmpty ? 'text-red-600 font-medium' : 'text-gray-500'}`}>
                                {session.currentParticipants}/{session.maxParticipants} 人（成團 {session.minToConfirm} 人）
                              </span>
                              <span className={`text-xs px-2 py-0.5 rounded-full ${
                                session.status === 'confirmed'
                                  ? 'bg-green-100 text-green-700'
                                  : isCancelled
                                    ? 'bg-red-100 text-red-700'
                                    : 'bg-gray-100 text-gray-600'
                              }`}>
                                {SESSION_STATUS_LABEL[session.status]}
                              </span>
                              {!isCancelled && remaining > 0 && !isAssigning && (
                                <button
                                  type="button"
                                  onClick={() => openSessionAssign(session._id)}
                                  className="ml-auto inline-flex items-center gap-1 px-3 py-1 text-xs rounded-lg border border-primary-300 text-primary-600 hover:bg-primary-50"
                                >
                                  <UserPlusIcon className="h-4 w-4" />
                                  加學員
                                </button>
                              )}
                              {!isCancelled && remaining <= 0 && (
                                <span className="ml-auto text-xs text-gray-400">已滿</span>
                              )}
                            </div>

                            <div className="flex flex-wrap gap-1.5 mt-2">
                              {students.length === 0 ? (
                                <span className={`text-xs ${isEmpty ? 'text-red-500' : 'text-gray-400'}`}>暫無學員</span>
                              ) : (
                                students.map(reg => (
                                  <span
                                    key={reg._id}
                                    className="text-xs px-2 py-0.5 rounded-full bg-gray-100 text-gray-700"
                                  >
                                    {reg.user?.name || '未知用戶'}
                                    {reg.participantCount > 1 ? ` ×${reg.participantCount}` : ''}
                                  </span>
                                ))
                              )}
                            </div>

                            {isAssigning && (
                              <div className="mt-3 border-t border-gray-200 pt-3 space-y-3">
                                <UserAutocomplete
                                  value={sessionAssignUser ? sessionAssignUser._id : ''}
                                  onChange={(user: AutocompleteUser | null) => setSessionAssignUser(user)}
                                  placeholder="輸入姓名或電郵搜尋學員"
                                />
                                <div className="flex flex-wrap items-center justify-between gap-3">
                                  <label className="flex items-center gap-2 text-sm text-gray-600">
                                    <input
                                      type="checkbox"
                                      checked={sessionAssignDeduct}
                                      onChange={(e) => setSessionAssignDeduct(e.target.checked)}
                                      className="rounded border-gray-300 text-primary-600 focus:ring-primary-500"
                                    />
                                    <span>
                                      扣除用戶積分
                                      {participantUnitPrice != null && ` · ${participantUnitPrice} 積分／人`}
                                    </span>
                                  </label>
                                  <div className="flex gap-2">
                                    <button
                                      type="button"
                                      onClick={closeSessionAssign}
                                      className="px-3 py-1.5 text-sm rounded-lg border border-gray-300 text-gray-600 hover:bg-gray-50"
                                    >
                                      取消
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => handleAssignToSession(session._id)}
                                      disabled={!sessionAssignUser || sessionAssigning}
                                      className={`px-3 py-1.5 text-sm rounded-lg font-medium ${
                                        !sessionAssignUser || sessionAssigning
                                          ? 'bg-gray-200 text-gray-500 cursor-not-allowed'
                                          : 'bg-primary-600 text-white hover:bg-primary-700'
                                      }`}
                                    >
                                      {sessionAssigning ? '加入中...' : '加入呢堂'}
                                    </button>
                                  </div>
                                </div>
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              <div className="bg-gray-50 border border-gray-200 rounded-lg p-4 mb-6">
                <h4 className="text-sm font-semibold text-gray-700 mb-3">
                  {isMultiSessionParticipants ? '新增參加者（一次揀多堂）' : '新增參加者'}
                </h4>
                <div className="space-y-4">
                  <UserAutocomplete
                    value={selectedUserForAdd ? selectedUserForAdd._id : ''}
                    onChange={handleSelectUserForAdd}
                    placeholder="輸入姓名或電郵搜尋用戶"
                  />
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-sm text-gray-600 mb-1">參加人數</label>
                      {existingRegForAdd && isMultiSessionParticipants && (
                        <p className="text-xs text-amber-600 mb-1">
                          此學員已報名（{existingRegForAdd.participantCount} 人），新選課堂會加入原報名並沿用原人數
                        </p>
                      )}
                      <input
                        type="number"
                        min={1}
                        max={10}
                        disabled={Boolean(existingRegForAdd && isMultiSessionParticipants)}
                        value={addParticipantForm.participantCount === '' ? '' : addParticipantForm.participantCount}
                        onChange={(e) => {
                          const rawValue = e.target.value;
                          if (rawValue === '') {
                            setAddParticipantForm(prev => ({
                              ...prev,
                              participantCount: ''
                            }));
                            return;
                          }

                          const numericValue = Number(rawValue);
                          if (Number.isNaN(numericValue)) {
                            return;
                          }

                          const safeValue = Math.max(1, Math.min(10, numericValue));
                          setAddParticipantForm(prev => ({
                            ...prev,
                            participantCount: safeValue
                          }));
                        }}
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-primary-500"
                      />
                    </div>
                    <div>
                      <label className="block text-sm text-gray-600 mb-1">聯絡電郵</label>
                      <input
                        type="email"
                        value={addParticipantForm.contactEmail}
                        onChange={(e) => setAddParticipantForm(prev => ({
                          ...prev,
                          contactEmail: e.target.value
                        }))}
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-primary-500"
                      />
                    </div>
                    <div>
                      <label className="block text-sm text-gray-600 mb-1">聯絡電話</label>
                      <input
                        type="text"
                        value={addParticipantForm.contactPhone}
                        onChange={(e) => setAddParticipantForm(prev => ({
                          ...prev,
                          contactPhone: e.target.value
                        }))}
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-primary-500"
                      />
                    </div>
                    <div>
                      <label className="block text-sm text-gray-600 mb-1">備註</label>
                      <input
                        type="text"
                        value={addParticipantForm.notes}
                        onChange={(e) => setAddParticipantForm(prev => ({
                          ...prev,
                          notes: e.target.value
                        }))}
                        placeholder="可選"
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-primary-500"
                      />
                    </div>
                  </div>
                  {isMultiSessionParticipants && (
                    <div>
                      <label className="block text-sm text-gray-600 mb-2">選擇課堂（可多選）</label>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                        {participantSessions.map(session => {
                          const alreadyBooked = bookedSessionIdsForAdd.has(session._id);
                          const remaining = session.maxParticipants - session.currentParticipants;
                          const isCancelled = session.status === 'cancelled';
                          const isFull = addEffectiveCount > remaining;
                          const disabled = alreadyBooked || isCancelled || isFull;
                          const checked = alreadyBooked || addParticipantForm.selectedSessionIds.includes(session._id);
                          return (
                            <label
                              key={session._id}
                              className={`flex items-start gap-2 rounded-lg border px-3 py-2 text-sm ${
                                disabled
                                  ? 'border-gray-200 bg-gray-100 text-gray-400 cursor-not-allowed'
                                  : checked
                                    ? 'border-primary-400 bg-primary-50 text-gray-800 cursor-pointer'
                                    : 'border-gray-200 bg-white text-gray-700 cursor-pointer hover:border-primary-300'
                              }`}
                            >
                              <input
                                type="checkbox"
                                className="mt-0.5 rounded border-gray-300 text-primary-600 focus:ring-primary-500"
                                checked={checked}
                                disabled={disabled}
                                onChange={() => toggleAddSession(session._id)}
                              />
                              <span className="flex-1">
                                <span className="block font-medium">
                                  {formatSessionRange(session.startAt, session.endAt)}
                                </span>
                                <span className="block text-xs">
                                  {session.currentParticipants}/{session.maxParticipants} 人 · {SESSION_STATUS_LABEL[session.status]}
                                  {alreadyBooked ? ' · 已報' : isCancelled ? '' : isFull ? ' · 名額不足' : ''}
                                </span>
                              </span>
                            </label>
                          );
                        })}
                      </div>
                    </div>
                  )}
                  <div className="flex items-center justify-between">
                    <label className="flex items-center space-x-2 text-sm text-gray-600">
                      <input
                        type="checkbox"
                        checked={addParticipantForm.deductPoints}
                        onChange={(e) => setAddParticipantForm(prev => ({
                          ...prev,
                          deductPoints: e.target.checked
                        }))}
                        className="rounded border-gray-300 text-primary-600 focus:ring-primary-500"
                      />
                      <span>
                        扣除用戶積分（若勾選，將立即扣除）
                        {isMultiSessionParticipants && addParticipantForm.selectedSessionIds.length > 0 && (
                          <span className="ml-1 text-gray-500">
                            · {addParticipantForm.selectedSessionIds.length} 堂 × {addEffectiveCount} 人 ＝ {addSessionCost} 積分
                          </span>
                        )}
                      </span>
                    </label>
                    <button
                      onClick={handleAddParticipant}
                      disabled={
                        addingParticipant ||
                        !selectedUserForAdd ||
                        addParticipantForm.participantCount === '' ||
                        Number(addParticipantForm.participantCount || 0) < 1 ||
                        (isMultiSessionParticipants && addParticipantForm.selectedSessionIds.length === 0)
                      }
                      className={`px-4 py-2 rounded-lg text-sm font-medium ${
                        addingParticipant ||
                        !selectedUserForAdd ||
                        addParticipantForm.participantCount === '' ||
                        Number(addParticipantForm.participantCount || 0) < 1 ||
                        (isMultiSessionParticipants && addParticipantForm.selectedSessionIds.length === 0)
                          ? 'bg-gray-200 text-gray-500 cursor-not-allowed'
                          : 'bg-primary-600 text-white hover:bg-primary-700'
                      }`}
                    >
                      {addingParticipant ? '新增中...' : '新增參加者'}
                    </button>
                  </div>
                </div>
              </div>

              <div>
                <div className="flex flex-col md:flex-row md:items-center md:justify-between mb-3 gap-3">
                  <h4 className="text-sm font-semibold text-gray-700">已報名名單</h4>
                  <button
                    onClick={handleSendBatchReminder}
                    disabled={
                      sendingBatchReminders ||
                      participantsLoading ||
                      participants.length === 0
                    }
                    className={`inline-flex items-center justify-center px-4 py-2 text-sm rounded-lg border ${
                      sendingBatchReminders || participantsLoading || participants.length === 0
                        ? 'border-gray-200 text-gray-400 cursor-not-allowed'
                        : 'border-primary-300 text-primary-600 hover:bg-primary-50'
                    }`}
                  >
                    {sendingBatchReminders ? '發送中...' : '批量發送通知電郵'}
                  </button>
                </div>
                {participantsLoading ? (
                  <div className="py-10 text-center text-gray-500">載入中...</div>
                ) : participants.length === 0 ? (
                  <div className="py-10 text-center text-gray-500">暫無參加者</div>
                ) : (
                  <div className="space-y-3">
                    {participants.map(reg => (
                      <div
                        key={reg._id}
                        className="border border-gray-200 rounded-lg p-4 flex flex-col md:flex-row md:items-center md:justify-between"
                      >
                        <div className="space-y-1">
                          <div className="flex items-center space-x-2">
                            <span className="text-sm font-semibold text-gray-900">
                              {reg.user ? `${reg.user.name} (${reg.user.email})` : '未知用戶'}
                            </span>
                            <span className={`text-xs px-2 py-0.5 rounded-full ${
                              reg.status === 'registered'
                                ? 'bg-green-100 text-green-700'
                                : reg.status === 'cancelled'
                                  ? 'bg-red-100 text-red-700'
                                  : 'bg-gray-100 text-gray-600'
                            }`}>
                              {reg.status === 'registered' ? '已報名' : reg.status === 'cancelled' ? '已取消' : '已完成'}
                            </span>
                            <span className={`text-xs px-2 py-0.5 rounded-full ${
                              reg.paymentStatus === 'paid'
                                ? 'bg-blue-100 text-blue-700'
                                : reg.paymentStatus === 'refunded'
                                  ? 'bg-purple-100 text-purple-700'
                                  : 'bg-yellow-100 text-yellow-700'
                            }`}>
                              {reg.paymentStatus === 'paid' ? '已扣積分' : reg.paymentStatus === 'refunded' ? '已退款' : '未扣積分'}
                            </span>
                          </div>
                          <p className="text-sm text-gray-600">
                            人數 {reg.participantCount} 人 · 總費用 {reg.totalCost} 積分
                          </p>
                          {isMultiSessionParticipants && (reg.selectedSessionIds || []).length > 0 && (
                            <div className="flex flex-wrap gap-1.5">
                              {participantSessions
                                .filter(session => (reg.selectedSessionIds || []).includes(session._id))
                                .map(session => {
                                  const charge = (reg.sessionCharges || []).find(c => c.sessionId === session._id);
                                  const cancelled = session.status === 'cancelled';
                                  const unpaid =
                                    (participantUnitPrice ?? 0) > 0 && charge && !charge.refunded && charge.amount === 0;
                                  return (
                                    <span
                                      key={session._id}
                                      className={`text-xs px-2 py-0.5 rounded border ${
                                        cancelled
                                          ? 'border-gray-200 text-gray-400 line-through'
                                          : 'border-primary-200 bg-primary-50 text-primary-700'
                                      }`}
                                    >
                                      {formatSessionRange(session.startAt, session.endAt)}
                                      {unpaid && !cancelled ? '（未扣積分）' : ''}
                                      {charge?.refunded ? '（已退款）' : ''}
                                    </span>
                                  );
                                })}
                            </div>
                          )}
                          <p className="text-xs text-gray-500">
                            聯絡：{reg.contactInfo?.email} / {reg.contactInfo?.phone}
                          </p>
                          <p className="text-xs text-gray-400">
                            報名於 {formatDate(reg.createdAt)}
                            {reg.notes && ` · 備註：${reg.notes}`}
                            {reg.status === 'cancelled' && reg.cancellationReason && ` · 原因：${reg.cancellationReason}`}
                          </p>
                        </div>
                        {reg.status === 'registered' && (
                          <div className="mt-4 md:mt-0 flex flex-col md:flex-row md:items-center md:space-x-3 space-y-2 md:space-y-0">
                            <button
                              onClick={() => handleSendReminder(reg._id)}
                              disabled={sendingReminderId === reg._id}
                              className={`px-4 py-2 text-sm rounded-lg border ${
                                sendingReminderId === reg._id
                                  ? 'border-gray-200 text-gray-400 cursor-not-allowed'
                                  : 'border-primary-300 text-primary-600 hover:bg-primary-50'
                              }`}
                            >
                              {sendingReminderId === reg._id ? '發送中...' : '發送通知電郵'}
                            </button>
                            <button
                              onClick={() => handleRemoveParticipant(reg._id)}
                              disabled={removingParticipantId === reg._id}
                              className={`px-4 py-2 text-sm rounded-lg border ${
                                removingParticipantId === reg._id
                                  ? 'border-gray-200 text-gray-400'
                                  : 'border-red-300 text-red-600 hover:bg-red-50'
                              }`}
                            >
                              {removingParticipantId === reg._id ? '處理中...' : '移除'}
                            </button>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Create/Edit Modal */}
      {(showCreateModal || showEditModal) && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-xl shadow-xl max-w-2xl w-full mx-4 max-h-[90vh] overflow-y-auto">
            <div className="p-6">
              <div className="flex items-center justify-between mb-6">
                <h3 className="text-lg font-semibold text-gray-900">
                  {selectedActivity ? '編輯活動' : '創建新活動'}
                </h3>
                <button
                  onClick={() => {
                    setShowCreateModal(false);
                    setShowEditModal(false);
                    setSelectedActivity(null);
                  }}
                  className="text-gray-400 hover:text-gray-600"
                >
                  <XMarkIcon className="h-6 w-6" />
                </button>
              </div>

              <form onSubmit={handleSubmit} className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    活動標題 <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    value={formData.title}
                    onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-primary-500"
                    placeholder="請輸入活動標題"
                    required
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    分類 <span className="text-red-500">*</span>
                  </label>
                  <select
                    value={formData.category}
                    onChange={(e) =>
                      setFormData({
                        ...formData,
                        category: e.target.value as '' | 'regular' | 'trial',
                      })
                    }
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-primary-500"
                    required
                  >
                    <option value="">請選擇分類</option>
                    <option value="regular">恆常班</option>
                    <option value="trial">體驗班</option>
                  </select>
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    課程類型 <span className="text-red-500">*</span>
                  </label>
                  <select
                    value={formData.courseMode}
                    onChange={(e) =>
                      setFormData({
                        ...formData,
                        courseMode: e.target.value as 'single' | 'multi_session',
                      })
                    }
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-primary-500"
                    disabled={Boolean(selectedActivity)}
                  >
                    <option value="single">單次活動（舊有）</option>
                    <option value="multi_session">多分堂課程（新：任選堂數計價）</option>
                  </select>
                  {selectedActivity && (
                    <p className="mt-1 text-xs text-gray-500">已建立活動唔可以改課程類型，以免影響舊報名。</p>
                  )}
                </div>

                <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      活動地點 <span className="text-red-500">*</span>
                    </label>
                    <select
                      value={locationOption}
                      onChange={(e) => {
                        const v = e.target.value;
                        setLocationOption(v);
                        if (v === customLocationOption) {
                          setFormData((prev) => ({
                            ...prev,
                            storeId: '',
                            venueHoldMode: 'full_venue',
                            venueHoldCourtId: '',
                            venueHoldCourtIds: [],
                            location: '',
                          }));
                        } else {
                          const store = stores.find((s) => s._id === v);
                          setFormData((prev) => ({
                            ...prev,
                            storeId: v,
                            location: store?.address || '',
                            venueHoldMode: 'full_venue',
                            venueHoldCourtId: '',
                            venueHoldCourtIds: [],
                          }));
                          setCustomLocation('');
                        }
                      }}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-primary-500"
                      required
                    >
                      {locationStores.length === 0 && (
                        <option value="">請先於店鋪管理新增地址</option>
                      )}
                      {locationStores.map((s) => (
                        <option key={s._id} value={s._id}>
                          {s.name} — {s.address}
                          {s.isActive === false ? '（已停用）' : ''}
                        </option>
                      ))}
                      <option value={customLocationOption}>自訂地點</option>
                    </select>
                    {locationOption === customLocationOption && (
                      <>
                        <input
                          type="text"
                          value={customLocation}
                          onChange={(e) => setCustomLocation(e.target.value)}
                          className="mt-2 w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-primary-500"
                          placeholder="請輸入自訂活動地點"
                          required
                        />
                        <div className="mt-2">
                          <label className="block text-sm font-medium text-gray-700 mb-2">
                            所屬店鋪（可選）
                          </label>
                          <select
                            value={formData.storeId}
                            onChange={(e) =>
                              setFormData({ ...formData, storeId: e.target.value })
                            }
                            className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-primary-500"
                          >
                            <option value="">其他 / 無店鋪</option>
                            {stores
                              .filter((s) => s.isActive !== false)
                              .map((s) => (
                                <option key={s._id} value={s._id}>
                                  {s.name}
                                </option>
                              ))}
                          </select>
                          <p className="mt-1 text-xs text-gray-500">
                            自訂地點不會檢查場地時段衝突；可選店鋪僅用於活動中心分組。
                          </p>
                        </div>
                      </>
                    )}
                    {isStoreLocationSelected && formData.courseMode === 'multi_session' && (
                      <p className="mt-2 text-xs text-gray-500">
                        多分堂課程唔會預留場地／檢查時段衝突，只作活動地點顯示。
                      </p>
                    )}
                    {isStoreLocationSelected && formData.courseMode === 'single' && (
                      <div className="mt-3 space-y-2 rounded-lg border border-amber-100 bg-amber-50/80 p-3">
                        <label className="block text-sm font-medium text-gray-800">
                          場地佔用方式 <span className="text-red-500">*</span>
                        </label>
                        <select
                          value={formData.venueHoldMode}
                          onChange={(e) => {
                            const mode = e.target.value === 'single_court' ? 'single_court' : 'full_venue';
                            setFormData((prev) => ({
                              ...prev,
                              venueHoldMode: mode,
                              venueHoldCourtId: mode === 'full_venue' ? '' : prev.venueHoldCourtId,
                              venueHoldCourtIds: mode === 'full_venue' ? [] : prev.venueHoldCourtIds
                            }));
                          }}
                          className="w-full px-3 py-2 border border-gray-300 rounded-lg bg-white focus:ring-2 focus:ring-primary-500 focus:border-primary-500"
                        >
                          <option value="full_venue">包場（該店全部場地）</option>
                          <option value="single_court">選定場地（可多選）</option>
                        </select>
                        {formData.venueHoldMode === 'single_court' && (
                          <div className="space-y-2">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <p className="text-xs font-medium text-gray-700">
                                選擇場地 <span className="text-red-500">*</span>
                                <span className="ml-2 font-normal text-gray-500">
                                  已選 {formData.venueHoldCourtIds.length}／
                                  {courtsForSelectedStore.length} 個場
                                </span>
                              </p>
                              {courtsForSelectedStore.length > 0 && (
                                <label className="inline-flex items-center gap-2 text-xs text-gray-700 cursor-pointer select-none">
                                  <input
                                    type="checkbox"
                                    checked={
                                      courtsForSelectedStore.length > 0 &&
                                      courtsForSelectedStore.every((c) =>
                                        formData.venueHoldCourtIds.includes(c._id)
                                      )
                                    }
                                    onChange={(e) => {
                                      const nextIds = e.target.checked
                                        ? courtsForSelectedStore.map((c) => c._id)
                                        : [];
                                      setFormData((prev) => ({
                                        ...prev,
                                        venueHoldCourtIds: nextIds,
                                        venueHoldCourtId: nextIds[0] || ''
                                      }));
                                    }}
                                    className="h-4 w-4 rounded border-gray-300 text-amber-600 focus:ring-amber-500"
                                  />
                                  全選
                                </label>
                              )}
                            </div>
                            {courtsForSelectedStore.length === 0 ? (
                              <p className="text-xs text-red-600">
                                此店鋪目前沒有可用場地，請先在「場地管理」建立／啟用場地。
                              </p>
                            ) : (
                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                {courtsForSelectedStore.map((court) => {
                                  const checked = formData.venueHoldCourtIds.includes(court._id);
                                  return (
                                    <label
                                      key={court._id}
                                      className={`flex items-center gap-2 rounded-md border px-3 py-2 text-sm cursor-pointer ${
                                        checked
                                          ? 'border-amber-400 bg-white text-gray-900'
                                          : 'border-amber-100 bg-white/50 text-gray-600'
                                      }`}
                                    >
                                      <input
                                        type="checkbox"
                                        checked={checked}
                                        onChange={() => {
                                          setFormData((prev) => {
                                            const nextIds = checked
                                              ? prev.venueHoldCourtIds.filter((id) => id !== court._id)
                                              : [...prev.venueHoldCourtIds, court._id];
                                            return {
                                              ...prev,
                                              venueHoldCourtIds: nextIds,
                                              venueHoldCourtId: nextIds[0] || ''
                                            };
                                          });
                                        }}
                                        className="h-4 w-4 rounded border-gray-300 text-amber-600 focus:ring-amber-500"
                                      />
                                      <span>{court.name}</span>
                                    </label>
                                  );
                                })}
                              </div>
                            )}
                            {formData.venueHoldCourtIds.length === 0 &&
                              courtsForSelectedStore.length > 0 && (
                                <p className="text-xs text-red-600">請至少勾選一個場地</p>
                              )}
                          </div>
                        )}
                        <p className="text-xs text-amber-800">
                          僅用於檢查該時段有冇人預約；唔會喺日曆自動 hold 場。
                        </p>
                      </div>
                    )}
                  </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    活動描述 <span className="text-red-500">*</span>
                  </label>
                  <textarea
                    value={formData.description}
                    onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                    rows={3}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-primary-500"
                    placeholder="請輸入活動描述"
                    required
                  />
                </div>

                {/* 人數限制和費用 */}
                {formData.courseMode === 'single' ? (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-2">
                        人數限制 <span className="text-red-500">*</span>
                      </label>
                      <input
                        type="number"
                        value={formData.maxParticipants}
                        onChange={(e) => setFormData({ ...formData, maxParticipants: parseInt(e.target.value) })}
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-primary-500"
                        min="1"
                        max="100"
                        required
                      />
                    </div>

                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-2">
                        費用 (積分) <span className="text-red-500">*</span>
                      </label>
                      <input
                        type="number"
                        value={formData.price}
                        onChange={(e) => setFormData({ ...formData, price: parseInt(e.target.value) })}
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-primary-500"
                        min="0"
                        required
                      />
                    </div>
                  </div>
                ) : (
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      每堂費用 (積分) <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="number"
                      value={formData.pricePerSession}
                      onChange={(e) =>
                        setFormData({
                          ...formData,
                          pricePerSession: parseInt(e.target.value, 10) || 0,
                        })
                      }
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-primary-500"
                      min="0"
                      required
                    />
                    <p className="mt-1 text-xs text-gray-500">
                      客人實付＝每堂費用 × 所選堂數 × 人數
                    </p>
                  </div>
                )}

                {/* 時間設置 */}
                <div className="space-y-4">
                  <div className="w-full min-w-0">
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      報名截止時間 <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="datetime-local"
                      value={formData.registrationDeadline}
                      onChange={(e) => setFormData({ ...formData, registrationDeadline: e.target.value })}
                      className="w-full max-w-full min-w-0 px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-primary-500"
                      required
                    />
                  </div>

                  {formData.courseMode === 'single' ? (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <p className="text-xs text-gray-500 md:col-span-2 -mt-1 mb-0">
                        活動開始與結束時間僅限整點（分鐘為 :00），與場地預約時段一致。
                      </p>
                      <div className="min-w-0">
                        <label className="block text-sm font-medium text-gray-700 mb-2">
                          活動開始時間 <span className="text-red-500">*</span>
                        </label>
                        <input
                          type="datetime-local"
                          step={3600}
                          value={formData.startDate}
                          onChange={(e) =>
                            setFormData({
                              ...formData,
                              startDate: snapDateTimeLocalToHour(e.target.value)
                            })
                          }
                          className="w-full max-w-full min-w-0 px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-primary-500"
                          required
                        />
                      </div>

                      <div className="min-w-0">
                        <label className="block text-sm font-medium text-gray-700 mb-2">
                          活動結束時間 <span className="text-red-500">*</span>
                        </label>
                        <input
                          type="datetime-local"
                          step={3600}
                          value={formData.endDate}
                          onChange={(e) =>
                            setFormData({
                              ...formData,
                              endDate: snapDateTimeLocalToHour(e.target.value)
                            })
                          }
                          className="w-full max-w-full min-w-0 px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-primary-500"
                          required
                        />
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-3 rounded-xl border border-violet-100 bg-violet-50/40 p-3">
                      <div className="flex items-center justify-between gap-2">
                        <div>
                          <p className="text-sm font-medium text-gray-900">課堂時段（至少 2 堂）</p>
                          <p className="text-xs text-gray-500">客人可任選；成團人數達標會 WhatsApp 通知。</p>
                        </div>
                        <button
                          type="button"
                          className="text-xs font-medium text-violet-700 hover:underline"
                          onClick={() =>
                            setFormData({
                              ...formData,
                              sessionDrafts: [
                                ...formData.sessionDrafts,
                                {
                                  startAt: '',
                                  endAt: '',
                                  maxParticipants: 10,
                                  minToConfirm: 4,
                                },
                              ],
                            })
                          }
                        >
                          ＋加一堂
                        </button>
                      </div>
                      {formData.sessionDrafts.map((draft, index) => (
                        <div
                          key={index}
                          className="rounded-lg border border-white bg-white p-3 space-y-2 shadow-sm"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-sm font-semibold text-gray-800">
                              第 {index + 1} 堂
                              {draft.status === 'cancelled' && (
                                <span className="ml-2 text-xs font-normal text-red-600">已取消</span>
                              )}
                              {draft.status === 'confirmed' && (
                                <span className="ml-2 text-xs font-normal text-emerald-600">已成團</span>
                              )}
                            </span>
                            <div className="flex items-center gap-2">
                              {selectedActivity &&
                                draft._id &&
                                draft.status !== 'cancelled' && (
                                  <button
                                    type="button"
                                    className="text-xs text-amber-700 hover:underline"
                                    onClick={async () => {
                                      const reason = window.prompt(
                                        '取消此堂原因（會 WhatsApp 通知並退該堂積分）：',
                                        '管理員取消課堂'
                                      );
                                      if (reason === null) return;
                                      try {
                                        const res = await fetch(
                                          `${apiBaseUrl}/activities/${selectedActivity._id}/sessions/${draft._id}/cancel`,
                                          {
                                            method: 'POST',
                                            headers: {
                                              'Content-Type': 'application/json',
                                              Authorization: `Bearer ${localStorage.getItem('token')}`,
                                            },
                                            body: JSON.stringify({ reason }),
                                          }
                                        );
                                        const data = await res.json();
                                        if (!res.ok) {
                                          throw new Error(data.message || '取消失敗');
                                        }
                                        alert(data.message || '已取消課堂');
                                        const next = [...formData.sessionDrafts];
                                        next[index] = { ...next[index], status: 'cancelled' };
                                        setFormData({ ...formData, sessionDrafts: next });
                                        fetchActivities();
                                      } catch (err: any) {
                                        alert(err.message || '取消課堂失敗');
                                      }
                                    }}
                                  >
                                    取消此堂
                                  </button>
                                )}
                              {!draft._id && formData.sessionDrafts.length > 2 && (
                                <button
                                  type="button"
                                  className="text-xs text-red-600 hover:underline"
                                  onClick={() =>
                                    setFormData({
                                      ...formData,
                                      sessionDrafts: formData.sessionDrafts.filter((_, i) => i !== index),
                                    })
                                  }
                                >
                                  移除
                                </button>
                              )}
                            </div>
                          </div>
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                            <input
                              type="datetime-local"
                              step={3600}
                              value={draft.startAt}
                              disabled={draft.status === 'cancelled'}
                              onChange={(e) => {
                                const next = [...formData.sessionDrafts];
                                next[index] = {
                                  ...next[index],
                                  startAt: snapDateTimeLocalToHour(e.target.value),
                                };
                                setFormData({ ...formData, sessionDrafts: next });
                              }}
                              className="w-full px-2 py-1.5 border border-gray-300 rounded-lg text-sm disabled:bg-gray-100"
                              required={draft.status !== 'cancelled'}
                            />
                            <input
                              type="datetime-local"
                              step={3600}
                              value={draft.endAt}
                              disabled={draft.status === 'cancelled'}
                              onChange={(e) => {
                                const next = [...formData.sessionDrafts];
                                next[index] = {
                                  ...next[index],
                                  endAt: snapDateTimeLocalToHour(e.target.value),
                                };
                                setFormData({ ...formData, sessionDrafts: next });
                              }}
                              className="w-full px-2 py-1.5 border border-gray-300 rounded-lg text-sm disabled:bg-gray-100"
                              required={draft.status !== 'cancelled'}
                            />
                          </div>
                          <div className="grid grid-cols-2 gap-2">
                            <label className="text-xs text-gray-600">
                              名額
                              <input
                                type="number"
                                min={1}
                                max={100}
                                value={draft.maxParticipants}
                                disabled={draft.status === 'cancelled'}
                                onChange={(e) => {
                                  const next = [...formData.sessionDrafts];
                                  next[index] = {
                                    ...next[index],
                                    maxParticipants: parseInt(e.target.value, 10) || 1,
                                  };
                                  setFormData({ ...formData, sessionDrafts: next });
                                }}
                                className="mt-1 w-full px-2 py-1.5 border border-gray-300 rounded-lg text-sm disabled:bg-gray-100"
                              />
                            </label>
                            <label className="text-xs text-gray-600">
                              成團人數
                              <input
                                type="number"
                                min={1}
                                max={100}
                                value={draft.minToConfirm}
                                disabled={draft.status === 'cancelled'}
                                onChange={(e) => {
                                  const next = [...formData.sessionDrafts];
                                  next[index] = {
                                    ...next[index],
                                    minToConfirm: parseInt(e.target.value, 10) || 1,
                                  };
                                  setFormData({ ...formData, sessionDrafts: next });
                                }}
                                className="mt-1 w-full px-2 py-1.5 border border-gray-300 rounded-lg text-sm disabled:bg-gray-100"
                              />
                            </label>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* 活動要求 */}
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    活動要求
                  </label>
                  <textarea
                    value={formData.requirements}
                    onChange={(e) => setFormData({ ...formData, requirements: e.target.value })}
                    rows={2}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-primary-500"
                    placeholder="請輸入活動要求（可選）"
                  />
                </div>

                {/* 教練選擇 */}
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    <div className="flex items-center space-x-2">
                      <AcademicCapIcon className="w-4 h-4" />
                      <span>負責教練</span>
                    </div>
                  </label>
                  <div className="space-y-2">
                    {formData.coaches.map((coach, index) => (
                      <div key={index} className="flex items-center space-x-2">
                        <div className="flex-1 bg-gray-50 px-3 py-2 rounded-md">
                          <span className="text-sm font-medium">{coach.name}</span>
                          <span className="text-sm text-gray-500 ml-2">({coach.email})</span>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            const newCoaches = formData.coaches.filter((_, i) => i !== index);
                            setFormData({ ...formData, coaches: newCoaches });
                          }}
                          className="text-red-500 hover:text-red-700 p-1"
                        >
                          <XMarkIcon className="w-4 h-4" />
                        </button>
                      </div>
                    ))}
                    <CoachAutocomplete
                      value=""
                      onChange={(coach) => {
                        if (coach && !formData.coaches.find(c => c._id === coach._id)) {
                          setFormData({ ...formData, coaches: [...formData.coaches, coach] });
                        }
                      }}
                      placeholder="搜索並添加教練（可選）"
                      className="w-full"
                    />
                  </div>
                  <p className="text-xs text-gray-500 mt-1">
                    選擇負責此活動的教練（選填；教練課堂請改用「教練管理」派課）
                  </p>
                </div>

                {/* 活動海報 */}
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    活動海報
                  </label>
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/jpg"
                    onChange={handleFileSelect}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-primary-500"
                  />
                  <p className="text-xs text-gray-500 mt-1">
                    支持 PNG、JPG、JPEG 格式，文件大小不超過 5MB
                  </p>
                  
                  {/* 圖片預覽 */}
                  {imagePreview && (
                    <div className="mt-3">
                      <p className="text-sm text-gray-700 mb-2">預覽：</p>
                      <div className="relative w-full h-48 bg-gray-100 rounded-lg overflow-hidden">
                        <img
                          src={imagePreview}
                          alt="活動海報預覽"
                          className="w-full h-full object-cover"
                        />
                      </div>
                    </div>
                  )}
                </div>

                <div className="flex justify-end space-x-3 pt-4">
                  <button
                    type="button"
                    onClick={() => {
                      setShowCreateModal(false);
                      setShowEditModal(false);
                      setSelectedActivity(null);
                    }}
                    className="px-4 py-2 text-gray-600 border border-gray-300 rounded-lg hover:bg-gray-50"
                  >
                    取消
                  </button>
                  <button
                    type="submit"
                    className="px-4 py-2 bg-primary-600 text-white rounded-lg hover:bg-primary-700"
                  >
                    {selectedActivity ? '更新活動' : '創建活動'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}

      {pinModalActivity && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-lg shadow-xl max-w-md w-full p-6">
            <div className="flex justify-between items-start mb-4">
              <div>
                <h3 className="text-lg font-bold text-gray-900">置頂設定</h3>
                <p className="text-sm text-gray-500 mt-1">{pinModalActivity.title}</p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setPinModalActivity(null);
                  setPinUntilValue('');
                }}
                className="text-gray-400 hover:text-gray-600"
              >
                <XMarkIcon className="h-6 w-6" />
              </button>
            </div>

            <p className="text-xs text-gray-600 bg-amber-50 border border-amber-100 rounded-md px-3 py-2 mb-4">
              置頂活動會顯示在活動中心「現在活動」列表最前；多個置頂時，開始日期愈接近今天愈前。
            </p>

            <label className="block text-sm font-medium text-gray-700 mb-1">
              置頂至（選填）
            </label>
            <input
              type="datetime-local"
              value={pinUntilValue}
              onChange={(e) => setPinUntilValue(e.target.value)}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg mb-4"
            />
            <p className="text-xs text-gray-500 mb-4">留空 = 長期置頂，直至按「取消置頂」</p>

            <div className="flex flex-wrap gap-2 justify-end">
              {pinModalActivity.isEffectivelyPinned && (
                <button
                  type="button"
                  disabled={pinSaving}
                  onClick={() => submitPin(false)}
                  className="px-4 py-2 border border-gray-300 rounded-lg text-gray-700 hover:bg-gray-50 disabled:opacity-50"
                >
                  取消置頂
                </button>
              )}
              <button
                type="button"
                disabled={pinSaving}
                onClick={() => submitPin(true)}
                className="px-4 py-2 bg-amber-500 text-white rounded-lg hover:bg-amber-600 disabled:opacity-50"
              >
                {pinSaving ? '儲存中…' : pinModalActivity.isEffectivelyPinned ? '更新置頂' : '確認置頂'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default ActivityManagement;
