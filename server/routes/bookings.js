const express = require('express');
const mongoose = require('mongoose');
const { body, validationResult, query } = require('express-validator');
const Booking = require('../models/Booking');
const Court = require('../models/Court');
const User = require('../models/User');
const UserBalance = require('../models/UserBalance');
const {
  getAvailableBalanceForStore,
  deductForStoreBooking,
  refundForStoreBooking,
  attachRelatedBookingToSpend,
} = require('../services/storeBalanceService');
const { auth, adminAuth } = require('../middleware/auth');
const { applyStoreScope, canAccessStore, loadTenantAccess } = require('../utils/tenantAccess');
const { isUserVipActive, resolveMembership } = require('../utils/platformMembershipService');
const whatsappService = require('../services/whatsappService');
const {
  sendBookingNotification,
  applyTempAuthToBooking,
  sendWhatsAppBookingConfirmationStub,
  resendBookingNotification,
  isUnifiedBookingWhatsAppEnabled,
  sendBookingCancellationWhatsApp,
} = require('../services/bookingNotificationService');
const Store = require('../models/Store');
const Config = require('../models/Config');
const { collectBundledBookingIds } = require('../utils/bookingBundle');
const { consumeRedeemCodeOnce } = require('../services/redeemUsageService');
const { assertRedeemCodePricingSlotAllowed } = require('../utils/redeemBookingContext');

function currentUserId(user) {
  return String(user?._id || user?.id || '');
}

function bookingUserId(booking) {
  if (!booking?.user) return '';
  return String(booking.user._id || booking.user);
}

function bookingStoreId(booking) {
  const direct = booking?.store?._id || booking?.store;
  if (direct) return String(direct);
  const viaCourt = booking?.court?.store?._id || booking?.court?.store;
  return viaCourt ? String(viaCourt) : '';
}

/** 預約本人、平台 admin、或有該店權限的店鋪員工 */
async function assertCanAccessBooking(req, booking) {
  const uid = currentUserId(req.user);
  const ownerId = bookingUserId(booking);
  if (ownerId && ownerId === uid) {
    return { asOwner: true, asBackoffice: false };
  }

  if (req.user.role === 'admin') {
    return { asOwner: false, asBackoffice: true };
  }

  if (!req.tenantAccess) {
    req.tenantAccess = await loadTenantAccess(req.user);
  }
  const storeId = bookingStoreId(booking);
  if (storeId && canAccessStore(req.tenantAccess, storeId)) {
    return { asOwner: false, asBackoffice: true };
  }

  const err = new Error('無權限查看此預約');
  err.status = 403;
  throw err;
}
const { scheduleTuyaCourtSync, scheduleTuyaCourtsSync } = require('../services/tuyaSchedulerService');
const { settleBookingWithPoints, getSettlePreview } = require('../services/bookingSettleService');

const router = express.Router();

// 輔助函數：將 24:00 轉換為 00:00
function normalizeTime(time) {
  if (time === '24:00') {
    return '00:00';
  }
  return time;
}

// 輔助函數：將 24:00 轉換為下一天的 00:00
function normalizeDateTime(date, time) {
  const normalizedDate = new Date(date);
  
  if (time === '24:00') {
    // 如果是 24:00，則轉換為下一天的 00:00
    normalizedDate.setDate(normalizedDate.getDate() + 1);
    return { date: normalizedDate, time: '00:00' };
  }
  
  return { date: normalizedDate, time };
}

