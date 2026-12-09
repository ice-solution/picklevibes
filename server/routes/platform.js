const express = require('express');
const crypto = require('crypto');
const { body, validationResult } = require('express-validator');
const Store = require('../models/Store');
const { auth } = require('../middleware/auth');
const { resolveMembership, formatMembershipForClient } = require('../utils/platformMembershipService');
const Court = require('../models/Court');
const GameHall = require('../models/GameHall');
const { resolveTenant } = require('../middleware/resolveTenant');
const { getRequestHost } = require('../utils/tenantResolver');
const {
  searchAllianceCourtAvailability,
  searchNearbySoonAvailability,
} = require('../utils/allianceCourtSearch');
const Activity = require('../models/Activity');
const ActivityRegistration = require('../models/ActivityRegistration');
const UserBalance = require('../models/UserBalance');
const Event = require('../models/Event');
const Tournament = require('../models/Tournament');
const {
  buildActivityListSortStages,
  withActivityPinFields,
} = require('../utils/activityPin');
const { typeCountsForCourts, effectiveCourtSlug } = require('../utils/courtSlug');

const router = express.Router();

const allianceStoreSelect =
  'name slug address district phone areaLabel displayListPrice displayPromoPrice sortOrder allianceEnabled adminDomain consumerDomain subscriptionPlan branding enableRecharge enableVipDiscount enableSoloAddon bookingPolicies platformFeePercent playerReviews isChainStore premiumListing venueFacilities';

function serializePremiumListing(store) {
  const p = store.premiumListing || {};
  const enabled = p.enabled === true;
  const until = p.until ? new Date(p.until) : null;
  const active = enabled && (!until || until.getTime() > Date.now());
  if (!active) return null;
  return {
    badge: p.badge || '廣告',
    headline: p.headline || '',
    sortOrder: Number(p.sortOrder) || 0,
    until: until ? until.toISOString() : null,
  };
}

function serializePlayerReviews(store) {
  const pr = store.playerReviews || {};
  const overallScore =
    pr.overallScore != null && Number.isFinite(Number(pr.overallScore))
      ? Number(pr.overallScore)
      : null;
  const categories = Array.isArray(pr.categories)
    ? pr.categories
        .filter((c) => c && (c.label || c.key) && c.score != null)
        .map((c) => ({
          key: c.key || '',
          label: c.label || c.key || '',
          score: Number(c.score),
        }))
    : [];
  const categorySummaries = Array.isArray(pr.categorySummaries)
    ? pr.categorySummaries
        .filter((c) => c && (c.title || c.text))
        .map((c) => ({
          title: c.title || '',
          reviewCount: Number(c.reviewCount) || 0,
          text: c.text || '',
        }))
    : [];
  const hasContent =
    overallScore != null ||
    categories.length > 0 ||
    Boolean(String(pr.summaryText || '').trim()) ||
    categorySummaries.length > 0;
  if (!hasContent) return null;
  return {
    overallScore,
    overallLabel: pr.overallLabel || '',
    categories,
    summaryText: pr.summaryText || '',
    categorySummaries,
    updatedAt: pr.updatedAt || null,
  };
}

function serializeVenueFacilities(store) {
  const { sanitizeFeatureTags } = require('../constants/venueFeatureTags');
  const vf = store.venueFacilities || {};
  const extras = Array.isArray(vf.extras)
    ? vf.extras
        .filter((e) => e && String(e.label || '').trim())
        .map((e) => ({
          label: String(e.label).trim(),
          category: String(e.category || '').trim(),
          highlight: e.highlight === true,
        }))
    : [];
  return {
    hasBathroom: vf.hasBathroom === 'yes' || vf.hasBathroom === 'no' ? vf.hasBathroom : '',
    hasChangingRoom:
      vf.hasChangingRoom === 'yes' || vf.hasChangingRoom === 'no' ? vf.hasChangingRoom : '',
    ceilingHeightMeters:
      vf.ceilingHeightMeters != null && Number.isFinite(Number(vf.ceilingHeightMeters))
        ? Number(vf.ceilingHeightMeters)
        : null,
    ceilingHeightLabel: String(vf.ceilingHeightLabel || '').trim() || '',
    featureTags: sanitizeFeatureTags(vf.featureTags),
    parkingMapUrl: String(vf.parkingMapUrl || '').trim() || '',
    parkingMapLabel: String(vf.parkingMapLabel || '').trim() || '',
    extras,
  };
}

