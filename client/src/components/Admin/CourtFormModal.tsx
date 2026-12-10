import React, { useEffect, useMemo, useState } from 'react';
import axios from 'axios';
import { PlusIcon, TrashIcon, XMarkIcon } from '@heroicons/react/24/outline';
import { getDefaultSlotsForCourtType } from '../../constants/courtPricing';
import type { CourtExtraKind, CourtExtraUnit } from '../../utils/courtExtraServices';

export interface StoreOption {
  _id: string;
  name: string;
}

interface ExtraDraft {
  key: string;
  _id?: string;
  title: string;
  price: string;
  unit: CourtExtraUnit;
  kind: CourtExtraKind;
  targetCourtId: string;
  isActive: boolean;
}

interface CourtForForm {
  _id: string;
  name: string;
  number: number | string;
  type: string;
  description?: string;
  capacity: number;
  store?: string | { _id: string; name?: string };
  extraServices?: Array<{
    _id?: string;
    title?: string;
    name?: string;
    price?: number;
    unit?: CourtExtraUnit;
    kind?: CourtExtraKind;
    targetCourt?: string | { _id: string; name?: string };
    isActive?: boolean;
  }>;
}

interface SiblingCourt {
  _id: string;
  name: string;
  number: number;
  type: string;
}

interface CourtFormModalProps {
  court: CourtForForm | null;
  stores: StoreOption[];
  isOpen: boolean;
  defaultStoreId?: string;
  onClose: () => void;
  onSaved: () => void;
}

const COURT_TYPES = [
  { value: 'competition', label: '比賽場' },
  { value: 'training', label: '訓練場' },
  { value: 'solo', label: '單人場' },
  { value: 'dink', label: '練習場' },
] as const;

function resolveStoreId(store: CourtForForm['store']): string {
  if (!store) return '';
  return typeof store === 'object' ? store._id : store;
}

function buildOperatingHours(type: string) {
  const open24 = {
    monday: { start: '00:00', end: '24:00', isOpen: true },
    tuesday: { start: '00:00', end: '24:00', isOpen: true },
    wednesday: { start: '00:00', end: '24:00', isOpen: true },
    thursday: { start: '00:00', end: '24:00', isOpen: true },
    friday: { start: '00:00', end: '24:00', isOpen: true },
    saturday: { start: '00:00', end: '24:00', isOpen: true },
    sunday: { start: '00:00', end: '24:00', isOpen: true },
  };
  if (type === 'solo') {
    const day = { start: '08:00', end: '23:00', isOpen: true };
    return {
      monday: day,
      tuesday: day,
      wednesday: day,
      thursday: day,
      friday: day,
      saturday: day,
      sunday: day,
    };
  }
  return open24;
}

function buildDefaultPricing(type: string) {
  const timeSlots = getDefaultSlotsForCourtType(type);
  const peakHour = timeSlots.find((s) => s.name === '繁忙時間')?.price
    ?? Math.max(...timeSlots.map((s) => s.price));
  const offPeak = timeSlots.find((s) => s.name === '非繁忙時間')?.price
    ?? Math.min(...timeSlots.map((s) => s.price));
  return {
    timeSlots,
    peakHour,
    offPeak,
    memberDiscount: 0,
  };
}