// @route   POST /api/bookings
// @desc    創建新預約
// @access  Private
router.post('/', [
  auth,
  body('court').isMongoId().withMessage('請提供有效的場地ID'),
  body('date').isISO8601().withMessage('請提供有效的日期格式'),
  body('startTime').matches(/^([0-1]?[0-9]|2[0-3]):[0-5][0-9]$/).withMessage('請提供有效的開始時間'),
  // 結束時間允許 00:00-23:59，另外特別允許 24:00 作為結束時間（代表隔天 00:00）
  body('endTime').matches(/^((?:[0-1]?[0-9]|2[0-3]):[0-5][0-9]|24:00)$/).withMessage('請提供有效的結束時間'),
  body('players').isArray({ min: 1, max: 7 }).withMessage('玩家信息必須是1-7個對象的數組'),
  body('players.*.name').trim().isLength({ min: 1, max: 50 }).withMessage('玩家姓名必須在1-50個字符之間'),
  body('players.*.email').isEmail().withMessage('玩家電子郵件格式無效'),
  body('players.*.phone').matches(/^[0-9]+$/).withMessage('玩家電話號碼只能包含數字'),
  body('specialRequests').optional().trim().isLength({ max: 500 }).withMessage('特殊要求不能超過500個字符'),
  body('includeSoloCourt').optional().isBoolean().withMessage('單人場租用選項必須是布爾值'),
  body('customPoints').optional().isInt({ min: 0 }).withMessage('自訂積分必須是非負整數'),
  body('isCustomPoints').optional().isBoolean().withMessage('自訂積分選項必須是布爾值')
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ 
        message: '輸入驗證失敗',
        errors: errors.array()
      });
    }

    let { user, court, date, startTime, endTime, players, totalPlayers, specialRequests, includeSoloCourt = false, redeemCodeId, customPoints, isCustomPoints = false } = req.body;
    
    // 只有管理員才能 bypass 限制
    const bypassRestrictions = req.user.role === 'admin' && req.body.bypassRestrictions === true;
    /**
     * 後台建單且未勾選「管理員權限」時：僅放寬「可預約天數上限」與「營業時段 isOpenAt」，
     * 其餘與一般用戶相同（含場地啟用、1～2 小時時長）；照常扣積分。
     * 勾選管理員權限時：仍會檢查時段衝突（不可與現有預約重疊），其餘可繞過（不扣分等）。
     */
    const adminRelaxRules = req.user.role === 'admin' && !bypassRestrictions;

    // 如果沒有指定用戶（普通用戶創建），使用當前登錄用戶
    // 如果指定了用戶（管理員創建），使用指定的用戶
    const bookingUserId = user || req.user.id;
    
    // 調試：記錄接收到的參數
    console.log('🔍 預約創建請求參數:', {
      court,
      date,
      startTime,
      endTime,
      players: players?.length,
      totalPlayers,
      specialRequests,
      includeSoloCourt
    });

    // 將 24:00 轉換為下一天的 00:00
    const normalizedEndTime = normalizeDateTime(date, endTime);
    const normalizedStartTime = { date: new Date(date), time: startTime };
    
    // 使用標準化後的時間
    endTime = normalizedEndTime.time;
    const endDate = normalizedEndTime.date;

    // 已過時段：一般用戶／未完全 bypass 的後台建單一律擋（含連鎖店 early-return 路徑）
    if (!bypassRestrictions && !adminRelaxRules) {
      const { isBookingStartInPast, getHKCalendarYMD } = require('../utils/bookingDateTime');
      const dateYmdEarly =
        typeof date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(date)
          ? date
          : getHKCalendarYMD(new Date(date));
      if (isBookingStartInPast(dateYmdEarly, startTime)) {
        return res.status(400).json({
          message: '不可預約已過去的時段，請選擇稍後的時間',
          code: 'PAST_SLOT',
        });
      }
    }

    // 連鎖店（isChainStore）：扣 PickCourt 積分，再喺 PickleVibes 占場（含本機 stub court）
    console.log('🔍 預約步驟: findCourt', court);
    let courtDoc = await Court.findById(court);
    console.log('🔍 預約步驟: courtFound', {
      found: Boolean(courtDoc),
      name: courtDoc?.name,
      store: String(courtDoc?.store || ''),
    });
    {
      const {
        shouldProxyChainStore,
        findLocalStoreByRef,
        tryResolveRemoteCourtForProxy,
        ensureLocalCourtStubFromRemote,
        PickleVibesApiError,
      } = require('../services/chainCourtProxy');
      const {
        createPickleVibesBotBooking,
        withPickCourtRemark,
      } = require('../services/picklevibesBookingClient');

      let chainLocalStore = null;
      if (courtDoc?.store) {
        chainLocalStore = await Store.findById(courtDoc.store).select(
          'name slug address isActive isChainStore enableVipDiscount enableSoloAddon platformFeePercent'
        );
      }

      const maybeChain =
        (chainLocalStore && shouldProxyChainStore(chainLocalStore)) || !courtDoc;
      console.log('🔍 預約步驟: chainGate', {
        maybeChain,
        isChainStore: Boolean(chainLocalStore?.isChainStore),
        storeSlug: chainLocalStore?.slug || null,
      });

      if (maybeChain) {
        let remoteCourt = null;
        try {
          remoteCourt = await tryResolveRemoteCourtForProxy(court);
        } catch (error) {
          console.error('解析遠端場地失敗:', error.message);
        }
        console.log('🔍 預約步驟: remoteCourt', {
          found: Boolean(remoteCourt),
          name: remoteCourt?.name || null,
          storeSlug: remoteCourt?.store?.slug || remoteCourt?.storeSlug || null,
        });

        if (remoteCourt) {
          const remoteStoreSlug = remoteCourt.store?.slug || remoteCourt.storeSlug;
          const localStore =
            chainLocalStore && shouldProxyChainStore(chainLocalStore)
              ? chainLocalStore
              : remoteStoreSlug
                ? await findLocalStoreByRef(remoteStoreSlug)
                : null;

          if (localStore && shouldProxyChainStore(localStore)) {
      const bookingUserDoc = await User.findById(bookingUserId);
      if (!bookingUserDoc) {
        return res.status(404).json({ message: '用戶不存在' });
      }
      const phone =
        bookingUserDoc.phone ||
        players?.[0]?.phone ||
        req.user?.phone;
      if (!phone) {
        return res.status(400).json({
          message: '無法完成連鎖店預約：請先在帳戶設定電話號碼',
          code: 'PHONE_REQUIRED',
        });
      }
      console.log('🔍 預約步驟: chainUserPhone', {
        hasPhone: Boolean(phone),
        phoneTail: String(phone).slice(-4),
      });

      const endTimeForApi = req.body.endTime === '24:00' ? '24:00' : endTime;
      const bookingDate = new Date(date);

      let availability;
      try {
        console.log('🔍 預約步驟: fetchRemoteAvailability');
        const { fetchCourtAvailabilityPreferFinal } = require('../services/picklevibesAvailabilityClient');
        availability = await fetchCourtAvailabilityPreferFinal(court, {
          date,
          startTime,
          endTime: endTimeForApi,
          phone,
          storeRef: localStore.slug,
        });
        console.log('🔍 預約步驟: remoteAvailability', {
          available: availability?.available,
          totalPrice: availability?.pricing?.totalPrice,
          finalCost: availability?.pricing?.finalCost,
          listPrice: availability?.pricing?.listPrice,
        });
      } catch (error) {
        console.error('查詢遠端時段失敗:', error.message);
        return res.status(502).json({ message: '無法查詢場地時段，請稍後再試' });
      }

      if (!availability?.available) {
        return res.status(400).json({
          message: availability?.reason || '該時間段不可用或已被預約',
          code: 'REMOTE_SLOT_UNAVAILABLE',
        });
      }

      const membership = await resolveMembership(bookingUserDoc);
      const { storeAppliesVipDiscount } = require('../utils/storeBookingPolicies');
      const isVip = membership.isVipActive && storeAppliesVipDiscount(localStore);
      if (includeSoloCourt && localStore.enableSoloAddon !== true) {
        return res.status(400).json({ message: '此店鋪未開放單人場加購' });
      }

      // 連鎖店：PickleVibes 回傳嘅 totalPrice／finalCost 已係最終應付（含 VIP／活動）
      const pricing = availability.pricing || {};
      let pointsToDeduct = Math.round(
        Number(pricing.finalCost ?? pricing.totalPrice) || 0
      );
      if (includeSoloCourt) pointsToDeduct += 100;

      if (pointsToDeduct <= 0) {
        return res.status(400).json({ message: '無法計算預約積分，請稍後再試' });
      }

      const { computePlatformServiceFee } = require('../utils/platformServiceFee');
      const feeInfo = computePlatformServiceFee(
        pointsToDeduct,
        localStore.platformFeePercent
      );
      const courtPayable = feeInfo.base;
      const chargeTotal = feeInfo.total;

      const storeId = localStore._id;
      const availableBalance = await getAvailableBalanceForStore(bookingUserId, storeId);
      if (availableBalance.total < chargeTotal) {
        return res.status(400).json({
          message: '積分餘額不足',
          code: 'INSUFFICIENT_STORE_BALANCE',
          required: chargeTotal,
          available: availableBalance.total,
          availableStore: availableBalance.store,
          availablePlatform: availableBalance.platform,
          discount: isVip ? 'VIP會員8折' : '無折扣',
          platformServiceFee: feeInfo.fee,
          storeId: String(storeId),
          storeSlug: localStore.slug || null,
          storeName: localStore.name || null,
        });
      }

      let deductionSplit = { storeUsed: 0, platformUsed: 0, total: 0 };
      try {
        deductionSplit = await deductForStoreBooking(
          bookingUserId,
          storeId,
          chargeTotal,
          `連鎖店預約 - ${localStore.name || localStore.slug} · ${remoteCourt.name || court} ${bookingDate.toDateString()} ${startTime}-${endTimeForApi}`,
          null
        );
      } catch (error) {
        return res.status(400).json({
          message: error.message || '積分餘額不足',
          code: 'INSUFFICIENT_STORE_BALANCE',
          required: chargeTotal,
          available: availableBalance.total,
        });
      }

      let remoteResult;
      try {
        console.log('🔍 預約步驟: createPickleVibesBotBooking start', {
          pointsToDeduct: courtPayable,
          platformServiceFee: feeInfo.fee,
          chargeTotal,
          storeUsed: deductionSplit.storeUsed,
          platformUsed: deductionSplit.platformUsed,
        });
        remoteResult = await createPickleVibesBotBooking({
          phone,
          court,
          date,
          startTime,
          endTime: endTimeForApi,
          totalPlayers: totalPlayers || players?.length || 1,
          specialRequests,
          includeSoloCourt,
          externalSettlement: true,
          externalNote: 'PickCourt 平台已結算',
          settledPoints: courtPayable,
        });
        console.log('🔍 預約步驟: createPickleVibesBotBooking done');
      } catch (error) {
        try {
          await refundForStoreBooking(
            bookingUserId,
            storeId,
            deductionSplit.storeUsed,
            deductionSplit.platformUsed,
            `連鎖店預約失敗退回 - ${remoteCourt.name || court}`,
            null
          );
        } catch (refundErr) {
          console.error('❌ 連鎖店預約失敗後退分失敗:', refundErr);
        }

        if (error instanceof PickleVibesApiError) {
          const status =
            error.status === 404
              ? 404
              : error.status && error.status >= 400 && error.status < 500
                ? error.status
                : 502;
          return res.status(status).json({
            message: error.message || 'PickleVibes 占場失敗',
            code: error.code || 'PICKLEVIBES_BOOKING_FAILED',
          });
        }
        console.error('轉發 PickleVibes 占場錯誤:', error);
        return res.status(502).json({ message: '無法完成連鎖店預約，請稍後再試' });
      }

      const remoteBooking = remoteResult?.booking || remoteResult;
      const remark = withPickCourtRemark(specialRequests);

      // 本機 stub court + 預約紀錄，方便「我的預約」同積分關聯
      let localBooking = null;
      let stubCourt = null;
      try {
        stubCourt = await ensureLocalCourtStubFromRemote(remoteCourt, localStore);
        const startMinutes =
          parseInt(startTime.split(':')[0], 10) * 60 + parseInt(startTime.split(':')[1], 10);
        let endMinutes =
          parseInt(String(endTimeForApi).split(':')[0], 10) * 60 +
          parseInt(String(endTimeForApi).split(':')[1], 10);
        if (endTimeForApi === '24:00') endMinutes = 24 * 60;
        const isOvernight = endMinutes <= startMinutes;
        if (isOvernight) endMinutes += 24 * 60;
        const duration = endMinutes - startMinutes;
        const calculatedEndDate = new Date(bookingDate);
        if (isOvernight) {
          calculatedEndDate.setDate(calculatedEndDate.getDate() + 1);
        }

        const remoteBookingId = remoteBooking?._id || remoteBooking?.id;
        localBooking = new Booking({
          user: bookingUserId,
          store: storeId,
          court: stubCourt?._id || court,
          date: bookingDate,
          endDate: calculatedEndDate,
          startTime,
          endTime: endTimeForApi === '24:00' ? '00:00' : endTime,
          duration,
          players: players?.length
            ? players
            : [
                {
                  name: bookingUserDoc.name,
                  email: bookingUserDoc.email,
                  phone,
                },
              ],
          totalPlayers: totalPlayers || players?.length || 1,
          specialRequests: remark,
          includeSoloCourt: Boolean(includeSoloCourt),
          bypassRestrictions: false,
          noUserBalanceDebited: false,
          status: 'confirmed',
          payment: {
            status: 'paid',
            paidAt: new Date(),
            method: 'points',
            pointsDeducted: chargeTotal,
            courtPointsPayable: courtPayable,
            platformServiceFee: feeInfo.fee,
            platformServiceFeePercent: feeInfo.percent,
            storePointsDeducted: deductionSplit.storeUsed,
            platformPointsDeducted: deductionSplit.platformUsed,
            originalPrice: Number(availability.pricing?.totalPrice) || courtPayable,
            discount: isVip ? 20 : 0,
            transactionId: remoteBookingId ? `pv:${remoteBookingId}` : undefined,
          },
          pricing: {
            basePrice: Number(availability.pricing?.basePrice) || 0,
            memberDiscount: 0,
            totalPrice: chargeTotal,
            originalPrice: Number(availability.pricing?.totalPrice) || 0,
            pointsDeducted: chargeTotal,
            vipDiscount: isVip
              ? Math.round(
                  ((Number(availability.pricing?.totalPrice) || 0) + (includeSoloCourt ? 100 : 0)) *
                    0.2
                )
              : 0,
            soloCourtFee: includeSoloCourt ? 100 : 0,
          },
        });
        await localBooking.save();
        await localBooking.populate('court', 'name number type amenities store');

        if (localBooking._id) {
          await attachRelatedBookingToSpend(
            bookingUserId,
            storeId,
            deductionSplit,
            localBooking._id
          );
        }

      } catch (localErr) {
        console.error('⚠️ 連鎖店本機預約紀錄建立失敗（遠端已占場、積分已扣）:', localErr);
      }

      const availableAfter = await getAvailableBalanceForStore(bookingUserId, storeId);
      console.log('✅ 連鎖店預約完成（PickCourt 扣分 + PickleVibes 占場）:', {
        store: localStore.slug,
        remoteBookingId: remoteBooking?._id,
        localBookingId: localBooking?._id,
        pointsDeducted: chargeTotal,
        courtPayable,
        platformServiceFee: feeInfo.fee,
        storeUsed: deductionSplit.storeUsed,
        platformUsed: deductionSplit.platformUsed,
      });

      // 先回成功，通知改背景（避免 Meta／門禁卡住導致 502）
      const bookingJson =
        localBooking && typeof localBooking.toObject === 'function'
          ? localBooking.toObject({ depopulate: false })
          : localBooking || remoteBooking;
      try {
        res.status(201).json({
          message: '預約創建成功',
          booking: bookingJson,
          remoteBooking,
          soloCourtBooking: remoteResult?.soloCourtBooking || null,
          source: 'pickcourt_chain',
          store: {
            id: localStore._id,
            slug: localStore.slug,
            name: localStore.name,
          },
          pointsDeducted: pointsToDeduct,
          storePointsDeducted: deductionSplit.storeUsed,
          platformPointsDeducted: deductionSplit.platformUsed,
          remainingBalance: availableAfter.total,
          remainingStoreBalance: availableAfter.store,
          remainingPlatformBalance: availableAfter.platform,
          discount: isVip ? 'VIP會員8折' : '無折扣',
          remark: 'PickCourt 預約',
        });
        console.log('🔍 預約步驟: chain response 201 sent');
      } catch (serializeErr) {
        console.error('❌ 連鎖店預約回應序列化失敗:', serializeErr);
        return res.status(500).json({
          message: '預約已建立但回應失敗，請到「我的預約」確認',
          code: 'BOOKING_RESPONSE_SERIALIZE_FAILED',
        });
      }

      if (localBooking) {
        setImmediate(() => {
          (async () => {
            try {
              const storeDocForNotify = await Store.findById(storeId).lean();
              const courtDocForNotify =
                (localBooking.court &&
                typeof localBooking.court === 'object' &&
                localBooking.court.name
                  ? localBooking.court
                  : null) ||
                (await Court.findById(localBooking.court)) ||
                stubCourt;

              const unifiedWa = isUnifiedBookingWhatsAppEnabled();
              if (!unifiedWa) {
                try {
                  const phoneNumber =
                    localBooking.players?.[0]?.phone || phone || bookingUserDoc.phone;
                  if (phoneNumber && whatsappService.isValidPhoneNumber(phoneNumber)) {
                    await whatsappService.sendBookingConfirmation(localBooking, phoneNumber);
                    console.log('✅ 連鎖店 Twilio WhatsApp 已發送');
                  }
                } catch (whatsappError) {
                  console.error('❌ 連鎖店 Twilio WhatsApp 發送失敗:', whatsappError);
                }
              }

              const notifyResult = await sendBookingNotification({
                booking: localBooking,
                courtDoc: courtDocForNotify,
                store: storeDocForNotify,
                userFallback: bookingUserDoc,
              });
              if (['hik', 'dahua'].includes(notifyResult.mode) && notifyResult.accessControlResult) {
                await applyTempAuthToBooking(localBooking, notifyResult.accessControlResult);
                console.log('✅ 連鎖店門禁／開門郵件流程完成', {
                  whatsapp: notifyResult.whatsapp?.success ?? notifyResult.whatsapp,
                });
              } else {
                console.log('✅ 連鎖店 PickCourt 預約確認郵件／WhatsApp 已處理', {
                  mode: notifyResult.mode,
                  whatsapp: notifyResult.whatsapp,
                });
              }
              if (!unifiedWa) {
                await sendWhatsAppBookingConfirmationStub(localBooking, storeDocForNotify);
              }
            } catch (notifyError) {
              console.error('❌ 連鎖店 PickCourt 通知發送失敗:', notifyError);
            }
          })().catch((err) => console.error('❌ 連鎖店背景通知失敗:', err));
        });
      }
      return;
          }
        }

        // 本地無 court，又唔係可代理連鎖店 → 404
        if (!courtDoc) {
          return res.status(404).json({ message: '場地不存在' });
        }
      }
    }

    const isAdminBooking = req.user.role === 'admin';

    // 後台建單：停用場地仍可預約，僅擋維護中；一般用戶仍檢查 isActive
    if (!bypassRestrictions) {
      if (isAdminBooking) {
        const m = courtDoc.maintenance;
        if (m?.isUnderMaintenance && m.maintenanceStart && m.maintenanceEnd) {
          const now = new Date();
          if (now >= m.maintenanceStart && now <= m.maintenanceEnd) {
            return res.status(400).json({ message: '場地維護中' });
          }
        }
      } else if (!courtDoc.isAvailable()) {
        return res.status(400).json({ message: '場地目前不可用' });
      }
    }

    const bookingDate = new Date(date);

    // 未勾選管理員權限之後台建單：可超出營業時段；勾選則一併略過
    if (!bypassRestrictions && !adminRelaxRules && !courtDoc.isOpenAt(bookingDate, startTime, endTime)) {
      return res.status(400).json({ message: '場地在該時間段不開放' });
    }

    // 過去日期／今日已過時段：除完全繞過外一律禁止；可預約天數上限：僅一般用戶與非放寬後台建單需遵守
    if (!bypassRestrictions) {
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      const bookingDateOnly = new Date(bookingDate);
      bookingDateOnly.setHours(0, 0, 0, 0);
      const diffDays = Math.floor((bookingDateOnly - today) / (1000 * 60 * 60 * 24));
      if (diffDays < 0) {
        return res.status(400).json({ message: '不可預約過去的日期' });
      }
      if (!adminRelaxRules) {
        const bookingUserDoc = await User.findById(bookingUserId).select('role');
        const role = bookingUserDoc?.role || 'user';
        const bookingConfig = await Config.getBookingConfig();
        const maxDays = bookingConfig.maxAdvanceDaysByRole[role] ?? 7;
        if (diffDays > maxDays) {
          return res.status(400).json({
            message: `您的身份最多可預約 ${maxDays} 天內的場地，請選擇較近的日期`
          });
        }
      }
    }

    // 無論是否管理員繞過（bypassRestrictions），皆須檢查時段是否已被占用，避免重疊預約
    const hasConflict = await Booking.checkTimeConflict(court, date, startTime, endTime);
    if (hasConflict) {
      return res.status(400).json({ message: '該時間段已被預約' });
    }

    // 計算持續時間
    const startMinutes = parseInt(startTime.split(':')[0]) * 60 + parseInt(startTime.split(':')[1]);
    let endMinutes = parseInt(endTime.split(':')[0]) * 60 + parseInt(endTime.split(':')[1]);
    
    // 處理 24:00 的情況（應該視為隔天的 00:00）
    if (endTime === '24:00') {
      endMinutes = 24 * 60; // 1440 分鐘
    }
    
    // 判斷是否跨天
    const isOvernight = endMinutes <= startMinutes;
    
    // 如果結束時間小於開始時間，表示跨天（例如 22:00 到 00:00）
    if (isOvernight) {
      endMinutes += 24 * 60; // 加上 24 小時
    }
    
    const duration = endMinutes - startMinutes;

    if (duration <= 0) {
      return res.status(400).json({ message: '結束時間必須晚於開始時間' });
    }

    // 僅「管理員權限」繞過時不限制時長；未勾選時仍須 1～2 小時
    if (!bypassRestrictions) {
      if (duration < 60) {
        return res.status(400).json({ message: '預約時長至少1小時' });
      }

      if (duration > 120) {
        return res.status(400).json({ message: '預約時長最多2小時' });
      }
    }

    // 計算結束日期（如果跨天，則為下一天）
    const calculatedEndDate = new Date(bookingDate);
    if (isOvernight) {
      calculatedEndDate.setDate(calculatedEndDate.getDate() + 1);
    }

    // 計算價格
    // 獲取預約用戶的會員級別（如果是管理員創建，使用選擇的用戶；否則使用當前用戶）
    let bookingUser;
    if (user) {
      // 管理員創建預約，獲取選擇的用戶信息
      bookingUser = await User.findById(bookingUserId);
      if (!bookingUser) {
        return res.status(404).json({ message: '選擇的用戶不存在' });
      }
    } else {
      // 普通用戶創建預約，使用當前登錄用戶
      bookingUser = req.user;
    }
    
    const membership = await resolveMembership(bookingUser);
    const storeForFlags = await Store.findById(courtDoc.store)
      .select('enableVipDiscount enableSoloAddon isChainStore name slug')
      .lean();
    const { storeAppliesVipDiscount } = require('../utils/storeBookingPolicies');
    const isVip = membership.isVipActive && storeAppliesVipDiscount(storeForFlags);
    const isMember = membership.tier !== 'basic';
    if (includeSoloCourt && storeForFlags?.enableSoloAddon !== true) {
      return res.status(400).json({ message: '此店鋪未開放單人場加購' });
    }

    // 創建預約對象來計算價格
    const tempBooking = new Booking({
      user: req.user.id,
      court,
      date: bookingDate,
      endDate: calculatedEndDate,
      startTime,
      endTime,
      duration,
      players,
      totalPlayers: totalPlayers, // 直接使用前端發送的 totalPlayers
      specialRequests
    });
    
    // 計算價格
    tempBooking.calculatePrice(courtDoc, isMember);
    
    // PickCourt 本地店：唔套 PV 活動；僅當店鋪開關 VIP 時 8 折
    let pointsToDeduct = Math.round(tempBooking.pricing.totalPrice);
    if (includeSoloCourt) {
      pointsToDeduct += 100;
    }
    if (isVip) {
      pointsToDeduct = Math.round(pointsToDeduct * 0.8);
    }
    
    // 處理兌換碼折扣
    let redeemCodeData = null;
    if (redeemCodeId) {
      try {
        const RedeemCode = require('../models/RedeemCode');
        const RedeemUsage = require('../models/RedeemUsage');
        
        const redeemCode = await RedeemCode.findById(redeemCodeId);
        if (redeemCode && redeemCode.isValid()) {
          // 檢查適用範圍（僅以此為準）
          if (!redeemCode.applicableTypes.includes('all') && 
              !redeemCode.applicableTypes.includes('booking')) {
            throw new Error('此兌換碼不適用於預約場地');
          }

          await assertRedeemCodePricingSlotAllowed(redeemCode, {
            orderType: 'booking',
            courtId: courtDoc._id,
            date: bookingDate,
            startTime,
          });

          // 檢查用戶是否可以使用
          const canUse = await redeemCode.canUserUse(bookingUserId);
          if (canUse) {
            // 計算兌換碼折扣 - 基於原價計算，不是基於已應用 VIP 折扣的價格
            let discountAmount = 0;
            const originalPrice = tempBooking.pricing.totalPrice + (includeSoloCourt ? 100 : 0);
            
            // 檢查最低消費金額
            if (originalPrice < redeemCode.minAmount) {
              throw new Error(`此兌換碼需要最低消費 HK$${redeemCode.minAmount}`);
            }
            
            if (redeemCode.type === 'fixed') {
              discountAmount = redeemCode.value;
            } else if (redeemCode.type === 'percentage') {
              discountAmount = Math.round(originalPrice * (redeemCode.value / 100));
              if (redeemCode.maxDiscount && discountAmount > redeemCode.maxDiscount) {
                discountAmount = redeemCode.maxDiscount;
              }
            }
            
            // 應用兌換碼折扣
            pointsToDeduct = Math.max(0, pointsToDeduct - discountAmount);
            redeemCodeData = {
              id: redeemCode._id,
              name: redeemCode.name,
              discountAmount: discountAmount,
              finalAmount: pointsToDeduct
            };
          }
        }
      } catch (error) {
        console.error('兌換碼處理錯誤:', error);
        return res.status(400).json({
          message: error.message || '兌換碼無法用於此預約',
        });
      }
    }
    
    // 檢查該店可用積分（店鋪積分 + PickCourt 平台積分）
    const storeId = courtDoc.store;
    let deductionSplit = { storeUsed: 0, platformUsed: 0, total: 0 };
    const storeForFee = await Store.findById(storeId)
      .select('name slug platformFeePercent')
      .lean();
    const { computePlatformServiceFee } = require('../utils/platformServiceFee');
    const courtPayableBase = isCustomPoints ? customPoints : pointsToDeduct;
    const feeInfo = bypassRestrictions
      ? { fee: 0, percent: 0, base: courtPayableBase, total: courtPayableBase }
      : computePlatformServiceFee(courtPayableBase, storeForFee?.platformFeePercent);
    const chargeTotal = feeInfo.total;

    // 如果不是管理員 bypass，檢查積分餘額
    if (!bypassRestrictions) {
      const available = await getAvailableBalanceForStore(bookingUserId, storeId);
      if (available.total < chargeTotal) {
        return res.status(400).json({ 
          message: '積分餘額不足',
          code: 'INSUFFICIENT_STORE_BALANCE',
          required: chargeTotal,
          available: available.total,
          availableStore: available.store,
          availablePlatform: available.platform,
          discount: isVip ? 'VIP會員8折' : '無折扣',
          platformServiceFee: feeInfo.fee,
          storeId: String(storeId),
          storeSlug: storeForFee?.slug || null,
          storeName: storeForFee?.name || null,
        });
      }
    }
    
    // 如果不是管理員 bypass，扣除積分
    if (!bypassRestrictions) {
      deductionSplit = await deductForStoreBooking(
        bookingUserId,
        storeId,
        chargeTotal, 
        `場地預約 - ${courtDoc.name} ${bookingDate.toDateString()} ${startTime}-${endTime}${isCustomPoints ? ' (自訂積分)' : ''}`,
        null
      );
    }
    
    // 創建預約數據對象
    // 確保 ObjectId 類型正確（特別是在 bypass 模式下）
    const userObjectId = typeof bookingUserId === 'string' ? new mongoose.Types.ObjectId(bookingUserId) : bookingUserId;
    const courtObjectId = typeof court === 'string' ? new mongoose.Types.ObjectId(court) : court;
    
    const bookingData = {
      user: userObjectId,
      store: courtDoc.store,
      court: courtObjectId,
      date: bookingDate,
      endDate: calculatedEndDate,
      startTime,
      endTime,
      duration,
      players,
      totalPlayers: totalPlayers, // 直接使用前端發送的 totalPlayers
      specialRequests,
      includeSoloCourt, // 添加單人場租用信息
      bypassRestrictions, // 記錄是否繞過了限制
      noUserBalanceDebited: !!bypassRestrictions, // 繞過限制建單時未扣用戶積分，取消時不可退分
      status: 'confirmed', // 直接確認
      // 添加兌換碼信息
      redeemCode: redeemCodeData ? redeemCodeData.id : undefined,
      redeemDiscount: redeemCodeData ? redeemCodeData.discountAmount : 0,
      payment: {
        status: 'paid',
        paidAt: new Date(),
        // 管理員繞過限制：未扣積分，標記 admin_waived 並記 pointsDeducted=0，避免取消時誤退
        method: bypassRestrictions ? 'admin_waived' : 'points',
        pointsDeducted: bypassRestrictions ? 0 : chargeTotal,
        courtPointsPayable: bypassRestrictions ? 0 : feeInfo.base,
        platformServiceFee: bypassRestrictions ? 0 : feeInfo.fee,
        platformServiceFeePercent: bypassRestrictions ? 0 : feeInfo.percent,
        storePointsDeducted: bypassRestrictions ? 0 : deductionSplit.storeUsed,
        platformPointsDeducted: bypassRestrictions ? 0 : deductionSplit.platformUsed,
        originalPrice: tempBooking.pricing.totalPrice,
        discount: isVip ? 20 : 0 // VIP折扣百分比
      },
      pricing: {
        basePrice: tempBooking.pricing.basePrice,
        memberDiscount: tempBooking.pricing.memberDiscount,
        // 仍保存「參考應付」金額供列表顯示；實際扣款以 pointsDeducted / noUserBalanceDebited 為準
        totalPrice: bypassRestrictions ? (isCustomPoints ? customPoints : pointsToDeduct) : chargeTotal,
        originalPrice: tempBooking.pricing.totalPrice, // 保存原價
        pointsDeducted: bypassRestrictions ? 0 : chargeTotal,
        vipDiscount: isVip ? Math.round((tempBooking.pricing.totalPrice + (includeSoloCourt ? 100 : 0)) * 0.2) : 0,
        soloCourtFee: includeSoloCourt ? 100 : 0, // 單人場費用
        customPoints: isCustomPoints ? customPoints : undefined, // 自訂積分
        isCustomPoints: isCustomPoints // 是否使用自訂積分
      },
      createdAt: new Date(),
      updatedAt: new Date()
    };

    let booking;

    if (bypassRestrictions) {
      const result = await Booking.collection.insertOne(bookingData);
      booking = await Booking.findById(result.insertedId);
    } else {
      booking = new Booking(bookingData);
      await booking.save();
    }
    
    // 記錄兌換碼使用
    if (redeemCodeData) {
      try {
        await consumeRedeemCodeOnce({
          redeemCodeId: redeemCodeData.id,
          userId: bookingUserId,
          orderType: 'booking',
          orderId: booking._id,
          originalAmount: tempBooking.pricing.totalPrice + (includeSoloCourt ? 100 : 0),
          discountAmount: redeemCodeData.discountAmount,
          finalAmount: pointsToDeduct,
          ipAddress: req.ip,
          userAgent: req.get('User-Agent'),
        });

        console.log('✅ 兌換碼使用記錄已保存');
      } catch (error) {
        console.error('❌ 兌換碼使用記錄保存失敗:', error);
      }
    }
    
    // 調試：記錄保存的預約信息
    console.log('🔍 預約保存成功:', {
      bookingId: booking._id,
      includeSoloCourt: booking.includeSoloCourt,
      soloCourtFee: booking.pricing.soloCourtFee,
      totalPointsDeducted: booking.pricing.pointsDeducted,
      redeemCodeUsed: !!redeemCodeData
    });
    
    // 如果包含單人場，創建單人場預約記錄
    let soloCourtBooking = null;
    if (includeSoloCourt) {
      console.log('🔍 創建單人場預約記錄...');
      
      // 找到單人場
      const soloQuery = { type: 'solo', store: courtDoc.store };
      if (!isAdminBooking) soloQuery.isActive = true;
      const soloCourt = await Court.findOne(soloQuery);
      if (!soloCourt) {
        console.error('❌ 找不到單人場');
        return res.status(500).json({ message: '找不到單人場' });
      }

      const soloConflict = await Booking.checkTimeConflict(soloCourt._id, date, startTime, endTime);
      if (soloConflict) {
        return res.status(400).json({ message: '單人場在該時間段已被預約' });
      }
      
      // 創建單人場預約數據對象
      // 確保 ObjectId 類型正確（特別是在 bypass 模式下）
      const soloUserObjectId = typeof bookingUserId === 'string' ? new mongoose.Types.ObjectId(bookingUserId) : bookingUserId;
      const soloCourtObjectId = typeof soloCourt._id === 'string' ? new mongoose.Types.ObjectId(soloCourt._id) : soloCourt._id;
      
      // 創建單人場預約對象來計算價格
      const tempSoloBooking = new Booking({
        user: soloUserObjectId,
        court: soloCourtObjectId,
        date: bookingDate,
        endDate: calculatedEndDate,
        startTime,
        endTime,
        duration,
        players: players,
        totalPlayers: totalPlayers,
        specialRequests: `單人場租用 - 與主場地同時段使用`,
        includeSoloCourt: false,
        bypassRestrictions,
        status: 'confirmed'
      });
      
      // 計算單人場價格
      tempSoloBooking.calculatePrice(soloCourt, isMember);
      
      const soloCourtBookingData = {
        user: soloUserObjectId,
        store: courtDoc.store,
        court: soloCourtObjectId,
        date: bookingDate,
        endDate: calculatedEndDate,
        startTime,
        endTime,
        duration,
        players: players, // 使用相同的玩家信息
        totalPlayers: totalPlayers, // 直接使用前端發送的 totalPlayers
        specialRequests: `單人場租用 - 與主場地同時段使用`,
        includeSoloCourt: false, // 單人場記錄本身不包含單人場
        bypassRestrictions, // 記錄是否繞過了限制
        noUserBalanceDebited: !!bypassRestrictions, // 與主預約一致：繞過時未扣款
        status: 'confirmed',
        payment: {
          status: 'paid',
          method: bypassRestrictions ? 'admin_waived' : 'points',
          paidAt: new Date(),
          pointsDeducted: 0, // 單人場費用已包含在主預約中（或主預約為免扣款）
          originalPrice: tempSoloBooking.pricing.totalPrice,
          discount: isVip ? Math.round(tempSoloBooking.pricing.totalPrice * 0.2) : 0
        },
        pricing: {
          basePrice: tempSoloBooking.pricing.basePrice,
          memberDiscount: tempSoloBooking.pricing.memberDiscount,
          totalPrice: isVip ? Math.round(tempSoloBooking.pricing.totalPrice * 0.8) : tempSoloBooking.pricing.totalPrice, // 應用 VIP 折扣
          originalPrice: tempSoloBooking.pricing.totalPrice, // 保存原價
          pointsDeducted: 0, // 費用已包含在主預約中
          vipDiscount: isVip ? Math.round(tempSoloBooking.pricing.totalPrice * 0.2) : 0,
          soloCourtFee: 0
        },
        createdAt: new Date(),
        updatedAt: new Date()
      };

      if (bypassRestrictions) {
        const soloResult = await Booking.collection.insertOne(soloCourtBookingData);
        soloCourtBooking = await Booking.findById(soloResult.insertedId);
      } else {
        soloCourtBooking = new Booking(soloCourtBookingData);
        await soloCourtBooking.save();
      }
      console.log('🔍 單人場預約記錄創建成功:', {
        soloBookingId: soloCourtBooking._id,
        soloCourt: soloCourt.name,
        date: bookingDate,
        timeSlot: `${startTime}-${endTime}`
      });
    }
    
    // 更新餘額交易記錄中的預約ID
    if (!bypassRestrictions && booking?._id) {
      await attachRelatedBookingToSpend(
        bookingUserId,
        storeId,
        deductionSplit,
        booking._id
      );
      try {
        const { recordFeeForBookingPoints } = require('../services/platformFeeService');
        const pts =
          Number(deductionSplit.storeUsed || 0) + Number(deductionSplit.platformUsed || 0) ||
          (isCustomPoints ? customPoints : pointsToDeduct);
        await recordFeeForBookingPoints(booking, pts);
      } catch (feeErr) {
        console.error('❌ 預約抽成紀錄失敗:', feeErr.message);
      }
    }

    // 填充場地信息
    await booking.populate('court', 'name number type amenities');

    const tuyaCourtIds = [booking.court];
    if (soloCourtBooking?.court) tuyaCourtIds.push(soloCourtBooking.court);
    scheduleTuyaCourtsSync(tuyaCourtIds, 'booking_created');

    const availableAfter = await getAvailableBalanceForStore(bookingUserId, storeId);

    // 準備響應數據
    const responseData = {
      message: '預約創建成功',
      booking,
      pointsDeducted: bypassRestrictions ? 0 : (isCustomPoints ? customPoints : pointsToDeduct),
      storePointsDeducted: deductionSplit.storeUsed,
      platformPointsDeducted: deductionSplit.platformUsed,
      remainingBalance: availableAfter.total,
      remainingStoreBalance: availableAfter.store,
      remainingPlatformBalance: availableAfter.platform,
      discount: isVip ? 'VIP會員8折' : '無折扣'
    };

    // 如果創建了單人場預約，添加到響應中
    if (soloCourtBooking) {
      await soloCourtBooking.populate('court', 'name number type amenities');
      responseData.soloCourtBooking = soloCourtBooking;
      responseData.message = '預約創建成功（包含單人場）';
    }

    // 先回成功，避免 Email／WhatsApp／門禁卡住令 Cloudflare／Apache 回 502
    res.status(201).json(responseData);

    setImmediate(() => {
      (async () => {
        const unifiedWa = isUnifiedBookingWhatsAppEnabled();
        if (!unifiedWa) {
          try {
            const phoneNumber = booking.players[0]?.phone || req.user.phone;
            if (phoneNumber && whatsappService.isValidPhoneNumber(phoneNumber)) {
              await whatsappService.sendBookingConfirmation(booking, phoneNumber);
              console.log('✅ WhatsApp 預約確認通知已發送');
            }
          } catch (whatsappError) {
            console.error('❌ WhatsApp 通知發送失敗:', whatsappError);
          }
        }

        const storeDoc = await Store.findById(courtDoc.store).lean();
        try {
          const notifyResult = await sendBookingNotification({
            booking,
            courtDoc,
            store: storeDoc,
            userFallback: bookingUser,
          });
          if (['hik', 'dahua'].includes(notifyResult.mode) && notifyResult.accessControlResult) {
            await applyTempAuthToBooking(booking, notifyResult.accessControlResult);
            console.log('✅ 門禁／開門郵件流程完成');
          } else {
            console.log('✅ 預約確認郵件已發送（無門禁）');
          }
          if (!unifiedWa) {
            await sendWhatsAppBookingConfirmationStub(booking, storeDoc);
          }
        } catch (notifyError) {
          console.error('❌ 預約通知發送失敗:', notifyError);
        }
      })().catch((err) => console.error('❌ 背景預約通知失敗:', err));
    });
  } catch (error) {
    console.error('創建預約錯誤:', error);
    res.status(500).json({ message: '服務器錯誤，請稍後再試' });
  }
});

