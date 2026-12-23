import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useBooking } from '../../contexts/BookingContext';
import { useAuth } from '../../contexts/AuthContext';
import { applyBookingVipDiscount } from '../../utils/memberBenefits';
import DateSelector from './DateSelector';

type CellStatus = 'open' | 'full' | 'closed' | 'past' | 'error';

type SlotCell = {
  startTime: string;
  endTime: string;
  status: CellStatus;
  available: boolean;
  price?: number;
  /** server 已按會員（逐個鐘實際時段）計好嘅最終價 */
  memberFinalCost?: number;
  reason?: string;
  slotName?: string;
};

type CourtLike = {
  _id: string;
  name: string;
  type: string;
  number?: number;
  store?: string | { _id: string; name?: string };
  operatingHours?: Record<string, { start?: string; end?: string; isOpen?: boolean }>;
};

function storeMeta(court: CourtLike) {
  const s = court.store;
  if (s && typeof s === 'object') {
    return { id: String(s._id || ''), name: String(s.name || '') };
  }
  return { id: String(s || ''), name: '' };
}

function hhmm(hour: number) {
  return `${String(hour).padStart(2, '0')}:00`;
}

function formatYmd(date: Date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function addMinutes(start: string, minutes: number): string | null {
  const [h, m] = start.split(':').map(Number);
  const total = h * 60 + m + minutes;
  const eh = Math.floor(total / 60);
  const em = total % 60;
  if (eh > 24 || (eh === 24 && em > 0)) return null;
  if (eh === 24) return '24:00';
  return `${String(eh).padStart(2, '0')}:${String(em).padStart(2, '0')}`;
}

function getOpenHourRange(court: CourtLike, selectedDate: string) {
  const fallback =
    court?.type === 'solo' ? { startHour: 8, endHour: 23 } : { startHour: 8, endHour: 22 };
  const hours = court?.operatingHours;
  if (!hours) return fallback;

  const dayNames = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
  const [y, m, d] = String(selectedDate).slice(0, 10).split('-').map(Number);
  const localDate = y && m && d ? new Date(y, m - 1, d) : new Date(selectedDate);
  const dayKey = dayNames[localDate.getDay()];
  const day = hours[dayKey];
  if (!day || day.isOpen === false) return { startHour: 0, endHour: 0 };

  const parseHour = (t: string, isEnd = false) => {
    if (!t) return isEnd ? 24 : 0;
    if (t === '24:00' || t.startsWith('24:')) return 24;
    const [hh, mm] = t.split(':').map(Number);
    if (isEnd && mm > 0) return Math.min(24, hh + 1);
    return hh;
  };

  return {
    startHour: parseHour(day.start || '08:00', false),
    endHour: parseHour(day.end || '22:00', true),
  };
}

function buildHourStarts(
  courts: CourtLike[],
  selectedDate: string,
  durationMins: number
): number[] {
  let start = 24;
  let end = 0;
  for (const court of courts) {
    const range = getOpenHourRange(court, selectedDate);
    if (range.endHour <= range.startHour) continue;
    start = Math.min(start, range.startHour);
    end = Math.max(end, range.endHour);
  }
  if (start >= end) return [];
  const hours: number[] = [];
  for (let h = start; h < end; h += 1) {
    if (h + durationMins / 60 <= end) hours.push(h);
  }
  return hours;
}

function isStartInPast(startTime: string, selectedDate: string, now = new Date()) {
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const selected = new Date(selectedDate);
  selected.setHours(0, 0, 0, 0);
  if (selected.toDateString() !== today.toDateString()) return false;
  const [hour, minute] = startTime.split(':').map(Number);
  const slotTime = new Date(today.getTime() + hour * 60 * 60 * 1000 + (minute || 0) * 60 * 1000);
  const cutoff = new Date(now.getTime() + 15 * 60 * 1000);
  return slotTime <= cutoff;
}

/** 只跟價目／API 回傳嘅時段名；唔用鐘點推定（唔係每間店都有貓頭鷹） */
function isOwlSlot(slotName?: string) {
  return Boolean(slotName && String(slotName).includes('貓頭鷹'));
}

function courtTypeLabel(type: string, t: (k: string) => string) {
  const key = `bookingPage.courtSelector.types.${type}`;
  const label = t(key);
  return label === key ? t('bookingPage.courtSelector.types.default') : label;
}

interface CourtAvailabilityGridProps {
  maxAdvanceDays: number;
  /** 父層遞增以強制重載可訂時段（離開頁再返回等） */
  refreshKey?: number;
  onPick: (payload: {
    court: CourtLike;
    date: string;
    timeSlot: { start: string; end: string };
    availability: any;
  }) => void;
  selectedCourtId?: string | null;
  selectedTimeSlot?: { start: string; end: string } | null;
}

const CourtAvailabilityGrid: React.FC<CourtAvailabilityGridProps> = ({
  maxAdvanceDays,
  refreshKey = 0,
  onPick,
  selectedCourtId,
  selectedTimeSlot,
}) => {
  const { t, i18n } = useTranslation();
  const { user } = useAuth();
  const {
    courts,
    selectedDate,
    setSelectedDate,
    setSelectedTimeSlot,
    checkBatchAvailability,
    checkAvailability,
    loading: courtsLoading,
  } = useBooking();

  const [duration, setDuration] = useState(60);
  /** courtId → startTime → cell */
  const [grid, setGrid] = useState<Record<string, Record<string, SlotCell>>>({});
  const [gridLoading, setGridLoading] = useState(false);
  const [gridError, setGridError] = useState('');
  const [pickingKey, setPickingKey] = useState<string | null>(null);
  const slotsSectionRef = useRef<HTMLDivElement>(null);
  const prevDateRef = useRef(selectedDate);

  const locale = i18n.language?.startsWith('en') ? 'en-US' : 'zh-TW';
  const cappedAdvanceDays = Math.min(365, Math.max(1, Number(maxAdvanceDays) || 7));

  const focusSlotsSection = useCallback(() => {
    const el = slotsSectionRef.current;
    if (!el) return;
    window.requestAnimationFrame(() => {
      const navOffset = 80;
      const top = el.getBoundingClientRect().top + window.scrollY - navOffset;
      window.scrollTo({ top: Math.max(0, top), behavior: 'smooth' });
      try {
        el.focus({ preventScroll: true });
      } catch {
        el.focus();
      }
    });
  }, []);

  useEffect(() => {
    if (!selectedDate) return;
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const maxDate = new Date(today);
    maxDate.setDate(today.getDate() + cappedAdvanceDays);
    maxDate.setHours(23, 59, 59, 999);
    const selected = new Date(`${selectedDate}T12:00:00`);
    selected.setHours(0, 0, 0, 0);
    if (selected < today || selected > maxDate) {
      setSelectedDate('');
      setSelectedTimeSlot(null);
      setGrid({});
    }
  }, [cappedAdvanceDays, selectedDate, setSelectedDate, setSelectedTimeSlot]);

  const bookableCourts = useMemo(
    () => (courts || []).filter((c) => c.isActive !== false && c.type !== 'full_venue'),
    [courts]
  );

  /** 穩定依賴，避免 courts 陣列引用一變就狂打 batch */
  const bookableCourtIds = useMemo(
    () => bookableCourts.map((c) => c._id).join(','),
    [bookableCourts]
  );

  const courtsByStore = useMemo(() => {
    const groups: Array<{ id: string; name: string; courts: typeof bookableCourts }> = [];
    const index = new Map<string, number>();
    for (const court of bookableCourts) {
      const meta = storeMeta(court);
      const key = meta.id || meta.name || '_';
      const existing = index.get(key);
      if (existing == null) {
        index.set(key, groups.length);
        groups.push({ id: key, name: meta.name || t('bookingPage.steps.store'), courts: [court] });
      } else {
        groups[existing].courts.push(court);
      }
    }
    groups.sort((a, b) => a.name.localeCompare(b.name, 'zh-Hant'));
    for (const g of groups) {
      g.courts.sort((a, b) => (Number(a.number) || 0) - (Number(b.number) || 0));
    }
    return groups;
  }, [bookableCourts, t]);

  const loadGenRef = useRef(0);

  const loadGrid = useCallback(async () => {
    if (!selectedDate || bookableCourts.length === 0) {
      setGrid({});
      return;
    }
    const gen = ++loadGenRef.current;
    setGridLoading(true);
    setGridError('');
    const nextGrid: Record<string, Record<string, SlotCell>> = {};
    const CONCURRENCY = 3;

    const loadOne = async (court: (typeof bookableCourts)[0]) => {
      const range = getOpenHourRange(court, selectedDate);
      const courtHours = buildHourStarts([court], selectedDate, duration);
      const requestSlots = courtHours
        .map((h) => {
          const startTime = hhmm(h);
          const endTime = addMinutes(startTime, duration);
          return endTime ? { startTime, endTime } : null;
        })
        .filter(Boolean) as Array<{ startTime: string; endTime: string }>;

      const byStart = new Map<string, any>();
      try {
        if (requestSlots.length) {
          const json = await checkBatchAvailability(court._id, selectedDate, requestSlots);
          const rows = Array.isArray(json.timeSlots) ? json.timeSlots : [];
          for (const row of rows) byStart.set(row.startTime, row);
        }
      } catch {
        // fall through → error cells
      }

      if (gen !== loadGenRef.current) return;

      const cells: Record<string, SlotCell> = {};
      for (const h of courtHours) {
        const startTime = hhmm(h);
        const endTime = addMinutes(startTime, duration) || startTime;
        const endHour = h + duration / 60;

        if (
          range.endHour <= range.startHour ||
          h < range.startHour ||
          endHour > range.endHour
        ) {
          cells[startTime] = {
            startTime,
            endTime,
            status: 'closed',
            available: false,
            reason: '非營業時間',
          };
          continue;
        }
        if (isStartInPast(startTime, selectedDate)) {
          cells[startTime] = {
            startTime,
            endTime,
            status: 'past',
            available: false,
            reason: '已過時段',
          };
          continue;
        }
        const row = byStart.get(startTime);
        if (!row && requestSlots.length && byStart.size === 0) {
          cells[startTime] = {
            startTime,
            endTime,
            status: 'error',
            available: false,
            reason: '查詢失敗',
          };
          continue;
        }
        const slotName = row?.pricing?.slotName || row?.slotName;
        const available = Boolean(row?.available);
        cells[startTime] = {
          startTime,
          endTime,
          status: available ? 'open' : 'full',
          available,
          price: row?.pricing?.listPrice ?? row?.pricing?.totalPrice ?? row?.totalPrice ?? row?.price,
          memberFinalCost:
            row?.pricing?.memberMatched && row?.pricing?.finalCost != null
              ? Number(row.pricing.finalCost)
              : undefined,
          reason: row?.reason,
          slotName,
        };
      }
      nextGrid[court._id] = cells;
    };

    try {
      // 分批併發，避免一次 Promise.all 打爆 rate limit
      for (let i = 0; i < bookableCourts.length; i += CONCURRENCY) {
        if (gen !== loadGenRef.current) return;
        const chunk = bookableCourts.slice(i, i + CONCURRENCY);
        await Promise.all(chunk.map((court) => loadOne(court)));
      }
      if (gen !== loadGenRef.current) return;
      setGrid(nextGrid);
    } catch (e: any) {
      if (gen !== loadGenRef.current) return;
      setGrid({});
      setGridError(e?.message || t('bookingPage.availabilityGrid.loadError'));
    } finally {
      if (gen === loadGenRef.current) setGridLoading(false);
    }
  }, [selectedDate, bookableCourts, bookableCourtIds, duration, checkBatchAvailability, t]);

  useEffect(() => {
    if (!selectedDate) {
      setGrid({});
      return;
    }
    const timer = window.setTimeout(() => {
      void loadGrid();
    }, 280);
    return () => {
      window.clearTimeout(timer);
      loadGenRef.current += 1; // 取消進行中的舊請求結果
    };
  }, [loadGrid, selectedDate, refreshKey]);

  const handleDateSelect = (date: string) => {
    if (date !== selectedDate) {
      setSelectedTimeSlot(null);
      setGrid({});
    }
    setSelectedDate(date);
  };

  // 揀完日期 → 捲／focus 去下面時段區
  useEffect(() => {
    if (selectedDate && selectedDate !== prevDateRef.current) {
      focusSlotsSection();
    }
    prevDateRef.current = selectedDate;
  }, [selectedDate, focusSlotsSection]);

  const handleDuration = (mins: number) => {
    if (mins === duration) return;
    setDuration(mins);
    setSelectedTimeSlot(null);
  };

  const handleCellClick = async (court: CourtLike, cell: SlotCell) => {
    if (!cell.available || cell.status !== 'open' || !selectedDate) return;
    const key = `${court._id}-${cell.startTime}`;
    setPickingKey(key);
    try {
      const availability = await checkAvailability(
        court._id,
        selectedDate,
        cell.startTime,
        cell.endTime
      );
      onPick({
        court,
        date: selectedDate,
        timeSlot: { start: cell.startTime, end: cell.endTime },
        availability,
      });
    } catch (e: any) {
      setGridError(e?.message || t('bookingPage.availabilityGrid.pickError'));
    } finally {
      setPickingKey(null);
    }
  };

  const allFull =
    Boolean(selectedDate) &&
    bookableCourts.length > 0 &&
    Object.values(grid).length > 0 &&
    Object.values(grid).every((cells) =>
      Object.values(cells).every((c) => c.status !== 'open')
    );

  const goTomorrow = () => {
    if (!selectedDate) return;
    const d = new Date(`${selectedDate}T12:00:00`);
    d.setDate(d.getDate() + 1);
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const maxDate = new Date(today);
    maxDate.setDate(today.getDate() + cappedAdvanceDays);
    maxDate.setHours(23, 59, 59, 999);
    if (d > maxDate) return;
    handleDateSelect(formatYmd(d));
  };

  if (courtsLoading && bookableCourts.length === 0) {
    return (
      <div className="text-center py-12">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary-600 mx-auto" />
        <p className="mt-4 text-gray-600">{t('bookingPage.courtSelector.loading')}</p>
      </div>
    );
  }

  const renderCell = (court: CourtLike, h: number, courtRange: { startHour: number; endHour: number }) => {
    const startTime = hhmm(h);
    const endHour = h + duration / 60;
    const key = `${court._id}-${startTime}`;
    const outside =
      courtRange.endHour <= courtRange.startHour ||
      h < courtRange.startHour ||
      endHour > courtRange.endHour;

    if (outside) {
      return (
        <td key={key} className="p-1">
          <div
            className="h-12 sm:h-11 rounded bg-slate-50 text-slate-300 flex items-center justify-center text-xs"
            title={t('bookingPage.availabilityGrid.closed')}
          >
            —
          </div>
        </td>
      );
    }

    const cell = grid[court._id]?.[startTime];
    if (!cell) {
      return (
        <td key={key} className="p-1">
          <div className="h-12 sm:h-11 rounded bg-slate-50" />
        </td>
      );
    }

    if (cell.status === 'closed') {
      return (
        <td key={key} className="p-1">
          <div
            className="h-12 sm:h-11 rounded bg-slate-50 text-slate-300 flex items-center justify-center text-xs"
            title={t('bookingPage.availabilityGrid.closed')}
          >
            —
          </div>
        </td>
      );
    }

    if (cell.status !== 'open') {
      const label =
        cell.status === 'past'
          ? t('bookingPage.availabilityGrid.past')
          : cell.status === 'error'
            ? t('bookingPage.availabilityGrid.error')
            : t('bookingPage.availabilityGrid.full');
      return (
        <td key={key} className="p-1">
          <div
            className="h-12 sm:h-11 rounded bg-gray-100 text-gray-500 flex items-center justify-center text-xs font-medium"
            title={cell.reason || label}
          >
            {label}
          </div>
        </td>
      );
    }

    const isSelected =
      selectedCourtId === court._id &&
      selectedTimeSlot?.start === cell.startTime &&
      selectedTimeSlot?.end === cell.endTime;
    const busy = pickingKey === key;
    const owl = isOwlSlot(cell.slotName);
    const displayPrice =
      cell.memberFinalCost != null
        ? cell.memberFinalCost
        : cell.price != null
          ? applyBookingVipDiscount(Number(cell.price), user, new Date(), duration)
          : null;

    return (
      <td key={key} className="p-1">
        <button
          type="button"
          disabled={busy}
          onClick={() => void handleCellClick(court, cell)}
          title={`${cell.startTime} – ${cell.endTime}${owl ? ' 🦉' : ''}`}
          className={`h-12 sm:h-11 w-full min-w-[3.75rem] rounded-lg border flex flex-col items-center justify-center transition-colors ${
            isSelected
              ? 'border-primary-600 bg-primary-600 text-white'
              : 'border-primary-300 bg-primary-50 text-primary-800 hover:bg-primary-100'
          } ${busy ? 'opacity-60' : ''}`}
        >
          <span className="text-xs sm:text-[11px] font-semibold leading-tight">
            {busy
              ? '…'
              : `${t('bookingPage.availabilityGrid.available')}${owl ? ' 🦉' : ''}`}
          </span>
          {displayPrice != null && !busy && (
            <span
              className={`text-[11px] sm:text-[10px] font-medium leading-tight ${
                isSelected ? 'text-primary-100' : 'text-gray-700'
              }`}
            >
              ${displayPrice}
            </span>
          )}
        </button>
      </td>
    );
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl sm:text-2xl font-bold text-gray-900 mb-2">
          {t('bookingPage.availabilityGrid.title')}
        </h2>
        <p className="text-gray-600 text-sm sm:text-base">
          {t('bookingPage.availabilityGrid.subtitle')}
        </p>
      </div>

      <div>
        <p className="text-base sm:text-sm font-medium text-gray-700 mb-2">
          {t('bookingPage.availabilityGrid.pickDate')}
        </p>
        <DateSelector
          compact
          selectedDate={selectedDate}
          maxAdvanceDays={cappedAdvanceDays}
          onSelect={handleDateSelect}
        />
      </div>

      {!selectedDate && (
        <p className="text-center text-gray-500 py-10 rounded-xl border border-dashed border-gray-200 bg-gray-50">
          {t('bookingPage.availabilityGrid.needDate')}
        </p>
      )}

      {selectedDate && (
        <div
          ref={slotsSectionRef}
          id="booking-slots-section"
          tabIndex={-1}
          className="space-y-4 outline-none scroll-mt-20"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-base sm:text-sm font-semibold text-gray-900">
                {t('bookingPage.availabilityGrid.allCourtsTimes')}
              </p>
              <p className="text-sm sm:text-xs text-gray-500 mt-0.5">
                {new Date(`${selectedDate}T12:00:00`).toLocaleDateString(locale, {
                  year: 'numeric',
                  month: 'long',
                  day: 'numeric',
                  weekday: 'long',
                })}
              </p>
            </div>
            <div className="inline-flex rounded-lg border border-gray-200 overflow-hidden text-base sm:text-sm">
              <button
                type="button"
                onClick={() => handleDuration(60)}
                className={`px-4 py-2.5 min-h-[44px] font-medium transition-colors ${
                  duration === 60
                    ? 'bg-primary-600 text-white'
                    : 'bg-white text-gray-700 hover:bg-gray-50'
                }`}
              >
                {t('bookingPage.timeSlotSelector.durations.1h')}
              </button>
              <button
                type="button"
                onClick={() => handleDuration(120)}
                className={`px-4 py-2.5 min-h-[44px] font-medium transition-colors border-l border-gray-200 ${
                  duration === 120
                    ? 'bg-primary-600 text-white'
                    : 'bg-white text-gray-700 hover:bg-gray-50'
                }`}
              >
                {t('bookingPage.timeSlotSelector.durations.2h')}
              </button>
            </div>
          </div>
          <p className="text-sm sm:text-xs text-gray-500">
            {t('bookingPage.availabilityGrid.durationHint', {
              hours: duration === 120 ? 2 : 1,
            })}
          </p>

          {gridError && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
              {gridError}
              <button type="button" className="ml-2 underline" onClick={() => void loadGrid()}>
                {t('bookingPage.availabilityGrid.retry')}
              </button>
            </div>
          )}

          {bookableCourts.length === 0 && (
            <p className="text-center text-gray-500 py-8">
              {t('bookingPage.courtSelector.emptyTitle')}
            </p>
          )}

          {gridLoading && (
            <div className="p-4 space-y-2" aria-busy="true">
              <p className="text-center text-sm text-gray-500 py-2">
                {t('bookingPage.availabilityGrid.loading')}
              </p>
              {[0, 1, 2, 3].map((i) => (
                <div
                  key={i}
                  className="h-10 rounded-lg bg-gradient-to-r from-slate-100 via-slate-50 to-slate-100 animate-pulse"
                />
              ))}
            </div>
          )}

          {!gridLoading &&
            courtsByStore.map((group) => {
              const storeHours = buildHourStarts(group.courts, selectedDate, duration);
              if (!storeHours.length) {
                return (
                  <div
                    key={group.id}
                    className="rounded-xl border border-gray-200 bg-white p-4 shadow-sm"
                  >
                    <h3 className="font-semibold text-gray-900">{group.name}</h3>
                    <p className="text-sm text-gray-500 mt-2">
                      {t('bookingPage.availabilityGrid.storeClosed')}
                    </p>
                  </div>
                );
              }

              return (
                <div
                  key={group.id}
                  className="rounded-xl border border-gray-200 bg-white shadow-sm overflow-hidden"
                >
                  <div className="px-4 py-3 border-b border-gray-100 bg-slate-50">
                    <h3 className="text-base font-semibold text-gray-900">{group.name}</h3>
                    <p className="text-sm sm:text-xs text-gray-500 mt-0.5">
                      {t('bookingPage.availabilityGrid.storeHours', {
                        start: hhmm(storeHours[0]),
                        end: hhmm(storeHours[storeHours.length - 1] + duration / 60),
                      })}
                    </p>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="min-w-full text-sm">
                      <thead>
                        <tr className="bg-white">
                          <th className="sticky left-0 z-10 bg-white px-3 py-2.5 text-left font-semibold text-gray-600 border-b whitespace-nowrap text-sm">
                            {t('bookingPage.availabilityGrid.courtCol')}
                          </th>
                          {storeHours.map((h) => {
                            const anyOwl = group.courts.some((court) =>
                              isOwlSlot(grid[court._id]?.[hhmm(h)]?.slotName)
                            );
                            return (
                            <th
                              key={h}
                              className="px-1 py-2.5 text-center font-semibold text-gray-600 border-b min-w-[4rem] text-sm"
                            >
                              <span className="inline-flex items-center justify-center gap-0.5">
                                {anyOwl ? <span aria-hidden>🦉</span> : null}
                                {hhmm(h)}
                              </span>
                            </th>
                            );
                          })}
                        </tr>
                      </thead>
                      <tbody>
                        {group.courts.map((court) => {
                          const courtRange = getOpenHourRange(court, selectedDate);
                          return (
                            <tr key={court._id} className="border-b border-gray-100 last:border-b-0">
                              <td className="sticky left-0 z-10 bg-white px-3 py-2.5 font-medium text-gray-900 whitespace-nowrap text-sm">
                                {court.name}
                                <span className="block text-xs text-gray-400 font-normal">
                                  {courtTypeLabel(court.type, t)}
                                </span>
                              </td>
                              {storeHours.map((h) => renderCell(court, h, courtRange))}
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              );
            })}

          {!gridLoading && bookableCourts.length > 0 && (
            <div className="flex flex-wrap items-center gap-4 text-sm sm:text-xs text-gray-500 px-1">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-4 h-4 rounded border border-primary-300 bg-primary-50" />
                {t('bookingPage.availabilityGrid.legendAvailable')}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-4 h-4 rounded bg-gray-100" />
                {t('bookingPage.availabilityGrid.legendFull')}
              </span>
              <span className="inline-flex items-center gap-1.5">🦉 {t('bookingPage.availabilityGrid.legendOwl')}</span>
              {duration === 120 && (
                <span className="text-gray-400">{t('bookingPage.availabilityGrid.twoHourNote')}</span>
              )}
              {allFull && (
                <button
                  type="button"
                  onClick={goTomorrow}
                  className="text-primary-600 underline ml-auto"
                >
                  {t('bookingPage.availabilityGrid.tryTomorrow')}
                </button>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default CourtAvailabilityGrid;