function newExtraDraft(): ExtraDraft {
  return {
    key: `new-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    title: '',
    price: '100',
    unit: 'per_hour',
    kind: 'court',
    targetCourtId: '',
    isActive: true,
  };
}

function mapExtrasFromCourt(court: CourtForForm | null): ExtraDraft[] {
  if (!court?.extraServices?.length) return [];
  return court.extraServices.map((s, index) => ({
    key: String(s._id || `row-${index}`),
    _id: s._id,
    title: String(s.title || s.name || ''),
    price: String(s.price ?? 0),
    unit: s.unit === 'per_hour' ? 'per_hour' : 'per_booking',
    kind: s.kind === 'court' ? 'court' : 'addon',
    targetCourtId:
      typeof s.targetCourt === 'object'
        ? s.targetCourt?._id || ''
        : String(s.targetCourt || ''),
    isActive: s.isActive !== false,
  }));
}

const CourtFormModal: React.FC<CourtFormModalProps> = ({
  court,
  stores,
  isOpen,
  defaultStoreId = '',
  onClose,
  onSaved,
}) => {
  const isEdit = Boolean(court);
  const [storeId, setStoreId] = useState('');
  const [name, setName] = useState('');
  const [number, setNumber] = useState('');
  const [type, setType] = useState('competition');
  const [capacity, setCapacity] = useState('8');
  const [description, setDescription] = useState('');
  const [extras, setExtras] = useState<ExtraDraft[]>([]);
  const [siblingCourts, setSiblingCourts] = useState<SiblingCourt[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setError(null);
    if (court) {
      setStoreId(resolveStoreId(court.store));
      setName(court.name || '');
      setNumber(String(court.number ?? ''));
      setType(court.type || 'competition');
      setCapacity(String(court.capacity ?? 8));
      setDescription(court.description || '');
      setExtras(mapExtrasFromCourt(court));
    } else {
      setStoreId(defaultStoreId || stores[0]?._id || '');
      setName('');
      setNumber('');
      setType('competition');
      setCapacity('8');
      setDescription('');
      setExtras([]);
    }
  }, [court, isOpen, defaultStoreId, stores]);

  useEffect(() => {
    if (!isOpen || !isEdit) {
      setSiblingCourts([]);
      return;
    }
    const sid = resolveStoreId(court?.store) || storeId || defaultStoreId;
    if (!sid) return;
    let cancelled = false;
    (async () => {
      try {
        const res = await axios.get('/courts', { params: { store: sid, all: 'true' } });
        const list = (res.data.courts || []) as SiblingCourt[];
        if (!cancelled) {
          setSiblingCourts(list.filter((c) => c._id !== court?._id));
        }
      } catch {
        if (!cancelled) setSiblingCourts([]);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [isOpen, isEdit, court, storeId, defaultStoreId]);

  const targetCourtOptions = useMemo(
    () =>
      siblingCourts.map((c) => ({
        value: c._id,
        label: `${c.name}（#${c.number} · ${c.type}）`,
      })),
    [siblingCourts]
  );

  if (!isOpen) return null;

  const updateExtra = (key: string, patch: Partial<ExtraDraft>) => {
    setExtras((prev) =>
      prev.map((row) => (row.key === key ? { ...row, ...patch } : row))
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!storeId) {
      setError('請選擇所屬店鋪');
      return;
    }

    const num = parseInt(number, 10);
    const cap = parseInt(capacity, 10);
    if (!name.trim()) {
      setError('請輸入場地名稱');
      return;
    }
    if (!Number.isInteger(num) || num < 1) {
      setError('場地編號須為正整數');
      return;
    }
    if (!Number.isInteger(cap) || cap < 2 || cap > 8) {
      setError('容量須為 2–8 人');
      return;
    }

    for (const row of extras) {
      if (!row.title.trim()) {
        setError('額外服務標題不能空白');
        return;
      }
      if (row.kind === 'court' && !row.targetCourtId) {
        setError(`「${row.title.trim()}」請選擇要加租的場地`);
        return;
      }
    }

    const extraPayload = extras.map((row, index) => ({
      ...(row._id ? { _id: row._id } : {}),
      title: row.title.trim(),
      price: Math.max(0, Number(row.price) || 0),
      unit: row.unit,
      kind: row.kind,
      targetCourt: row.kind === 'court' ? row.targetCourtId : null,
      isActive: row.isActive,
      sortOrder: index,
    }));

    try {
      setSaving(true);
      setError(null);

      if (isEdit && court) {
        await axios.put(`/courts/${court._id}`, {
          store: storeId,
          name: name.trim(),
          number: num,
          capacity: cap,
          description: description.trim() || undefined,
          extraServices: extraPayload,
        });
      } else {
        const pricing = buildDefaultPricing(type);
        await axios.post('/courts', {
          store: storeId,
          name: name.trim(),
          number: num,
          type,
          capacity: cap,
          description: description.trim() || undefined,
          operatingHours: buildOperatingHours(type),
          pricing,
          isActive: true,
        });
      }

      onSaved();
      onClose();
    } catch (err: any) {
      setError(err.response?.data?.message || '儲存失敗');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50">
      <div className="bg-white rounded-xl shadow-xl w-full max-w-xl max-h-[90vh] overflow-hidden flex flex-col">
        <div className="px-6 py-4 border-b border-gray-200 flex items-center justify-between">
          <h3 className="text-lg font-semibold text-gray-900">
            {isEdit ? '編輯場地' : '新增場地'}
          </h3>
          <button type="button" onClick={onClose} className="text-gray-400 hover:text-gray-600">
            <XMarkIcon className="w-6 h-6" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="px-6 py-4 overflow-y-auto flex-1 space-y-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">所屬店鋪 *</label>
            <select
              value={storeId}
              onChange={(e) => setStoreId(e.target.value)}
              required
              className="w-full border border-gray-300 rounded-md px-3 py-2 text-sm"
            >
              <option value="">請選擇店鋪</option>
              {stores.map((s) => (
                <option key={s._id} value={s._id}>{s.name}</option>
              ))}
            </select>
            <p className="text-xs text-gray-500 mt-1">同店內場地編號不可重複</p>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">場地名稱 *</label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
              maxLength={50}
              className="w-full border border-gray-300 rounded-md px-3 py-2 text-sm"
              placeholder="例如：A場 - 比賽場"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">場地編號 *</label>
              <input
                type="number"
                min={1}
                value={number}
                onChange={(e) => setNumber(e.target.value)}
                required
                className="w-full border border-gray-300 rounded-md px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">容量（人）*</label>
              <input
                type="number"
                min={2}
                max={8}
                value={capacity}
                onChange={(e) => setCapacity(e.target.value)}
                required
                className="w-full border border-gray-300 rounded-md px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">場地類型 *</label>
            <select
              value={type}
              onChange={(e) => setType(e.target.value)}
              disabled={isEdit}
              className="w-full border border-gray-300 rounded-md px-3 py-2 text-sm disabled:bg-gray-100"
            >
              {COURT_TYPES.map((t) => (
                <option key={t.value} value={t.value}>{t.label}</option>
              ))}
            </select>
            {isEdit && (
              <p className="text-xs text-gray-500 mt-1">類型建立後不可變更（影響營業時間與計價）</p>
            )}
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">描述</label>
            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={2}
              maxLength={500}
              className="w-full border border-gray-300 rounded-md px-3 py-2 text-sm"
              placeholder="選填"
            />
          </div>

          {isEdit ? (
            <div className="rounded-lg border border-gray-200 p-3 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h4 className="text-sm font-semibold text-gray-900">額外服務</h4>
                  <p className="text-xs text-gray-500 mt-0.5">
                    教練／發球機用「加價」；加租另一場用「場地」並指定目標場
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setExtras((prev) => [...prev, newExtraDraft()])}
                  className="inline-flex items-center gap-1 text-xs font-medium text-primary-700 hover:text-primary-800"
                >
                  <PlusIcon className="w-4 h-4" />
                  新增
                </button>
              </div>

              {extras.length === 0 && (
                <p className="text-xs text-gray-500">尚未設定。可加「同時租用單人場」「教練」等。</p>
              )}

              {extras.map((row) => (
                <div
                  key={row.key}
                  className="rounded-md border border-gray-100 bg-gray-50 p-3 space-y-2"
                >
                  <div className="flex items-start gap-2">
                    <input
                      type="text"
                      value={row.title}
                      onChange={(e) => updateExtra(row.key, { title: e.target.value })}
                      placeholder="標題，例如：同時租用單人場"
                      maxLength={80}
                      className="flex-1 border border-gray-300 rounded-md px-2 py-1.5 text-sm"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setExtras((prev) => prev.filter((x) => x.key !== row.key))
                      }
                      className="p-1.5 text-gray-400 hover:text-red-600"
                      title="刪除"
                    >
                      <TrashIcon className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-[11px] text-gray-500 mb-0.5">價錢（積分）</label>
                      <input
                        type="number"
                        min={0}
                        value={row.price}
                        onChange={(e) => updateExtra(row.key, { price: e.target.value })}
                        className="w-full border border-gray-300 rounded-md px-2 py-1.5 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-gray-500 mb-0.5">計價單位</label>
                      <select
                        value={row.unit}
                        onChange={(e) =>
                          updateExtra(row.key, {
                            unit: e.target.value as CourtExtraUnit,
                          })
                        }
                        className="w-full border border-gray-300 rounded-md px-2 py-1.5 text-sm"
                      >
                        <option value="per_booking">每單</option>
                        <option value="per_hour">每小時</option>
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-[11px] text-gray-500 mb-0.5">類型</label>
                      <select
                        value={row.kind}
                        onChange={(e) =>
                          updateExtra(row.key, {
                            kind: e.target.value as CourtExtraKind,
                            targetCourtId:
                              e.target.value === 'court' ? row.targetCourtId : '',
                          })
                        }
                        className="w-full border border-gray-300 rounded-md px-2 py-1.5 text-sm"
                      >
                        <option value="addon">加價（教練／發球機等）</option>
                        <option value="court">場地（佔用另一場）</option>
                      </select>
                    </div>
                    <div className="flex items-end">
                      <label className="inline-flex items-center gap-2 text-sm text-gray-700 pb-1.5">
                        <input
                          type="checkbox"
                          checked={row.isActive}
                          onChange={(e) =>
                            updateExtra(row.key, { isActive: e.target.checked })
                          }
                          className="rounded border-gray-300"
                        />
                        啟用
                      </label>
                    </div>
                  </div>

                  {row.kind === 'court' && (
                    <div>
                      <label className="block text-[11px] text-gray-500 mb-0.5">
                        加租場地 *
                      </label>
                      <select
                        value={row.targetCourtId}
                        onChange={(e) =>
                          updateExtra(row.key, { targetCourtId: e.target.value })
                        }
                        className="w-full border border-gray-300 rounded-md px-2 py-1.5 text-sm"
                      >
                        <option value="">請選擇同店場地</option>
                        {targetCourtOptions.map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs text-amber-700 bg-amber-50 border border-amber-100 rounded-md px-3 py-2">
              新場地會套用該類型的預設時段價格。儲存後再開編輯，即可設定額外服務。
            </p>
          )}

          {error && (
            <p className="text-sm text-red-600 bg-red-50 px-3 py-2 rounded-md">{error}</p>
          )}

          <div className="flex gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 py-2 border border-gray-300 rounded-md text-gray-700 hover:bg-gray-50"
            >
              取消
            </button>
            <button
              type="submit"
              disabled={saving || stores.length === 0}
              className="flex-1 py-2 bg-primary-600 text-white rounded-md hover:bg-primary-700 disabled:opacity-50"
            >
              {saving ? '儲存中…' : '儲存'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default CourtFormModal;