function serializeAllianceStore(store) {
  const b = store.branding || {};
  return {
    id: store._id,
    name: b.displayName || store.name,
    slug: store.slug,
    address: store.address,
    district: store.district || null,
    phone: store.phone,
    logoUrl: b.logoUrl || null,
    bannerUrl: b.bannerUrl || null,
    galleryImages: Array.isArray(b.galleryImages)
      ? b.galleryImages.map((u) => String(u || '').trim()).filter(Boolean).slice(0, 12)
      : [],
    tagline: b.tagline || null,
    intro: b.intro || null,
    primaryColor: b.primaryColor || null,
    /** 列表用大概範圍；詳情先出 address */
    areaLabel: String(store.areaLabel || '').trim() || null,
    displayListPrice:
      store.displayListPrice != null && Number.isFinite(Number(store.displayListPrice))
        ? Number(store.displayListPrice)
        : null,
    displayPromoPrice:
      store.displayPromoPrice != null && Number.isFinite(Number(store.displayPromoPrice))
        ? Number(store.displayPromoPrice)
        : null,
    subscriptionPlan: store.subscriptionPlan || 'starter',
    enableRecharge: store.enableRecharge !== false,
    enableVipDiscount: store.enableVipDiscount === true && !store.isChainStore,
    enableSoloAddon: store.enableSoloAddon === true,
    platformFeePercent: Number(store.platformFeePercent) || 0,
    bookingPolicies: store.bookingPolicies || null,
    playerReviews: serializePlayerReviews(store),
    premium: serializePremiumListing(store),
    venueFacilities: serializeVenueFacilities(store),
  };
}

/** GET /api/platform/alliance/stores — PickCourt 聯盟場地列表 */
router.get('/alliance/stores', async (req, res) => {
  try {
    const stores = await Store.find({
      isActive: true,
      allianceEnabled: true,
    })
      .sort({ sortOrder: 1, name: 1 })
      .select(allianceStoreSelect)
      .lean();

    const storeIds = stores.map((s) => s._id);
    const courtCounts = storeIds.length
      ? await Court.aggregate([
          { $match: { store: { $in: storeIds }, isActive: true, type: { $ne: 'full_venue' } } },
          { $group: { _id: '$store', count: { $sum: 1 } } },
        ])
      : [];
    const countMap = Object.fromEntries(courtCounts.map((c) => [String(c._id), c.count]));

    res.json({
      stores: stores.map((s) => ({
        ...serializeAllianceStore(s),
        courtCount: countMap[String(s._id)] || 0,
      })),
    });
  } catch (error) {
    console.error('聯盟場地列表錯誤:', error);
    res.status(500).json({ message: '服務器錯誤，請稍後再試' });
  }
});

/** GET /api/platform/tenant/resolve — 依 hostname / query 解析 tenant（僅加盟店鋪） */
router.get('/tenant/resolve', resolveTenant({ saasOnly: true }), async (req, res) => {
  try {
    const host = getRequestHost(req);

    if (!req.tenant) {
      return res.json({
        resolved: false,
        host,
        tenant: null,
      });
    }

    const t = req.tenant;
    const adminDomain = t.adminDomain ? String(t.adminDomain).toLowerCase() : null;
    const consumerDomain = t.consumerDomain ? String(t.consumerDomain).toLowerCase() : null;

    res.json({
      resolved: true,
      host,
      source: req.tenantSource,
      isAdminHost: Boolean(adminDomain && host === adminDomain),
      isConsumerHost: Boolean(consumerDomain && host === consumerDomain),
      tenant: {
        id: t._id,
        name: t.name,
        slug: t.slug,
        allianceEnabled: Boolean(t.allianceEnabled),
        adminDomain: t.adminDomain || null,
        consumerDomain: t.consumerDomain || null,
        subscriptionPlan: t.subscriptionPlan || 'starter',
        branding: t.branding || {},
      },
    });
  } catch (error) {
    console.error('tenant resolve 錯誤:', error);
    res.status(500).json({ message: '服務器錯誤，請稍後再試' });
  }
});

