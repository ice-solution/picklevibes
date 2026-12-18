import React, { useState, useEffect, useCallback, useRef } from 'react';
import { motion } from 'framer-motion';
import { useBooking } from '../../contexts/BookingContext';
import { ClockIcon, CheckCircleIcon } from '@heroicons/react/24/outline';

interface TimeSlotSelectorProps {
  court: any;
  date: string;
  onSelect: (timeSlot: { start: string; end: string } | null) => void;
  selectedTimeSlot: { start: string; end: string } | null;
  onAvailabilityChange: (availability: any) => void;
}

const TimeSlotSelector: React.FC<TimeSlotSelectorProps> = ({
  court,
  date,
  onSelect,
  selectedTimeSlot,
  onAvailabilityChange
}) => {
  const { checkAvailability, checkBatchAvailability } = useBooking();
  type SlotRow = {
    start: string;
    end: string;
    available: boolean;
    price: number;
    slotName?: string;
    isPast?: boolean;
    reason?: string;
  };
  const durationFromSlot = (slot: { start: string; end: string } | null) => {
    if (!slot?.start || !slot?.end) return null;
    const [sh, sm] = slot.start.split(':').map(Number);
    const [eh, em] = slot.end.split(':').map(Number);
    if ([sh, sm, eh, em].some((n) => Number.isNaN(n))) return null;
    let endM = eh * 60 + em;
    const startM = sh * 60 + sm;
    if (slot.end === '24:00') endM = 24 * 60;
    const mins = endM - startM;
    return mins === 60 || mins === 120 ? mins : null;
  };

  const [timeSlots, setTimeSlots] = useState<SlotRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [selectedDuration, setSelectedDuration] = useState(
    () => durationFromSlot(selectedTimeSlot) ?? 60
  );
  const [currentTime, setCurrentTime] = useState(new Date());
  const batchRequestIdRef = useRef(0);
  const courtId = court?._id as string | undefined;

  // 深連結／外層已選 2 小時時，同步時長按鈕（唔好永遠停喺預設 1 小時）
  useEffect(() => {
    const fromSlot = durationFromSlot(selectedTimeSlot);
    if (fromSlot && fromSlot !== selectedDuration) {
      setSelectedDuration(fromSlot);
    }
  }, [selectedTimeSlot]); // eslint-disable-line react-hooks/exhaustive-deps

  const normalizeSlot = (slot: SlotRow, availability?: { available?: boolean; pricing?: { totalPrice?: number; slotName?: string }; reason?: string }): SlotRow => {
    const price = Number(availability?.pricing?.totalPrice ?? slot.price) || 0;
    const apiAvailable = availability ? Boolean(availability.available) : slot.available;
    // 無有效價錢 → 當不開放（唔再顯示「價格錯誤」）
    const available = slot.isPast ? false : apiAvailable && price > 0;
    let reason = availability?.reason || slot.reason;
    if (!slot.isPast && apiAvailable && price <= 0) {
      reason = reason || '該時段未設定價格或不開放';
    }
    return {
      ...slot,
      available,
      price,
      slotName: availability?.pricing?.slotName ?? slot.slotName,
      reason,
    };
  };

  const unavailableLabel = (slot: SlotRow) => {
    if (slot.isPast) return '已過期';
    const reason = String(slot.reason || '');
    if (reason.includes('已預約') || reason.includes('已被預約')) return '已預約';
    if (reason.includes('不開放') || reason.includes('未設定價格') || reason.includes('維護')) return '不開放';
    return reason ? '不可用' : '已預約';
  };

  const durations = [
    { value: 60, label: '1小時' },
    { value: 120, label: '2小時' }
  ];

  const isPastSlotAt = (timeString: string, selectedDate: string, now: Date) => {
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const selectedDateObj = new Date(selectedDate);
    if (today.toDateString() !== selectedDateObj.toDateString()) return false;
    const [hour, minute] = timeString.split(':').map(Number);
    const slotTime = new Date(today.getTime() + hour * 60 * 60 * 1000 + minute * 60 * 1000);
    return slotTime <= new Date(now.getTime() + 15 * 60 * 1000);
  };

  const isTimeInPast = useCallback((timeString: string, selectedDate: string) => {
    return isPastSlotAt(timeString, selectedDate, currentTime);
  }, [currentTime]);

  // 每 30 秒更新「已過期」標記，不重新打 batch API
  useEffect(() => {
    const timer = setInterval(() => {
      setCurrentTime(new Date());
    }, 30000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    setTimeSlots((prev) => {
      if (prev.length === 0) return prev;
      return prev.map((slot) => {
        const isPast = isTimeInPast(slot.start, date);
        return {
          ...slot,
          isPast,
          available: isPast ? false : slot.available,
        };
      });
    });
  }, [currentTime, date, isTimeInPast]);

  const checkSlotAvailability = useCallback(async (slot: { start: string; end: string }) => {
    if (!courtId || !date) return { available: false, price: 0 };
    try {
      const availability = await checkAvailability(courtId, date, slot.start, slot.end);
      return {
        available: availability.available,
        price: availability.pricing?.totalPrice || 0,
        slotName: availability.pricing?.slotName,
      };
    } catch (error) {
      console.error('檢查可用性失敗:', error);
      return { available: false, price: 0 };
    }
  }, [courtId, date, checkAvailability]);

  const buildSlotsForDay = useCallback(() => {
    const slots: Array<{ start: string; end: string; available: boolean; price: number; isPast: boolean }> = [];
    // 跟場地當日營業時間產生格仔（唔再寫死 solo 08–23）
    const dayNames = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
    const dayKey = dayNames[new Date(`${date}T12:00:00+08:00`).getDay()];
    const schedule = court?.operatingHours?.[dayKey];
    const parseHour = (hm: string | undefined, fallback: number) => {
      if (!hm) return fallback;
      if (hm === '24:00') return 24;
      const h = parseInt(String(hm).split(':')[0], 10);
      return Number.isFinite(h) ? h : fallback;
    };
    const startHour =
      schedule?.isOpen === false ? 0 : parseHour(schedule?.start, 0);
    const endHour =
      schedule?.isOpen === false ? 0 : parseHour(schedule?.end, 24);
    const now = new Date();

    for (let hour = startHour; hour < endHour; hour++) {
      const startTime = `${hour.toString().padStart(2, '0')}:00`;
      const slotEndHour = hour + Math.floor(selectedDuration / 60);
      const endTime =
        slotEndHour >= 24 ? '24:00' : `${slotEndHour.toString().padStart(2, '0')}:00`;

      if (slotEndHour <= endHour && slotEndHour <= 24) {
        const isPast = isPastSlotAt(startTime, date, now);
        slots.push({
          start: startTime,
          end: endTime,
          available: !isPast,
          price: 0,
          isPast,
        });
      }
    }
    return slots;
  }, [court?.operatingHours, date, selectedDuration]);

  useEffect(() => {
    if (!courtId || !date) return;

    const requestId = ++batchRequestIdRef.current;
    const slots = buildSlotsForDay();
    setLoading(true);

    const timeSlotData = slots.map((slot) => ({
      startTime: slot.start,
      endTime: slot.end,
    }));

    const shouldShowSlot = (slot: SlotRow) => {
      if (slot.available || slot.isPast) return true;
      const reason = String(slot.reason || '');
      // 無價／非營業時段唔佔格，避免全日出「價格錯誤／不開放」噪音
      if (reason.includes('不開放') || reason.includes('未設定價格')) return false;
      return true; // 已預約等仍顯示
    };

    checkBatchAvailability(courtId, date, timeSlotData)
      .then((batchResult) => {
        if (requestId !== batchRequestIdRef.current) return;
        const results = slots
          .map((slot, index) => normalizeSlot(slot, batchResult.timeSlots[index]))
          .filter(shouldShowSlot);
        setTimeSlots(results);
        setLoading(false);
      })
      .catch(async (error) => {
        if (requestId !== batchRequestIdRef.current) return;
        console.error('批量檢查可用性失敗:', error);
        const results = (
          await Promise.all(
            slots.map(async (slot) => {
              const availability = await checkSlotAvailability(slot);
              return normalizeSlot(slot, {
                available: availability.available,
                pricing: { totalPrice: availability.price, slotName: availability.slotName },
              });
            })
          )
        ).filter(shouldShowSlot);
        if (requestId !== batchRequestIdRef.current) return;
        setTimeSlots(results);
        setLoading(false);
      });

    return () => {
      batchRequestIdRef.current += 1;
    };
  }, [courtId, date, selectedDuration, buildSlotsForDay, checkBatchAvailability, checkSlotAvailability]);

  const handleSlotSelect = (slot: { start: string; end: string; available: boolean; price: number }) => {
    if (slot.available) {
      // 檢查價格是否有效
      if (slot.price === 0 || slot.price === undefined || slot.price === null) {
        console.error('❌ 時間段價格無效:', {
          start: slot.start,
          end: slot.end,
          price: slot.price,
          court: court?.name,
          courtType: court?.type
        });
        
        // 顯示錯誤提示
        alert(`錯誤：時間段 ${slot.start} - ${slot.end} 的價格信息缺失。請聯繫管理員或選擇其他時間段。`);
        return;
      }
      
      onSelect({ start: slot.start, end: slot.end });
      onAvailabilityChange({
        available: true,
        pricing: {
          totalPrice: slot.price,
          duration: selectedDuration,
          basePrice: slot.price,
          slotName: (slot as any).slotName,
        }
      });
    }
  };

  const isSelected = (slot: { start: string; end: string }) => {
    return selectedTimeSlot?.start === slot.start && selectedTimeSlot?.end === slot.end;
  };

  const formatTime = (time: string) => {
    const [hour, minute] = time.split(':');
    const hourNum = parseInt(hour);
    const period = hourNum >= 12 ? 'PM' : 'AM';
    const displayHour = hourNum === 0 ? 12 : hourNum > 12 ? hourNum - 12 : hourNum;
    return `${displayHour}:${minute} ${period}`;
  };

  if (!court || !date) {
    return (
      <div className="text-center py-12">
        <ClockIcon className="w-12 h-12 text-gray-400 mx-auto mb-4" />
        <p className="text-gray-600">請先選擇場地和日期</p>
      </div>
    );
  }

  return (
    <div>
      <h2 className="text-2xl font-bold text-gray-900 mb-3">選擇時間</h2>
      <div className="mb-6 px-4 py-3 bg-yellow-50 border border-yellow-200 rounded-lg text-center">
        <p className="text-lg font-semibold text-yellow-800">
          以下為 12 小時制（AM/PM），請確認時間
        </p>
      </div>
      <p className="text-gray-600 mb-8">請選擇您想要預約的時間段</p>

      {/* 時長選擇 */}
      <div className="mb-8">
        <label className="block text-sm font-medium text-gray-700 mb-3">
          預約時長
        </label>
        <div className="flex gap-2">
          {durations.map((duration) => (
            <button
              key={duration.value}
              onClick={() => {
                if (duration.value !== selectedDuration) {
                  onSelect(null);
                  onAvailabilityChange(null);
                }
                setSelectedDuration(duration.value);
              }}
              className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors duration-200 ${
                selectedDuration === duration.value
                  ? 'bg-primary-600 text-white'
                  : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
              }`}
            >
              {duration.label}
            </button>
          ))}
        </div>
      </div>

      {/* 時間段選擇 */}
      {loading ? (
        <div className="text-center py-12">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary-600 mx-auto"></div>
          <p className="mt-4 text-gray-600">檢查可用性中...</p>
        </div>
      ) : (
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3">
          {timeSlots.map((slot, index) => (
            <motion.button
              key={index}
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.2, delay: index * 0.02 }}
              onClick={() => handleSlotSelect(slot)}
              disabled={!slot.available}
              className={`relative p-4 rounded-lg text-center transition-all duration-200 ${
                slot.available
                  ? isSelected(slot)
                    ? 'bg-primary-600 text-white shadow-lg'
                    : 'bg-white border-2 border-gray-200 hover:border-primary-300 hover:shadow-md'
                  : slot.isPast
                    ? 'bg-gray-200 text-gray-500 cursor-not-allowed'
                    : 'bg-gray-100 text-gray-400 cursor-not-allowed'
              }`}
            >
              {isSelected(slot) && (
                <CheckCircleIcon className="absolute top-2 right-2 w-5 h-5 text-white" />
              )}
              
              <div className="text-sm font-medium">
                {formatTime(slot.start)}
              </div>
              <div className="text-xs opacity-75">
                - {formatTime(slot.end)}
              </div>
              
              {slot.available && slot.price > 0 && (
                <div className="text-xs font-semibold mt-1">
                  {slot.price} 積分{slot.slotName === '貓頭鷹時間' ? ' 🦉' : ''}
                </div>
              )}
              
              {!slot.available && (
                <div className="text-xs mt-1">
                  {unavailableLabel(slot)}
                </div>
              )}
            </motion.button>
          ))}
        </div>
      )}

      {/* 選中時間信息 */}
      {selectedTimeSlot && (
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          className="mt-6 p-4 bg-primary-50 rounded-lg"
        >
          <div className="flex items-center gap-2">
            <ClockIcon className="w-5 h-5 text-primary-600" />
            <span className="text-primary-800 font-medium">
              已選擇: {formatTime(selectedTimeSlot.start)} - {formatTime(selectedTimeSlot.end)}
            </span>
          </div>
        </motion.div>
      )}

      {/* 說明文字 */}
      <div className="mt-6 text-sm text-gray-500">
        <p>• 深灰色時段表示已過期（不能預約過去的時間）</p>
        <p>• 淺灰色時段表示已被預約</p>
        <p>• 價格可能因高峰時段而有所不同</p>
        <p>• 🦉 表示貓頭鷹時段（深夜優惠價）</p>
      </div>
    </div>
  );
};

export default TimeSlotSelector;