// @route   GET /api/bookings
// @desc    獲取用戶預約列表
// @access  Private
router.get('/', [auth], async (req, res) => {
  try {
    const { status, page = 1, limit = 10 } = req.query;
    
    let query = { user: req.user.id };
    if (status) {
      query.status = status;
    }

    const bookings = await Booking.find(query)
      .populate('store', 'name slug branding.displayName')
      .populate({
        path: 'court',
        select: 'name number type store',
        populate: { path: 'store', select: 'name slug branding.displayName' },
      })
      .sort({ date: -1, startTime: -1 })
      .limit(limit * 1)
      .skip((page - 1) * limit);

    const total = await Booking.countDocuments(query);

    res.json({
      bookings,
      pagination: {
        current: parseInt(page),
        pages: Math.ceil(total / limit),
        total
      }
    });
  } catch (error) {
    console.error('獲取預約列表錯誤:', error);
    res.status(500).json({ message: '服務器錯誤，請稍後再試' });
  }
});

// @route   POST /api/bookings/:id/admin-notes
// @desc    添加預約管理員留言（管理員）
// @access  Private (Admin)
router.post('/:id/admin-notes', [
  auth,
  adminAuth,
  body('content').trim().notEmpty().withMessage('留言內容不能為空').isLength({ max: 1000 }).withMessage('留言內容不能超過1000個字符')
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ 
        message: '輸入驗證失敗',
        errors: errors.array()
      });
    }

    const { content } = req.body;
    
    const booking = await Booking.findById(req.params.id);
    if (!booking) {
      return res.status(404).json({ message: '預約不存在' });
    }

    // 添加新留言
    booking.adminNotes.push({
      content: content.trim(),
      createdBy: req.user.id,
      createdAt: new Date()
    });

    await booking.save();

    // 填充創建者信息
    await booking.populate('adminNotes.createdBy', 'name email');

    res.json({
      message: '留言添加成功',
      booking
    });
  } catch (error) {
    console.error('添加預約留言錯誤:', error);
    res.status(500).json({ message: '服務器錯誤，請稍後再試' });
  }
});