/** GET /api/platform/stores/:storeSlug — 聯盟店鋪公開資料（介紹頁） */
router.get('/stores/:storeSlug', async (req, res) => {
  try {
    const slug = String(req.params.storeSlug || '').trim().toLowerCase();
    const store = await Store.findOne({
      slug,
      isActive: true,
      allianceEnabled: true,
    })
      .select(allianceStoreSelect)
      .lean();
    if (!store) {
      return res.status(404).json({ message: '店鋪不存在或未加入聯盟' });
    }

    const courts = await Court.find({
      store: store._id,
      isActive: true,
      type: { $ne: 'full_venue' },
    })
      .sort({ number: 1 })
      .select('name slug number type capacity description images operatingHours pricing')
      .lean();

    const courtTypeCounts = typeCountsForCourts(courts);

    const gameHalls = await GameHall.find({ store: store._id, isActive: true })
      .sort({ name: 1 })
      .select('name description seasonKey')
      .lean();

    const b = store.branding || {};
    const { resolveStoreBookingPolicies } = require('../utils/storeBookingPolicies');
    const policies = resolveStoreBookingPolicies(store);
    res.json({
      store: {
        ...serializeAllianceStore(store),
        intro: b.intro || '',
        courtCount: courts.length,
        bookingPoliciesResolved: {
          cancellationLines: policies.cancellationLines,
          importantRemindersLines: policies.importantRemindersLines,
          usageNoticeText: policies.usageNoticeText,
        },
        courts: courts.map((c) => ({
          id: String(c._id),
          name: c.name,
          slug: effectiveCourtSlug(c, courtTypeCounts),
          number: c.number,
          type: c.type,
          capacity: c.capacity,
          description: c.description || '',
          images: Array.isArray(c.images) ? c.images : [],
          amenities: Array.isArray(c.amenities) ? c.amenities : [],
          operatingHours: c.operatingHours || null,
          pricing: c.pricing
            ? {
                timeSlots: Array.isArray(c.pricing.timeSlots) ? c.pricing.timeSlots : [],
                peakHour: c.pricing.peakHour,
                offPeak: c.pricing.offPeak,
              }
            : null,
        })),
        gameHalls: gameHalls.map((h) => ({
          id: String(h._id),
          name: h.name,
          description: h.description || '',
          seasonKey: h.seasonKey || 'season-1',
        })),
      },
    });
  } catch (error) {
    console.error('聯盟店鋪公開資料錯誤:', error);
    res.status(500).json({ message: '服務器錯誤，請稍後再試' });
  }
});

/** GET /api/platform/stores/:storeSlug/game-halls — 聯盟店鋪的計分廳 */
router.get('/stores/:storeSlug/game-halls', async (req, res) => {
  try {
    const slug = String(req.params.storeSlug || '').trim().toLowerCase();
    const store = await Store.findOne({
      slug,
      isActive: true,
      allianceEnabled: true,
    })
      .select('name slug district branding')
      .lean();
    if (!store) {
      return res.status(404).json({ message: '聯盟店鋪不存在' });
    }

    const halls = await GameHall.find({ store: store._id, isActive: true })
      .sort({ name: 1 })
      .select('name description seasonKey store')
      .lean();

    res.json({
      store: {
        id: store._id,
        name: store.branding?.displayName || store.name,
        slug: store.slug,
        district: store.district || null,
      },
      gameHalls: halls.map((h) => ({
        id: h._id,
        name: h.name,
        description: h.description || '',
        seasonKey: h.seasonKey || 'season-1',
      })),
    });
  } catch (error) {
    console.error('聯盟 GameHall 列表錯誤:', error);
    res.status(500).json({ message: '服務器錯誤，請稍後再試' });
  }
});

