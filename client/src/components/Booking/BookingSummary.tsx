import React, { useMemo, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useBooking } from '../../contexts/BookingContext';
import { buildAccountRechargeUrl } from '../../utils/pickcourtRoutes';
import { useAuth } from '../../contexts/AuthContext';
import RedeemCodeInput from '../Common/RedeemCodeInput';
import {
  resolveStoreBookingPolicies,
  storeAppliesVipDiscount,
} from '../../utils/storeBookingPolicies';
import { ExclamationTriangleIcon } from '@heroicons/react/24/outline';

interface BookingData {
  totalPlayers: number;
  contactName: string;
  contactEmail: string;
  contactPhone: string;
}

interface BookingSummaryProps {
  court: any;
  date: string;
  timeSlot: { start: string; end: string } | null;
  bookingData: BookingData;
  availability: any;
  onReset: () => void;
  onPrevStep?: () => void;
  onEditBooking?: (field: keyof BookingData, value: any) => void;
  includeSoloCourt?: boolean;
  soloCourtAvailable?: boolean;
  onToggleSoloCourt?: (include: boolean) => void;
  storeName?: string;
  storeAddress?: string;
}

const BookingSummary: React.FC<BookingSummaryProps> = ({
  court,
  date,
  timeSlot,
  bookingData,
  availability,
  onReset,
  onPrevStep,
  onEditBooking,
  includeSoloCourt = false,
  soloCourtAvailable = false,
  onToggleSoloCourt,
  storeName,
  storeAddress,
}) => {
  const { createBooking, selectedStore } = useBooking();
  const { user } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const enableVipDiscount = storeAppliesVipDiscount(selectedStore);
  const showVipPromo = enableVipDiscount && user?.membershipLevel !== 'vip';
  const storePolicies = resolveStoreBookingPolicies(selectedStore?.bookingPolicies);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [specialRequests, setSpecialRequests] = useState('');
  const [redeemData, setRedeemData] = useState<any>(null);
  const [soleNoticeAcknowledged, setSoleNoticeAcknowledged] = useState(false);

  const contactComplete =
    Boolean(bookingData.contactName?.trim()) &&
    Boolean(bookingData.contactEmail?.trim()) &&
    Boolean(bookingData.contactPhone?.trim());

  const maxPlayers = Math.max(1, Number(court?.capacity) || 8);
  const playerOptions = useMemo(
    () => Array.from({ length: maxPlayers }, (_, i) => i + 1),
    [maxPlayers]
  );

  // 連鎖店：availability.pricing.totalPrice 已係 PV final；明細欄位由 API 帶嚟，本地唔重算活動
  const pricing = useMemo(() => {
    const p = availability?.pricing || {};
    const courtFinal =
      Number(p.finalCost ?? p.totalPrice) || 0;
    const courtList =
      Number(p.listPrice) ||
      (Number(p.vipDiscount) || Number(p.extraOff)
        ? courtFinal + (Number(p.vipDiscount) || 0) + (Number(p.extraOff) || 0)
        : courtFinal);
    const soloFee = includeSoloCourt ? 100 : 0;
    const listPrice = courtList + soloFee;
    let discounted = courtFinal + soloFee;
    if (redeemData) discounted = Math.max(0, discounted - redeemData.discountAmount);
    const feePct = Number(selectedStore?.platformFeePercent) || 0;
    const platformFee =
      feePct > 0 && discounted > 0 ? Math.round((discounted * feePct) / 100) : 0;
    return {
      listPrice,
      courtListPrice: courtList,
      courtFinal,
      discounted,
      vipSaved: Number(p.vipDiscount) || 0,
      extraOff: Number(p.extraOff) || 0,
      discountLabel: p.discountLabel || '',
      feePct,
      platformFee,
      grandTotal: discounted + platformFee,
    };
  }, [
    availability?.pricing,
    includeSoloCourt,
    redeemData,
    selectedStore?.platformFeePercent,
  ]);

  const handleRedeemApplied = (redeemCodeData: any) => {
    setRedeemData(redeemCodeData);
  };

  const handleRedeemRemoved = () => {
    setRedeemData(null);
  };

  const formatTime = (time: string) => {
    const [hour, minute] = time.split(':');
    const hourNum = parseInt(hour, 10);
    const period = hourNum >= 12 ? 'PM' : 'AM';
    const displayHour = hourNum === 0 ? 12 : hourNum > 12 ? hourNum - 12 : hourNum;
    return `${displayHour}:${minute} ${period}`;
  };

  const calculateDuration = () => {
    if (!timeSlot) return 0;
    const start = timeSlot.start.split(':');
    const end = timeSlot.end.split(':');
    const startMinutes = parseInt(start[0], 10) * 60 + parseInt(start[1], 10);
    let endMinutes = parseInt(end[0], 10) * 60 + parseInt(end[1], 10);
    if (end[0] === '24' && end[1] === '00') {
      endMinutes = 24 * 60;
    }
    return endMinutes - startMinutes;
  };

  const normalizeTime = (time: string) => (time === '24:00' ? '00:00' : time);

  const dateLabel = new Date(`${date}T12:00:00`).toLocaleDateString('zh-TW', {
    month: 'short',
    day: 'numeric',
    weekday: 'short',
  });

  const handleSubmit = async () => {
    if (!user) {
      navigate('/login', {
        state: { from: { pathname: location.pathname, search: location.search, hash: location.hash } },
      });
      return;
    }
    if (!soleNoticeAcknowledged) {
      alert('請先閱讀並同意場地使用須知');
      return;
    }
    if (!court || !date || !timeSlot || !contactComplete) {
      alert('請完成所有必填信息');
      return;
    }

    setIsSubmitting(true);
    try {
      const newBooking = await createBooking({
        court: court._id,
        date,
        startTime: timeSlot.start,
        endTime: normalizeTime(timeSlot.end),
        players: [
          {
            name: bookingData.contactName,
            email: bookingData.contactEmail,
            phone: bookingData.contactPhone,
          },
        ],
        totalPlayers: bookingData.totalPlayers,
        specialRequests: specialRequests.trim() || undefined,
        includeSoloCourt: includeSoloCourt || false,
        redeemCodeId: redeemData?.id || undefined,
      });

      if (!newBooking._id) {
        throw new Error('預約創建失敗，未返回預約 ID');
      }

      alert('預約成功！已扣除積分。請留意您的郵箱，已發送預約碼到您的郵箱。');
      window.location.href = '/account/bookings';
    } catch (error: any) {
      const message = error?.message || '預約失敗，請稍後再試';
      const isInsufficientBalance =
        error?.isInsufficientBalance === true ||
        message.includes('積分餘額不足') ||
        message.includes('餘額不足');

      if (isInsufficientBalance) {
        const storeLabel = error?.storeName || selectedStore?.name || '此店鋪';
        const required = error?.requiredPoints;
        const available = error?.availablePoints;
        const availableStore = (error as { availableStore?: number })?.availableStore;
        const availablePlatform = (error as { availablePlatform?: number })?.availablePlatform;
        let detail = '';
        if (typeof required === 'number' && typeof available === 'number') {
          detail = `\n\n需要 ${required} 分，可用 ${available} 分`;
          if (typeof availableStore === 'number' && typeof availablePlatform === 'number') {
            detail += `（店鋪 ${availableStore} + 平台 ${availablePlatform}）`;
          }
        }
        const ok = window.confirm(
          `${storeLabel} 預約積分不足，建議先充值 PickCourt 平台積分（全聯盟通用）。${detail}\n\n是否前往充值頁？`
        );
        if (ok) {
          window.location.assign(
            buildAccountRechargeUrl(undefined, {
              from: 'booking',
              reason: 'insufficient_balance',
            })
          );
        }
        return;
      }
      alert(message);
    } finally {
      setIsSubmitting(false);
    }
  };

  if (!court || !date || !timeSlot) {
    return (
      <div className="text-center py-10">
        <ExclamationTriangleIcon className="w-10 h-10 text-amber-500 mx-auto mb-3" />
        <p className="text-gray-600">請先揀好時段</p>
      </div>
    );
  }

  const canPay =
    Boolean(user) && soleNoticeAcknowledged && contactComplete && !isSubmitting;

  return (
    <div className="space-y-5">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-gray-900 tracking-tight">確認扣款</h2>
          <p className="mt-1 text-sm text-gray-600">核對後同意須知即可完成</p>
        </div>
        <button
          type="button"
          onClick={onPrevStep || onReset}
          className="shrink-0 text-sm font-medium text-[#0f1f3d] underline-offset-2 hover:underline"
        >
          改時段
        </button>
      </div>

      {/* 預約事實：單列摘要，唔再拆多卡 */}
      <div className="rounded-xl border border-slate-200 bg-slate-50/80 px-4 py-3.5">
        <p className="font-semibold text-[#0f1f3d]">
          {storeName ? `${storeName} · ` : ''}
          {court.name}
        </p>
        <p className="mt-1 text-sm text-gray-700">
          {dateLabel} · {formatTime(timeSlot.start)}–{formatTime(timeSlot.end)}
          <span className="text-gray-500">（{calculateDuration()} 分鐘）</span>
        </p>
        {storeAddress && (
          <p className="mt-1 text-xs text-gray-500 truncate">{storeAddress}</p>
        )}
      </div>

      {/* 人數：直接點選 */}
      <div>
        <p className="text-sm font-medium text-gray-900 mb-2">人數</p>
        <div
          className="flex flex-wrap gap-2"
          role="radiogroup"
          aria-label="預約人數"
        >
          {playerOptions.map((n) => {
            const selected = bookingData.totalPlayers === n;
            return (
              <button
                key={n}
                type="button"
                role="radio"
                aria-checked={selected}
                onClick={() => onEditBooking?.('totalPlayers', n)}
                className={`min-w-[2.75rem] h-11 px-3 rounded-xl text-sm font-semibold transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#c9a227] focus-visible:ring-offset-2 ${
                  selected
                    ? 'bg-[#0f1f3d] text-white'
                    : 'bg-white border border-slate-200 text-gray-700 hover:border-[#0f1f3d]/40'
                }`}
              >
                {n}
              </button>
            );
          })}
        </div>
      </div>

      {/* 聯絡：完整時一行；否則表單 */}
      <div>
        <div className="flex items-center justify-between gap-2 mb-2">
          <p className="text-sm font-medium text-gray-900">負責人</p>
          {contactComplete ? (
            <span className="text-xs text-emerald-700">帳戶已帶入</span>
          ) : (
            <span className="text-xs text-amber-700">請補齊</span>
          )}
        </div>
        {contactComplete ? (
          <p className="text-sm text-gray-700">
            {bookingData.contactName}
            <span className="text-gray-400"> · </span>
            {bookingData.contactPhone}
            <span className="text-gray-400"> · </span>
            <span className="break-all">{bookingData.contactEmail}</span>
          </p>
        ) : (
          <div className="grid gap-2 sm:grid-cols-3">
            <input
              type="text"
              value={bookingData.contactName}
              onChange={(e) => onEditBooking?.('contactName', e.target.value)}
              className="w-full px-3 py-2.5 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-[#c9a227]/50"
              placeholder="姓名"
              aria-label="姓名"
            />
            <input
              type="tel"
              value={bookingData.contactPhone}
              onChange={(e) => onEditBooking?.('contactPhone', e.target.value)}
              className="w-full px-3 py-2.5 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-[#c9a227]/50"
              placeholder="電話"
              aria-label="電話"
            />
            <input
              type="email"
              value={bookingData.contactEmail}
              onChange={(e) => onEditBooking?.('contactEmail', e.target.value)}
              className="w-full px-3 py-2.5 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-[#c9a227]/50 sm:col-span-1"
              placeholder="電郵"
              aria-label="電郵"
            />
          </div>
        )}
      </div>

      {/* 價錢：總額先行，明細摺疊 */}
      {availability && (
        <div className="rounded-xl border border-slate-200 px-4 py-3.5">
          <div className="flex items-baseline justify-between gap-3">
            <span className="text-sm font-medium text-gray-900">應付積分</span>
            <span className="text-2xl font-bold tabular-nums text-[#0f1f3d]">
              {pricing.grandTotal}
            </span>
          </div>
          {showVipPromo && (
            <p className="mt-2 text-xs text-gray-600">VIP 會員場租 8 折（服務費照收）</p>
          )}
          <details className="mt-2 group">
            <summary className="cursor-pointer text-xs font-medium text-gray-500 hover:text-gray-800 list-none flex items-center gap-1">
              <span className="underline-offset-2 group-open:underline">明細</span>
            </summary>
            <div className="mt-3 space-y-1.5 text-sm text-gray-600">
              <div className="flex justify-between">
                <span>場地費用</span>
                <span className="tabular-nums">{pricing.courtListPrice}</span>
              </div>
              {pricing.vipSaved > 0 && (
                <div className="flex justify-between text-emerald-700">
                  <span className="flex items-center gap-1.5">
                    <span className="text-[10px] font-semibold bg-emerald-100 text-emerald-800 px-1.5 py-0.5 rounded">
                      VIP
                    </span>
                    {(pricing.discountLabel || '會員折扣').split('，')[0]}
                  </span>
                  <span className="tabular-nums">−{pricing.vipSaved}</span>
                </div>
              )}
              {pricing.extraOff > 0 && (
                <div className="flex justify-between text-emerald-700">
                  <span>
                    {(pricing.discountLabel || '').includes('半價')
                      ? '租用2小時半價優惠'
                      : '限時優惠'}
                  </span>
                  <span className="tabular-nums">−{pricing.extraOff}</span>
                </div>
              )}
              {includeSoloCourt && (
                <div className="flex justify-between">
                  <span>單人場加購</span>
                  <span className="tabular-nums">100</span>
                </div>
              )}
              {redeemData && (
                <div className="flex justify-between text-[#0f1f3d]">
                  <span>兌換碼 {redeemData.name}</span>
                  <span className="tabular-nums">−{redeemData.discountAmount}</span>
                </div>
              )}
              <div className="flex justify-between">
                <span>
                  平台服務費
                  {pricing.feePct > 0 ? `（${pricing.feePct}%）` : ''}
                </span>
                <span className="tabular-nums">{pricing.platformFee}</span>
              </div>
            </div>
          </details>
        </div>
      )}

      <details className="rounded-xl border border-slate-200 px-4 py-3 group">
        <summary className="cursor-pointer list-none flex items-center justify-between text-sm font-medium text-gray-900">
          <span>更多選項</span>
          <span className="text-xs font-normal text-gray-500 group-open:hidden">
            兌換碼 · 單人場 · 備註
          </span>
        </summary>
        <div className="mt-4 space-y-4">
          {court?.type === 'competition' && soloCourtAvailable && onToggleSoloCourt && (
            <label className="flex items-center gap-3 cursor-pointer text-sm text-gray-800">
              <input
                type="checkbox"
                checked={includeSoloCourt}
                onChange={(e) => onToggleSoloCourt(e.target.checked)}
                className="w-4 h-4 rounded border-gray-300 text-[#0f1f3d] focus:ring-[#c9a227]"
              />
              同時租用單人場（+100 積分）
            </label>
          )}
          {availability && (
            <RedeemCodeInput
              amount={(availability.pricing?.totalPrice || 0) + (includeSoloCourt ? 100 : 0)}
              orderType="booking"
              onRedeemApplied={handleRedeemApplied}
              onRedeemRemoved={handleRedeemRemoved}
              restrictedCode="booking"
              bookingContext={{
                courtId: court?._id,
                date,
                startTime: timeSlot?.start,
                pricingSlotName: availability?.pricing?.slotName,
              }}
            />
          )}
          <div>
            <label className="block text-xs font-medium text-gray-600 mb-1.5">
              備註（可選）
            </label>
            <textarea
              value={specialRequests}
              onChange={(e) => setSpecialRequests(e.target.value)}
              className="w-full p-2.5 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-[#c9a227]/50"
              rows={2}
              placeholder="特殊要求…"
              maxLength={500}
            />
          </div>
        </div>
      </details>

      <details className="rounded-xl border border-slate-200 px-4 py-3">
        <summary className="cursor-pointer list-none text-sm font-medium text-gray-900">
          取消／天氣政策與提醒
        </summary>
        <div className="mt-3 space-y-3 text-sm text-gray-700">
          <ul className="space-y-1 list-disc list-inside">
            {storePolicies.cancellationLines.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
          <ul className="space-y-1 list-disc list-inside text-gray-600">
            {storePolicies.importantRemindersLines.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        </div>
      </details>

      {/* 須知 + CTA 貼近決策 */}
      <div className="rounded-xl border border-slate-200 px-4 py-3.5 space-y-3">
        <details open className="group">
          <summary className="cursor-pointer list-none text-sm font-medium text-gray-900">
            場地使用須知
          </summary>
          <p className="mt-2 text-sm text-gray-700 leading-relaxed whitespace-pre-line max-h-28 overflow-y-auto rounded-lg bg-slate-50 px-3 py-2">
            {storePolicies.usageNoticeText}
          </p>
        </details>
        <label className="flex items-start gap-3 cursor-pointer">
          <input
            type="checkbox"
            checked={soleNoticeAcknowledged}
            onChange={(e) => setSoleNoticeAcknowledged(e.target.checked)}
            className="mt-0.5 w-4 h-4 rounded border-gray-300 text-[#0f1f3d] focus:ring-[#c9a227]"
          />
          <span className="text-sm text-gray-800">
            已閱讀並同意須知，確認繼續預約及積分扣款。
          </span>
        </label>
      </div>

      <div className="flex flex-col-reverse sm:flex-row gap-2.5 pt-1">
        <button
          type="button"
          onClick={onPrevStep || onReset}
          className="flex-1 py-3 px-5 rounded-xl border border-slate-300 text-sm font-medium text-gray-700 hover:bg-slate-50 transition-colors"
        >
          改時段
        </button>
        <button
          type="button"
          onClick={() => void handleSubmit()}
          disabled={!canPay}
          className={`flex-[2] py-3 px-5 rounded-xl text-sm font-semibold transition-colors ${
            canPay
              ? 'bg-[#c9a227] text-[#0f1f3d] hover:bg-[#b8921f]'
              : 'bg-slate-100 text-slate-400 cursor-not-allowed'
          }`}
        >
          {isSubmitting ? '處理中…' : `確認並扣款${availability ? ` · ${pricing.grandTotal}` : ''}`}
        </button>
      </div>

      {!user && (
        <p className="text-sm text-amber-900 bg-amber-50 border border-amber-100 rounded-xl px-3 py-2.5">
          可先睇位同價錢；落訂前請先{' '}
          <Link
            to="/login"
            state={{ from: { pathname: location.pathname, search: location.search, hash: location.hash } }}
            className="font-semibold underline underline-offset-2"
          >
            登入
          </Link>
        </p>
      )}
    </div>
  );
};

export default BookingSummary;