// @route   PUT /api/bookings/:id/admin-notes/:noteId
// @desc    更新或刪除特定留言（管理員，只能編輯/刪除自己的留言）
// @access  Private (Admin)
router.put('/:id/admin-notes/:noteId', [
  auth,
  adminAuth,
  body('content').optional().trim().isLength({ max: 1000 }).withMessage('留言內容不能超過1000個字符')
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ 
        message: '輸入驗證失敗',
        errors: errors.array()
      });
    }

    const { content } = req.body;
    const { id: bookingId, noteId } = req.params;
    
    const booking = await Booking.findById(bookingId);
    if (!booking) {
      return res.status(404).json({ message: '預約不存在' });
    }

    const note = booking.adminNotes.id(noteId);
    if (!note) {
      return res.status(404).json({ message: '留言不存在' });
    }

    // 檢查是否是留言創建者（處理 createdBy 可能是 ObjectId 或 Object 的情況）
    const noteCreatedBy = note.createdBy.toString ? note.createdBy.toString() : note.createdBy;
    if (noteCreatedBy !== req.user.id && req.user.role !== 'admin') {
      return res.status(403).json({ message: '只能編輯自己的留言' });
    }

    if (content !== undefined) {
      note.content = content.trim();
    }

    await booking.save();
    await booking.populate('adminNotes.createdBy', 'name email');

    res.json({
      message: '留言更新成功',
      booking
    });
  } catch (error) {
    console.error('更新留言錯誤:', error);
    res.status(500).json({ message: '服務器錯誤，請稍後再試' });
  }
});

