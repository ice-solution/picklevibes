import React, { useEffect, useState } from 'react';
import axios from 'axios';
import { PlusIcon, PencilIcon, KeyIcon } from '@heroicons/react/24/outline';
import { Link } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext';
import { TUYA_BASE_URL_OPTIONS } from '../../constants/tuyaRegions';
import { HK_DISTRICTS } from '../../constants/hkDistricts';
import {
  ACCESS_CONTROL_VENDORS,
  AccessControlVendor,
  DAHUA_DEFAULT_DEVICE_MODEL,
  accessControlVendorLabel,
} from '../../constants/accessControlVendors';
import StoreTuyaZonesModal from './StoreTuyaZonesModal';
import StoreLogoField from './StoreLogoField';
import StoreBannerField from './StoreBannerField';
import StoreGalleryField from './StoreGalleryField';
import VenueFacilitiesEditor, {
  emptyVenueFacilitiesForm,
  venueFacilitiesFormFromStore,
  venueFacilitiesPayload,
  type VenueFacilitiesFormState,
} from './VenueFacilitiesEditor';

interface Store {
  _id: string;
  name: string;
  slug: string;
  address: string;
  district?: string | null;
  phone: string;
  sortOrder: number;
  isActive: boolean;
  enableHikAccess: boolean;
  enableRecharge?: boolean;
  enableVipDiscount?: boolean;
  enableSoloAddon?: boolean;
  isChainStore?: boolean;
  platformFeePercent?: number;
  accessControlVendor?: AccessControlVendor;
  hikKey?: string;
  hikSecret?: string;
  hikAccessLevelId?: string;
  dahuaDeviceModel?: string;
  dahuaDeviceHost?: string;
  dahuaDeviceUser?: string;
  dahuaDevicePassword?: string;
  dahuaHttpPort?: number;
  dahuaUseHttps?: boolean;
  dahuaDoorChannel?: number;
  dahuaDoorIndex?: number;
  dahuaDeviceSerial?: string;
  dahuaPreBufferMinutes?: number;
  dahuaPostBufferMinutes?: number;
  dahuaEnrollPassword?: boolean;
  openApiEnabled?: boolean;
  openApiKey?: string | null;
  allianceEnabled?: boolean;
  adminDomain?: string | null;
  consumerDomain?: string | null;
  subscriptionPlan?: 'starter' | 'pro' | 'enterprise';
  branding?: {
    displayName?: string;
    tagline?: string;
    intro?: string;
    logoUrl?: string;
    bannerUrl?: string;
    galleryImages?: string[];
    primaryColor?: string;
  };
  enableTuyaAutomation?: boolean;
  tuyaAccessKey?: string;
  tuyaSecretKey?: string;
  tuyaBaseUrl?: string;
  tuyaPreBufferMinutes?: number;
  tuyaPostBufferMinutes?: number;
  tuyaMergeGapMinutes?: number;
  tuyaZones?: { _id?: string; name: string }[];
  premiumListing?: {
    enabled?: boolean;
    until?: string | null;
    sortOrder?: number;
    badge?: string;
    headline?: string;
  };
  areaLabel?: string;
  displayListPrice?: number | null;
  displayPromoPrice?: number | null;
  venueFacilities?: {
    hasBathroom?: '' | 'yes' | 'no';
    hasChangingRoom?: '' | 'yes' | 'no';
    ceilingHeightMeters?: number | null;
    ceilingHeightLabel?: string;
    featureTags?: string[];
    parkingMapUrl?: string;
    parkingMapLabel?: string;
    extras?: Array<{ label?: string; category?: string; highlight?: boolean }>;
  };
}

type SubscriptionPlan = 'starter' | 'pro' | 'enterprise';

interface StoreForm {
  name: string;
  slug: string;
  address: string;
  district: string;
  phone: string;
  sortOrder: number;
  isActive: boolean;
  enableHikAccess: boolean;
  enableRecharge: boolean;
  enableVipDiscount: boolean;
  enableSoloAddon: boolean;
  isChainStore: boolean;
  platformFeePercent: number;
  accessControlVendor: AccessControlVendor;
  hikKey: string;
  hikSecret: string;
  hikAccessLevelId: string;
  dahuaDeviceModel: string;
  dahuaDeviceHost: string;
  dahuaDeviceUser: string;
  dahuaDevicePassword: string;
  dahuaHttpPort: number;
  dahuaUseHttps: boolean;
  dahuaDoorChannel: number;
  dahuaDoorIndex: number;
  dahuaDeviceSerial: string;
  dahuaPreBufferMinutes: number;
  dahuaPostBufferMinutes: number;
  dahuaEnrollPassword: boolean;
  openApiEnabled: boolean;
  openApiKey: string;
  allianceEnabled: boolean;
  adminDomain: string;
  consumerDomain: string;
  subscriptionPlan: SubscriptionPlan;
  brandingDisplayName: string;
  brandingTagline: string;
  brandingIntro: string;
  brandingLogoUrl: string;
  brandingBannerUrl: string;
  brandingGalleryImages: string[];
  brandingPrimaryColor: string;
  enableTuyaAutomation: boolean;
  tuyaAccessKey: string;
  tuyaSecretKey: string;
  tuyaBaseUrl: string;
  tuyaPreBufferMinutes: number;
  tuyaPostBufferMinutes: number;
  tuyaMergeGapMinutes: number;
  premiumEnabled: boolean;
  premiumUntil: string;
  premiumSortOrder: number;
  premiumBadge: string;
  premiumHeadline: string;
  areaLabel: string;
  displayListPrice: string;
  displayPromoPrice: string;
  venueFacilities: VenueFacilitiesFormState;
}

