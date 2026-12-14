/**
 * 額外服務準備通知：球友勾選額外服務／加租場地後，WhatsApp 通知店鋪
 * 設定：Store.extraServiceNotify { enabled, notifyPhones }
 */

const Store = require('../models/Store');
const Booking = require('../models/Booking');
const whatsappMessaging = require('./whatsappMessagingService');

function parsePhones(list) {
  return (Array.isArray(list) ? list : [])
    .map((p) => String(p || '').trim())
    .filter(Boolean);
}

function formatDateLabel(date) {
  if (!date) return '';
  const d = new Date(date);
  if (Number.isNaN(d.getTime())) return String(date);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function collectExtraLines(booking) {
  const lines = [];
  const extras = Array.isArray(booking?.extras) ? booking.extras : [];
  for (const row of extras) {
    if (!row) continue;
    const name = String(row.name || row.title || '').trim() || '額外服務';
    const amount = Number(row.amount);
    const amountLabel = Number.isFinite(amount) ? `（${amount} 積分）` : '';
    const kindHint = row.kind === 'court' || row.targetCourt ? ' · 加租場地' : '';
    lines.push(`• ${name}${kindHint}${amountLabel}`);
  }
  if (booking?.includeSoloCourt && !lines.some((l) => /單人場/.test(l))) {
    const fee = Number(booking?.pricing?.soloCourtFee);
    const feeLabel = Number.isFinite(fee) && fee > 0 ? `（${fee} 積分）` : '';
    lines.push(`• 同時租用單人場${feeLabel}`);
  }
  return lines;
}

function formatExtraServiceNotifyText({
  storeName,
  courtName,
  dateLabel,
  startTime,
  endTime,
  userName,
  userPhone,
  extraLines,
  bookingId,
}) {
  return [
    '【額外服務準備通知】',
    `店鋪：${storeName || 'PickleVibes'}`,
    `場地：${courtName || '-'}`,
    `日期：${dateLabel || '-'}`,
    `時段：${startTime || ''}–${endTime || ''}`,
    userName || userPhone
      ? `球友：${[userName, userPhone].filter(Boolean).join(' / ')}`
      : null,
    '── 請準備 ──',
    ...extraLines,
    bookingId ? `預約：…${String(bookingId).slice(-6)}` : null,
  ]
    .filter(Boolean)
    .join('\n');
}

/**
 * 預約建立後：若有額外服務／單人場加購，通知店鋪
 */
async function notifyExtraServicesOnBookingCreated(bookingInput) {
  try {
    let booking = bookingInput;
    const bookingId = booking?._id || booking?.id;
    if (!bookingId) return { skipped: true, reason: 'no_booking' };

    if (!booking.court?.name || !booking.user?.name) {
      booking = await Booking.findById(bookingId)
        .populate('court', 'name number type')
        .populate('user', 'name phone')
        .populate('store', 'name')
        .lean();
    } else if (typeof booking.toObject === 'function') {
      booking = booking.toObject();
    }

    if (!booking) return { skipped: true, reason: 'booking_not_found' };

    const extraLines = collectExtraLines(booking);
    if (!extraLines.length) {
      return { skipped: true, reason: 'no_extras' };
    }

    const storeId = booking.store?._id || booking.store;
    if (!storeId) return { skipped: true, reason: 'no_store' };

    const store =
      booking.store && typeof booking.store === 'object' && booking.store.extraServiceNotify
        ? booking.store
        : await Store.findById(storeId)
            .select('name extraServiceNotify')
            .lean();

    if (!store) return { skipped: true, reason: 'store_not_found' };

    const cfg = store.extraServiceNotify || {};
    if (!cfg.enabled) return { skipped: true, reason: 'disabled' };

    const phones = parsePhones(cfg.notifyPhones);
    if (!phones.length) return { skipped: true, reason: 'no_phones' };

    if (!whatsappMessaging.isWhatsAppConfigured()) {
      return { skipped: true, reason: 'whatsapp_not_configured' };
    }

    const courtName =
      typeof booking.court === 'object'
        ? booking.court.name
        : String(booking.court || '');
    const userName =
      typeof booking.user === 'object' ? booking.user.name : '';
    const userPhone =
      typeof booking.user === 'object' ? booking.user.phone : '';
    const players0 = Array.isArray(booking.players) ? booking.players[0] : null;

    const customer = [userName || players0?.name || '', userPhone || players0?.phone || '']
      .filter(Boolean)
      .join(' / ') || '—';
    const dateLabel = formatDateLabel(booking.date);
    const timeRange = `${booking.startTime || ''}–${booking.endTime || ''}`;
    // Meta template 參數唔准換行
    const prepareList = extraLines
      .map((l) => String(l).replace(/^•\s*/, '').trim())
      .filter(Boolean)
      .join('；') || '—';
    const bookingTail = `…${String(booking._id).slice(-6)}`;

    const openWaText = formatExtraServiceNotifyText({
      storeName: store.name,
      courtName,
      dateLabel,
      startTime: booking.startTime,
      endTime: booking.endTime,
      userName: userName || players0?.name || '',
      userPhone: userPhone || players0?.phone || '',
      extraLines,
      bookingId: booking._id,
    });

    const results = await whatsappMessaging.sendExtraServicePrepareToMany(
      phones,
      {
        storeName: store.name,
        courtName,
        dateLabel,
        timeRange,
        customer,
        prepareList,
        bookingId: bookingTail,
      },
      openWaText
    );
    console.log('✅ 額外服務準備通知已發送:', {
      bookingId: String(booking._id),
      phones: phones.length,
      extras: extraLines.length,
    });
    return { success: true, results };
  } catch (err) {
    console.error('❌ 額外服務準備通知失敗:', err.message);
    return { success: false, error: err.message };
  }
}

module.exports = {
  collectExtraLines,
  formatExtraServiceNotifyText,
  notifyExtraServicesOnBookingCreated,
};