/** GET /api/platform/search/courts — 跨店搜尋空缺場地 */
router.get('/search/courts', async (req, res) => {
  try {
    const {
      district = '',
      region = '',
      date,
      startTime,
      duration = '60',
      courtType = '',
      lat = null,
      lng = null,
    } = req.query;
    if (!date || !startTime) {
      return res.status(400).json({ message: '請提供 date 與 startTime' });
    }
    const data = await searchAllianceCourtAvailability({
      district: district || region,
      date,
      startTime,
      duration,
      courtType,
      lat,
      lng,
    });
    res.json(data);
  } catch (error) {
    if (error.status) {
      return res.status(error.status).json({
        message: error.message,
        code: error.code,
      });
    }
    console.error('聯盟場地搜尋錯誤:', error);
    res.status(500).json({ message: '服務器錯誤，請稍後再試' });
  }
});

/** GET /api/platform/search/nearby-soon — 主頁：未來約 2 小時內有空嘅附近／全港場館 */
router.get('/search/nearby-soon', async (req, res) => {
  try {
    const { lat = null, lng = null, horizonHours = '2', duration = '60' } = req.query;
    const data = await searchNearbySoonAvailability({
      lat,
      lng,
      horizonHours,
      duration,
    });
    res.json(data);
  } catch (error) {
    if (error.status) {
      return res.status(error.status).json({
        message: error.message,
        code: error.code,
      });
    }
    console.error('附近即將有空搜尋錯誤:', error);
    res.status(500).json({ message: '服務器錯誤，請稍後再試' });
  }
});

/** GET /api/platform/alliance/activities — 聯盟各店活動／課堂（依日期接近今天排序）
 *  可選 ?store=slug 篩單一聯盟店
 */
router.get('/alliance/activities', async (req, res) => {
  try {
    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const limit = Math.min(50, Math.max(1, parseInt(req.query.limit, 10) || 12));
    const skip = (page - 1) * limit;
    const now = new Date();
    const storeSlug = typeof req.query.store === 'string' ? req.query.store.trim().toLowerCase() : '';

    const storeFilter = {
      isActive: true,
      allianceEnabled: true,
    };
    if (storeSlug) {
      storeFilter.slug = storeSlug;
    }

    const allianceStores = await Store.find(storeFilter)
      .select('_id name slug district branding')
      .lean();
    const storeIds = allianceStores.map((s) => s._id);
    if (storeIds.length === 0) {
      return res.json({ activities: [], total: 0, totalPages: 0, currentPage: page });
    }

    const storeMap = new Map(
      allianceStores.map((s) => [
        String(s._id),
        {
          id: String(s._id),
          name: s.branding?.displayName || s.name,
          slug: s.slug,
          logoUrl: s.branding?.logoUrl || null,
          district: s.district || null,
        },
      ])
    );

    const originFilter = String(req.query.origin || '').trim();
    const skillFilter = String(req.query.skillLevel || '').trim();

    const query = {
      isActive: true,
      $or: [
        { store: { $in: storeIds } },
        { origin: 'player_meetup', visibility: { $ne: 'unlisted' } },
      ],
    };
    if (originFilter === 'store' || originFilter === 'player_meetup') {
      query.origin = originFilter;
      if (originFilter === 'store') {
        delete query.$or;
        query.store = { $in: storeIds };
      } else {
        delete query.$or;
      }
    }
    if (['casual', 'intermediate', 'advanced', 'open'].includes(skillFilter)) {
      query.skillLevel = skillFilter;
    }
    if (storeSlug && originFilter !== 'player_meetup') {
      // storeSlug 已透過 storeFilter 限制；player_meetup 可不綁店
    }

    const sortPipeline = buildActivityListSortStages(now);

    const idRows = await Activity.aggregate([
      { $match: query },
      ...sortPipeline,
      { $skip: skip },
      { $limit: limit },
      { $project: { _id: 1 } },
    ]);
    const orderedIds = idRows.map((r) => r._id);

    let activities = [];
    if (orderedIds.length > 0) {
      const found = await Activity.find({ _id: { $in: orderedIds } })
        .populate('store', 'name slug branding district')
        .populate('organizer', 'name')
        .lean();
      const byId = new Map(found.map((a) => [String(a._id), a]));
      activities = orderedIds.map((id) => byId.get(String(id))).filter(Boolean);
    }

    const total = await Activity.countDocuments(query);

    const registrations = await ActivityRegistration.aggregate([
      {
        $match: {
          activity: { $in: orderedIds },
          status: { $in: ['registered', 'waitlisted', 'pending_approval'] },
        },
      },
      {
        $group: {
          _id: { activity: '$activity', status: '$status' },
          total: { $sum: '$participantCount' },
        },
      },
    ]);
    const regMap = {};
    const waitMap = {};
    const pendingMap = {};
    for (const r of registrations) {
      const aid = String(r._id.activity);
      if (r._id.status === 'registered') regMap[aid] = r.total;
      else if (r._id.status === 'waitlisted') waitMap[aid] = r.total;
      else if (r._id.status === 'pending_approval') pendingMap[aid] = r.total;
    }

    res.json({
      activities: activities.map((activity) => {
        const storeDoc = activity.store;
        const storeId = storeDoc?._id ? String(storeDoc._id) : null;
        const storeInfo = storeId
          ? storeMap.get(storeId) || {
              id: storeId,
              name: storeDoc.branding?.displayName || storeDoc.name,
              slug: storeDoc.slug,
              logoUrl: storeDoc.branding?.logoUrl || null,
              district: storeDoc.district || null,
            }
          : null;
        const totalRegistered = regMap[String(activity._id)] || 0;
        const waitlistedCount = waitMap[String(activity._id)] || 0;
        const pendingCount = pendingMap[String(activity._id)] || 0;
        const pinned = withActivityPinFields(activity, now);
        return {
          id: String(activity._id),
          title: activity.title,
          description: activity.description,
          poster: activity.poster || null,
          posterThumb: activity.posterThumb || null,
          startDate: activity.startDate,
          endDate: activity.endDate,
          registrationDeadline: activity.registrationDeadline,
          location: activity.location,
          price: activity.price,
          maxParticipants: activity.maxParticipants,
          status: activity.status,
          totalRegistered,
          waitlistedCount,
          pendingCount,
          availableSpots: Math.max(0, activity.maxParticipants - totalRegistered),
          isEffectivelyPinned: pinned.isEffectivelyPinned,
          origin: activity.origin || 'store',
          skillLevel: activity.skillLevel || null,
          requiresApproval: Boolean(activity.requiresApproval),
          waitlistCapacity: Number(activity.waitlistCapacity) || 0,
          meetupSeriesId: activity.meetupSeriesId || null,
          organizer: activity.organizer
            ? {
                id: String(activity.organizer._id || activity.organizer),
                name: activity.organizer.name || '',
              }
            : null,
          store: storeInfo,
        };
      }),
      total,
      totalPages: Math.ceil(total / limit),
      currentPage: page,
    });
  } catch (error) {
    console.error('聯盟活動列表錯誤:', error);
    res.status(500).json({ message: '服務器錯誤，請稍後再試' });
  }
});