// @route   DELETE /api/bookings/:id/admin-notes/:noteId
// @desc    刪除特定留言（管理員，只能刪除自己的留言）
// @access  Private (Admin)
router.delete('/:id/admin-notes/:noteId', [
  auth,
  adminAuth
], async (req, res) => {
  try {
    const { id: bookingId, noteId } = req.params;
    
    const booking = await Booking.findById(bookingId);
    if (!booking) {
      return res.status(404).json({ message: '預約不存在' });
    }

    const note = booking.adminNotes.id(noteId);
    if (!note) {
      return res.status(404).json({ message: '留言不存在' });
    }

    // 檢查是否是留言創建者（處理 createdBy 可能是 ObjectId 或 Object 的情況）
    const noteCreatedBy = note.createdBy.toString ? note.createdBy.toString() : note.createdBy;
    if (noteCreatedBy !== req.user.id && req.user.role !== 'admin') {
      return res.status(403).json({ message: '只能刪除自己的留言' });
    }

    note.deleteOne();
    await booking.save();
    await booking.populate('adminNotes.createdBy', 'name email');

    res.json({
      message: '留言刪除成功',
      booking
    });
  } catch (error) {
    console.error('刪除留言錯誤:', error);
    res.status(500).json({ message: '服務器錯誤，請稍後再試' });
  }
});