const emptyForm: StoreForm = {
  name: '',
  slug: '',
  address: '',
  district: '',
  phone: '',
  sortOrder: 0,
  isActive: true,
  enableHikAccess: false,
  enableRecharge: true,
  enableVipDiscount: false,
  enableSoloAddon: false,
  isChainStore: false,
  platformFeePercent: 0,
  accessControlVendor: 'hik',
  hikKey: '',
  hikSecret: '',
  hikAccessLevelId: '',
  dahuaDeviceModel: DAHUA_DEFAULT_DEVICE_MODEL,
  dahuaDeviceHost: '',
  dahuaDeviceUser: 'admin',
  dahuaDevicePassword: '',
  dahuaHttpPort: 80,
  dahuaUseHttps: false,
  dahuaDoorChannel: 1,
  dahuaDoorIndex: 0,
  dahuaDeviceSerial: '',
  dahuaPreBufferMinutes: 15,
  dahuaPostBufferMinutes: 15,
  dahuaEnrollPassword: true,
  openApiEnabled: false,
  openApiKey: '',
  allianceEnabled: true,
  adminDomain: '',
  consumerDomain: '',
  subscriptionPlan: 'starter',
  brandingDisplayName: '',
  brandingTagline: '',
  brandingIntro: '',
  brandingLogoUrl: '',
  brandingBannerUrl: '',
  brandingGalleryImages: [],
  brandingPrimaryColor: '',
  enableTuyaAutomation: false,
  tuyaAccessKey: '',
  tuyaSecretKey: '',
  tuyaBaseUrl: 'https://openapi.tuyacn.com',
  tuyaPreBufferMinutes: 15,
  tuyaPostBufferMinutes: 15,
  tuyaMergeGapMinutes: 0,
  premiumEnabled: false,
  premiumUntil: '',
  premiumSortOrder: 0,
  areaLabel: '',
  displayListPrice: '',
  displayPromoPrice: '',
  venueFacilities: emptyVenueFacilitiesForm(),
  premiumBadge: '廣告',
  premiumHeadline: '',
};

