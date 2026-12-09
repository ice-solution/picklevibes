import React, { useEffect, useRef, useState } from 'react';
import axios from 'axios';
import { useStoreAdmin } from '../../contexts/StoreAdminContext';
import { useAuth } from '../../contexts/AuthContext';
import { HK_DISTRICTS } from '../../constants/hkDistricts';
import StoreLogoField from './StoreLogoField';
import StoreBannerField from './StoreBannerField';
import {
  DEFAULT_CANCELLATION_LINES,
  DEFAULT_IMPORTANT_REMINDERS_LINES,
  DEFAULT_USAGE_NOTICE,
} from '../../utils/storeBookingPolicies';
import VenueFacilitiesEditor, {
  emptyVenueFacilitiesForm,
  venueFacilitiesFormFromStore,
  venueFacilitiesPayload,
  type VenueFacilitiesFormState,
} from './VenueFacilitiesEditor';
import StoreGalleryField from './StoreGalleryField';

const DEFAULT_REVIEW_CATEGORIES = [
  { key: 'court', label: '場地質素', score: '' as string | number },
  { key: 'lighting', label: '燈光', score: '' as string | number },
  { key: 'facilities', label: '設施', score: '' as string | number },
  { key: 'service', label: '服務', score: '' as string | number },
  { key: 'location', label: '交通位置', score: '' as string | number },
];