function buildAdminBookingDateQuery({ date, dateFrom, dateTo } = {}) {
  if (date) {
    const startDate = new Date(date);
    const endDate = new Date(date);
    endDate.setDate(endDate.getDate() + 1);
    return { date: { $gte: startDate, $lt: endDate } };
  }
  if (dateFrom && dateTo) {
    const df = new Date(dateFrom);
    const dt = new Date(dateTo);
    return {
      $or: [
        { date: { $gte: df, $lte: dt } },
        { endDate: { $gte: df, $lte: dt } },
        { $and: [{ date: { $lte: dt } }, { endDate: { $gte: df } }] },
      ],
    };
  }
  return null;
}

// @route   GET /api/bookings/admin/calendar
// @desc    管理員日曆視圖（僅可見日期範圍、精簡欄位）
// @access  Private (Admin)
router.get('/admin/calendar', [auth, adminAuth], async (req, res) => {
  try {
    const { store, dateFrom, dateTo } = req.query;
    if (!dateFrom || !dateTo) {
      return res.status(400).json({ message: '請提供 dateFrom 與 dateTo' });
    }

    const dateQuery = buildAdminBookingDateQuery({ dateFrom, dateTo });
    let query = { ...dateQuery };
    if (store && String(store).trim() !== '') {
      query.store = String(store).trim();
    }
    query = applyStoreScope(query, req.tenantAccess, 'store');

    const bookings = await Booking.find(query)
      .select(
        'date startTime endTime status store court user specialRequests specialRequestsProcessed adminNotes createdAt venueBundleId venueBundleKind isFullVenue fullVenueBookings'
      )
      .populate('user', 'name email')
      .populate('store', 'name slug')
      .populate({
        path: 'court',
        select: 'name number type store',
        populate: { path: 'store', select: 'name slug' },
      })
      .sort({ date: 1, startTime: 1 })
      .lean();

    const items = bookings.map((b) => ({
      _id: b._id,
      date: b.date,
      startTime: b.startTime,
      endTime: b.endTime,
      status: b.status,
      store: b.store,
      court: b.court,
      user: b.user,
      specialRequests: b.specialRequests || '',
      specialRequestsProcessed: b.specialRequestsProcessed === true,
      adminNoteCount: Array.isArray(b.adminNotes) ? b.adminNotes.length : 0,
      createdAt: b.createdAt,
      venueBundleId: b.venueBundleId || null,
      venueBundleKind: b.venueBundleKind || null,
      isFullVenue: b.isFullVenue === true,
      fullVenueBookings: b.fullVenueBookings || [],
    }));

    res.json({ bookings: items, count: items.length });
  } catch (error) {
    console.error('獲取日曆預約錯誤:', error);
    res.status(500).json({ message: '服務器錯誤，請稍後再試' });
  }
});

