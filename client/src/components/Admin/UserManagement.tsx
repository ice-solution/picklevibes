import { membershipLevelLabelZh } from '../../utils/memberBenefits';
import { getRoles, hasRole, ROLE_LABEL_ZH, type AppRole } from '../../utils/userRoles';
import React, { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { 
  UsersIcon, 
  PencilIcon, 
  TrashIcon,
  ShieldCheckIcon,
  StarIcon,
  XMarkIcon,
  CheckIcon,
  CurrencyDollarIcon,
  PlusIcon,
  MinusIcon,
  ClockIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  MagnifyingGlassIcon,
  UserCircleIcon,
  ArrowDownTrayIcon,
  TicketIcon,
} from '@heroicons/react/24/outline';
import axios from 'axios';
import { downloadRechargeInvoicePdf } from '../../utils/downloadRechargeInvoice';
import AssignRedeemToUserModal from './AssignRedeemToUserModal';

interface User {
  _id: string;
  name: string;
  email: string;
  phone: string;
  role: 'user' | 'admin' | 'coach' | 'athlete' | 'staff';
  roles?: Array<'user' | 'admin' | 'coach' | 'athlete' | 'staff'>;
  membershipLevel: 'basic' | 'vip' | 'silver' | 'gold' | 'platinum';
  membershipExpiry?: string;
  roleExpiry?: string;
  isShareholder?: boolean;
  shareholderStores?: Array<{ _id: string; name: string; slug?: string }>;
  isActive: boolean;
  createdAt: string;
  lastLogin: string;
  balance: number;
  totalRecharged: number;
  totalSpent: number;
  recentTransactions?: Array<{
    type: 'recharge' | 'spend' | 'refund';
    amount: number;
    description: string;
    createdAt: string;
  }>;
}

interface UserStats {
  totalUsers: number;
  activeUsers: number;
  inactiveUsers: number;
  adminUsers: number;
  coachUsers: number;
  vipUsers: number;
  membershipStats: Array<{ _id: string; count: number }>;
  roleStats: Array<{ _id: string; count: number }>;
}

interface PaginationInfo {
  current: number;
  pages: number;
  total: number;
  limit: number;
}

interface StoreOption {
  _id: string;
  name: string;
  slug?: string;
}

interface CourtOption {
  _id: string;
  name: string;
  store?: string;
}

interface DeductibleBooking {
  _id: string;
  date: string;
  startTime: string;
  endTime: string;
  status: string;
  suggestedPoints: number;
  label: string;
  court?: { name?: string };
  store?: { name?: string };
}

const BALANCE_HISTORY_PAGE_SIZE = 20;

const UserManagement: React.FC = () => {
  const [users, setUsers] = useState<User[]>([]);
  const [stats, setStats] = useState<UserStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [selectedUser, setSelectedUser] = useState<User | null>(null);
  const [showEditModal, setShowEditModal] = useState(false);
  const [editingField, setEditingField] = useState<'role' | 'membership' | 'status' | null>(null);
  const [newValue, setNewValue] = useState('');
  const [showRechargeModal, setShowRechargeModal] = useState(false);
  const [showAssignRedeemModal, setShowAssignRedeemModal] = useState(false);
  const [rechargeKind, setRechargeKind] = useState<'gift' | 'paid'>('gift');
  const [rechargePaymentMethod, setRechargePaymentMethod] = useState<'cash' | 'bank_transfer'>('cash');
  const [rechargeAmount, setRechargeAmount] = useState('');
  const [rechargePoints, setRechargePoints] = useState('');
  const [rechargeReason, setRechargeReason] = useState('');
  const [rechargeStoreId, setRechargeStoreId] = useState('');
  const [rechargeCourtId, setRechargeCourtId] = useState('');
  const [showDeductModal, setShowDeductModal] = useState(false);
  const [deductPoints, setDeductPoints] = useState('');
  const [deductReason, setDeductReason] = useState('');
  const [deductBookingId, setDeductBookingId] = useState('');
  const [deductStoreId, setDeductStoreId] = useState('');
  const [deductCourtId, setDeductCourtId] = useState('');
  const [deductibleBookings, setDeductibleBookings] = useState<DeductibleBooking[]>([]);
  const [deductBookingsLoading, setDeductBookingsLoading] = useState(false);
  const [deductCourts, setDeductCourts] = useState<CourtOption[]>([]);
  const [stores, setStores] = useState<StoreOption[]>([]);
  const [rechargeCourts, setRechargeCourts] = useState<CourtOption[]>([]);
  const [showBalanceHistory, setShowBalanceHistory] = useState(false);
  const [balanceHistory, setBalanceHistory] = useState<any[]>([]);
  const [balanceHistoryLoading, setBalanceHistoryLoading] = useState(false);
  const [balanceHistoryPagination, setBalanceHistoryPagination] = useState<PaginationInfo | null>(null);
  const [balanceHistoryPage, setBalanceHistoryPage] = useState(1);
  const [showRechargeRecords, setShowRechargeRecords] = useState(false);
  const [rechargeRecords, setRechargeRecords] = useState<any[]>([]);
  const [downloadingInvoiceId, setDownloadingInvoiceId] = useState<string | null>(null);
  const [showStatusModal, setShowStatusModal] = useState(false);
  const [selectedRecharge, setSelectedRecharge] = useState<any>(null);
  const [newStatus, setNewStatus] = useState('');
  const [statusReason, setStatusReason] = useState('');
  const [showMembershipModal, setShowMembershipModal] = useState(false);
  const [selectedMembership, setSelectedMembership] = useState<'basic' | 'vip' | 'silver' | 'gold' | 'platinum'>('basic');
  const [athleteRoleDays, setAthleteRoleDays] = useState(30);
  const [editingRoles, setEditingRoles] = useState<AppRole[]>([]);
  const [vipDuration, setVipDuration] = useState(30); // VIP 期限（天數）
  const [showMonthlyPassModal, setShowMonthlyPassModal] = useState(false);
  const [monthlyPassEntitlements, setMonthlyPassEntitlements] = useState<
    Array<{
      _id?: string;
      planType: string;
      expiresAt: string;
      plan?: { name?: string };
    }>
  >([]);
  const [monthlyPassForm, setMonthlyPassForm] = useState({
    planType: 'reclub_unlimited' as 'reclub_unlimited' | 'off_peak',
    durationDays: 30,
    expiresAtYmd: '',
  });
  const [monthlyPassBusy, setMonthlyPassBusy] = useState(false);
  const [showProfileEditModal, setShowProfileEditModal] = useState(false);
  const [profileEditForm, setProfileEditForm] = useState({ name: '', phone: '' });
  
  // 創建用戶狀態
  const [showCreateUserModal, setShowCreateUserModal] = useState(false);
  const [newUser, setNewUser] = useState({
    name: '',
    email: '',
    password: '',
    phone: '',
    role: 'user' as 'user' | 'admin' | 'coach',
    membershipLevel: 'basic' as 'basic' | 'vip' | 'silver' | 'gold' | 'platinum' | 'silver' | 'gold' | 'platinum',
    vipDays: 30
  });
  const [sendWelcomeEmail, setSendWelcomeEmail] = useState(true);
  
  // 分頁狀態
  const [currentPage, setCurrentPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalUsers, setTotalUsers] = useState(0);
  const [pageSize, setPageSize] = useState(10);
  
  // 搜索狀態
  const [searchQuery, setSearchQuery] = useState('');
  const [searchType, setSearchType] = useState<'name' | 'email' | 'phone'>('name');
  const [debouncedSearchQuery, setDebouncedSearchQuery] = useState('');
  const [membershipLevelFilter, setMembershipLevelFilter] = useState<'' | 'basic' | 'vip' | 'silver' | 'gold' | 'platinum'>('');
  const [roleFilter, setRoleFilter] = useState<
    '' | 'user' | 'admin' | 'coach' | 'athlete' | 'shareholder'
  >('');

  // 防抖搜索查詢
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearchQuery(searchQuery);
    }, 500); // 500ms 延遲

    return () => clearTimeout(timer);
  }, [searchQuery]);

  useEffect(() => {
    axios.get('/stores/admin/all')
      .then((res) => setStores(res.data.stores || []))
      .catch(() => setStores([]));
  }, []);

  const fetchCourtsForStore = async (storeId: string) => {
    if (!storeId) {
      setRechargeCourts([]);
      setRechargeCourtId('');
      return;
    }
    try {
      const response = await axios.get(`/courts?all=true&store=${storeId}`);
      const courts = response.data.courts || response.data || [];
      setRechargeCourts(courts);
      setRechargeCourtId('');
    } catch {
      setRechargeCourts([]);
    }
  };

  const fetchDeductCourtsForStore = async (storeId: string) => {
    if (!storeId) {
      setDeductCourts([]);
      setDeductCourtId('');
      return;
    }
    try {
      const response = await axios.get(`/courts?all=true&store=${storeId}`);
      const courts = response.data.courts || response.data || [];
      setDeductCourts(courts);
      setDeductCourtId('');
    } catch {
      setDeductCourts([]);
    }
  };

  const fetchDeductibleBookings = async (userId: string) => {
    try {
      setDeductBookingsLoading(true);
      const response = await axios.get(`/users/${userId}/deductible-bookings`);
      setDeductibleBookings(response.data.bookings || []);
    } catch {
      setDeductibleBookings([]);
    } finally {
      setDeductBookingsLoading(false);
    }
  };

  useEffect(() => {
    fetchUsers();
    fetchStats();
  }, [currentPage, pageSize, debouncedSearchQuery, searchType, membershipLevelFilter, roleFilter]);

  const fetchUsers = async () => {
    try {
      setLoading(true);
      
      // 構建查詢參數
      const params = new URLSearchParams({
        page: currentPage.toString(),
        limit: pageSize.toString()
      });
      
      // 如果有搜索查詢，添加搜索參數
      if (debouncedSearchQuery.trim()) {
        params.append('search', debouncedSearchQuery.trim());
        params.append('searchType', searchType);
      }

      if (membershipLevelFilter) {
        params.append('membershipLevel', membershipLevelFilter);
      }

      if (roleFilter === 'shareholder') {
        params.append('shareholder', 'true');
      } else if (roleFilter) {
        params.append('role', roleFilter);
      }
      
      const response = await axios.get(`/users?${params.toString()}`);
      setUsers(response.data.users);
      setTotalPages(response.data.pagination.pages);
      setTotalUsers(response.data.pagination.total);
    } catch (error) {
      console.error('獲取用戶列表失敗:', error);
    } finally {
      setLoading(false);
    }
  };

  const fetchStats = async () => {
    try {
      const response = await axios.get('/users/stats');
      setStats(response.data);
    } catch (error) {
      console.error('獲取用戶統計失敗:', error);
    }
  };

  const handleEditUser = (user: User, field: 'role' | 'membership' | 'status') => {
    setSelectedUser(user);
    setEditingField(field);
    
    let value = '';
    if (field === 'role') {
      const roles = getRoles(user).filter((r) => r !== 'staff') as AppRole[];
      setEditingRoles(roles.length ? roles : ['user']);
      value = user.role;
      setAthleteRoleDays(30);
    } else if (field === 'membership') {
      value = user.membershipLevel;
    } else if (field === 'status') {
      value = user.isActive.toString();
    }
    
    setNewValue(value);
    setShowEditModal(true);
  };

  const toggleEditingRole = (role: AppRole) => {
    setEditingRoles((prev) => {
      if (role === 'admin') {
        return prev.includes('admin') ? ['user'] : ['admin'];
      }
      if (role === 'user') {
        return ['user'];
      }
      // coach / athlete：可並存；勾選時拿掉 user／admin
      const withoutBase = prev.filter((r) => r !== 'user' && r !== 'admin');
      if (withoutBase.includes(role)) {
        const next = withoutBase.filter((r) => r !== role);
        return next.length ? next : ['user'];
      }
      return [...withoutBase, role];
    });
  };

  const handleSaveEdit = async () => {
    if (!selectedUser || !editingField) return;

    try {
      let endpoint = '';
      let data = {};

      switch (editingField) {
        case 'role': {
          endpoint = `/users/${selectedUser._id}/role`;
          const roles = editingRoles.length ? editingRoles : ['user'];
          // 已是選手：不重設到期日（唔傳 athleteDays）；新勾選手先帶天數
          const addingAthlete = roles.includes('athlete') && !hasRole(selectedUser, 'athlete');
          data =
            addingAthlete
              ? { roles, athleteDays: athleteRoleDays }
              : { roles };
          break;
        }
        case 'membership':
          endpoint = `/users/${selectedUser._id}/membership`;
          data = { membershipLevel: newValue };
          break;
        case 'status':
          endpoint = `/users/${selectedUser._id}/status`;
          data = { isActive: newValue === 'true' };
          break;
      }

      await axios.put(endpoint, data);
      await fetchUsers();
      setShowEditModal(false);
      setSelectedUser(null);
      setEditingField(null);
    } catch (error: any) {
      alert(error.response?.data?.message || '更新失敗');
    }
  };

  const handleDeleteUser = async (userId: string) => {
    if (!window.confirm('確定要刪除這個用戶嗎？此操作無法撤銷。')) return;

    try {
      await axios.delete(`/users/${userId}`);
      await fetchUsers();
    } catch (error: any) {
      alert(error.response?.data?.message || '刪除失敗');
    }
  };

  const handleRechargeUser = (user: User) => {
    setSelectedUser(user);
    setRechargeKind('gift');
    setRechargePaymentMethod('cash');
    setRechargeAmount('');
    setRechargePoints('');
    setRechargeReason('');
    setRechargeStoreId('');
    setRechargeCourtId('');
    setRechargeCourts([]);
    setShowRechargeModal(true);
  };

  const handleAssignRedeemUser = (user: User) => {
    setSelectedUser(user);
    setShowAssignRedeemModal(true);
  };

  const handleDeductUser = (user: User) => {
    setSelectedUser(user);
    setDeductPoints('');
    setDeductReason('');
    setDeductBookingId('');
    setDeductStoreId('');
    setDeductCourtId('');
    setDeductCourts([]);
    setDeductibleBookings([]);
    setShowDeductModal(true);
    fetchDeductibleBookings(user._id);
  };

  const handleDeductBookingChange = (bookingId: string) => {
    setDeductBookingId(bookingId);
    if (bookingId) {
      setDeductStoreId('');
      setDeductCourtId('');
      setDeductCourts([]);
      const booking = deductibleBookings.find((b) => b._id === bookingId);
      if (booking && booking.suggestedPoints > 0) {
        setDeductPoints(String(booking.suggestedPoints));
      }
    }
  };

  const handleSubmitRecharge = async () => {
    if (!selectedUser || !rechargePoints || !rechargeReason || !rechargeStoreId) return;

    const points = parseInt(rechargePoints, 10);
    if (!Number.isFinite(points) || points < 1) {
      alert('請輸入有效的充值積分');
      return;
    }

    const payload: Record<string, unknown> = {
      points,
      reason: rechargeReason,
      storeId: rechargeStoreId,
      courtId: rechargeCourtId || undefined,
      kind: rechargeKind,
    };

    if (rechargeKind === 'paid') {
      const amount = Number(rechargeAmount);
      if (!Number.isFinite(amount) || amount < 1) {
        alert('請輸入實收金額（≥ 1）');
        return;
      }
      if (points < amount) {
        alert('入帳積分不可少於實收金額（例：收 30000 元可入帳 38888 分）');
        return;
      }
      payload.amount = amount;
      payload.paymentMethod = rechargePaymentMethod;
    }
    
    try {
      await axios.post(`/users/${selectedUser._id}/manual-recharge`, payload);
      
      setShowRechargeModal(false);
      fetchUsers(); // 刷新用戶列表
      alert(rechargeKind === 'paid' ? '現金／轉帳充值成功！' : '派送充值成功！');
    } catch (error: any) {
      console.error('充值失敗:', error);
      alert(error.response?.data?.message || '充值失敗，請稍後再試');
    }
  };

  const fetchBalanceHistory = async (userId: string, page = 1) => {
    try {
      setBalanceHistoryLoading(true);
      const response = await axios.get(`/users/${userId}/balance-history`, {
        params: {
          page,
          limit: BALANCE_HISTORY_PAGE_SIZE
        }
      });

      const transactions = Array.isArray(response.data.transactions)
        ? [...response.data.transactions].sort(
            (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
          )
        : [];

      setBalanceHistory(transactions);
      if (response.data.pagination) {
        setBalanceHistoryPagination(response.data.pagination as PaginationInfo);
        setBalanceHistoryPage(response.data.pagination.current || page);
      } else {
        setBalanceHistoryPagination({
          current: page,
          pages: Math.ceil(transactions.length / BALANCE_HISTORY_PAGE_SIZE),
          total: transactions.length,
          limit: BALANCE_HISTORY_PAGE_SIZE
        });
        setBalanceHistoryPage(page);
      }
    } catch (error) {
      console.error('獲取積分歷史失敗:', error);
      setBalanceHistory([]);
      setBalanceHistoryPagination({
        current: page,
        pages: 0,
        total: 0,
        limit: BALANCE_HISTORY_PAGE_SIZE
      });
    } finally {
      setBalanceHistoryLoading(false);
    }
  };

  const handleSubmitDeduct = async () => {
    if (!selectedUser || !deductPoints || !deductReason) return;
    if (!deductBookingId && !deductStoreId) return;

    const pointsToDeduct = parseInt(deductPoints);
    if (pointsToDeduct <= 0) {
      alert('扣除積分必須大於0');
      return;
    }

    if (selectedUser.balance < pointsToDeduct) {
      alert(`用戶餘額不足！當前餘額：${selectedUser.balance}，嘗試扣除：${pointsToDeduct}`);
      return;
    }

    if (!window.confirm(`確定要扣除 ${selectedUser.name} 的 ${pointsToDeduct} 積分嗎？\n原因：${deductReason}`)) {
      return;
    }

    try {
      const payload: {
        points: number;
        reason: string;
        bookingId?: string;
        storeId?: string;
        courtId?: string;
      } = {
        points: pointsToDeduct,
        reason: deductReason,
      };
      if (deductBookingId) {
        payload.bookingId = deductBookingId;
      } else {
        payload.storeId = deductStoreId;
        if (deductCourtId) payload.courtId = deductCourtId;
      }

      await axios.post(`/users/${selectedUser._id}/manual-deduct`, payload);
      
      setShowDeductModal(false);
      fetchUsers(); // 刷新用戶列表
      alert('扣除積分成功！');
    } catch (error: any) {
      console.error('扣除積分失敗:', error);
      alert(error.response?.data?.message || '扣除積分失敗，請稍後再試');
    }
  };

  const handleViewBalanceHistory = (user: User) => {
    setSelectedUser(user);
    setBalanceHistory([]);
    setBalanceHistoryPagination(null);
    setBalanceHistoryPage(1);
    setShowBalanceHistory(true);
    fetchBalanceHistory(user._id, 1);
  };
  const handleBalanceHistoryPageChange = (page: number) => {
    if (!selectedUser || balanceHistoryLoading) return;
    if (page < 1) return;
    if (balanceHistoryPagination && page > balanceHistoryPagination.pages) return;
    fetchBalanceHistory(selectedUser._id, page);
  };

  const closeBalanceHistoryModal = () => {
    setShowBalanceHistory(false);
    setBalanceHistory([]);
    setBalanceHistoryPagination(null);
    setBalanceHistoryPage(1);
  };

  const handleViewRechargeRecords = async (user: User) => {
    try {
      const response = await axios.get(`/users/${user._id}/recharge-records`);
      setRechargeRecords(response.data.rechargeRecords);
      setSelectedUser(user);
      setShowRechargeRecords(true);
    } catch (error) {
      console.error('獲取充值記錄失敗:', error);
    }
  };

  const handleChangeRechargeStatus = (recharge: any) => {
    setSelectedRecharge(recharge);
    setNewStatus(recharge.status);
    setStatusReason('');
    setShowStatusModal(true);
  };

  const handleDownloadRechargeInvoice = async (recharge: any) => {
    if (!recharge?._id || recharge.status !== 'completed') {
      alert('僅已完成的充值可下載發票');
      return;
    }
    try {
      setDownloadingInvoiceId(recharge._id);
      await downloadRechargeInvoicePdf(recharge._id);
    } catch (error: any) {
      console.error('下載發票失敗:', error);
      alert(error?.message || error?.response?.data?.message || '下載發票失敗，請稍後再試');
    } finally {
      setDownloadingInvoiceId(null);
    }
  };

  const handleSubmitStatusChange = async () => {
    if (!selectedRecharge || !selectedUser || !newStatus) return;
    
    try {
      await axios.put(`/users/${selectedUser._id}/recharge-records/${selectedRecharge._id}/status`, {
        status: newStatus,
        reason: statusReason
      });
      
      setShowStatusModal(false);
      // 重新獲取充值記錄
      handleViewRechargeRecords(selectedUser);
      alert('狀態更新成功！');
    } catch (error) {
      console.error('更新狀態失敗:', error);
      alert('更新狀態失敗，請稍後再試');
    }
  };

  const getRoleColor = (role: string) => {
    switch (role) {
      case 'admin': return 'bg-red-100 text-red-800';
      case 'coach': return 'bg-blue-100 text-blue-800';
      case 'athlete': return 'bg-emerald-100 text-emerald-800';
      default: return 'bg-gray-100 text-gray-800';
    }
  };

  const getMembershipColor = (level: string) => {
    switch (level) {
      case 'vip': return 'bg-purple-100 text-purple-800';
      case 'silver': return 'bg-slate-200 text-slate-800';
      case 'gold': return 'bg-amber-100 text-amber-800';
      case 'platinum': return 'bg-cyan-100 text-cyan-800';
      default: return 'bg-gray-100 text-gray-800';
    }
  };

  const handleChangeMembership = (user: User) => {
    setSelectedUser(user);
    setSelectedMembership(user.membershipLevel);
    setShowMembershipModal(true);
  };

  const toYmdInHk = (iso?: string | null) => {
    if (!iso) return '';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '';
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Hong_Kong',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(d);
  };

  const syncMonthlyPassExpiresField = (
    planType: 'reclub_unlimited' | 'off_peak',
    entitlements: Array<{ planType: string; expiresAt: string }>
  ) => {
    const hit = entitlements.find((e) => e.planType === planType);
    return toYmdInHk(hit?.expiresAt) || toYmdInHk(new Date().toISOString());
  };

  const handleOpenMonthlyPass = async (user: User) => {
    setSelectedUser(user);
    setMonthlyPassForm({
      planType: 'reclub_unlimited',
      durationDays: 30,
      expiresAtYmd: '',
    });
    setShowMonthlyPassModal(true);
    try {
      const res = await axios.get(`/monthly-pass-plans/users/${user._id}/entitlements`);
      const list = res.data.entitlements || [];
      setMonthlyPassEntitlements(list);
      setMonthlyPassForm((f) => ({
        ...f,
        expiresAtYmd: syncMonthlyPassExpiresField(f.planType, list),
      }));
    } catch {
      setMonthlyPassEntitlements([]);
      setMonthlyPassForm((f) => ({
        ...f,
        expiresAtYmd: toYmdInHk(new Date().toISOString()),
      }));
    }
  };

  const handleGrantMonthlyPass = async () => {
    if (!selectedUser) return;
    setMonthlyPassBusy(true);
    try {
      await axios.put(`/monthly-pass-plans/users/${selectedUser._id}/entitlements`, {
        planType: monthlyPassForm.planType,
        durationDays: monthlyPassForm.durationDays,
        note: '管理員手動發放／延長',
      });
      const res = await axios.get(
        `/monthly-pass-plans/users/${selectedUser._id}/entitlements`
      );
      const list = res.data.entitlements || [];
      setMonthlyPassEntitlements(list);
      setMonthlyPassForm((f) => ({
        ...f,
        expiresAtYmd: syncMonthlyPassExpiresField(f.planType, list),
      }));
      alert('已更新月卡');
    } catch (e: any) {
      alert(e.response?.data?.message || '更新月卡失敗');
    } finally {
      setMonthlyPassBusy(false);
    }
  };

  const handleChangeMonthlyPassPlan = async () => {
    if (!selectedUser) return;
    const current = monthlyPassEntitlements.find(
      (e) => e.planType === monthlyPassForm.planType
    );
    if (!current?._id) {
      alert('此類型尚未有月卡，請先發放或設定到期日');
      return;
    }
    const nextType =
      monthlyPassForm.planType === 'reclub_unlimited' ? 'off_peak' : 'reclub_unlimited';
    const nextLabel = nextType === 'reclub_unlimited' ? '任打 Reclub' : '非繁忙時間';
    if (!window.confirm(`確定將呢張月卡改為「${nextLabel}」？完結日期維持不變。`)) return;
    setMonthlyPassBusy(true);
    try {
      await axios.patch(`/monthly-pass-plans/entitlements/${current._id}`, {
        planType: nextType,
      });
      const res = await axios.get(
        `/monthly-pass-plans/users/${selectedUser._id}/entitlements`
      );
      const list = res.data.entitlements || [];
      setMonthlyPassEntitlements(list);
      setMonthlyPassForm((f) => ({
        ...f,
        planType: nextType,
        expiresAtYmd: syncMonthlyPassExpiresField(nextType, list),
      }));
      alert('已更改月卡計劃');
    } catch (e: any) {
      alert(e.response?.data?.message || '更改月卡計劃失敗');
    } finally {
      setMonthlyPassBusy(false);
    }
  };

  const handleSetMonthlyPassExpiry = async () => {
    if (!selectedUser) return;
    if (!monthlyPassForm.expiresAtYmd) {
      alert('請選擇到期日');
      return;
    }
    setMonthlyPassBusy(true);
    try {
      // 設為該日香港時間 23:59:59，全日都有效
      await axios.put(`/monthly-pass-plans/users/${selectedUser._id}/entitlements`, {
        planType: monthlyPassForm.planType,
        expiresAt: `${monthlyPassForm.expiresAtYmd}T23:59:59+08:00`,
        note: '管理員手動設定到期日',
      });
      const res = await axios.get(
        `/monthly-pass-plans/users/${selectedUser._id}/entitlements`
      );
      const list = res.data.entitlements || [];
      setMonthlyPassEntitlements(list);
      setMonthlyPassForm((f) => ({
        ...f,
        expiresAtYmd: syncMonthlyPassExpiresField(f.planType, list),
      }));
      alert('已設定到期日');
    } catch (e: any) {
      alert(e.response?.data?.message || '設定到期日失敗');
    } finally {
      setMonthlyPassBusy(false);
    }
  };

  const handleExpireMonthlyPass = async () => {
    if (!selectedUser) return;
    if (!window.confirm('確定立即令此類型月卡過期？')) return;
    setMonthlyPassBusy(true);
    try {
      await axios.put(`/monthly-pass-plans/users/${selectedUser._id}/entitlements`, {
        planType: monthlyPassForm.planType,
        expiresAt: new Date().toISOString(),
        note: '管理員手動終止',
      });
      const res = await axios.get(
        `/monthly-pass-plans/users/${selectedUser._id}/entitlements`
      );
      const list = res.data.entitlements || [];
      setMonthlyPassEntitlements(list);
      setMonthlyPassForm((f) => ({
        ...f,
        expiresAtYmd: syncMonthlyPassExpiresField(f.planType, list),
      }));
      alert('已終止月卡');
    } catch (e: any) {
      alert(e.response?.data?.message || '操作失敗');
    } finally {
      setMonthlyPassBusy(false);
    }
  };

  const handleEditProfile = (user: User) => {
    setSelectedUser(user);
    setProfileEditForm({ name: user.name, phone: user.phone });
    setShowProfileEditModal(true);
  };

  const handleSubmitProfileEdit = async () => {
    if (!selectedUser) return;
    if (!profileEditForm.name.trim()) {
      alert('請填寫姓名');
      return;
    }
    if (!profileEditForm.phone.trim()) {
      alert('請填寫電話號碼');
      return;
    }
    if (!/^[0-9+\-\s()]+$/.test(profileEditForm.phone)) {
      alert('請輸入有效的電話號碼');
      return;
    }
    try {
      await axios.put(`/users/${selectedUser._id}/profile`, profileEditForm);
      setShowProfileEditModal(false);
      fetchUsers();
      alert('用戶資料已更新');
    } catch (error: any) {
      alert(error.response?.data?.message || '更新失敗');
    }
  };

  const handleSubmitMembershipChange = async () => {
    if (!selectedUser) return;
    
    try {
      const requestData: any = {
        membershipLevel: selectedMembership
      };
      
      if (selectedMembership === 'vip') {
        requestData.days = vipDuration;
      }
      if (selectedMembership === 'silver' || selectedMembership === 'gold' || selectedMembership === 'platinum') {
        const defaults: Record<string, number> = { silver: 12, gold: 18, platinum: 36 };
        requestData.months = defaults[selectedMembership];
      }
      
      await axios.put(`/users/${selectedUser._id}/membership`, requestData);
      
      setShowMembershipModal(false);
      fetchUsers();
      alert(`會員等級已更新為 ${membershipLevelLabelZh(selectedMembership)}！`);
    } catch (error) {
      console.error('更新會員等級失敗:', error);
      alert('更新會員等級失敗，請稍後再試');
    }
  };

  // 創建用戶相關函數
  const handleCreateUser = () => {
    setNewUser({
      name: '',
      email: '',
      password: '',
      phone: '',
      role: 'user',
      membershipLevel: 'basic',
      vipDays: 30
    });
    setSendWelcomeEmail(true);
    setShowCreateUserModal(true);
  };

  const handleSubmitCreateUser = async () => {
    // 基本驗證
    if (!newUser.name || !newUser.email || !newUser.password || !newUser.phone) {
      alert('請填寫所有必填欄位');
      return;
    }

    if (newUser.password.length < 8) {
      alert('密碼至少需要8個字符');
      return;
    }

    if (!/^[0-9]+$/.test(newUser.phone)) {
      alert('電話號碼只能包含數字');
      return;
    }

    try {
      const requestData = {
        name: newUser.name,
        email: newUser.email,
        password: newUser.password,
        phone: newUser.phone,
        role: newUser.role,
        membershipLevel: newUser.membershipLevel,
        vipDays: newUser.vipDays,
        sendWelcomeEmail: sendWelcomeEmail
      };

      await axios.post('/users/create', requestData);
      
      setShowCreateUserModal(false);
      fetchUsers(); // 重新獲取用戶列表
      alert('用戶創建成功！');
    } catch (error: any) {
      console.error('創建用戶失敗:', error);
      alert(error.response?.data?.message || '創建用戶失敗，請稍後再試');
    }
  };

  const formatMembershipExpiry = (expiry: string | undefined) => {
    if (!expiry) return '無限期';
    const date = new Date(expiry);
    const now = new Date();
    const isExpired = date < now;
    const daysLeft = Math.ceil((date.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));
    
    if (isExpired) {
      return '已過期';
    } else if (daysLeft <= 7) {
      return `${daysLeft}天後過期`;
    } else {
      return date.toLocaleDateString('zh-TW');
    }
  };

  // 分頁相關函數
  const handlePageChange = (page: number) => {
    setCurrentPage(page);
  };

  const handlePageSizeChange = (size: number) => {
    setPageSize(size);
    setCurrentPage(1); // 重置到第一頁
  };

  // 搜索處理函數
  const handleSearch = (query: string) => {
    setSearchQuery(query);
    setCurrentPage(1); // 搜索時重置到第一頁
  };

  const handleSearchTypeChange = (type: 'name' | 'email' | 'phone') => {
    setSearchType(type);
    setCurrentPage(1); // 切換搜索類型時重置到第一頁
  };

  const handleMembershipLevelFilterChange = (level: '' | 'basic' | 'vip' | 'silver' | 'gold' | 'platinum') => {
    setMembershipLevelFilter(level);
    setCurrentPage(1);
  };

  const handleRoleFilterChange = (
    role: '' | 'user' | 'admin' | 'coach' | 'athlete' | 'shareholder'
  ) => {
    setRoleFilter(role);
    setCurrentPage(1);
  };

  const clearSearch = () => {
    setSearchQuery('');
    setCurrentPage(1);
  };

  const clearFilters = () => {
    setSearchQuery('');
    setMembershipLevelFilter('');
    setRoleFilter('');
    setCurrentPage(1);
  };

  // 生成分頁按鈕
  const renderPaginationButtons = () => {
    const buttons = [];
    const maxVisiblePages = 5;
    
    // 計算開始和結束頁碼
    let startPage = Math.max(1, currentPage - Math.floor(maxVisiblePages / 2));
    let endPage = Math.min(totalPages, startPage + maxVisiblePages - 1);
    
    // 如果結束頁碼接近總頁碼，調整開始頁碼
    if (endPage - startPage + 1 < maxVisiblePages) {
      startPage = Math.max(1, endPage - maxVisiblePages + 1);
    }
    
    // 上一頁按鈕
    buttons.push(
      <button
        key="prev"
        onClick={() => handlePageChange(currentPage - 1)}
        disabled={currentPage === 1}
        className={`px-3 py-2 text-sm font-medium rounded-lg ${
          currentPage === 1
            ? 'text-gray-400 bg-gray-100 cursor-not-allowed'
            : 'text-gray-700 bg-white border border-gray-300 hover:bg-gray-50'
        }`}
      >
        <ChevronLeftIcon className="w-4 h-4" />
      </button>
    );
    
    // 第一頁和省略號
    if (startPage > 1) {
      buttons.push(
        <button
          key={1}
          onClick={() => handlePageChange(1)}
          className="px-3 py-2 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-lg hover:bg-gray-50"
        >
          1
        </button>
      );
      if (startPage > 2) {
        buttons.push(
          <span key="ellipsis1" className="px-3 py-2 text-sm text-gray-500">
            ...
          </span>
        );
      }
    }
    
    // 中間頁碼
    for (let i = startPage; i <= endPage; i++) {
      buttons.push(
        <button
          key={i}
          onClick={() => handlePageChange(i)}
          className={`px-3 py-2 text-sm font-medium rounded-lg ${
            i === currentPage
              ? 'text-white bg-primary-600 border border-primary-600'
              : 'text-gray-700 bg-white border border-gray-300 hover:bg-gray-50'
          }`}
        >
          {i}
        </button>
      );
    }
    
    // 省略號和最後一頁
    if (endPage < totalPages) {
      if (endPage < totalPages - 1) {
        buttons.push(
          <span key="ellipsis2" className="px-3 py-2 text-sm text-gray-500">
            ...
          </span>
        );
      }
      buttons.push(
        <button
          key={totalPages}
          onClick={() => handlePageChange(totalPages)}
          className="px-3 py-2 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-lg hover:bg-gray-50"
        >
          {totalPages}
        </button>
      );
    }
    
    // 下一頁按鈕
    buttons.push(
      <button
        key="next"
        onClick={() => handlePageChange(currentPage + 1)}
        disabled={currentPage === totalPages}
        className={`px-3 py-2 text-sm font-medium rounded-lg ${
          currentPage === totalPages
            ? 'text-gray-400 bg-gray-100 cursor-not-allowed'
            : 'text-gray-700 bg-white border border-gray-300 hover:bg-gray-50'
        }`}
      >
        <ChevronRightIcon className="w-4 h-4" />
      </button>
    );
    
    return buttons;
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary-600"></div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* 統計卡片 */}
      {stats && (
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6"
        >
          <div className="bg-white p-6 rounded-xl shadow-lg">
            <div className="flex items-center">
              <UsersIcon className="w-8 h-8 text-blue-600" />
              <div className="ml-4">
                <p className="text-sm font-medium text-gray-500">總用戶數</p>
                <p className="text-2xl font-bold text-gray-900">{stats.totalUsers}</p>
              </div>
            </div>
          </div>

          <div className="bg-white p-6 rounded-xl shadow-lg">
            <div className="flex items-center">
              <CheckIcon className="w-8 h-8 text-green-600" />
              <div className="ml-4">
                <p className="text-sm font-medium text-gray-500">活躍用戶</p>
                <p className="text-2xl font-bold text-gray-900">{stats.activeUsers}</p>
              </div>
            </div>
          </div>

          <div className="bg-white p-6 rounded-xl shadow-lg">
            <div className="flex items-center">
              <ShieldCheckIcon className="w-8 h-8 text-red-600" />
              <div className="ml-4">
                <p className="text-sm font-medium text-gray-500">管理員</p>
                <p className="text-2xl font-bold text-gray-900">{stats.adminUsers}</p>
              </div>
            </div>
          </div>

          <div className="bg-white p-6 rounded-xl shadow-lg">
            <div className="flex items-center">
              <StarIcon className="w-8 h-8 text-purple-600" />
              <div className="ml-4">
                <p className="text-sm font-medium text-gray-500">VIP會員</p>
                <p className="text-2xl font-bold text-gray-900">{stats.vipUsers}</p>
              </div>
            </div>
          </div>
        </motion.div>
      )}

      {/* 用戶列表 */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.2 }}
        className="bg-white rounded-xl shadow-lg"
      >
        <div className="p-6 border-b border-gray-200">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-xl font-bold text-gray-900">用戶管理</h2>
              <p className="text-gray-600">管理用戶角色、會員等級和狀態</p>
            </div>
            <button
              onClick={handleCreateUser}
              className="flex items-center px-4 py-2 bg-primary-600 text-white rounded-lg hover:bg-primary-700 transition-colors"
            >
              <PlusIcon className="h-5 w-5 mr-2" />
              創建用戶
            </button>
          </div>
          
          {/* 搜索框 */}
          <div className="flex items-center space-x-4">
            <div className="flex-1 max-w-md">
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                  <MagnifyingGlassIcon className="h-5 w-5 text-gray-400" />
                </div>
                <input
                  type="text"
                  placeholder={`按${searchType === 'name' ? '姓名' : searchType === 'email' ? '郵箱' : '電話'}搜索用戶...`}
                  value={searchQuery}
                  onChange={(e) => handleSearch(e.target.value)}
                  className="block w-full pl-10 pr-3 py-2 border border-gray-300 rounded-lg leading-5 bg-white placeholder-gray-500 focus:outline-none focus:placeholder-gray-400 focus:ring-1 focus:ring-primary-500 focus:border-primary-500 sm:text-sm"
                />
                {searchQuery && (
                  <button
                    onClick={clearSearch}
                    className="absolute inset-y-0 right-0 pr-3 flex items-center"
                  >
                    <XMarkIcon className="h-4 w-4 text-gray-400 hover:text-gray-600" />
                  </button>
                )}
              </div>
            </div>
            
            <div className="flex items-center space-x-2">
              <label className="text-sm text-gray-700">搜索類型:</label>
              <select
                value={searchType}
                onChange={(e) => handleSearchTypeChange(e.target.value as 'name' | 'email' | 'phone')}
                className="px-3 py-2 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-primary-500"
              >
                <option value="name">姓名</option>
                <option value="email">郵箱</option>
                <option value="phone">電話</option>
              </select>
            </div>

            <div className="flex items-center space-x-2">
              <label className="text-sm text-gray-700">會員等級:</label>
              <select
                value={membershipLevelFilter}
                onChange={(e) => handleMembershipLevelFilterChange(e.target.value as '' | 'basic' | 'vip' | 'silver' | 'gold' | 'platinum')}
                className="px-3 py-2 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-primary-500"
              >
                <option value="">全部</option>
                <option value="basic">普通會員</option>
                <option value="vip">VIP會員</option>
                <option value="silver">SILVER 銀級</option>
                <option value="gold">GOLD 金級</option>
                <option value="platinum">PLATINUM 白金級</option>
              </select>
            </div>

            <div className="flex items-center space-x-2">
              <label className="text-sm text-gray-700">角色／身份:</label>
              <select
                value={roleFilter}
                onChange={(e) =>
                  handleRoleFilterChange(
                    e.target.value as '' | 'user' | 'admin' | 'coach' | 'athlete' | 'shareholder'
                  )
                }
                className="px-3 py-2 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-primary-500"
              >
                <option value="">全部</option>
                <option value="user">用戶</option>
                <option value="athlete">選手</option>
                <option value="shareholder">股東</option>
                <option value="coach">教練</option>
                <option value="admin">管理員</option>
              </select>
            </div>

            {(searchQuery || membershipLevelFilter || roleFilter) && (
              <button
                type="button"
                onClick={clearFilters}
                className="px-3 py-2 text-sm text-gray-600 border border-gray-300 rounded-lg hover:bg-gray-50"
              >
                清除篩選
              </button>
            )}
          </div>
          
          {/* 搜索結果提示 */}
          {(searchQuery || membershipLevelFilter || roleFilter) && (
            <div className="mt-3 text-sm text-gray-600">
              {searchQuery && (
                <span>
                  搜索 "{searchQuery}" ({searchType === 'name' ? '姓名' : searchType === 'email' ? '郵箱' : '電話'})
                </span>
              )}
              {searchQuery && (membershipLevelFilter || roleFilter) && ' · '}
              {membershipLevelFilter && (
                <span>
                  會員等級：{membershipLevelLabelZh(membershipLevelFilter)}
                </span>
              )}
              {membershipLevelFilter && roleFilter && ' · '}
              {roleFilter && (
                <span>
                  角色／身份：
                  {roleFilter === 'athlete'
                    ? '選手'
                    : roleFilter === 'shareholder'
                      ? '股東'
                      : roleFilter === 'coach'
                        ? '教練'
                        : roleFilter === 'admin'
                          ? '管理員'
                          : '用戶'}
                </span>
              )}
              {' — 找到 '}{totalUsers} 個結果
            </div>
          )}
        </div>

        {/* 分頁控制欄 */}
        <div className="px-6 py-3 border-b border-gray-200 bg-gray-50">
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-4">
              <span className="text-sm text-gray-700">
                顯示第 {((currentPage - 1) * pageSize) + 1} - {Math.min(currentPage * pageSize, totalUsers)} 項，共 {totalUsers} 項
              </span>
              <select
                value={pageSize}
                onChange={(e) => handlePageSizeChange(Number(e.target.value))}
                className="px-3 py-1 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-primary-500"
              >
                <option value={5}>每頁 5 項</option>
                <option value={10}>每頁 10 項</option>
                <option value={20}>每頁 20 項</option>
                <option value={50}>每頁 50 項</option>
              </select>
            </div>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full">
            <thead className="bg-gray-50">
              <tr>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  用戶信息
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  角色
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  會員等級
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  積分餘額
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  狀態
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  操作
                </th>
              </tr>
            </thead>
            <tbody className="bg-white divide-y divide-gray-200">
              {users.map((user) => (
                <tr key={user._id} className="hover:bg-gray-50">
                  <td className="px-6 py-4 whitespace-nowrap">
                    <div>
                      <div className="text-sm font-medium text-gray-900">{user.name}</div>
                      <div className="text-sm text-gray-500">{user.email}</div>
                      <div className="text-sm text-gray-500">{user.phone}</div>
                    </div>
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap">
                    <div className="flex flex-col gap-1">
                      <div className="flex flex-wrap gap-1">
                        {getRoles(user)
                          .filter((r) => r !== 'staff')
                          .map((r) => (
                            <span
                              key={r}
                              className={`inline-flex px-2 py-1 text-xs font-semibold rounded-full ${getRoleColor(r)}`}
                            >
                              {ROLE_LABEL_ZH[r] || r}
                            </span>
                          ))}
                      </div>
                      {user.isShareholder && (
                        <span className="inline-flex px-2 py-1 text-xs font-semibold rounded-full bg-amber-100 text-amber-800">
                          股東
                        </span>
                      )}
                      {user.isShareholder && (user.shareholderStores?.length || 0) > 0 && (
                        <div className="text-xs text-amber-700">
                          {user.shareholderStores!.map((s) => s.name).filter(Boolean).join('、')}
                        </div>
                      )}
                    </div>
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap">
                    <div className="flex flex-col">
                      <span className={`inline-flex px-2 py-1 text-xs font-semibold rounded-full ${getMembershipColor(user.membershipLevel)}`}>
                        {membershipLevelLabelZh(user.membershipLevel)}
                      </span>
                      {hasRole(user, 'athlete') && user.roleExpiry && (
                        <div className="text-xs text-emerald-600 mt-0.5">
                          選手至 {formatMembershipExpiry(user.roleExpiry)}
                        </div>
                      )}
                      {(user.membershipLevel === 'vip' || user.membershipLevel === 'silver' || user.membershipLevel === 'gold' || user.membershipLevel === 'platinum') && user.membershipExpiry && (
                        <span className="text-xs text-gray-500 mt-1">
                          {formatMembershipExpiry(user.membershipExpiry)}
                        </span>
                      )}
                    </div>
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap">
                    <div className="flex items-center">
                      <CurrencyDollarIcon className="w-4 h-4 text-green-600 mr-1" />
                      <span className="text-sm font-medium text-gray-900">{user.balance || 0}</span>
                      <div className="ml-2 text-xs text-gray-500">
                        <div>充值: {user.totalRecharged || 0}</div>
                        <div>消費: {user.totalSpent || 0}</div>
                      </div>
                    </div>
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap">
                    <span className={`inline-flex px-2 py-1 text-xs font-semibold rounded-full ${
                      user.isActive ? 'bg-green-100 text-green-800' : 'bg-red-100 text-red-800'
                    }`}>
                      {user.isActive ? '啟用' : '禁用'}
                    </span>
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm font-medium">
                    <div className="flex space-x-2">
                      <button
                        onClick={() => handleEditProfile(user)}
                        className="text-gray-600 hover:text-gray-900"
                        title="編輯資料（姓名、電話）"
                      >
                        <UserCircleIcon className="w-4 h-4" />
                      </button>
                      <button
                        onClick={() => handleEditUser(user, 'role')}
                        className="text-blue-600 hover:text-blue-900"
                        title="修改角色"
                      >
                        <PencilIcon className="w-4 h-4" />
                      </button>
                      <button
                        onClick={() => handleChangeMembership(user)}
                        className="text-yellow-600 hover:text-yellow-900"
                        title="修改會員等級"
                      >
                        <StarIcon className="w-4 h-4" />
                      </button>
                      <button
                        onClick={() => void handleOpenMonthlyPass(user)}
                        className="text-teal-600 hover:text-teal-900"
                        title="月卡權益"
                      >
                        <TicketIcon className="w-4 h-4" />
                      </button>
                      <button
                        onClick={() => handleEditUser(user, 'status')}
                        className="text-green-600 hover:text-green-900"
                        title="修改狀態"
                      >
                        <ShieldCheckIcon className="w-4 h-4" />
                      </button>
                      <button
                        onClick={() => handleRechargeUser(user)}
                        className="text-purple-600 hover:text-purple-900"
                        title="手動充值"
                      >
                        <PlusIcon className="w-4 h-4" />
                      </button>
                      <button
                        onClick={() => handleAssignRedeemUser(user)}
                        className="text-amber-600 hover:text-amber-900"
                        title="派發兌換券到用戶口袋"
                      >
                        <TicketIcon className="w-4 h-4" />
                      </button>
                      <button
                        onClick={() => handleDeductUser(user)}
                        className="text-red-600 hover:text-red-900"
                        title="扣除積分"
                      >
                        <MinusIcon className="w-4 h-4" />
                      </button>
                      <button
                        onClick={() => handleViewBalanceHistory(user)}
                        className="text-indigo-600 hover:text-indigo-900"
                        title="查看積分歷史"
                      >
                        <ClockIcon className="w-4 h-4" />
                      </button>
                      <button
                        onClick={() => handleViewRechargeRecords(user)}
                        className="text-cyan-600 hover:text-cyan-900"
                        title="查看充值記錄"
                      >
                        <CurrencyDollarIcon className="w-4 h-4" />
                      </button>
                      <button
                        onClick={() => handleDeleteUser(user._id)}
                        className="text-red-600 hover:text-red-900"
                        title="刪除用戶"
                      >
                        <TrashIcon className="w-4 h-4" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* 分頁導航 */}
        {totalPages > 1 && (
          <div className="px-6 py-4 border-t border-gray-200 bg-white">
            <div className="flex items-center justify-between">
              <div className="text-sm text-gray-700">
                第 {currentPage} 頁，共 {totalPages} 頁
              </div>
              <div className="flex items-center space-x-2">
                {renderPaginationButtons()}
              </div>
            </div>
          </div>
        )}
      </motion.div>

      {/* 編輯模態框 */}
      {showEditModal && selectedUser && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-xl p-6 w-full max-w-md">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-semibold text-gray-900">
                編輯 {selectedUser.name}
              </h3>
              <button
                onClick={() => setShowEditModal(false)}
                className="text-gray-400 hover:text-gray-600"
              >
                <XMarkIcon className="w-6 h-6" />
              </button>
            </div>

            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  {editingField === 'role' && '角色'}
                  {editingField === 'membership' && '會員等級'}
                  {editingField === 'status' && '狀態'}
                </label>
                
                {editingField === 'role' && (
                  <div className="space-y-2">
                    <p className="text-xs text-gray-500">可同時勾選教練與選手；管理員本身已可使用教練功能。</p>
                    {(
                      [
                        { id: 'user' as AppRole, hint: '一般用戶（無其他角色時）' },
                        { id: 'coach' as AppRole, hint: '教練後台／課堂' },
                        { id: 'athlete' as AppRole, hint: '選手折扣；可與教練並存' },
                        { id: 'admin' as AppRole, hint: '平台管理員（含教練功能）' },
                      ] as const
                    ).map((opt) => (
                      <label
                        key={opt.id}
                        className="flex items-start gap-2 rounded-lg border border-gray-200 px-3 py-2 cursor-pointer hover:bg-gray-50"
                      >
                        <input
                          type="checkbox"
                          className="mt-1"
                          checked={editingRoles.includes(opt.id)}
                          onChange={() => toggleEditingRole(opt.id)}
                        />
                        <span>
                          <span className="text-sm font-medium text-gray-900">{ROLE_LABEL_ZH[opt.id]}</span>
                          <span className="block text-xs text-gray-500">{opt.hint}</span>
                        </span>
                      </label>
                    ))}
                  </div>
                )}

                {editingField === 'role' &&
                  editingRoles.includes('athlete') &&
                  selectedUser &&
                  !hasRole(selectedUser, 'athlete') && (
                  <div className="mt-3">
                    <label className="block text-sm font-medium text-gray-700 mb-1">選手期限（日）</label>
                    <input
                      type="number"
                      min={1}
                      max={365}
                      value={athleteRoleDays}
                      onChange={(e) => setAthleteRoleDays(parseInt(e.target.value, 10) || 30)}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-primary-500"
                    />
                    <p className="text-xs text-gray-500 mt-1">到期後只移除選手身分（保留教練等），並保持 VIP 會籍</p>
                  </div>
                )}
                {editingField === 'role' &&
                  editingRoles.includes('athlete') &&
                  selectedUser &&
                  hasRole(selectedUser, 'athlete') &&
                  selectedUser.roleExpiry && (
                  <p className="mt-2 text-xs text-emerald-700">
                    目前選手至 {formatMembershipExpiry(selectedUser.roleExpiry)}（儲存唔會重設期限）
                  </p>
                )}

                {editingField === 'membership' && (
                  <select
                    value={newValue}
                    onChange={(e) => setNewValue(e.target.value)}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-primary-500"
                  >
                    <option value="basic">基本</option>
                    <option value="premium">高級</option>
                    <option value="vip">VIP</option>
                  </select>
                )}

                {editingField === 'status' && (
                  <select
                    value={newValue}
                    onChange={(e) => setNewValue(e.target.value)}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-primary-500"
                  >
                    <option value="true">啟用</option>
                    <option value="false">禁用</option>
                  </select>
                )}
              </div>

              <div className="flex justify-end space-x-3">
                <button
                  onClick={() => setShowEditModal(false)}
                  className="px-4 py-2 text-gray-700 bg-gray-200 rounded-lg hover:bg-gray-300 rounded-lg"
                >
                  取消
                </button>
                <button
                  onClick={handleSaveEdit}
                  className="px-4 py-2 bg-primary-600 text-white rounded-lg hover:bg-primary-700"
                >
                  保存
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {showAssignRedeemModal && selectedUser && (
        <AssignRedeemToUserModal
          user={selectedUser}
          isOpen={showAssignRedeemModal}
          onClose={() => setShowAssignRedeemModal(false)}
        />
      )}

      {/* 充值模態框 */}
      {showRechargeModal && selectedUser && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-xl p-6 w-full max-w-md max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-semibold text-gray-900">手動充值</h3>
              <button
                onClick={() => setShowRechargeModal(false)}
                className="text-gray-400 hover:text-gray-600"
              >
                <XMarkIcon className="w-6 h-6" />
              </button>
            </div>

            <div className="space-y-4">
              <div>
                <p className="text-sm text-gray-600 mb-2">
                  為 <span className="font-medium">{selectedUser.name}</span> 充值積分
                </p>
                <p className="text-xs text-gray-500">當前餘額: {selectedUser.balance || 0} 分</p>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  充值類型 <span className="text-red-500">*</span>
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setRechargeKind('gift')}
                    className={`px-3 py-2 text-sm rounded-lg border ${
                      rechargeKind === 'gift'
                        ? 'border-primary-600 bg-primary-50 text-primary-800'
                        : 'border-gray-300 text-gray-700 hover:bg-gray-50'
                    }`}
                  >
                    派送積分
                  </button>
                  <button
                    type="button"
                    onClick={() => setRechargeKind('paid')}
                    className={`px-3 py-2 text-sm rounded-lg border ${
                      rechargeKind === 'paid'
                        ? 'border-primary-600 bg-primary-50 text-primary-800'
                        : 'border-gray-300 text-gray-700 hover:bg-gray-50'
                    }`}
                  >
                    現金／轉帳入帳
                  </button>
                </div>
                <p className="mt-1 text-xs text-gray-500">
                  {rechargeKind === 'gift'
                    ? '無現金價值，會計不計入有價池（補償／活動獎勵）'
                    : '有實收款項；例：收 30000 元入帳 38888 分（有價 30000 + 贈送 8888）'}
                </p>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  歸屬店鋪 <span className="text-red-500">*</span>
                </label>
                <select
                  value={rechargeStoreId}
                  onChange={(e) => {
                    setRechargeStoreId(e.target.value);
                    fetchCourtsForStore(e.target.value);
                  }}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-primary-500"
                >
                  <option value="">請選擇店鋪</option>
                  {stores.map((store) => (
                    <option key={store._id} value={store._id}>{store.name}</option>
                  ))}
                </select>
                <p className="mt-1 text-xs text-gray-500">用於損益報表歸屬追蹤</p>
              </div>

              {rechargeCourts.length > 0 && (
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    歸屬場地（可選）
                  </label>
                  <select
                    value={rechargeCourtId}
                    onChange={(e) => setRechargeCourtId(e.target.value)}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-primary-500"
                  >
                    <option value="">不指定場地</option>
                    {rechargeCourts.map((court) => (
                      <option key={court._id} value={court._id}>{court.name}</option>
                    ))}
                  </select>
                </div>
              )}

              {rechargeKind === 'paid' && (
                <>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      付款方式 <span className="text-red-500">*</span>
                    </label>
                    <select
                      value={rechargePaymentMethod}
                      onChange={(e) =>
                        setRechargePaymentMethod(e.target.value as 'cash' | 'bank_transfer')
                      }
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-primary-500"
                    >
                      <option value="cash">現金</option>
                      <option value="bank_transfer">銀行轉帳</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      實收金額（HK$） <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="number"
                      value={rechargeAmount}
                      onChange={(e) => setRechargeAmount(e.target.value)}
                      placeholder="例：30000"
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-primary-500"
                      min="1"
                      step="0.01"
                    />
                  </div>
                </>
              )}

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  入帳積分 <span className="text-red-500">*</span>
                </label>
                <input
                  type="number"
                  value={rechargePoints}
                  onChange={(e) => setRechargePoints(e.target.value)}
                  placeholder={rechargeKind === 'paid' ? '例：38888' : '輸入充值積分數量'}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-primary-500"
                  min="1"
                />
                {rechargeKind === 'paid' && rechargeAmount && rechargePoints && (() => {
                  const amt = Number(rechargeAmount);
                  const pts = parseInt(rechargePoints, 10);
                  if (!Number.isFinite(amt) || !Number.isFinite(pts) || pts < amt) return null;
                  const gift = pts - amt;
                  return (
                    <p className="mt-1 text-xs text-emerald-700">
                      有價 HK${amt.toLocaleString()} · 贈送 {gift.toLocaleString()} 分
                    </p>
                  );
                })()}
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  充值原因
                </label>
                <textarea
                  value={rechargeReason}
                  onChange={(e) => setRechargeReason(e.target.value)}
                  placeholder={
                    rechargeKind === 'paid'
                      ? '請輸入原因（如：門市現金充值 3萬送38888）'
                      : '請輸入充值原因（如：補償用戶、活動獎勵等）'
                  }
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-primary-500"
                  rows={3}
                />
              </div>

              <div className="flex justify-end space-x-3">
                <button
                  onClick={() => setShowRechargeModal(false)}
                  className="px-4 py-2 text-gray-700 bg-gray-200 rounded-lg hover:bg-gray-300"
                >
                  取消
                </button>
                <button
                  onClick={handleSubmitRecharge}
                  disabled={
                    !rechargePoints ||
                    !rechargeReason ||
                    !rechargeStoreId ||
                    (rechargeKind === 'paid' && !rechargeAmount)
                  }
                  className="px-4 py-2 bg-primary-600 text-white rounded-lg hover:bg-primary-700 disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  確認充值
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 減分模態框 */}
      {showDeductModal && selectedUser && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-xl p-6 w-full max-w-lg">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-semibold text-gray-900">扣除積分</h3>
              <button
                onClick={() => setShowDeductModal(false)}
                className="text-gray-400 hover:text-gray-600"
              >
                <XMarkIcon className="w-6 h-6" />
              </button>
            </div>

            <div className="space-y-4">
              <div>
                <p className="text-sm text-gray-600 mb-2">
                  為 <span className="font-medium">{selectedUser.name}</span> 扣除積分
                </p>
                <p className="text-xs text-gray-500">當前餘額: {selectedUser.balance || 0} 分</p>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  關聯預約（可選）
                </label>
                {deductBookingsLoading ? (
                  <p className="text-sm text-gray-500">載入預約中…</p>
                ) : deductibleBookings.length === 0 ? (
                  <p className="text-sm text-amber-700 bg-amber-50 border border-amber-200 rounded-lg p-3">
                    此用戶暫無可關聯的未付款預約（可能已全部扣款或已取消）。你仍可於下方選擇店鋪歸屬後扣除積分。
                  </p>
                ) : (
                  <select
                    value={deductBookingId}
                    onChange={(e) => handleDeductBookingChange(e.target.value)}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-primary-500"
                  >
                    <option value="">不關聯預約（改選下方店鋪）</option>
                    {deductibleBookings.map((booking) => (
                      <option key={booking._id} value={booking._id}>{booking.label}</option>
                    ))}
                  </select>
                )}
                <p className="mt-1 text-xs text-gray-500">
                  若選擇預約，扣款會回寫至該預約；否則請選擇店鋪作損益歸屬
                </p>
              </div>

              {!deductBookingId ? (
                <>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      歸屬店鋪 <span className="text-red-500">*</span>
                    </label>
                    <select
                      value={deductStoreId}
                      onChange={(e) => {
                        setDeductStoreId(e.target.value);
                        void fetchDeductCourtsForStore(e.target.value);
                      }}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-primary-500"
                    >
                      <option value="">請選擇店鋪</option>
                      {stores.map((store) => (
                        <option key={store._id} value={store._id}>{store.name}</option>
                      ))}
                    </select>
                    <p className="mt-1 text-xs text-gray-500">用於損益報表歸屬追蹤</p>
                  </div>

                  {deductCourts.length > 0 ? (
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-2">
                        歸屬場地（可選）
                      </label>
                      <select
                        value={deductCourtId}
                        onChange={(e) => setDeductCourtId(e.target.value)}
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-primary-500"
                      >
                        <option value="">不指定場地</option>
                        {deductCourts.map((court) => (
                          <option key={court._id} value={court._id}>{court.name}</option>
                        ))}
                      </select>
                    </div>
                  ) : null}
                </>
              ) : null}

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  扣除積分
                </label>
                <input
                  type="number"
                  value={deductPoints}
                  onChange={(e) => setDeductPoints(e.target.value)}
                  placeholder="輸入扣除積分數量"
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-primary-500"
                  min="1"
                  max={selectedUser.balance || 0}
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  扣除原因
                </label>
                <textarea
                  value={deductReason}
                  onChange={(e) => setDeductReason(e.target.value)}
                  placeholder="請輸入扣除原因（如：用戶直接付款、違規處罰等）"
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-primary-500"
                  rows={3}
                />
              </div>

              <div className="bg-red-50 border border-red-200 rounded-lg p-3">
                <div className="flex items-center">
                  <div className="flex-shrink-0">
                    <XMarkIcon className="h-5 w-5 text-red-400" />
                  </div>
                  <div className="ml-3">
                    <p className="text-sm text-red-800">
                      <strong>注意：</strong>此操作將直接從用戶餘額中扣除積分，請確認操作原因。
                    </p>
                  </div>
                </div>
              </div>

              <div className="flex justify-end space-x-3">
                <button
                  onClick={() => setShowDeductModal(false)}
                  className="px-4 py-2 text-gray-700 bg-gray-200 rounded-lg hover:bg-gray-300"
                >
                  取消
                </button>
                <button
                  onClick={handleSubmitDeduct}
                  disabled={!deductPoints || !deductReason || (!deductBookingId && !deductStoreId)}
                  className="px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  確認扣除
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 積分歷史模態框 */}
      {showBalanceHistory && selectedUser && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-xl p-6 w-full max-w-4xl max-h-[80vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-semibold text-gray-900">
                {selectedUser.name} 的積分歷史
              </h3>
              <button
                onClick={closeBalanceHistoryModal}
                className="text-gray-400 hover:text-gray-600"
              >
                <XMarkIcon className="w-6 h-6" />
              </button>
            </div>

            <div className="mb-4 p-4 bg-gray-50 rounded-lg">
              <div className="grid grid-cols-3 gap-4 text-center">
                <div>
                  <p className="text-sm text-gray-600">當前餘額</p>
                  <p className="text-xl font-bold text-green-600">{selectedUser.balance || 0}</p>
                </div>
                <div>
                  <p className="text-sm text-gray-600">總充值</p>
                  <p className="text-xl font-bold text-blue-600">{selectedUser.totalRecharged || 0}</p>
                </div>
                <div>
                  <p className="text-sm text-gray-600">總消費</p>
                  <p className="text-xl font-bold text-red-600">{selectedUser.totalSpent || 0}</p>
                </div>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full">
                <thead className="bg-gray-50">
                  <tr>
                    <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">類型</th>
                    <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">金額</th>
                    <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">描述</th>
                    <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">時間</th>
                  </tr>
                </thead>
                <tbody className="bg-white divide-y divide-gray-200">
                  {balanceHistoryLoading ? (
                    <tr>
                      <td colSpan={4} className="px-4 py-6 text-center text-gray-500">
                        載入中...
                      </td>
                    </tr>
                  ) : balanceHistory.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="px-4 py-6 text-center text-gray-500">
                        暫無積分交易記錄
                      </td>
                    </tr>
                  ) : (
                    balanceHistory.map((transaction, index) => (
                      <tr key={index}>
                        <td className="px-4 py-2">
                          <span className={`inline-flex px-2 py-1 text-xs font-semibold rounded-full ${
                            transaction.type === 'recharge' ? 'bg-green-100 text-green-800' :
                            transaction.type === 'spend' ? 'bg-red-100 text-red-800' :
                            'bg-yellow-100 text-yellow-800'
                          }`}>
                            {transaction.type === 'recharge' ? '充值' :
                             transaction.type === 'spend' ? '消費' : '退款'}
                          </span>
                        </td>
                        <td className="px-4 py-2">
                          <span className={`font-medium ${
                            transaction.amount > 0 ? 'text-green-600' : 'text-red-600'
                          }`}>
                            {transaction.amount > 0 ? '+' : ''}{transaction.amount}
                          </span>
                        </td>
                        <td className="px-4 py-2 text-sm text-gray-600">{transaction.description}</td>
                        <td className="px-4 py-2 text-sm text-gray-500">
                          {new Date(transaction.createdAt).toLocaleString('zh-TW')}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
            {balanceHistoryPagination && balanceHistoryPagination.pages > 1 && (
              <div className="flex items-center justify-center mt-4 space-x-2">
                <button
                  onClick={() => handleBalanceHistoryPageChange(balanceHistoryPage - 1)}
                  disabled={balanceHistoryLoading || balanceHistoryPage === 1}
                  className="px-3 py-2 text-sm font-medium text-gray-500 bg-white border border-gray-300 rounded-md hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  上一頁
                </button>
                <div className="flex space-x-1">
                  {Array.from({ length: Math.min(5, balanceHistoryPagination.pages) }, (_, i) => {
                    const pageNum = Math.max(1, balanceHistoryPage - 2) + i;
                    if (pageNum > balanceHistoryPagination.pages) {
                      return null;
                    }
                    return (
                      <button
                        key={pageNum}
                        onClick={() => handleBalanceHistoryPageChange(pageNum)}
                        disabled={balanceHistoryLoading}
                        className={`px-3 py-2 text-sm font-medium rounded-md ${
                          pageNum === balanceHistoryPage
                            ? 'bg-primary-600 text-white'
                            : 'text-gray-500 bg-white border border-gray-300 hover:bg-gray-50'
                        } disabled:opacity-50 disabled:cursor-not-allowed`}
                      >
                        {pageNum}
                      </button>
                    );
                  })}
                </div>
                <button
                  onClick={() => handleBalanceHistoryPageChange(balanceHistoryPage + 1)}
                  disabled={
                    balanceHistoryLoading ||
                    (balanceHistoryPagination && balanceHistoryPage === balanceHistoryPagination.pages)
                  }
                  className="px-3 py-2 text-sm font-medium text-gray-500 bg-white border border-gray-300 rounded-md hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  下一頁
                </button>
              </div>
            )}
            {balanceHistoryPagination && (
              <div className="mt-2 text-center text-xs text-gray-500">
                共 {balanceHistoryPagination.total} 筆交易
              </div>
            )}
          </div>
        </div>
      )}

      {/* 充值記錄模態框 */}
      {showRechargeRecords && selectedUser && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-xl p-6 w-full max-w-6xl max-h-[80vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-semibold text-gray-900">
                {selectedUser.name} 的充值記錄
              </h3>
              <button
                onClick={() => setShowRechargeRecords(false)}
                className="text-gray-400 hover:text-gray-600"
              >
                <XMarkIcon className="w-6 h-6" />
              </button>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full">
                <thead className="bg-gray-50">
                  <tr>
                    <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">ID</th>
                    <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">積分</th>
                    <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">金額</th>
                    <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">狀態</th>
                    <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">積分狀態</th>
                    <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">店鋪</th>
                    <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">支付方式</th>
                    <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">描述</th>
                    <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">時間</th>
                    <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">操作</th>
                  </tr>
                </thead>
                <tbody className="bg-white divide-y divide-gray-200">
                  {rechargeRecords.map((record) => (
                    <tr key={record._id}>
                      <td className="px-4 py-2 text-sm text-gray-600">
                        {record._id.substring(0, 8)}...
                      </td>
                      <td className="px-4 py-2">
                        <span className={`font-medium ${record.pointsDeducted ? 'text-red-600' : 'text-green-600'}`}>
                          {record.pointsDeducted ? '-' : '+'}{record.points}
                        </span>
                      </td>
                      <td className="px-4 py-2">
                        <span className="font-medium">HK${record.amount}</span>
                      </td>
                      <td className="px-4 py-2">
                        <span className={`inline-flex px-2 py-1 text-xs font-semibold rounded-full ${
                          record.status === 'completed' ? 'bg-green-100 text-green-800' :
                          record.status === 'pending' ? 'bg-yellow-100 text-yellow-800' :
                          record.status === 'failed' ? 'bg-red-100 text-red-800' :
                          'bg-gray-100 text-gray-800'
                        }`}>
                          {record.status === 'completed' ? '已完成' :
                           record.status === 'pending' ? '待處理' :
                           record.status === 'failed' ? '失敗' : '已取消'}
                        </span>
                      </td>
                      <td className="px-4 py-2">
                        <div className="flex flex-col space-y-1">
                          <span className={`inline-flex px-2 py-1 text-xs font-semibold rounded-full ${
                            record.pointsAdded ? 'bg-green-100 text-green-800' : 'bg-gray-100 text-gray-800'
                          }`}>
                            {record.pointsAdded ? '已添加' : '未添加'}
                          </span>
                          {record.pointsDeducted && (
                            <span className="inline-flex px-2 py-1 text-xs font-semibold rounded-full bg-red-100 text-red-800">
                              已扣除
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-2 text-sm text-gray-600">
                        {record.booking
                          ? `預約 ${new Date(record.booking.date).toLocaleDateString('zh-HK')} ${record.booking.startTime}–${record.booking.endTime}`
                          : record.store?.name || '—'}
                        {!record.booking && record.court?.name ? ` / ${record.court.name}` : ''}
                      </td>
                      <td className="px-4 py-2 text-sm text-gray-600">
                        {record.payment.method === 'manual'
                          ? (record.pointsDeducted ? '手動扣款' : '手動派送')
                          : record.payment.method === 'cash' ? '現金'
                          : record.payment.method === 'bank_transfer' ? '銀行轉帳'
                          : record.payment.method === 'wonder' ? 'Wonder'
                          : record.payment.method === 'stripe' ? 'Stripe'
                          : record.payment.method === 'alipay' ? '支付寶'
                          : record.payment.method === 'wechat' ? '微信支付'
                          : record.payment.method || '—'}
                      </td>
                      <td className="px-4 py-2 text-sm text-gray-600">{record.description}</td>
                      <td className="px-4 py-2 text-sm text-gray-500">
                        {new Date(record.createdAt).toLocaleString('zh-TW')}
                      </td>
                      <td className="px-4 py-2">
                        <div className="flex items-center gap-2">
                          {record.status === 'completed' && !record.pointsDeducted && (
                            <button
                              onClick={() => handleDownloadRechargeInvoice(record)}
                              disabled={downloadingInvoiceId === record._id}
                              className="text-teal-600 hover:text-teal-900 text-sm disabled:opacity-50"
                              title="下載發票 PDF"
                            >
                              <ArrowDownTrayIcon className="w-4 h-4" />
                            </button>
                          )}
                          <button
                            onClick={() => handleChangeRechargeStatus(record)}
                            className="text-blue-600 hover:text-blue-900 text-sm"
                            title="修改狀態"
                          >
                            <PencilIcon className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {rechargeRecords.length === 0 && (
              <div className="text-center py-8 text-gray-500">
                暫無充值記錄
              </div>
            )}
          </div>
        </div>
      )}

      {/* 狀態修改模態框 */}
      {showStatusModal && selectedRecharge && selectedUser && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-xl p-6 w-full max-w-md">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-semibold text-gray-900">修改充值狀態</h3>
              <button
                onClick={() => setShowStatusModal(false)}
                className="text-gray-400 hover:text-gray-600"
              >
                <XMarkIcon className="w-6 h-6" />
              </button>
            </div>

            <div className="space-y-4">
              <div>
                <p className="text-sm text-gray-600 mb-2">
                  充值記錄: {selectedRecharge.points} 分 (HK${selectedRecharge.amount})
                </p>
                <p className="text-xs text-gray-500">當前狀態: {
                  selectedRecharge.status === 'completed' ? '已完成' :
                  selectedRecharge.status === 'pending' ? '待處理' :
                  selectedRecharge.status === 'failed' ? '失敗' : '已取消'
                }</p>
                <div className="mt-2 flex space-x-2">
                  <span className={`inline-flex px-2 py-1 text-xs font-semibold rounded-full ${
                    selectedRecharge.pointsAdded ? 'bg-green-100 text-green-800' : 'bg-gray-100 text-gray-800'
                  }`}>
                    積分: {selectedRecharge.pointsAdded ? '已添加' : '未添加'}
                  </span>
                  {selectedRecharge.pointsDeducted && (
                    <span className="inline-flex px-2 py-1 text-xs font-semibold rounded-full bg-red-100 text-red-800">
                      已扣除
                    </span>
                  )}
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  新狀態
                </label>
                <select
                  value={newStatus}
                  onChange={(e) => setNewStatus(e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-primary-500"
                >
                  <option value="pending">待處理</option>
                  <option value="completed">已完成</option>
                  <option value="failed">失敗</option>
                  <option value="cancelled">已取消</option>
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  修改原因
                </label>
                <textarea
                  value={statusReason}
                  onChange={(e) => setStatusReason(e.target.value)}
                  placeholder="請輸入修改原因（可選）"
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-primary-500"
                  rows={3}
                />
              </div>

              <div className="bg-yellow-50 p-3 rounded-lg">
                <p className="text-sm text-yellow-800">
                  <strong>注意：</strong>
                  {newStatus === 'completed' && ' 確認後將為用戶增加積分'}
                  {newStatus === 'cancelled' && ' 取消後將扣除用戶積分'}
                  {newStatus === 'failed' && ' 標記為失敗，不會影響用戶積分'}
                </p>
              </div>

              <div className="flex justify-end space-x-3">
                <button
                  onClick={() => setShowStatusModal(false)}
                  className="px-4 py-2 text-gray-700 bg-gray-200 rounded-lg hover:bg-gray-300"
                >
                  取消
                </button>
                <button
                  onClick={handleSubmitStatusChange}
                  className="px-4 py-2 bg-primary-600 text-white rounded-lg hover:bg-primary-700"
                >
                  確認修改
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 會員等級管理模態框 */}
      {showMonthlyPassModal && selectedUser && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-xl p-6 w-full max-w-md">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-semibold text-gray-900">月卡權益</h3>
              <button
                onClick={() => setShowMonthlyPassModal(false)}
                className="text-gray-400 hover:text-gray-600"
              >
                <XMarkIcon className="w-6 h-6" />
              </button>
            </div>
            <p className="text-sm text-gray-600 mb-3">
              {selectedUser.name}（{selectedUser.email}）
            </p>
            <div className="mb-4 space-y-1 text-sm">
              {monthlyPassEntitlements.length === 0 ? (
                <p className="text-gray-500">尚未有月卡紀錄</p>
              ) : (
                monthlyPassEntitlements.map((e) => {
                  const active = new Date(e.expiresAt) > new Date();
                  return (
                    <p key={e.planType} className={active ? 'text-teal-800' : 'text-gray-400'}>
                      {e.plan?.name || e.planType}：至{' '}
                      {formatMembershipExpiry(e.expiresAt)}
                      {active ? '' : '（已過期）'}
                    </p>
                  );
                })
              )}
            </div>
            <div className="space-y-3">
              <label className="block text-sm">
                <span className="font-medium text-gray-700">類型</span>
                <select
                  value={monthlyPassForm.planType}
                  onChange={(e) => {
                    const planType = e.target.value as 'reclub_unlimited' | 'off_peak';
                    setMonthlyPassForm((f) => ({
                      ...f,
                      planType,
                      expiresAtYmd: syncMonthlyPassExpiresField(
                        planType,
                        monthlyPassEntitlements
                      ),
                    }));
                  }}
                  className="mt-1 w-full border rounded-lg px-3 py-2"
                >
                  <option value="reclub_unlimited">任打 Reclub</option>
                  <option value="off_peak">非繁忙時間</option>
                </select>
              </label>
              <label className="block text-sm">
                <span className="font-medium text-gray-700">到期日</span>
                <input
                  type="date"
                  value={monthlyPassForm.expiresAtYmd}
                  onChange={(e) =>
                    setMonthlyPassForm((f) => ({
                      ...f,
                      expiresAtYmd: e.target.value,
                    }))
                  }
                  className="mt-1 w-full border rounded-lg px-3 py-2"
                />
                <span className="mt-1 block text-xs text-gray-500">
                  直接改到期日（當日香港時間 23:59 前都有效）
                </span>
              </label>
              <label className="block text-sm">
                <span className="font-medium text-gray-700">延長日數</span>
                <select
                  value={monthlyPassForm.durationDays}
                  onChange={(e) =>
                    setMonthlyPassForm((f) => ({
                      ...f,
                      durationDays: Number(e.target.value),
                    }))
                  }
                  className="mt-1 w-full border rounded-lg px-3 py-2"
                >
                  {[7, 15, 30, 60, 90, 180].map((d) => (
                    <option key={d} value={d}>
                      {d} 日
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <div className="mt-5 flex flex-wrap justify-end gap-2">
              <button
                type="button"
                disabled={monthlyPassBusy}
                onClick={() => void handleExpireMonthlyPass()}
                className="px-3 py-2 rounded-lg bg-gray-100 text-sm"
              >
                立即過期
              </button>
              <button
                type="button"
                disabled={
                  monthlyPassBusy ||
                  !monthlyPassEntitlements.some((e) => e.planType === monthlyPassForm.planType)
                }
                onClick={() => void handleChangeMonthlyPassPlan()}
                className="px-4 py-2 rounded-lg bg-amber-600 text-white text-sm disabled:opacity-50"
              >
                改為另一種計劃
              </button>
              <button
                type="button"
                disabled={monthlyPassBusy || !monthlyPassForm.expiresAtYmd}
                onClick={() => void handleSetMonthlyPassExpiry()}
                className="px-4 py-2 rounded-lg bg-indigo-600 text-white text-sm disabled:opacity-50"
              >
                設定到期日
              </button>
              <button
                type="button"
                disabled={monthlyPassBusy}
                onClick={() => void handleGrantMonthlyPass()}
                className="px-4 py-2 rounded-lg bg-teal-600 text-white text-sm disabled:opacity-50"
              >
                發放／延長
              </button>
            </div>
          </div>
        </div>
      )}

      {showMembershipModal && selectedUser && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-xl p-6 w-full max-w-md">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-semibold text-gray-900">修改會員等級</h3>
              <button
                onClick={() => setShowMembershipModal(false)}
                className="text-gray-400 hover:text-gray-600"
              >
                <XMarkIcon className="w-6 h-6" />
              </button>
            </div>

            <div className="space-y-4">
              <div>
                <p className="text-sm text-gray-600 mb-2">
                  用戶: {selectedUser.name} ({selectedUser.email})
                </p>
                <p className="text-xs text-gray-500">當前等級: {
                  membershipLevelLabelZh(selectedUser.membershipLevel)
                }</p>
                {selectedUser.membershipLevel === 'vip' && selectedUser.membershipExpiry && (
                  <p className="text-xs text-gray-500">
                    到期時間: {formatMembershipExpiry(selectedUser.membershipExpiry)}
                  </p>
                )}
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  選擇會員等級
                </label>
                <div className="space-y-2">
                  {([
                    ['basic', '普通會員'],
                    ['vip', 'VIP會員'],
                    ['silver', 'SILVER 銀級'],
                    ['gold', 'GOLD 金級'],
                    ['platinum', 'PLATINUM 白金級'],
                  ] as const).map(([value, label]) => (
                    <label key={value} className="flex items-center">
                      <input
                        type="radio"
                        name="membershipLevel"
                        value={value}
                        checked={selectedMembership === value}
                        onChange={(e) => setSelectedMembership(e.target.value as 'basic' | 'vip' | 'silver' | 'gold' | 'platinum')}
                        className="mr-2"
                      />
                      <span className="text-sm">{label}</span>
                    </label>
                  ))}
                </div>
              </div>

              {(selectedMembership === 'silver' || selectedMembership === 'gold' || selectedMembership === 'platinum') && (
                <p className="text-sm text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
                  付費會籍預設月數：銀 12／金 18／白金 36。到期後自動回到 VIP 常駐。
                </p>
              )}

              {selectedMembership === 'vip' && (
                <div className="space-y-3">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      VIP 會員期限（天數）
                    </label>
                    <select
                      value={vipDuration}
                      onChange={(e) => setVipDuration(Number(e.target.value))}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-primary-500"
                    >
                      <option value={7}>7 天</option>
                      <option value={15}>15 天</option>
                      <option value={30}>30 天</option>
                      <option value={60}>60 天</option>
                      <option value={90}>90 天</option>
                      <option value={180}>180 天</option>
                    </select>
                  </div>
                  
                  <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-3">
                    <p className="text-sm text-yellow-800">
                      <strong>注意：</strong>設置為VIP會員後，會籍將從今天開始計算，有效期為 {vipDuration} 天。
                    </p>
                  </div>
                </div>
              )}

              <div className="flex justify-end space-x-3">
                <button
                  onClick={() => setShowMembershipModal(false)}
                  className="px-4 py-2 text-gray-600 border border-gray-300 rounded-lg hover:bg-gray-50"
                >
                  取消
                </button>
                <button
                  onClick={handleSubmitMembershipChange}
                  className="px-4 py-2 bg-primary-600 text-white rounded-lg hover:bg-primary-700"
                >
                  確認修改
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 編輯用戶資料模態框 */}
      {showProfileEditModal && selectedUser && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-xl p-6 w-full max-w-md">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-semibold text-gray-900">編輯用戶資料</h3>
              <button
                onClick={() => setShowProfileEditModal(false)}
                className="text-gray-400 hover:text-gray-600"
              >
                <XMarkIcon className="w-6 h-6" />
              </button>
            </div>
            <p className="text-sm text-gray-500 mb-4">用戶: {selectedUser.email}</p>
            {selectedUser.isShareholder && (
              <div className="mb-4 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
                <div className="font-medium">股東身份</div>
                <div className="mt-1 text-amber-800">
                  {(selectedUser.shareholderStores || []).length > 0
                    ? `所屬店鋪：${selectedUser.shareholderStores!.map((s) => s.name).join('、')}`
                    : '已設為股東（未載入店鋪）'}
                </div>
              </div>
            )}
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">姓名</label>
                <input
                  type="text"
                  value={profileEditForm.name}
                  onChange={(e) => setProfileEditForm({ ...profileEditForm, name: e.target.value })}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-primary-500"
                  placeholder="請輸入姓名"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">電話號碼</label>
                <input
                  type="tel"
                  value={profileEditForm.phone}
                  onChange={(e) => setProfileEditForm({ ...profileEditForm, phone: e.target.value })}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-primary-500"
                  placeholder="請輸入電話號碼"
                />
              </div>
              <div className="flex justify-end space-x-3 pt-4">
                <button
                  onClick={() => setShowProfileEditModal(false)}
                  className="px-4 py-2 text-gray-600 border border-gray-300 rounded-lg hover:bg-gray-50"
                >
                  取消
                </button>
                <button
                  onClick={handleSubmitProfileEdit}
                  className="px-4 py-2 bg-primary-600 text-white rounded-lg hover:bg-primary-700"
                >
                  保存
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 創建用戶模態框 */}
      {showCreateUserModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-xl shadow-xl max-w-md w-full mx-4 max-h-[90vh] overflow-y-auto">
            <div className="p-6">
              <div className="flex items-center justify-between mb-6">
                <h3 className="text-lg font-semibold text-gray-900">創建新用戶</h3>
                <button
                  onClick={() => setShowCreateUserModal(false)}
                  className="text-gray-400 hover:text-gray-600"
                >
                  <XMarkIcon className="h-6 w-6" />
                </button>
              </div>

              <div className="space-y-4">
                {/* 姓名 */}
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    姓名 <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    value={newUser.name}
                    onChange={(e) => setNewUser({ ...newUser, name: e.target.value })}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-primary-500"
                    placeholder="請輸入姓名"
                  />
                </div>

                {/* 郵箱 */}
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    郵箱 <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="email"
                    value={newUser.email}
                    onChange={(e) => setNewUser({ ...newUser, email: e.target.value })}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-primary-500"
                    placeholder="請輸入郵箱"
                  />
                </div>

                {/* 密碼 */}
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    密碼 <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="password"
                    value={newUser.password}
                    onChange={(e) => setNewUser({ ...newUser, password: e.target.value })}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-primary-500"
                    placeholder="至少8個字符，包含字母和數字"
                  />
                </div>

                {/* 電話 */}
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    電話 <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="tel"
                    value={newUser.phone}
                    onChange={(e) => setNewUser({ ...newUser, phone: e.target.value })}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-primary-500"
                    placeholder="請輸入電話號碼"
                  />
                </div>

                {/* 角色 */}
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    角色
                  </label>
                  <select
                    value={newUser.role}
                    onChange={(e) => setNewUser({ ...newUser, role: e.target.value as 'user' | 'admin' | 'coach' })}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-primary-500"
                  >
                    <option value="user">普通用戶</option>
                    <option value="coach">教練</option>
                    <option value="admin">管理員</option>
                  </select>
                </div>

                {/* 會員等級 */}
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    會員等級
                  </label>
                  <div className="space-y-2">
                    <label className="flex items-center">
                      <input
                        type="radio"
                        name="newUserMembershipLevel"
                        value="basic"
                        checked={newUser.membershipLevel === 'basic'}
                        onChange={(e) => setNewUser({ ...newUser, membershipLevel: e.target.value as 'basic' | 'vip' | 'silver' | 'gold' | 'platinum' })}
                        className="mr-2"
                      />
                      <span className="text-sm">普通會員</span>
                    </label>
                    <label className="flex items-center">
                      <input
                        type="radio"
                        name="newUserMembershipLevel"
                        value="vip"
                        checked={newUser.membershipLevel === 'vip'}
                        onChange={(e) => setNewUser({ ...newUser, membershipLevel: e.target.value as 'basic' | 'vip' | 'silver' | 'gold' | 'platinum' })}
                        className="mr-2"
                      />
                      <span className="text-sm">VIP會員</span>
                    </label>
                  </div>
                </div>

                {/* VIP 期限 */}
                {newUser.membershipLevel === 'vip' && (
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      VIP 會員期限（天數）
                    </label>
                    <select
                      value={newUser.vipDays}
                      onChange={(e) => setNewUser({ ...newUser, vipDays: Number(e.target.value) })}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-primary-500"
                    >
                      <option value={7}>7 天</option>
                      <option value={15}>15 天</option>
                      <option value={30}>30 天</option>
                      <option value={60}>60 天</option>
                      <option value={90}>90 天</option>
                      <option value={180}>180 天</option>
                    </select>
                  </div>
                )}

                {/* 發送歡迎郵件選項 */}
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    郵件通知
                  </label>
                  <div className="flex items-center">
                    <input
                      type="checkbox"
                      id="sendWelcomeEmail"
                      checked={sendWelcomeEmail}
                      onChange={(e) => setSendWelcomeEmail(e.target.checked)}
                      className="mr-2 h-4 w-4 text-primary-600 focus:ring-primary-500 border-gray-300 rounded"
                    />
                    <label htmlFor="sendWelcomeEmail" className="text-sm text-gray-700">
                      發送歡迎郵件給新用戶
                    </label>
                  </div>
                  <p className="text-xs text-gray-500 mt-1">
                    包含登入信息和帳戶詳情的歡迎郵件
                  </p>
                </div>
              </div>

              <div className="flex justify-end space-x-3 mt-6">
                <button
                  onClick={() => setShowCreateUserModal(false)}
                  className="px-4 py-2 text-gray-600 border border-gray-300 rounded-lg hover:bg-gray-50"
                >
                  取消
                </button>
                <button
                  onClick={handleSubmitCreateUser}
                  className="px-4 py-2 bg-primary-600 text-white rounded-lg hover:bg-primary-700"
                >
                  創建用戶
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default UserManagement;