/** GET /api/platform/alliance/tournaments — 聯盟各店賽事（與活動分開） */
router.get('/alliance/tournaments', async (req, res) => {
  try {
    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const limit = Math.min(50, Math.max(1, parseInt(req.query.limit, 10) || 12));
    const skip = (page - 1) * limit;
    const now = new Date();

    const allianceStores = await Store.find({
      isActive: true,
      allianceEnabled: true,
    })
      .select('_id name slug district branding')
      .lean();
    const storeIds = allianceStores.map((s) => s._id);
    if (storeIds.length === 0) {
      return res.json({ tournaments: [], total: 0, totalPages: 0, currentPage: page });
    }

    const storeMap = new Map(
      allianceStores.map((s) => [
        String(s._id),
        {
          id: String(s._id),
          name: s.branding?.displayName || s.name,
          slug: s.slug,
          logoUrl: s.branding?.logoUrl || null,
          district: s.district || null,
        },
      ])
    );

    const query = { isActive: true, store: { $in: storeIds } };
    const total = await Event.countDocuments(query);

    // 未完結優先，再按開始日期
    const events = await Event.aggregate([
      { $match: query },
      {
        $addFields: {
          _end: { $ifNull: ['$dateEnd', '$dateStart'] },
        },
      },
      {
        $addFields: {
          _done: {
            $cond: [
              { $and: [{ $ne: ['$_end', null] }, { $lt: ['$_end', now] }] },
              1,
              0,
            ],
          },
          _startSort: { $ifNull: ['$dateStart', new Date('9999-12-31')] },
        },
      },
      { $sort: { _done: 1, _startSort: 1, createdAt: -1 } },
      { $skip: skip },
      { $limit: limit },
      { $project: { _end: 0, _done: 0, _startSort: 0 } },
    ]);

    const eventIds = events.map((e) => e._id);
    const phaseRows = eventIds.length
      ? await Tournament.aggregate([
          { $match: { eventId: { $in: eventIds } } },
          {
            $group: {
              _id: { eventId: '$eventId', phase: '$phase' },
              count: { $sum: 1 },
            },
          },
        ])
      : [];
    const phaseMap = new Map();
    for (const row of phaseRows) {
      const eid = String(row._id.eventId);
      if (!phaseMap.has(eid)) phaseMap.set(eid, { group: 0, knockout: 0, total: 0 });
      const bucket = phaseMap.get(eid);
      if (row._id.phase === 'group') bucket.group += row.count;
      else if (row._id.phase === 'knockout') bucket.knockout += row.count;
      bucket.total += row.count;
    }

    res.json({
      tournaments: events.map((ev) => {
        const storeInfo = storeMap.get(String(ev.store)) || null;
        const phases = phaseMap.get(String(ev._id)) || { group: 0, knockout: 0, total: 0 };
        const end = ev.dateEnd || ev.dateStart;
        let status = 'upcoming';
        if (end && new Date(end) < now) status = 'completed';
        else if (ev.dateStart && new Date(ev.dateStart) <= now) status = 'ongoing';
        return {
          id: String(ev._id),
          name: ev.name,
          slug: ev.slug,
          description: ev.description || '',
          dateStart: ev.dateStart || null,
          dateEnd: ev.dateEnd || null,
          venues: ev.venues || [],
          status,
          tournamentCount: phases.total,
          groupCount: phases.group,
          knockoutCount: phases.knockout,
          store: storeInfo,
        };
      }),
      total,
      totalPages: Math.ceil(total / limit),
      currentPage: page,
    });
  } catch (error) {
    console.error('聯盟賽事列表錯誤:', error);
    res.status(500).json({ message: '服務器錯誤，請稍後再試' });
  }
});