// @route   GET /api/bookings/admin/all
// @desc    獲取所有預約（管理員）
// @access  Private (Admin)
router.get('/admin/all', [
  auth,
  adminAuth
], async (req, res) => {
  try {
    const {
      status,
      court,
      store,
      date,
      dateFrom,
      dateTo,
      page = 1,
      limit = 20,
      sort: sortParam
    } = req.query;

    let query = {};

    if (status) query.status = status;
    if (court) query.court = court;
    if (store && String(store).trim() !== '') {
      query.store = String(store).trim();
    }
    const dateQuery = buildAdminBookingDateQuery({ date, dateFrom, dateTo });
    if (dateQuery) {
      Object.assign(query, dateQuery);
    }

    query = applyStoreScope(query, req.tenantAccess, 'store');

    const sortDir = sortParam === 'asc' ? 1 : -1;
    const limitNum = Math.min(10000, Math.max(1, parseInt(limit, 10) || 20));

    const bookings = await Booking.find(query)
      .populate('user', 'name email phone')
      .populate('store', 'name slug')
      .populate({
        path: 'court',
        select: 'name number type store',
        populate: { path: 'store', select: 'name slug' }
      })
      .populate('adminNotes.createdBy', 'name email')
      .sort({ date: sortDir, startTime: sortDir })
      .limit(limitNum)
      .skip((page - 1) * limitNum);

    const total = await Booking.countDocuments(query);

    res.json({
      bookings,
      pagination: {
        current: parseInt(page),
        pages: Math.ceil(total / limitNum),
        total
      }
    });
  } catch (error) {
    console.error('獲取所有預約錯誤:', error);
    res.status(500).json({ message: '服務器錯誤，請稍後再試' });
  }
});

// @route   PUT /api/bookings/:id/special-requests-processed
// @desc    更新特殊要求處理狀態（管理員）
// @access  Private (Admin)
router.put('/:id/special-requests-processed', [
  auth,
  adminAuth,
  body('specialRequestsProcessed').isBoolean().withMessage('特殊要求處理狀態必須是布林值')
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ 
        message: '輸入驗證失敗',
        errors: errors.array()
      });
    }

    const { specialRequestsProcessed } = req.body;
    
    const booking = await Booking.findByIdAndUpdate(
      req.params.id,
      { specialRequestsProcessed },
      { new: true, runValidators: true }
    );

    if (!booking) {
      return res.status(404).json({ message: '預約不存在' });
    }

    res.json({
      message: '處理狀態更新成功',
      booking
    });
  } catch (error) {
    console.error('更新處理狀態錯誤:', error);
    res.status(500).json({ message: '服務器錯誤，請稍後再試' });
  }
});

// @route   POST /api/bookings/:id/settle
// @desc    指派用戶並扣積分結算（admin 留場 → 客戶充值後結算，計入 T&L）
// @access  Private (Admin)
router.post('/:id/settle', [
  auth,
  adminAuth,
  body('userId').notEmpty().withMessage('請選擇用戶'),
  body('points').optional().isInt({ min: 1 }).withMessage('扣款積分必須是正整數'),
  body('reason').optional().trim().isLength({ max: 200 }).withMessage('原因不能超過200字'),
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        message: '輸入驗證失敗',
        errors: errors.array(),
      });
    }

    const { userId, points, reason = '預約結算' } = req.body;

    const result = await settleBookingWithPoints({
      bookingId: req.params.id,
      targetUserId: userId,
      points,
      reason,
      adminUser: req.user,
      allowReassign: true,
    });

    res.json({
      message: result.reassigned ? '已指派用戶並完成結算' : '預約結算成功',
      booking: result.booking,
      deduct: {
        id: result.deductRecord._id,
        points: result.deductRecord.points,
      },
      userBalance: result.userBalance,
      reassigned: result.reassigned,
      bundleCount: result.bundleCount || 1,
    });
  } catch (error) {
    if (error.status) {
      return res.status(error.status).json({ message: error.message });
    }
    console.error('預約結算錯誤:', error);
    res.status(500).json({ message: '服務器錯誤，請稍後再試' });
  }
});

// @route   GET /api/bookings/:id
// @desc    獲取單個預約詳情
// @access  Private
router.get('/:id', [auth], async (req, res) => {
  try {
    const booking = await Booking.findById(req.params.id)
      .populate('store', 'name slug')
      .populate({
        path: 'court',
        select: 'name number type amenities pricing store',
        populate: { path: 'store', select: 'name slug' },
      })
      .populate('user', 'name email phone')
      .populate('adminNotes.createdBy', 'name email');

    if (!booking) {
      return res.status(404).json({ message: '預約不存在' });
    }

    let access;
    try {
      access = await assertCanAccessBooking(req, booking);
    } catch (err) {
      return res.status(err.status || 403).json({ message: err.message || '無權限查看此預約' });
    }

    const payload = { booking: booking.toObject ? booking.toObject() : booking };
    if (access.asBackoffice) {
      try {
        payload.settleInfo = await getSettlePreview(booking._id);
      } catch {
        payload.settleInfo = { eligible: false, suggestedPoints: 0 };
      }
    }

    res.json(payload);
  } catch (error) {
    console.error('獲取預約詳情錯誤:', error);
    res.status(500).json({ message: '服務器錯誤，請稍後再試' });
  }
});

