const User = require('../models/User');
const { VIP_PERIOD_MS, VIP_PERIOD_DAYS } = require('../constants/vipMembership');

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * VIP 且到期日在「未來」、以整日向上取整剩餘天數為 1 時，自動延長 VIP_PERIOD_DAYS（永續滾動制）
 */
async function renewVipMembershipsOneDayLeft() {
  try {
    console.log(`🔄 開始 VIP 自動續期（剩餘整日 = 1 時延長 ${VIP_PERIOD_DAYS} 日）...`);
    const now = new Date();
    const eligible = await User.find({
      membershipLevel: 'vip',
      membershipExpiry: { $gt: now }
    });

    let renewedCount = 0;
    for (const user of eligible) {
      const daysLeft = Math.ceil((user.membershipExpiry.getTime() - now.getTime()) / DAY_MS);
      if (daysLeft !== 1) continue;

      const before = user.membershipExpiry;
      user.membershipExpiry = new Date(user.membershipExpiry.getTime() + VIP_PERIOD_MS);
      await user.save();
      renewedCount += 1;
      console.log(
        `♻️ VIP 續期: ${user.name} (${user.email}) 原到期 ${before.toLocaleString('zh-TW', { timeZone: 'Asia/Hong_Kong' })} → 新到期 ${user.membershipExpiry.toLocaleString('zh-TW', { timeZone: 'Asia/Hong_Kong' })}`
      );
    }

    console.log(`✅ VIP 自動續期完成，共 ${renewedCount} 位用戶`);
    return { renewedCount };
  } catch (error) {
    console.error('❌ VIP 自動續期失敗:', error);
    throw error;
  }
}

// 檢查過期VIP會員的函數
async function checkExpiredMemberships() {
  try {
    console.log('🕐 開始檢查過期的VIP會員...');

    // 獲取所有VIP會員（選手 role 進行中時不因 VIP 到期日降級，由選手到期 job 處理）
    const vipUsers = await User.find({ membershipLevel: 'vip', role: { $ne: 'athlete' } });
    console.log(`📋 找到 ${vipUsers.length} 個VIP會員（不含進行中選手）`);

    let expiredCount = 0;
    const now = new Date();

    for (const user of vipUsers) {
      if (user.membershipExpiry && now > user.membershipExpiry) {
        console.log(`🔄 用戶 ${user.name} (${user.email}) 的VIP會籍已過期，降級為普通會員`);

        user.membershipLevel = 'basic';
        user.membershipExpiry = null;
        await user.save();

        expiredCount += 1;
      }
    }

    console.log(`✅ 檢查完成，${expiredCount} 個VIP會員已過期並降級為普通會員`);

    // 顯示當前VIP會員狀態
    const currentVipUsers = await User.find({ membershipLevel: 'vip' });
    console.log(`📊 當前還有 ${currentVipUsers.length} 個有效VIP會員`);

    if (currentVipUsers.length > 0) {
      console.log('📅 VIP會員到期情況:');
      currentVipUsers.forEach((user) => {
        if (user.membershipExpiry) {
          const daysLeft = Math.ceil((user.membershipExpiry - now) / DAY_MS);
          console.log(`  - ${user.name}: ${daysLeft}天後過期 (${user.membershipExpiry.toLocaleDateString('zh-TW')})`);
        }
      });
    }

    return { expiredCount, totalVipUsers: currentVipUsers.length };
  } catch (error) {
    console.error('❌ 檢查過期會員失敗:', error);
    throw error;
  }
}

/** 選手到期 → 只移除 athlete（保留 coach 等），並恢復／保持 VIP 會籍 */
async function checkExpiredAthleteRoles() {
  try {
    const { getRoles, applyRolesToUser, roleQuery } = require('./userRoles');
    console.log('🏸 開始檢查過期選手 role...');
    const now = new Date();
    const expiredAthletes = await User.find({
      ...roleQuery('athlete'),
      roleExpiry: { $ne: null, $lte: now },
    });

    let revertedCount = 0;
    for (const user of expiredAthletes) {
      const nextRoles = getRoles(user).filter((r) => r !== 'athlete');
      applyRolesToUser(user, nextRoles.length ? nextRoles : ['user'], {
        clearAthleteExpiry: true,
      });
      user.membershipLevel = 'vip';
      if (!user.membershipExpiry || user.membershipExpiry <= now) {
        user.membershipExpiry = new Date(now.getTime() + VIP_PERIOD_MS);
      }
      await user.save();
      revertedCount += 1;
      console.log(
        `🏸 選手到期: ${user.name} (${user.email}) → roles=[${getRoles(user).join(',')}]，VIP 至 ${user.membershipExpiry.toLocaleDateString('zh-TW')}`
      );
    }

    console.log(`✅ 選手 role 檢查完成，共 ${revertedCount} 位已移除選手身分`);
    return { revertedAthleteCount: revertedCount };
  } catch (error) {
    console.error('❌ 檢查過期選手失敗:', error);
    throw error;
  }
}


/** 付費會籍（silver/gold/platinum）過期 → 回到 vip 常駐 */
async function checkExpiredPaidTiers() {
  try {
    const { PAID_MEMBERSHIP_TIERS } = require('../constants/membershipTiers');
    console.log('🕐 開始檢查過期的付費會籍（銀／金／白金）...');
    const now = new Date();
    const paidUsers = await User.find({
      membershipLevel: { $in: PAID_MEMBERSHIP_TIERS },
      membershipExpiry: { $ne: null, $lte: now },
    });

    let expiredCount = 0;
    for (const user of paidUsers) {
      console.log(
        `🔄 用戶 ${user.name} (${user.email}) 的 ${user.membershipLevel} 已過期，回到 VIP`
      );
      user.membershipLevel = 'vip';
      user.membershipExpiry = new Date(now.getTime() + VIP_PERIOD_MS);
      await user.save();
      expiredCount += 1;
    }

    console.log(`✅ 付費會籍檢查完成，${expiredCount} 位已回到 VIP`);
    return { expiredPaidTierCount: expiredCount };
  } catch (error) {
    console.error('❌ 檢查過期付費會籍失敗:', error);
    throw error;
  }
}

/** 每日任務：先續期 VIP → 付費會籍過期回 VIP → VIP 過期降級 → 選手 role */
async function runDailyMembershipJobs() {
  const renew = await renewVipMembershipsOneDayLeft();
  const paid = await checkExpiredPaidTiers();
  const expire = await checkExpiredMemberships();
  const athletes = await checkExpiredAthleteRoles();
  return { ...renew, ...paid, ...expire, ...athletes };
}

module.exports = {
  checkExpiredMemberships,
  checkExpiredPaidTiers,
  renewVipMembershipsOneDayLeft,
  checkExpiredAthleteRoles,
  runDailyMembershipJobs
};