/** GET /api/platform/alliance/tournaments/:eventId — 公開賽事詳情 */
router.get('/alliance/tournaments/:eventId', async (req, res) => {
  try {
    const event = await Event.findById(req.params.eventId).lean();
    if (!event || !event.isActive) {
      return res.status(404).json({ message: '賽事不存在' });
    }

    const store = await Store.findOne({
      _id: event.store,
      isActive: true,
      allianceEnabled: true,
    })
      .select('name slug district branding address')
      .lean();
    if (!store) {
      return res.status(404).json({ message: '賽事不存在' });
    }

    const tournaments = await Tournament.find({ eventId: event._id })
      .sort({ order: 1, createdAt: 1 })
      .select('name phase advancePerGroup competitionDate order')
      .lean();

    const now = new Date();
    const end = event.dateEnd || event.dateStart;
    let status = 'upcoming';
    if (end && new Date(end) < now) status = 'completed';
    else if (event.dateStart && new Date(event.dateStart) <= now) status = 'ongoing';

    res.json({
      tournament: {
        id: String(event._id),
        name: event.name,
        slug: event.slug,
        description: event.description || '',
        dateStart: event.dateStart || null,
        dateEnd: event.dateEnd || null,
        venues: event.venues || [],
        status,
        store: {
          id: String(store._id),
          name: store.branding?.displayName || store.name,
          slug: store.slug,
          logoUrl: store.branding?.logoUrl || null,
          district: store.district || null,
          address: store.address || null,
        },
        phases: tournaments.map((t) => ({
          id: String(t._id),
          name: t.name,
          phase: t.phase,
          advancePerGroup: t.advancePerGroup,
          competitionDate: t.competitionDate || '',
        })),
      },
    });
  } catch (error) {
    console.error('聯盟賽事詳情錯誤:', error);
    res.status(500).json({ message: '服務器錯誤，請稍後再試' });
  }
});

/** GET /api/platform/health */
router.get('/health', (req, res) => {
  res.json({ status: 'OK', platform: 'pickcourt', version: '0.1.0' });
});