const StoreIntroSettings: React.FC = () => {
  const { store, refresh } = useStoreAdmin();
  const { user } = useAuth();
  const isPlatformAdmin = user?.isPlatformAdmin || user?.role === 'admin';
  const [saving, setSaving] = useState(false);
  const hydratedStoreIdRef = useRef<string | null>(null);
  const [form, setForm] = useState({
    name: '',
    phone: '',
    address: '',
    latitude: '',
    longitude: '',
    district: '',
    areaLabel: '',
    displayListPrice: '',
    displayPromoPrice: '',
    brandingDisplayName: '',
    brandingTagline: '',
    brandingIntro: '',
    brandingLogoUrl: '',
    brandingBannerUrl: '',
    brandingGalleryImages: [] as string[],
    brandingPrimaryColor: '',
    cancellationText: '',
    importantRemindersText: '',
    usageNoticeText: '',
    reviewOverallScore: '' as string | number,
    reviewOverallLabel: '',
    reviewSummaryText: '',
    reviewCategories: DEFAULT_REVIEW_CATEGORIES,
    venueFacilities: emptyVenueFacilitiesForm() as VenueFacilitiesFormState,
  });

  useEffect(() => {
    if (!store) return;
    // 上傳 banner／logo 會 refresh store；唔好整表重置，以免沖掉未儲存文字
    if (hydratedStoreIdRef.current === store._id) {
      setForm((prev) => ({
        ...prev,
        brandingLogoUrl: store.branding?.logoUrl || prev.brandingLogoUrl,
        brandingBannerUrl: store.branding?.bannerUrl || prev.brandingBannerUrl,
        brandingGalleryImages: store.branding?.galleryImages || prev.brandingGalleryImages,
      }));
      return;
    }
    hydratedStoreIdRef.current = store._id;
    const existingCats = store.playerReviews?.categories || [];
    const reviewCategories = DEFAULT_REVIEW_CATEGORIES.map((def) => {
      const found = existingCats.find((c) => c.key === def.key || c.label === def.label);
      return {
        ...def,
        score: found?.score != null ? found.score : '',
      };
    });
    setForm({
      name: store.name || '',
      phone: store.phone || '',
      address: store.address || '',
      latitude:
        store.latitude != null && Number.isFinite(Number(store.latitude))
          ? String(store.latitude)
          : '',
      longitude:
        store.longitude != null && Number.isFinite(Number(store.longitude))
          ? String(store.longitude)
          : '',
      district: store.district || '',
      areaLabel: store.areaLabel || '',
      displayListPrice:
        store.displayListPrice != null && Number.isFinite(Number(store.displayListPrice))
          ? String(store.displayListPrice)
          : '',
      displayPromoPrice:
        store.displayPromoPrice != null && Number.isFinite(Number(store.displayPromoPrice))
          ? String(store.displayPromoPrice)
          : '',
      brandingDisplayName: store.branding?.displayName || '',
      brandingTagline: store.branding?.tagline || '',
      brandingIntro: store.branding?.intro || '',
      brandingLogoUrl: store.branding?.logoUrl || '',
      brandingBannerUrl: store.branding?.bannerUrl || '',
      brandingGalleryImages: Array.isArray(store.branding?.galleryImages)
        ? store.branding!.galleryImages!
        : [],
      brandingPrimaryColor: store.branding?.primaryColor || '',
      cancellationText:
        store.bookingPolicies?.cancellationText || DEFAULT_CANCELLATION_LINES.join('\n'),
      importantRemindersText:
        store.bookingPolicies?.importantRemindersText ||
        DEFAULT_IMPORTANT_REMINDERS_LINES.join('\n'),
      usageNoticeText: store.bookingPolicies?.usageNoticeText || DEFAULT_USAGE_NOTICE,
      reviewOverallScore:
        store.playerReviews?.overallScore != null ? store.playerReviews.overallScore : '',
      reviewOverallLabel: store.playerReviews?.overallLabel || '',
      reviewSummaryText: store.playerReviews?.summaryText || '',
      reviewCategories,
      venueFacilities: venueFacilitiesFormFromStore(store.venueFacilities),
    });
  }, [store]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!store?._id) return;
    setSaving(true);
    try {
      const categories = form.reviewCategories
        .map((c) => ({
          key: c.key,
          label: c.label,
          score: c.score === '' ? null : Number(c.score),
        }))
        .filter((c) => c.score != null && Number.isFinite(c.score));
      const overall =
        form.reviewOverallScore === '' ? null : Number(form.reviewOverallScore);
      const listPrice =
        form.displayListPrice.trim() === '' ? null : Number(form.displayListPrice);
      const promoPrice =
        form.displayPromoPrice.trim() === '' ? null : Number(form.displayPromoPrice);
      const lat =
        form.latitude.trim() === '' ? null : Number(form.latitude);
      const lng =
        form.longitude.trim() === '' ? null : Number(form.longitude);
      await axios.put(`/stores/${store._id}`, {
        name: form.name,
        phone: form.phone,
        address: form.address,
        latitude: lat != null && Number.isFinite(lat) ? lat : null,
        longitude: lng != null && Number.isFinite(lng) ? lng : null,
        district: form.district || null,
        areaLabel: form.areaLabel.trim(),
        displayListPrice:
          listPrice != null && Number.isFinite(listPrice) ? listPrice : null,
        displayPromoPrice:
          promoPrice != null && Number.isFinite(promoPrice) ? promoPrice : null,
        branding: {
          displayName: form.brandingDisplayName.trim(),
          tagline: form.brandingTagline.trim(),
          intro: form.brandingIntro.trim(),
          logoUrl: form.brandingLogoUrl.trim(),
          bannerUrl: form.brandingBannerUrl.trim(),
          galleryImages: form.brandingGalleryImages,
          primaryColor: form.brandingPrimaryColor.trim(),
        },
        bookingPolicies: {
          cancellationText: form.cancellationText.trim(),
          importantRemindersText: form.importantRemindersText.trim(),
          usageNoticeText: form.usageNoticeText.trim(),
        },
        playerReviews: {
          overallScore: overall != null && Number.isFinite(overall) ? overall : null,
          overallLabel: form.reviewOverallLabel.trim(),
          summaryText: form.reviewSummaryText.trim(),
          categories,
          categorySummaries: store.playerReviews?.categorySummaries || [],
          updatedAt: new Date().toISOString(),
        },
        venueFacilities: venueFacilitiesPayload(form.venueFacilities),
      });
      await refresh();
      alert('已儲存');
    } catch (err: unknown) {
      const e2 = err as { response?: { data?: { message?: string } } };
      alert(e2.response?.data?.message || '儲存失敗');
    } finally {
      setSaving(false);
    }
  };

  if (!store) return <div className="text-gray-500">載入店鋪資料中…</div>;

  return (
    <div className="max-w-2xl space-y-6">
      <div>
        <h2 className="text-xl font-bold text-gray-900">店鋪介紹與設定</h2>
        <p className="text-sm text-gray-500 mt-1">
          Slug：<code className="bg-gray-100 px-1 rounded">{store.slug}</code>
          {isPlatformAdmin ? '（平台管理員可於「店鋪管理」修改 slug／聯盟設定）' : ''}
        </p>
      </div>

      <form onSubmit={handleSave} className="space-y-4 bg-white rounded-xl border border-gray-200 p-6">
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">店鋪名稱</label>
          <input className="w-full border rounded-md px-3 py-2" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
        </div>
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">地區</label>
          <select className="w-full border rounded-md px-3 py-2" value={form.district} onChange={(e) => setForm({ ...form, district: e.target.value })} required>
            <option value="">請選擇</option>
            {HK_DISTRICTS.map((d) => (
              <option key={d} value={d}>{d}</option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">詳細地址</label>
          <input className="w-full border rounded-md px-3 py-2" value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} required />
          <p className="mt-1 text-xs text-gray-500">只顯示於店詳情頁；列表／搜尋卡唔會出街門牌。</p>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">緯度（選填）</label>
            <input
              type="number"
              step="any"
              className="w-full border rounded-md px-3 py-2"
              placeholder="22.3193"
              value={form.latitude}
              onChange={(e) => setForm({ ...form, latitude: e.target.value })}
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">經度（選填）</label>
            <input
              type="number"
              step="any"
              className="w-full border rounded-md px-3 py-2"
              placeholder="114.1694"
              value={form.longitude}
              onChange={(e) => setForm({ ...form, longitude: e.target.value })}
            />
          </div>
          <p className="col-span-2 text-xs text-gray-500">用於聯盟搜尋按距離排序；可不填。</p>
        </div>
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">大概位置（公開列表用）</label>
          <input
            className="w-full border rounded-md px-3 py-2"
            value={form.areaLabel}
            onChange={(e) => setForm({ ...form, areaLabel: e.target.value })}
            placeholder="例如：觀塘工廈帶、近牛頭角站"
            maxLength={60}
          />
          <p className="mt-1 text-xs text-gray-500">留空則列表只顯示地區名稱。</p>
        </div>
        <div className="grid sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">正價（HK$／小時起）</label>
            <input
              type="number"
              min={0}
              className="w-full border rounded-md px-3 py-2"
              value={form.displayListPrice}
              onChange={(e) => setForm({ ...form, displayListPrice: e.target.value })}
              placeholder="例如 280"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">優惠價（HK$／小時起）</label>
            <input
              type="number"
              min={0}
              className="w-full border rounded-md px-3 py-2"
              value={form.displayPromoPrice}
              onChange={(e) => setForm({ ...form, displayPromoPrice: e.target.value })}
              placeholder="例如 200"
            />
          </div>
        </div>
        <p className="text-xs text-gray-500 -mt-2">
          店卡／公開頁展示用。真正結帳價請喺「場地管理 → 編輯時段價格」填正價／優惠價（唔填優惠＝收正價）。平台已停用 VIP 8 折。
        </p>
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">電話</label>
          <input className="w-full border rounded-md px-3 py-2" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
        </div>
        <hr />
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">品牌顯示名稱</label>
          <input className="w-full border rounded-md px-3 py-2" value={form.brandingDisplayName} onChange={(e) => setForm({ ...form, brandingDisplayName: e.target.value })} />
        </div>
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">標語（一句話）</label>
          <input className="w-full border rounded-md px-3 py-2" value={form.brandingTagline} onChange={(e) => setForm({ ...form, brandingTagline: e.target.value })} />
        </div>
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">店鋪介紹</label>
          <textarea
            rows={5}
            className="w-full border rounded-md px-3 py-2"
            value={form.brandingIntro}
            onChange={(e) => setForm({ ...form, brandingIntro: e.target.value })}
            placeholder="場地特色、交通、設施說明…"
          />
          <p className="mt-1 text-xs text-gray-500">顯示於公開店鋪頁「場地介紹」區塊</p>
        </div>

        <hr />
        <VenueFacilitiesEditor
          value={form.venueFacilities}
          onChange={(venueFacilities) => setForm({ ...form, venueFacilities })}
        />

        <StoreBannerField
          storeId={store._id}
          bannerUrl={form.brandingBannerUrl}
          onBannerUrlChange={(url) => setForm({ ...form, brandingBannerUrl: url })}
          onUploaded={refresh}
        />
        <StoreGalleryField
          storeId={store._id}
          galleryImages={form.brandingGalleryImages}
          onGalleryChange={(urls) => setForm({ ...form, brandingGalleryImages: urls })}
          onUploaded={refresh}
        />
        <StoreLogoField
          storeId={store._id}
          logoUrl={form.brandingLogoUrl}
          onLogoUrlChange={(url) => setForm({ ...form, brandingLogoUrl: url })}
          onUploaded={refresh}
        />
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">品牌主色</label>
          <div className="flex items-center gap-3">
            <input
              type="color"
              className="h-10 w-14 rounded border border-gray-300 cursor-pointer"
              value={form.brandingPrimaryColor || '#0f1f3d'}
              onChange={(e) => setForm({ ...form, brandingPrimaryColor: e.target.value })}
            />
            <input
              className="flex-1 border rounded-md px-3 py-2"
              placeholder="#0f1f3d"
              value={form.brandingPrimaryColor}
              onChange={(e) => setForm({ ...form, brandingPrimaryColor: e.target.value })}
            />
          </div>
        </div>

        <hr />
        <h3 className="text-base font-semibold text-gray-900">預約政策（顯示於確認頁／電郵）</h3>
        <p className="text-xs text-gray-500 -mt-2">每行一條；留空儲存後系統會用預設文案。</p>
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">取消及惡劣天氣政策</label>
          <textarea
            rows={5}
            className="w-full border rounded-md px-3 py-2 text-sm"
            value={form.cancellationText}
            onChange={(e) => setForm({ ...form, cancellationText: e.target.value })}
          />
        </div>
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">重要提醒</label>
          <textarea
            rows={4}
            className="w-full border rounded-md px-3 py-2 text-sm"
            value={form.importantRemindersText}
            onChange={(e) => setForm({ ...form, importantRemindersText: e.target.value })}
          />
        </div>
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">場地使用須知（確認預約前彈窗）</label>
          <textarea
            rows={4}
            className="w-full border rounded-md px-3 py-2 text-sm"
            value={form.usageNoticeText}
            onChange={(e) => setForm({ ...form, usageNoticeText: e.target.value })}
          />
        </div>

        <hr />
        <h3 className="text-base font-semibold text-gray-900">球員評價（店主／Admin 填寫）</h3>
        <p className="text-xs text-gray-500 -mt-2">
          用戶只可瀏覽；會員自行評分日後再開。留空總分與分類則公開頁不顯示此區塊。
        </p>
        <div className="grid sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">總分（0–10）</label>
            <input
              type="number"
              min={0}
              max={10}
              step={0.1}
              className="w-full border rounded-md px-3 py-2"
              value={form.reviewOverallScore}
              onChange={(e) => setForm({ ...form, reviewOverallScore: e.target.value })}
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">總分標籤</label>
            <input
              className="w-full border rounded-md px-3 py-2"
              placeholder="例如：非常好"
              value={form.reviewOverallLabel}
              onChange={(e) => setForm({ ...form, reviewOverallLabel: e.target.value })}
            />
          </div>
        </div>
        <div className="space-y-2">
          {form.reviewCategories.map((cat, idx) => (
            <div key={cat.key} className="flex items-center gap-3">
              <span className="w-24 text-sm text-gray-700 shrink-0">{cat.label}</span>
              <input
                type="number"
                min={0}
                max={10}
                step={0.1}
                className="flex-1 border rounded-md px-3 py-2"
                placeholder="分數"
                value={cat.score}
                onChange={(e) => {
                  const next = [...form.reviewCategories];
                  next[idx] = { ...cat, score: e.target.value };
                  setForm({ ...form, reviewCategories: next });
                }}
              />
            </div>
          ))}
        </div>
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">評價摘要</label>
          <textarea
            rows={4}
            className="w-full border rounded-md px-3 py-2 text-sm"
            value={form.reviewSummaryText}
            onChange={(e) => setForm({ ...form, reviewSummaryText: e.target.value })}
            placeholder="綜合球員／店方整理的評價重點…"
          />
        </div>

        <button type="submit" disabled={saving} className="bg-primary-600 text-white px-6 py-2 rounded-lg hover:bg-primary-700 disabled:opacity-50">
          {saving ? '儲存中…' : '儲存設定'}
        </button>
      </form>

      <p className="text-sm text-gray-500">
        公開介紹頁：
        <a href={`/${store.slug}`} target="_blank" rel="noreferrer" className="text-primary-600 hover:underline ml-1">
          /{store.slug}
        </a>
      </p>
    </div>
  );
};

export default StoreIntroSettings;