const StoreManagement: React.FC = () => {
  const { user } = useAuth();
  const isPlatformAdmin = user?.isPlatformAdmin === true || user?.role === 'admin';
  const [stores, setStores] = useState<Store[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<Store | null>(null);
  const [form, setForm] = useState<StoreForm>(emptyForm);
  const [saving, setSaving] = useState(false);
  const [zonesStore, setZonesStore] = useState<Store | null>(null);

  const fetchStores = async () => {
    try {
      setLoading(true);
      const res = await axios.get('/stores/admin/all');
      setStores(res.data.stores || []);
    } catch (e) {
      console.error(e);
      alert('載入店鋪失敗');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchStores();
  }, []);

  const openCreate = () => {
    setEditing(null);
    setForm(emptyForm);
    setShowForm(true);
  };

  const openEdit = (s: Store) => {
    setEditing(s);
    setForm({
      name: s.name,
      slug: s.slug,
      address: s.address,
      district: s.district || '',
      phone: s.phone || '',
      sortOrder: s.sortOrder ?? 0,
      isActive: s.isActive,
      enableHikAccess: s.enableHikAccess,
      enableRecharge: s.enableRecharge !== false,
      enableVipDiscount: s.enableVipDiscount === true,
      enableSoloAddon: s.enableSoloAddon === true,
      isChainStore: Boolean(s.isChainStore),
      platformFeePercent: Number(s.platformFeePercent) || 0,
      accessControlVendor: (s.accessControlVendor || 'hik') as AccessControlVendor,
      hikKey: s.hikKey || '',
      hikSecret: s.hikSecret || '',
      hikAccessLevelId: s.hikAccessLevelId || '',
      dahuaDeviceModel: s.dahuaDeviceModel || DAHUA_DEFAULT_DEVICE_MODEL,
      dahuaDeviceHost: s.dahuaDeviceHost || '',
      dahuaDeviceUser: s.dahuaDeviceUser || 'admin',
      dahuaDevicePassword: s.dahuaDevicePassword || '',
      dahuaHttpPort: s.dahuaHttpPort ?? 80,
      dahuaUseHttps: Boolean(s.dahuaUseHttps),
      dahuaDoorChannel: s.dahuaDoorChannel ?? 1,
      dahuaDoorIndex: s.dahuaDoorIndex ?? 0,
      dahuaDeviceSerial: s.dahuaDeviceSerial || '',
      dahuaPreBufferMinutes: s.dahuaPreBufferMinutes ?? 15,
      dahuaPostBufferMinutes: s.dahuaPostBufferMinutes ?? 15,
      dahuaEnrollPassword: s.dahuaEnrollPassword !== false,
      openApiEnabled: Boolean(s.openApiEnabled),
      openApiKey: s.openApiKey || '',
      allianceEnabled: Boolean(s.allianceEnabled),
      adminDomain: s.adminDomain || '',
      consumerDomain: s.consumerDomain || '',
      subscriptionPlan: (s.subscriptionPlan || 'starter') as SubscriptionPlan,
      brandingDisplayName: s.branding?.displayName || '',
      brandingTagline: s.branding?.tagline || '',
      brandingIntro: s.branding?.intro || '',
      brandingLogoUrl: s.branding?.logoUrl || '',
      brandingBannerUrl: s.branding?.bannerUrl || '',
      brandingGalleryImages: Array.isArray(s.branding?.galleryImages)
        ? s.branding!.galleryImages!
        : [],
      brandingPrimaryColor: s.branding?.primaryColor || '',
      enableTuyaAutomation: Boolean(s.enableTuyaAutomation),
      tuyaAccessKey: s.tuyaAccessKey || '',
      tuyaSecretKey: s.tuyaSecretKey || '',
      tuyaBaseUrl: s.tuyaBaseUrl || 'https://openapi.tuyacn.com',
      tuyaPreBufferMinutes: s.tuyaPreBufferMinutes ?? 15,
      tuyaPostBufferMinutes: s.tuyaPostBufferMinutes ?? 15,
      tuyaMergeGapMinutes: s.tuyaMergeGapMinutes ?? 0,
      premiumEnabled: Boolean(s.premiumListing?.enabled),
      premiumUntil: s.premiumListing?.until
        ? String(s.premiumListing.until).slice(0, 10)
        : '',
      premiumSortOrder: Number(s.premiumListing?.sortOrder) || 0,
      premiumBadge: s.premiumListing?.badge || '廣告',
      premiumHeadline: s.premiumListing?.headline || '',
      areaLabel: s.areaLabel || '',
      displayListPrice:
        s.displayListPrice != null && Number.isFinite(Number(s.displayListPrice))
          ? String(s.displayListPrice)
          : '',
      displayPromoPrice:
        s.displayPromoPrice != null && Number.isFinite(Number(s.displayPromoPrice))
          ? String(s.displayPromoPrice)
          : '',
      venueFacilities: venueFacilitiesFormFromStore(s.venueFacilities),
    });
    setShowForm(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setSaving(true);
      const payload = {
        name: form.name,
        slug: form.slug,
        address: form.address,
        district: form.district || null,
        phone: form.phone,
        isActive: form.isActive,
        enableHikAccess: form.enableHikAccess,
        enableRecharge: form.enableRecharge,
        enableVipDiscount: false,
        enableSoloAddon: form.enableSoloAddon,
        isChainStore: form.isChainStore,
        platformFeePercent: Number(form.platformFeePercent) || 0,
        accessControlVendor: form.enableHikAccess ? form.accessControlVendor : 'hik',
        hikKey: form.hikKey || null,
        hikSecret: form.hikSecret || null,
        hikAccessLevelId: form.hikAccessLevelId || null,
        dahuaDeviceModel: form.dahuaDeviceModel || DAHUA_DEFAULT_DEVICE_MODEL,
        dahuaDeviceHost: form.dahuaDeviceHost.trim() || null,
        dahuaDeviceUser: form.dahuaDeviceUser.trim() || 'admin',
        dahuaDevicePassword: form.dahuaDevicePassword || null,
        dahuaHttpPort: Number(form.dahuaHttpPort) || 80,
        dahuaUseHttps: form.dahuaUseHttps,
        dahuaDoorChannel: Number(form.dahuaDoorChannel) || 1,
        dahuaDoorIndex: Number(form.dahuaDoorIndex) || 0,
        dahuaDeviceSerial: form.dahuaDeviceSerial.trim() || null,
        dahuaPreBufferMinutes: Number(form.dahuaPreBufferMinutes) || 15,
        dahuaPostBufferMinutes: Number(form.dahuaPostBufferMinutes) || 15,
        dahuaEnrollPassword: form.dahuaEnrollPassword,
        enableTuyaAutomation: form.enableTuyaAutomation,
        tuyaAccessKey: form.tuyaAccessKey || null,
        tuyaSecretKey: form.tuyaSecretKey || null,
        tuyaBaseUrl: form.tuyaBaseUrl || 'https://openapi.tuyacn.com',
        tuyaPreBufferMinutes: Number(form.tuyaPreBufferMinutes) || 15,
        tuyaPostBufferMinutes: Number(form.tuyaPostBufferMinutes) || 15,
        tuyaMergeGapMinutes: Number(form.tuyaMergeGapMinutes) || 0,
        allianceEnabled: form.allianceEnabled,
        adminDomain: form.adminDomain.trim() || null,
        consumerDomain: form.consumerDomain.trim() || null,
        subscriptionPlan: form.subscriptionPlan,
        branding: {
          displayName: form.brandingDisplayName.trim(),
          tagline: form.brandingTagline.trim(),
          intro: form.brandingIntro.trim(),
          logoUrl: form.brandingLogoUrl.trim(),
          bannerUrl: form.brandingBannerUrl.trim(),
          galleryImages: form.brandingGalleryImages,
          primaryColor: form.brandingPrimaryColor.trim(),
        },
        areaLabel: form.areaLabel.trim(),
        displayListPrice:
          form.displayListPrice.trim() === '' || Number.isNaN(Number(form.displayListPrice))
            ? null
            : Number(form.displayListPrice),
        displayPromoPrice:
          form.displayPromoPrice.trim() === '' || Number.isNaN(Number(form.displayPromoPrice))
            ? null
            : Number(form.displayPromoPrice),
        venueFacilities: venueFacilitiesPayload(form.venueFacilities),
        ...(isPlatformAdmin
          ? {
              premiumListing: {
                enabled: form.premiumEnabled,
                until: form.premiumUntil
                  ? new Date(`${form.premiumUntil}T23:59:59`).toISOString()
                  : null,
                sortOrder: Number(form.premiumSortOrder) || 0,
                badge: form.premiumBadge.trim() || '廣告',
                headline: form.premiumHeadline.trim(),
              },
            }
          : {}),
      };
      if (editing) {
        await axios.put(`/stores/${editing._id}`, payload);
      } else {
        await axios.post('/stores', payload);
      }
      setShowForm(false);
      fetchStores();
    } catch (err: any) {
      alert(err.response?.data?.message || '儲存失敗');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="flex justify-center py-12">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary-600" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <div>
          <h2 className="text-2xl font-bold text-gray-900">店鋪管理</h2>
          <p className="text-gray-600">管理加盟店鋪資料、地區、門禁（HIK / 大華）與 Tuya 智能家居憑證</p>
        </div>
        {isPlatformAdmin && (
        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center gap-2 bg-primary-600 text-white px-4 py-2 rounded-lg hover:bg-primary-700"
        >
          <PlusIcon className="w-5 h-5" />
          新增店鋪
        </button>
        )}
      </div>

      <div className="bg-white rounded-lg shadow overflow-hidden">
        <table className="min-w-full divide-y divide-gray-200">
          <thead className="bg-gray-50">
            <tr>
              <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">名稱</th>
              <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">地區</th>
              <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">地址</th>
              <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">狀態</th>
              <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">充值</th>
              <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">連鎖</th>
              <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">抽成%</th>
              <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">門禁</th>
              <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">聯盟</th>
              <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">智能設備</th>
              <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase">操作</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-200">
            {stores.map((s) => (
              <tr key={s._id} className="hover:bg-gray-50">
                <td className="px-4 py-3 text-sm font-medium text-gray-900">{s.name}</td>
                <td className="px-4 py-3 text-sm text-gray-600">{s.district || '—'}</td>
                <td className="px-4 py-3 text-sm text-gray-600">{s.address}</td>
                <td className="px-4 py-3 text-sm">
                  <span className={s.isActive ? 'text-green-600' : 'text-gray-500'}>
                    {s.isActive ? '上線' : '停用'}
                  </span>
                </td>
                <td className="px-4 py-3 text-sm">
                  <span className={s.enableRecharge !== false ? 'text-green-600' : 'text-gray-500'}>
                    {s.enableRecharge !== false ? '開放' : '關閉'}
                  </span>
                </td>
                <td className="px-4 py-3 text-sm">
                  {s.isChainStore ? (
                    <span className="text-indigo-600">連鎖</span>
                  ) : (
                    <span className="text-gray-400">—</span>
                  )}
                </td>
                <td className="px-4 py-3 text-sm text-gray-700">
                  {Number(s.platformFeePercent) > 0 ? `${s.platformFeePercent}%` : '—'}
                </td>
                <td className="px-4 py-3 text-sm">
                  {accessControlVendorLabel(s.enableHikAccess, s.accessControlVendor)}
                </td>
                <td className="px-4 py-3 text-sm">
                  <div className="flex flex-col gap-0.5">
                    {s.allianceEnabled ? (
                      <span className="text-amber-600">PickCourt</span>
                    ) : (
                      <span className="text-gray-400">—</span>
                    )}
                    {s.premiumListing?.enabled && (
                      <span className="text-xs font-medium text-pickcourt-gold-dark">Premium</span>
                    )}
                  </div>
                </td>
                <td className="px-4 py-3 text-sm">
                  {s.enableTuyaAutomation
                    ? `Tuya · ${s.tuyaZones?.length || 0} 控制區`
                    : '—'}
                </td>
                <td className="px-4 py-3 text-right space-x-2">
                  {isPlatformAdmin && (
                    <Link
                      to={`/admin-v2?tab=tenant-staff&storeId=${s._id}`}
                      className="text-amber-700 hover:text-amber-900 text-sm inline-flex items-center gap-1"
                      title="管理此店登入帳號"
                    >
                      <KeyIcon className="w-4 h-4" />
                      登入帳號
                    </Link>
                  )}
                  {s.enableTuyaAutomation && (
                    <button
                      type="button"
                      onClick={() => setZonesStore(s)}
                      className="text-violet-600 hover:text-violet-800 text-sm"
                    >
                      控制區
                    </button>
                  )}
                  <button type="button" onClick={() => openEdit(s)} className="text-indigo-600 hover:text-indigo-800">
                    <PencilIcon className="w-5 h-5 inline" />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {showForm && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-lg p-6 w-full max-w-xl max-h-[90vh] overflow-y-auto">
            <h3 className="text-lg font-semibold mb-4">{editing ? '編輯店鋪' : '新增店鋪'}</h3>
            <form onSubmit={handleSubmit} className="space-y-3">
              <input className="w-full border rounded-md px-3 py-2" placeholder="名稱 *" required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
              <input className="w-full border rounded-md px-3 py-2" placeholder="slug *" required value={form.slug} onChange={(e) => setForm({ ...form, slug: e.target.value })} />
              <input className="w-full border rounded-md px-3 py-2" placeholder="地址 *" required value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} />
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">地區 *</label>
                <select
                  className="w-full border rounded-md px-3 py-2"
                  required
                  value={form.district}
                  onChange={(e) => setForm({ ...form, district: e.target.value })}
                >
                  <option value="">請選擇香港 18 區</option>
                  {HK_DISTRICTS.map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>
                <p className="mt-1 text-xs text-gray-500">用於 PickCourt 聯盟地區搜尋</p>
              </div>
              <input
                className="w-full border rounded-md px-3 py-2"
                placeholder="大概位置（列表用，例：觀塘工廈帶）"
                maxLength={60}
                value={form.areaLabel}
                onChange={(e) => setForm({ ...form, areaLabel: e.target.value })}
              />
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="number"
                  min={0}
                  className="w-full border rounded-md px-3 py-2"
                  placeholder="正價 HK$/小時起"
                  value={form.displayListPrice}
                  onChange={(e) => setForm({ ...form, displayListPrice: e.target.value })}
                />
                <input
                  type="number"
                  min={0}
                  className="w-full border rounded-md px-3 py-2"
                  placeholder="優惠價 HK$/小時起"
                  value={form.displayPromoPrice}
                  onChange={(e) => setForm({ ...form, displayPromoPrice: e.target.value })}
                />
              </div>
              <input className="w-full border rounded-md px-3 py-2" placeholder="電話" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" checked={form.isActive} onChange={(e) => setForm({ ...form, isActive: e.target.checked })} />
                上線（用戶可見）
              </label>
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={form.enableRecharge}
                  onChange={(e) => setForm({ ...form, enableRecharge: e.target.checked })}
                />
                開放會員充值（該店積分）
              </label>
              <p className="text-xs text-gray-500 -mt-1">
                關閉後會員無法自助充值到此店；平台充值與管理員手動充值不受影響。
              </p>
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={false}
                  disabled
                  readOnly
                />
                VIP 8 折（已停用）
              </label>
              <p className="text-xs text-gray-500 -mt-1">
                PickCourt 結帳已全面停用 VIP 8 折。請喺「編輯時段價格」自填正價／優惠價（唔填優惠＝收正價）。
              </p>
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={form.enableSoloAddon}
                  onChange={(e) => setForm({ ...form, enableSoloAddon: e.target.checked })}
                />
                開放單人場加購（額外服務）
              </label>
              <p className="text-xs text-gray-500 -mt-1">
                關閉時確認預約頁唔顯示「同時租用單人場」。
              </p>
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={form.isChainStore}
                  onChange={(e) => setForm({ ...form, isChainStore: e.target.checked })}
                />
                連鎖店（用戶管理可看全部會員）
              </label>
              <p className="text-xs text-gray-500 -mt-1">
                一般店只能看到曾在本店預約過的用戶；連鎖店不受此限。
              </p>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">平台收取費 %</label>
                <input
                  type="number"
                  min={0}
                  max={100}
                  step={0.1}
                  className="w-full border rounded-md px-3 py-2"
                  value={form.platformFeePercent}
                  onChange={(e) =>
                    setForm({ ...form, platformFeePercent: parseFloat(e.target.value) || 0 })
                  }
                />
                <p className="mt-1 text-xs text-gray-500">
                  套用於「店充值」與「積分預約場地」；入店金額為扣費後淨額。0 = 不抽成。
                </p>
              </div>
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" checked={form.enableHikAccess} onChange={(e) => setForm({ ...form, enableHikAccess: e.target.checked })} />
                啟用門禁（HIK / 大華）
              </label>
              {form.enableHikAccess && (
                <>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">門禁廠商</label>
                    <select
                      className="w-full border rounded-md px-3 py-2 text-sm"
                      value={form.accessControlVendor}
                      onChange={(e) =>
                        setForm({ ...form, accessControlVendor: e.target.value as AccessControlVendor })
                      }
                    >
                      {ACCESS_CONTROL_VENDORS.map((v) => (
                        <option key={v.value} value={v.value}>
                          {v.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  {form.accessControlVendor === 'hik' ? (
                    <>
                      <input className="w-full border rounded-md px-3 py-2 text-sm" placeholder="HIK App Key（留空用全域 .env）" value={form.hikKey} onChange={(e) => setForm({ ...form, hikKey: e.target.value })} />
                      <input className="w-full border rounded-md px-3 py-2 text-sm" placeholder="HIK Secret" value={form.hikSecret} onChange={(e) => setForm({ ...form, hikSecret: e.target.value })} />
                      <input className="w-full border rounded-md px-3 py-2 text-sm" placeholder="HIK Access Level ID" value={form.hikAccessLevelId} onChange={(e) => setForm({ ...form, hikAccessLevelId: e.target.value })} />
                    </>
                  ) : (
                    <>
                      <input
                        className="w-full border rounded-md px-3 py-2 text-sm bg-slate-50"
                        placeholder="設備型號"
                        value={form.dahuaDeviceModel}
                        onChange={(e) => setForm({ ...form, dahuaDeviceModel: e.target.value })}
                      />
                      <p className="text-xs text-gray-500">
                        本機 CGI + HTTP 自動上傳（無需 DSS）。Webhook：
                        <code className="mx-1">/api/dahua/hook</code>
                        或加 slug。PickCourt server 必須能連到設備 IP。
                      </p>
                      <input
                        className="w-full border rounded-md px-3 py-2 text-sm"
                        placeholder="設備 IP / Hostname（例 192.168.8.250）"
                        value={form.dahuaDeviceHost}
                        onChange={(e) => setForm({ ...form, dahuaDeviceHost: e.target.value })}
                      />
                      <div className="grid grid-cols-2 gap-2">
                        <input
                          className="w-full border rounded-md px-3 py-2 text-sm"
                          placeholder="HTTP Port"
                          type="number"
                          value={form.dahuaHttpPort}
                          onChange={(e) => setForm({ ...form, dahuaHttpPort: Number(e.target.value) || 80 })}
                        />
                        <label className="flex items-center gap-2 text-sm px-1">
                          <input
                            type="checkbox"
                            checked={form.dahuaUseHttps}
                            onChange={(e) => setForm({ ...form, dahuaUseHttps: e.target.checked })}
                          />
                          HTTPS
                        </label>
                      </div>
                      <input
                        className="w-full border rounded-md px-3 py-2 text-sm"
                        placeholder="設備帳號（預設 admin）"
                        value={form.dahuaDeviceUser}
                        onChange={(e) => setForm({ ...form, dahuaDeviceUser: e.target.value })}
                      />
                      <input
                        className="w-full border rounded-md px-3 py-2 text-sm"
                        placeholder="設備密碼"
                        type="password"
                        autoComplete="new-password"
                        value={form.dahuaDevicePassword}
                        onChange={(e) => setForm({ ...form, dahuaDevicePassword: e.target.value })}
                      />
                      <input
                        className="w-full border rounded-md px-3 py-2 text-sm"
                        placeholder="設備序號 SN（例 BK0EAD2PAJ61681）"
                        value={form.dahuaDeviceSerial}
                        onChange={(e) => setForm({ ...form, dahuaDeviceSerial: e.target.value })}
                      />
                      <div className="grid grid-cols-2 gap-2">
                        <input
                          className="w-full border rounded-md px-3 py-2 text-sm"
                          placeholder="openDoor channel"
                          type="number"
                          value={form.dahuaDoorChannel}
                          onChange={(e) =>
                            setForm({ ...form, dahuaDoorChannel: Number(e.target.value) || 1 })
                          }
                        />
                        <input
                          className="w-full border rounded-md px-3 py-2 text-sm"
                          placeholder="Doors 索引"
                          type="number"
                          value={form.dahuaDoorIndex}
                          onChange={(e) =>
                            setForm({ ...form, dahuaDoorIndex: Number(e.target.value) || 0 })
                          }
                        />
                      </div>
                      <p className="text-xs text-gray-500">
                        通常 channel=1、Doors 索引=0（此型號）。預熱／緩衝分鐘：
                      </p>
                      <div className="grid grid-cols-2 gap-2">
                        <input
                          className="w-full border rounded-md px-3 py-2 text-sm"
                          placeholder="開場前分鐘"
                          type="number"
                          value={form.dahuaPreBufferMinutes}
                          onChange={(e) =>
                            setForm({
                              ...form,
                              dahuaPreBufferMinutes: Number(e.target.value) || 15,
                            })
                          }
                        />
                        <input
                          className="w-full border rounded-md px-3 py-2 text-sm"
                          placeholder="完場後分鐘"
                          type="number"
                          value={form.dahuaPostBufferMinutes}
                          onChange={(e) =>
                            setForm({
                              ...form,
                              dahuaPostBufferMinutes: Number(e.target.value) || 15,
                            })
                          }
                        />
                      </div>
                      <label className="flex items-center gap-2 text-sm">
                        <input
                          type="checkbox"
                          checked={form.dahuaEnrollPassword}
                          onChange={(e) => setForm({ ...form, dahuaEnrollPassword: e.target.checked })}
                        />
                        預約時寫入限時密碼（後備；主路徑為掃 QR）
                      </label>
                    </>
                  )}
                </>
              )}
              <hr className="border-gray-200" />
              {isPlatformAdmin && (
              <>
              <p className="text-sm font-medium text-gray-800 pt-2">PickCourt 加盟 / SaaS</p>
              <p className="text-xs text-gray-500">
                僅加盟聯盟的店鋪可使用 SaaS 多租戶後台、員工權限與自訂域名。
              </p>
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={form.allianceEnabled}
                  onChange={(e) => setForm({ ...form, allianceEnabled: e.target.checked })}
                />
                加盟 PickCourt 聯盟（SaaS + 對外預約搜尋）
              </label>
              <select
                className="w-full border rounded-md px-3 py-2 text-sm"
                value={form.subscriptionPlan}
                onChange={(e) => setForm({ ...form, subscriptionPlan: e.target.value as SubscriptionPlan })}
              >
                <option value="starter">Starter</option>
                <option value="pro">Pro</option>
                <option value="enterprise">Enterprise</option>
              </select>
              <input
                className="w-full border rounded-md px-3 py-2 text-sm"
                placeholder="後台域名 admin.lck.pickcourt.hk"
                value={form.adminDomain}
                onChange={(e) => setForm({ ...form, adminDomain: e.target.value })}
              />
              <input
                className="w-full border rounded-md px-3 py-2 text-sm"
                placeholder="前台域名（可選）lck.pickcourt.hk"
                value={form.consumerDomain}
                onChange={(e) => setForm({ ...form, consumerDomain: e.target.value })}
              />
              <hr className="border-gray-200" />
              <p className="text-sm font-medium text-gray-800">PickCourt Premium（付費廣告）</p>
              <p className="text-xs text-gray-500">
                啟用後會出現在首頁 Premium 橫滑，並於搜尋結果顯示廣告標籤。
              </p>
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={form.premiumEnabled}
                  onChange={(e) => setForm({ ...form, premiumEnabled: e.target.checked })}
                />
                啟用 Premium 廣告位
              </label>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-xs text-gray-600 mb-1">到期日（可空＝長期）</label>
                  <input
                    type="date"
                    className="w-full border rounded-md px-3 py-2 text-sm"
                    value={form.premiumUntil}
                    onChange={(e) => setForm({ ...form, premiumUntil: e.target.value })}
                  />
                </div>
                <div>
                  <label className="block text-xs text-gray-600 mb-1">排序（細→前）</label>
                  <input
                    type="number"
                    className="w-full border rounded-md px-3 py-2 text-sm"
                    value={form.premiumSortOrder}
                    onChange={(e) =>
                      setForm({ ...form, premiumSortOrder: parseInt(e.target.value, 10) || 0 })
                    }
                  />
                </div>
              </div>
              <input
                className="w-full border rounded-md px-3 py-2 text-sm"
                placeholder="標籤（預設：廣告）"
                value={form.premiumBadge}
                onChange={(e) => setForm({ ...form, premiumBadge: e.target.value })}
              />
              <input
                className="w-full border rounded-md px-3 py-2 text-sm"
                placeholder="廣告一句話／優惠標"
                value={form.premiumHeadline}
                onChange={(e) => setForm({ ...form, premiumHeadline: e.target.value })}
              />
              </>
              )}
              <p className="text-sm font-medium text-gray-800">店鋪品牌</p>
              <input
                className="w-full border rounded-md px-3 py-2 text-sm"
                placeholder="品牌顯示名稱"
                value={form.brandingDisplayName}
                onChange={(e) => setForm({ ...form, brandingDisplayName: e.target.value })}
              />
              <input
                className="w-full border rounded-md px-3 py-2 text-sm"
                placeholder="品牌標語"
                value={form.brandingTagline}
                onChange={(e) => setForm({ ...form, brandingTagline: e.target.value })}
              />
              <textarea
                rows={4}
                className="w-full border rounded-md px-3 py-2 text-sm"
                placeholder="店鋪介紹（公開頁顯示）"
                value={form.brandingIntro}
                onChange={(e) => setForm({ ...form, brandingIntro: e.target.value })}
              />
              <div className="border border-gray-200 rounded-lg p-3 bg-slate-50">
                <VenueFacilitiesEditor
                  value={form.venueFacilities}
                  onChange={(venueFacilities) => setForm({ ...form, venueFacilities })}
                />
              </div>
              {editing && (
                <StoreBannerField
                  storeId={editing._id}
                  bannerUrl={form.brandingBannerUrl}
                  onBannerUrlChange={(url) => setForm({ ...form, brandingBannerUrl: url })}
                />
              )}
              {!editing && (
                <input
                  className="w-full border rounded-md px-3 py-2 text-sm"
                  placeholder="Banner URL（建立後可上傳）"
                  value={form.brandingBannerUrl}
                  onChange={(e) => setForm({ ...form, brandingBannerUrl: e.target.value })}
                />
              )}
              {editing ? (
                <StoreGalleryField
                  storeId={editing._id}
                  galleryImages={form.brandingGalleryImages}
                  onGalleryChange={(urls) => setForm({ ...form, brandingGalleryImages: urls })}
                />
              ) : (
                <p className="text-xs text-gray-500">公開頁圖片列表：建立店鋪後可上傳（最多 12 張）</p>
              )}
              {editing && (
                <StoreLogoField
                  storeId={editing._id}
                  logoUrl={form.brandingLogoUrl}
                  onLogoUrlChange={(url) => setForm({ ...form, brandingLogoUrl: url })}
                />
              )}
              {!editing && (
                <input
                  className="w-full border rounded-md px-3 py-2 text-sm"
                  placeholder="Logo URL（建立後可上傳）"
                  value={form.brandingLogoUrl}
                  onChange={(e) => setForm({ ...form, brandingLogoUrl: e.target.value })}
                />
              )}
              <input
                className="w-full border rounded-md px-3 py-2 text-sm"
                placeholder="主色（例 #0f1f3d）"
                value={form.brandingPrimaryColor}
                onChange={(e) => setForm({ ...form, brandingPrimaryColor: e.target.value })}
              />
              <hr className="border-gray-200" />
              <p className="text-sm font-medium text-gray-800">Tuya 智能家居（店鋪級 API 憑證）</p>
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" checked={form.enableTuyaAutomation} onChange={(e) => setForm({ ...form, enableTuyaAutomation: e.target.checked })} />
                啟用 Tuya 自動燈控
              </label>
              {form.enableTuyaAutomation && (
                <>
                  <select
                    className="w-full border rounded-md px-3 py-2 text-sm"
                    value={form.tuyaBaseUrl}
                    onChange={(e) => setForm({ ...form, tuyaBaseUrl: e.target.value })}
                  >
                    {TUYA_BASE_URL_OPTIONS.map((o) => (
                      <option key={o.value} value={o.value}>{o.label}</option>
                    ))}
                  </select>
                  <input className="w-full border rounded-md px-3 py-2 text-sm" placeholder="Tuya Access ID（留空用 .env TUYA_ACCESS_KEY）" value={form.tuyaAccessKey} onChange={(e) => setForm({ ...form, tuyaAccessKey: e.target.value })} />
                  <input className="w-full border rounded-md px-3 py-2 text-sm" placeholder="Tuya Access Secret" value={form.tuyaSecretKey} onChange={(e) => setForm({ ...form, tuyaSecretKey: e.target.value })} />
                  <div className="grid grid-cols-3 gap-2 text-sm">
                    <div>
                      <label className="block text-xs text-gray-500 mb-1">預熱（分）</label>
                      <input type="number" min={0} max={120} className="w-full border rounded-md px-2 py-1.5" value={form.tuyaPreBufferMinutes} onChange={(e) => setForm({ ...form, tuyaPreBufferMinutes: Number(e.target.value) })} />
                    </div>
                    <div>
                      <label className="block text-xs text-gray-500 mb-1">緩衝（分）</label>
                      <input type="number" min={0} max={120} className="w-full border rounded-md px-2 py-1.5" value={form.tuyaPostBufferMinutes} onChange={(e) => setForm({ ...form, tuyaPostBufferMinutes: Number(e.target.value) })} />
                    </div>
                    <div>
                      <label className="block text-xs text-gray-500 mb-1">合併空隙（分）</label>
                      <input type="number" min={0} max={60} className="w-full border rounded-md px-2 py-1.5" value={form.tuyaMergeGapMinutes} onChange={(e) => setForm({ ...form, tuyaMergeGapMinutes: Number(e.target.value) })} />
                    </div>
                  </div>
                  <p className="text-xs text-gray-500">預熱／緩衝／合併參數供自動排程使用；儲存後於列表點「控制區」綁定設備與場地。</p>
                </>
              )}
              <div className="flex gap-2 pt-2">
                <button type="button" onClick={() => setShowForm(false)} className="flex-1 py-2 border rounded-md">取消</button>
                <button type="submit" disabled={saving} className="flex-1 py-2 bg-primary-600 text-white rounded-md disabled:opacity-50">
                  {saving ? '儲存中…' : '儲存'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <StoreTuyaZonesModal
        storeId={zonesStore?._id || ''}
        storeName={zonesStore?.name || ''}
        isOpen={!!zonesStore}
        onClose={() => setZonesStore(null)}
        onSaved={fetchStores}
      />
    </div>
  );
};

export default StoreManagement;