/** GET /api/platform/membership/me — 當前用戶聯盟會籍 */
router.get('/membership/me', auth, async (req, res) => {
  try {
    const membership = await resolveMembership(req.user);
    res.json(formatMembershipForClient(membership));
  } catch (error) {
    console.error('讀取聯盟會籍錯誤:', error);
    res.status(500).json({ message: '服務器錯誤，請稍後再試' });
  }
});

/**
 * POST /api/platform/meetups — 球友發起揪團（可 repeatWeeks 1–8）
 */
router.post(
  '/meetups',
  auth,
  body('title').trim().isLength({ min: 1, max: 100 }),
  body('description').optional().trim().isLength({ max: 1000 }),
  body('startDate').isISO8601(),
  body('endDate').isISO8601(),
  body('maxParticipants').isInt({ min: 1, max: 100 }),
  body('price').optional().isFloat({ min: 0 }),
  body('location').optional().trim().isLength({ max: 200 }),
  body('storeSlug').optional().trim(),
  body('skillLevel').optional({ values: 'falsy' }).isIn(['casual', 'intermediate', 'advanced', 'open']),
  body('requiresApproval').optional().isBoolean(),
  body('waitlistCapacity').optional().isInt({ min: 0, max: 50 }),
  body('repeatWeeks').optional().isInt({ min: 1, max: 8 }),
  async (req, res) => {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        return res.status(400).json({ message: '輸入驗證失敗', errors: errors.array() });
      }

      const startDate = new Date(req.body.startDate);
      const endDate = new Date(req.body.endDate);
      if (!(endDate > startDate)) {
        return res.status(400).json({ message: '結束時間必須晚於開始時間' });
      }

      let store = null;
      const storeSlug = String(req.body.storeSlug || '').trim().toLowerCase();
      if (storeSlug) {
        store = await Store.findOne({
          slug: storeSlug,
          isActive: true,
          allianceEnabled: true,
        });
        if (!store) {
          return res.status(400).json({ message: '找不到聯盟場館' });
        }
      }

      const location =
        String(req.body.location || '').trim() ||
        (store ? store.address || store.name : '');
      if (!location) {
        return res.status(400).json({ message: '請提供地點或選擇聯盟場館' });
      }

      const repeatWeeks = Math.min(8, Math.max(1, Number(req.body.repeatWeeks) || 1));
      const seriesId = repeatWeeks > 1 ? crypto.randomBytes(8).toString('hex') : null;
      const durationMs = endDate.getTime() - startDate.getTime();
      const price = req.body.price != null ? Number(req.body.price) : 0;
      const maxParticipants = Number(req.body.maxParticipants);
      const waitlistCapacity = Number(req.body.waitlistCapacity) || 0;
      const requiresApproval = Boolean(req.body.requiresApproval);
      const skillLevel = ['casual', 'intermediate', 'advanced', 'open'].includes(
        String(req.body.skillLevel || '')
      )
        ? String(req.body.skillLevel)
        : undefined;
      const title = String(req.body.title).trim();
      const description = String(req.body.description || title).trim();

      const created = [];
      for (let week = 0; week < repeatWeeks; week += 1) {
        const weekStart = new Date(startDate.getTime() + week * 7 * 24 * 60 * 60 * 1000);
        const weekEnd = new Date(weekStart.getTime() + durationMs);
        const registrationDeadline = new Date(weekStart.getTime() - 30 * 60 * 1000);

        const payload = {
          title: repeatWeeks > 1 ? `${title}（第 ${week + 1} 週）` : title,
          description,
          maxParticipants,
          currentParticipants: 0,
          price,
          startDate: weekStart,
          endDate: weekEnd,
          registrationDeadline:
            registrationDeadline > new Date()
              ? registrationDeadline
              : new Date(Math.min(Date.now() + 5 * 60 * 1000, weekStart.getTime())),
          location,
          store: store?._id || null,
          organizer: req.user.id,
          origin: 'player_meetup',
          requiresApproval,
          waitlistCapacity,
          visibility: 'public',
          meetupSeriesId: seriesId,
          meetupWeekIndex: seriesId ? week : null,
          isActive: true,
        };
        if (skillLevel) payload.skillLevel = skillLevel;
        const doc = await Activity.create(payload);
        created.push(doc);
      }

      res.status(201).json({
        message: repeatWeeks > 1 ? `已建立 ${created.length} 場揪團` : '揪團已建立',
        meetupSeriesId: seriesId,
        activities: created.map((a) => ({
          id: String(a._id),
          title: a.title,
          startDate: a.startDate,
          endDate: a.endDate,
          meetupWeekIndex: a.meetupWeekIndex,
        })),
      });
    } catch (error) {
      console.error('建立揪團錯誤:', error);
      res.status(500).json({ message: error.message || '服務器錯誤，請稍後再試' });
    }
  }
);