// @route   PUT /api/bookings/:id/cancel
// @desc    取消預約
// @access  Private
router.put('/:id/cancel', [
  auth,
  body('reason').optional().trim().isLength({ max: 200 }).withMessage('取消原因不能超過200個字符')
], async (req, res) => {
  try {
    const { reason } = req.body;
    
    const booking = await Booking.findById(req.params.id)
      .populate({
        path: 'court',
        select: 'store',
        populate: { path: 'store', select: '_id' },
      });
    if (!booking) {
      return res.status(404).json({ message: '預約不存在' });
    }

    let access;
    try {
      access = await assertCanAccessBooking(req, booking);
    } catch (err) {
      return res.status(err.status || 403).json({ message: err.message || '無權限取消此預約' });
    }

    const bundledIds = await collectBundledBookingIds(booking);
    const bundleBookings =
      bundledIds.length > 1
        ? await Booking.find({ _id: { $in: bundledIds } })
        : [booking];

    if (!access.asBackoffice) {
      const uid = currentUserId(req.user);
      const foreign = bundleBookings.find((b) => bookingUserId(b) !== uid);
      if (foreign) {
        return res.status(403).json({ message: '無權限取消此預約' });
      }
    }

    // 檢查是否可以取消（後台可繞過時間限制）；包場／活動佔用須整組可取消
    if (!access.asBackoffice) {
      const cannot = bundleBookings.find((b) => !b.canBeCancelled());
      if (cannot) {
        return res.status(400).json({
          message: '預約無法取消，請至少提前2小時取消或聯繫客服'
        });
      }
    }

    const cancellation = {
      cancelledAt: new Date(),
      cancelledBy: access.asOwner ? 'user' : 'admin',
      reason
    };

    // 更新預約狀態（先寫入主預約，退款邏輯僅針對 URL 上這一筆）
    booking.status = 'cancelled';
    booking.cancellation = cancellation;

    // 檢查是否為包場預約，如果是包場則不自動退款
    const isFullVenueBooking =
      booking.venueBundleKind === 'full_venue' ||
      booking.specialRequests?.includes('包場預約') ||
      booking.specialRequests?.includes('🏢 包場預約');

    // 建立時未從預約用戶扣積分（管理員繞過限制手動建單、活動佔場等）→ 取消時不可自動退回積分
    const skipAutoPointsRefund =
      booking.noUserBalanceDebited === true ||
      booking.bypassRestrictions === true ||
      booking.payment?.method === 'admin_waived';

    // 如為積分支付且實際有扣款，則退回積分（包場預約除外；免扣款建單除外）
    try {
      if (skipAutoPointsRefund) {
        console.log(
          `📌 預約 ${booking._id} 建立時未扣用戶積分 (noUserBalanceDebited/bypass/admin_waived)，取消時跳過積分退回`
        );
      } else {
      const pointsToRefund = Number(
        booking.pricing?.pointsDeducted ??
        booking.payment?.pointsDeducted ??
        Math.round(booking.pricing?.totalPrice ?? 0)
      );
      const paidByPoints = booking.payment?.method === 'points' || booking.payment?.method === 'admin_created';
      const notRefundedYet = booking.payment?.status !== 'refunded';
      
      if (paidByPoints && notRefundedYet && pointsToRefund > 0) {
        if (isFullVenueBooking) {
          // 包場預約不自動退款，需要管理員手動處理
          console.log(`🏢 包場預約取消 - 不自動退款，需要管理員手動處理: ${booking._id}`);
          booking.payment.status = 'pending_refund'; // 標記為待退款
          booking.payment.requiresManualRefund = true; // 需要手動退款
        } else {
          const refundStoreId = booking.store || booking.court?.store;
          if (refundStoreId) {
            let storeUsed = Number(booking.payment?.storePointsDeducted || 0);
            let platformUsed = Number(booking.payment?.platformPointsDeducted || 0);
            if (storeUsed === 0 && platformUsed === 0) {
              storeUsed = pointsToRefund;
            }
            await refundForStoreBooking(
              booking.user,
              refundStoreId,
              storeUsed,
              platformUsed,
              `預約取消退款 - ${booking.court?.name || ''} ${booking.startTime}-${booking.endTime}`,
              booking._id
            );
          }
          booking.payment.status = 'refunded';
          booking.payment.refundedAt = new Date();
          try {
            const { voidFeeForSource } = require('../services/platformFeeService');
            await voidFeeForSource('Booking', booking._id, '預約取消退款');
          } catch (feeErr) {
            console.error('❌ 作廢預約抽成失敗:', feeErr.message);
          }
        }
      }
      }
    } catch (refundError) {
      console.error('退款處理失敗（不影響取消）:', refundError);
    }

    // 使用關閉驗證的保存方式，避免舊資料因缺欄位而無法更新
    await booking.save({ validateBeforeSave: false });

    // 包場／活動佔用：同組其他場地一併取消（不重複退款）
    const otherIds = bundledIds.filter((oid) => !oid.equals(booking._id));
    if (otherIds.length > 0) {
      await Booking.updateMany(
        { _id: { $in: otherIds } },
        {
          $set: {
            status: 'cancelled',
            cancellation
          }
        }
      );
    }

    // 發送 WhatsApp 取消通知（Meta Cloud API 優先；否則 OpenWA／Twilio）
    try {
      const phoneNumber = booking.players[0]?.phone || req.user.phone;
      if (isUnifiedBookingWhatsAppEnabled()) {
        const cancelWa = await sendBookingCancellationWhatsApp(booking, phoneNumber, booking.store);
        if (cancelWa?.success) {
          console.log(`✅ WhatsApp 預約取消通知已發送（${cancelWa.provider || 'meta'}）`);
        } else if (cancelWa?.skipped && cancelWa.reason === 'use_legacy_provider') {
          if (phoneNumber && whatsappService.isValidPhoneNumber(phoneNumber)) {
            await whatsappService.sendBookingCancellation(booking, phoneNumber);
            console.log('✅ WhatsApp 預約取消通知已發送（twilio）');
          }
        } else if (cancelWa?.skipped) {
          console.log('⚠️ WhatsApp 預約取消通知略過:', cancelWa.reason);
        } else if (cancelWa && cancelWa.success === false) {
          console.error('❌ WhatsApp 預約取消通知失敗:', cancelWa.error || cancelWa);
        }
      } else if (phoneNumber && whatsappService.isValidPhoneNumber(phoneNumber)) {
        await whatsappService.sendBookingCancellation(booking, phoneNumber);
        console.log('✅ WhatsApp 預約取消通知已發送（twilio）');
      } else {
        console.log('⚠️ 無法發送 WhatsApp 通知：電話號碼無效或不存在');
      }
    } catch (whatsappError) {
      console.error('❌ WhatsApp 通知發送失敗:', whatsappError);
      // 不影響預約取消，只記錄錯誤
    }

    scheduleTuyaCourtsSync(
      bundleBookings.map((b) => b.court),
      'booking_cancelled'
    );

    res.json({
      message:
        bundledIds.length > 1
          ? `已取消 ${bundledIds.length} 筆關聯場地預約（包場／活動佔用）`
          : '預約取消成功',
      cancelledCount: bundledIds.length,
      booking
    });
  } catch (error) {
    console.error('取消預約錯誤:', error);
    res.status(500).json({ message: '服務器錯誤，請稍後再試' });
  }
});

// @route   PUT /api/bookings/:id/status
// @desc    更新預約狀態（管理員）
// @access  Private (Admin)
router.put('/:id/status', [
  auth,
  adminAuth,
  body('status').isIn(['pending', 'confirmed', 'cancelled', 'completed', 'no_show']).withMessage('無效的預約狀態')
], async (req, res) => {
  try {
    const { status } = req.body;
    
    const booking = await Booking.findByIdAndUpdate(
      req.params.id,
      { status },
      { new: true, runValidators: true }
    );

    if (!booking) {
      return res.status(404).json({ message: '預約不存在' });
    }

    scheduleTuyaCourtSync(booking.court, 'booking_status_updated');

    res.json({
      message: '預約狀態更新成功',
      booking
    });
  } catch (error) {
    console.error('更新預約狀態錯誤:', error);
    res.status(500).json({ message: '服務器錯誤，請稍後再試' });
  }
});

// @route   GET /api/bookings/calendar/:courtId
// @desc    獲取場地日曆視圖
// @access  Public
router.get('/calendar/:courtId', [
  query('date').isISO8601().withMessage('請提供有效的日期格式')
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ 
        message: '輸入驗證失敗',
        errors: errors.array()
      });
    }

    const { courtId } = req.params;
    const { date } = req.query;
    
    const startDate = new Date(date);
    const endDate = new Date(date);
    endDate.setDate(endDate.getDate() + 1);

    const bookings = await Booking.find({
      court: courtId,
      date: { $gte: startDate, $lt: endDate },
      status: { $in: ['confirmed', 'pending'] }
    }).select('startTime endTime status user');

    res.json({ bookings });
  } catch (error) {
    console.error('獲取場地日曆錯誤:', error);
    res.status(500).json({ message: '服務器錯誤，請稍後再試' });
  }
});

// @route   POST /api/bookings/:id/confirm
// @desc    確認預約 (預留功能，待開發)
// @access  Private
router.post('/:id/confirm', auth, async (req, res) => {
  try {
    const { id } = req.params;
    
    // TODO: 在此處實現確認預約的業務邏輯
    // 例如：
    // - 驗證預約狀態
    // - 發送確認通知
    // - 更新預約狀態
    // - 記錄確認時間
    
    // 暫時返回成功訊息
    res.json({ 
      message: '確認預約功能開發中',
      bookingId: id
    });
    
  } catch (error) {
    console.error('確認預約錯誤:', error);
    res.status(500).json({ message: '服務器錯誤，請稍後再試' });
  }
});

// @route   POST /api/bookings/:id/resend-access-email
// @desc    重發預約開門通知郵件
// @access  Private (Admin only)
router.post('/:id/resend-access-email', [auth, adminAuth], async (req, res) => {
  try {
    const { id } = req.params;

    const booking = await Booking.findById(id)
      .populate('user', 'name email phone')
      .populate('court', 'name number type store');

    if (!booking) {
      return res.status(404).json({ message: '預約記錄不存在' });
    }

    const result = await resendBookingNotification(booking);
    const visitorEmail = booking.players[0]?.email || booking.user?.email;

    res.json({
      message: result.message,
      email: visitorEmail,
      tempAuthCreated: result.tempAuthCreated,
      mode: result.mode,
      invoice: result.invoice,
    });
  } catch (error) {
    console.error('重發預約通知郵件錯誤:', error);
    res.status(500).json({
      message: '重發郵件失敗，請稍後再試',
      error: error.message,
    });
  }
});

module.exports = router;
