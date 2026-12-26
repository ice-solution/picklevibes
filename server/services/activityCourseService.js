/**
 * 多分堂課程：名額重算、成團 WhatsApp、取消課堂退款
 * 舊 single 活動唔經呢度
 */
const Activity = require('../models/Activity');
const ActivityRegistration = require('../models/ActivityRegistration');
const UserBalance = require('../models/UserBalance');
const Store = require('../models/Store');
const whatsapp = require('./whatsappMessagingService');

function isMultiSession(activity) {
  return activity?.courseMode === 'multi_session';
}

function sessionUnitPrice(activity) {
  const n = Number(activity.pricePerSession);
  if (Number.isFinite(n) && n >= 0) return n;
  return Number(activity.price) || 0;
}

function formatSessionLabel(session) {
  if (!session?.startAt) return '課堂';
  const start = new Date(session.startAt);
  const end = new Date(session.endAt || session.startAt);
  const date = start.toLocaleDateString('zh-HK', {
    timeZone: 'Asia/Hong_Kong',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    weekday: 'short',
  });
  const t0 = start.toLocaleTimeString('zh-HK', {
    timeZone: 'Asia/Hong_Kong',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
  const t1 = end.toLocaleTimeString('zh-HK', {
    timeZone: 'Asia/Hong_Kong',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
  return `${date} ${t0}–${t1}`;
}

/** 由報名紀錄重算各堂 currentParticipants */
async function recountSessionParticipants(activityId) {
  const activity = await Activity.findById(activityId);
  if (!activity || !isMultiSession(activity)) return activity;

  const regs = await ActivityRegistration.find({
    activity: activityId,
    status: 'registered',
  }).select('participantCount selectedSessionIds');

  const counts = new Map();
  for (const reg of regs) {
    const n = Number(reg.participantCount) || 0;
    for (const sid of reg.selectedSessionIds || []) {
      const key = String(sid);
      counts.set(key, (counts.get(key) || 0) + n);
    }
  }

  let activityTotal = 0;
  for (const session of activity.sessions || []) {
    const c = counts.get(String(session._id)) || 0;
    session.currentParticipants = c;
    if (session.status !== 'cancelled') {
      activityTotal += c;
    }
  }
  // 多分堂：activity.currentParticipants 用「各堂人數加總」作列表參考
  activity.currentParticipants = activityTotal;
  await activity.save();
  return activity;
}

async function notifySessionPhones(activity, session, text) {
  const sessionId = String(session._id);
  const regs = await ActivityRegistration.find({
    activity: activity._id,
    status: 'registered',
    selectedSessionIds: session._id,
  })
    .populate('user', 'name phone')
    .select('contactInfo user participantCount');

  const phones = [];
  for (const reg of regs) {
    const phone = reg.contactInfo?.phone || reg.user?.phone;
    if (phone && whatsapp.isValidPhoneNumber?.(phone)) {
      phones.push(phone);
    } else if (phone) {
      phones.push(phone);
    }
  }
  if (!phones.length) {
    return { sent: 0, skipped: true };
  }
  if (!whatsapp.isWhatsAppConfigured()) {
    console.warn('[activityCourse] WhatsApp 未設定，略過通知:', text.slice(0, 80));
    return { sent: 0, skipped: true, reason: 'not_configured' };
  }
  const result = await whatsapp.sendTextToMany(phones, text);
  return { sent: phones.length, result, sessionId };
}

/**
 * 報名後檢查：人數 ≥ minToConfirm → confirmed + WA
 */
async function maybeConfirmSessionsAfterRegistration(activityId, touchedSessionIds = []) {
  let activity = await Activity.findById(activityId);
  if (!activity || !isMultiSession(activity)) return { confirmed: [] };

  activity = await recountSessionParticipants(activityId);
  const confirmed = [];
  const touchSet = new Set((touchedSessionIds || []).map(String));

  for (const session of activity.sessions || []) {
    if (session.status !== 'open') continue;
    if (touchSet.size && !touchSet.has(String(session._id))) continue;
    const min = Number(session.minToConfirm) || 1;
    if ((session.currentParticipants || 0) < min) continue;

    session.status = 'confirmed';
    session.confirmedAt = new Date();
    confirmed.push(session);
  }

  if (confirmed.length) {
    await activity.save();
    for (const session of confirmed) {
      const label = formatSessionLabel(session);
      const text =
        `【PickleVibes 課堂成團】\n` +
        `活動：${activity.title}\n` +
        `課堂：${label}\n` +
        `已達成團人數（${session.minToConfirm}），課堂確認舉行。\n` +
        `地點：${activity.location || '—'}`;
      try {
        // eslint-disable-next-line no-await-in-loop
        await notifySessionPhones(activity, session, text);
      } catch (err) {
        console.error('[activityCourse] 成團通知失敗:', err.message);
      }
    }
  }

  return { confirmed: confirmed.map((s) => String(s._id)) };
}

/**
 * Admin 取消某一堂：WA 通知 + 按 sessionCharges 退積分
 */
async function cancelActivitySession({
  activityId,
  sessionId,
  adminUserId,
  reason = '',
}) {
  const activity = await Activity.findById(activityId);
  if (!activity || !isMultiSession(activity)) {
    const err = new Error('此活動不是多分堂課程');
    err.status = 400;
    throw err;
  }

  const session = (activity.sessions || []).id(sessionId);
  if (!session) {
    const err = new Error('找不到該課堂');
    err.status = 404;
    throw err;
  }
  if (session.status === 'cancelled') {
    const err = new Error('該課堂已取消');
    err.status = 400;
    throw err;
  }

  session.status = 'cancelled';
  session.cancelledAt = new Date();
  session.cancelReason = String(reason || '管理員取消課堂').trim();
  await activity.save();

  const regs = await ActivityRegistration.find({
    activity: activityId,
    status: 'registered',
    selectedSessionIds: session._id,
  }).populate('user', 'name phone email');

  const refunds = [];
  for (const reg of regs) {
    const charge = (reg.sessionCharges || []).find(
      (c) => String(c.sessionId) === String(session._id) && !c.refunded
    );
    const amount = charge ? Number(charge.amount) || 0 : 0;
    if (amount > 0) {
      // eslint-disable-next-line no-await-in-loop
      const balance = await UserBalance.findOne({ user: reg.user._id || reg.user });
      if (balance) {
        // eslint-disable-next-line no-await-in-loop
        await balance.refund(
          amount,
          `活動課堂取消退款 - ${activity.title}（${formatSessionLabel(session)}）`
        );
      }
      if (charge) {
        charge.refunded = true;
        charge.refundedAt = new Date();
      }
      refunds.push({
        registrationId: String(reg._id),
        userId: String(reg.user._id || reg.user),
        amount,
      });
    }

    // 若所有堂都已退完／只剩已取消堂，可標註備註；報名狀態保持 registered（其餘堂仍有效）
    // eslint-disable-next-line no-await-in-loop
    await reg.save();
  }

  const label = formatSessionLabel(session);
  const text =
    `【PickleVibes 課堂取消】\n` +
    `活動：${activity.title}\n` +
    `課堂：${label}\n` +
    `原因：${session.cancelReason || '未成團／管理員取消'}\n` +
    `相關積分已退回帳戶。\n` +
    `（操作者 admin ${adminUserId || ''}）`;

  try {
    await notifySessionPhones(activity, session, text);
  } catch (err) {
    console.error('[activityCourse] 取消通知失敗:', err.message);
  }

  await recountSessionParticipants(activityId);

  return {
    session: session.toObject(),
    refunds,
    refundTotal: refunds.reduce((s, r) => s + r.amount, 0),
  };
}

function validateMultiSessionPayload(sessions, pricePerSession) {
  if (!Array.isArray(sessions) || sessions.length < 2) {
    return '多分堂課程請至少新增 2 個課堂時段';
  }
  const price = Number(pricePerSession);
  if (!Number.isFinite(price) || price < 0) {
    return '請填寫每堂費用';
  }
  for (let i = 0; i < sessions.length; i += 1) {
    const s = sessions[i];
    const start = new Date(s.startAt);
    const end = new Date(s.endAt);
    if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
      return `第 ${i + 1} 堂時間無效`;
    }
    if (start >= end) {
      return `第 ${i + 1} 堂開始時間必須早於結束時間`;
    }
    const maxP = Number(s.maxParticipants);
    const minC = Number(s.minToConfirm);
    if (!Number.isFinite(maxP) || maxP < 1) {
      return `第 ${i + 1} 堂名額無效`;
    }
    if (!Number.isFinite(minC) || minC < 1 || minC > maxP) {
      return `第 ${i + 1} 堂成團人數須介乎 1～名額上限`;
    }
  }
  return null;
}

function normalizeSessionsFromBody(raw) {
  let list = raw;
  if (typeof raw === 'string') {
    try {
      list = JSON.parse(raw);
    } catch {
      return [];
    }
  }
  if (!Array.isArray(list)) return [];
  return list.map((s) => ({
    startAt: s.startAt,
    endAt: s.endAt,
    maxParticipants: Number(s.maxParticipants) || 10,
    minToConfirm: Number(s.minToConfirm) || 1,
    currentParticipants: 0,
    status: 'open',
  }));
}

async function resolveActivityStore(activity) {
  const storeId = activity?.store?._id || activity?.store;
  if (storeId) {
    const byId = await Store.findById(storeId).select('name extraServiceNotify').lean();
    if (byId) return byId;
  }
  const location = String(activity?.location || '').trim();
  if (!location) return null;
  return Store.findOne({ address: location }).select('name extraServiceNotify').lean();
}

/**
 * 用戶事後加選／改選課堂後，WhatsApp 通知該店「額外服務準備」電話。
 */
async function notifyAdminsOfSessionChange({
  activity,
  user,
  participantCount,
  addedLabels,
  removedLabels,
  selectedLabels,
}) {
  const store = await resolveActivityStore(activity);
  const phones = [
    ...new Set(
      (store?.extraServiceNotify?.notifyPhones || [])
        .map((p) => String(p || '').trim())
        .filter(Boolean)
    ),
  ];
  if (!phones.length) {
    console.warn(
      '[activityCourse] 店鋪未設定額外服務通知電話，略過加堂 WhatsApp',
      activity?.title || '',
      store?.name || activity?.location || ''
    );
    return { sent: 0, skipped: true, reason: 'no_store_phone' };
  }
  if (!whatsapp.isWhatsAppConfigured()) {
    console.warn('[activityCourse] WhatsApp 未設定，略過加堂通知');
    return { sent: 0, skipped: true, reason: 'not_configured' };
  }

  const lines = [
    '【分堂課程更新】',
    `課程：${activity.title}`,
    `學員：${user?.name || '—'} ${user?.phone || ''}`.trim(),
    `人數：${participantCount} 人`,
  ];
  if (addedLabels.length) {
    lines.push('新增課堂：');
    addedLabels.forEach((label) => lines.push(`• ${label}`));
  }
  if (removedLabels.length) {
    lines.push('取消課堂：');
    removedLabels.forEach((label) => lines.push(`• ${label}`));
  }
  if (selectedLabels.length) {
    lines.push('目前已選：');
    selectedLabels.forEach((label) => lines.push(`• ${label}`));
  }

  const result = await whatsapp.sendTextToMany(phones, lines.join('\n'));
  return { sent: phones.length, result };
}

module.exports = {
  isMultiSession,
  sessionUnitPrice,
  formatSessionLabel,
  recountSessionParticipants,
  maybeConfirmSessionsAfterRegistration,
  cancelActivitySession,
  validateMultiSessionPayload,
  normalizeSessionsFromBody,
  notifyAdminsOfSessionChange,
};