async function assertMeetupOrganizer(activity, user) {
  if (!activity) return { ok: false, status: 404, message: '活動不存在' };
  const organizerId = String(activity.organizer);
  const userId = String(user.id || user._id);
  const isOrganizer = organizerId === userId;
  const isAdmin = user.role === 'admin' || user.isPlatformAdmin;
  if (!isOrganizer && !isAdmin) {
    return { ok: false, status: 403, message: '只有主揪可審核' };
  }
  return { ok: true };
}

/** POST /api/platform/meetups/:id/registrations/:regId/approve */
router.post('/meetups/:id/registrations/:regId/approve', auth, async (req, res) => {
  try {
    const activity = await Activity.findById(req.params.id);
    const gate = await assertMeetupOrganizer(activity, req.user);
    if (!gate.ok) return res.status(gate.status).json({ message: gate.message });

    const registration = await ActivityRegistration.findOne({
      _id: req.params.regId,
      activity: activity._id,
    });
    if (!registration) {
      return res.status(404).json({ message: '報名記錄不存在' });
    }
    if (!['pending_approval', 'waitlisted'].includes(registration.status)) {
      return res.status(400).json({ message: '此報名狀態不可批核' });
    }

    const registered = await ActivityRegistration.find({
      activity: activity._id,
      status: 'registered',
    });
    const totalRegistered = registered.reduce((s, r) => s + r.participantCount, 0);
    if (totalRegistered + registration.participantCount > activity.maxParticipants) {
      return res.status(400).json({ message: '正額已滿，無法批核' });
    }

    const charge = Number(activity.price) * registration.participantCount;
    if (charge > 0 && registration.paymentStatus !== 'paid') {
      const userBalance = await UserBalance.findOne({ user: registration.user });
      if (!userBalance || userBalance.balance < charge) {
        return res.status(400).json({ message: '該用戶積分不足，無法確認報名' });
      }
      await userBalance.deductBalance(charge, `活動報名確認 - ${activity.title}`, null);
      registration.totalCost = charge;
      registration.paymentStatus = 'paid';
    }

    registration.status = 'registered';
    await registration.save();
    activity.currentParticipants = totalRegistered + registration.participantCount;
    await activity.save();

    res.json({ message: '已批核報名', registration });
  } catch (error) {
    console.error('批核揪團報名錯誤:', error);
    res.status(500).json({ message: '服務器錯誤，請稍後再試' });
  }
});

/** POST /api/platform/meetups/:id/registrations/:regId/reject */
router.post('/meetups/:id/registrations/:regId/reject', auth, async (req, res) => {
  try {
    const activity = await Activity.findById(req.params.id);
    const gate = await assertMeetupOrganizer(activity, req.user);
    if (!gate.ok) return res.status(gate.status).json({ message: gate.message });

    const registration = await ActivityRegistration.findOne({
      _id: req.params.regId,
      activity: activity._id,
    });
    if (!registration) {
      return res.status(404).json({ message: '報名記錄不存在' });
    }
    if (!['pending_approval', 'waitlisted'].includes(registration.status)) {
      return res.status(400).json({ message: '此報名狀態不可拒絕' });
    }

    registration.status = 'cancelled';
    registration.cancelledAt = new Date();
    registration.cancellationReason = String(req.body?.reason || '主揪拒絕').slice(0, 200);
    await registration.save();

    res.json({ message: '已拒絕報名', registration });
  } catch (error) {
    console.error('拒絕揪團報名錯誤:', error);
    res.status(500).json({ message: '服務器錯誤，請稍後再試' });
  }
});

module.exports = router;
