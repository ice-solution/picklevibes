/**
 * 多角色（roles[]）相容層
 * - 舊欄位 user.role 仍作 primaryRole（相容 JWT／舊前端）
 * - 能力判斷一律用 hasRole(user, 'coach'|'athlete'|…)
 */

const ALL_ROLES = ['user', 'admin', 'coach', 'staff', 'athlete'];
const CAPABILITY_ROLES = ['admin', 'coach', 'staff', 'athlete'];

/** primary 顯示優先序（愈前愈優先） */
const PRIMARY_PRIORITY = ['admin', 'staff', 'coach', 'athlete', 'user'];

function normalizeRoleToken(raw) {
  const r = String(raw || '')
    .trim()
    .toLowerCase();
  return ALL_ROLES.includes(r) ? r : null;
}

/**
 * @param {object|string|string[]|null} userOrRoles
 * @returns {string[]}
 */
function getRoles(userOrRoles) {
  if (!userOrRoles) return ['user'];
  if (typeof userOrRoles === 'string') {
    const one = normalizeRoleToken(userOrRoles);
    return one ? [one] : ['user'];
  }
  if (Array.isArray(userOrRoles)) {
    const list = userOrRoles.map(normalizeRoleToken).filter(Boolean);
    return list.length ? [...new Set(list)] : ['user'];
  }
  const fromArr = Array.isArray(userOrRoles.roles)
    ? userOrRoles.roles.map(normalizeRoleToken).filter(Boolean)
    : [];
  if (fromArr.length) return [...new Set(fromArr)];
  const legacy = normalizeRoleToken(userOrRoles.role);
  return legacy ? [legacy] : ['user'];
}

function hasRole(userOrRoles, role) {
  const want = normalizeRoleToken(role);
  if (!want) return false;
  return getRoles(userOrRoles).includes(want);
}

function hasAnyRole(userOrRoles, roles) {
  const list = Array.isArray(roles) ? roles : [roles];
  return list.some((r) => hasRole(userOrRoles, r));
}

/** 教練功能入口：教練或管理員皆可 */
function hasCoachAccess(userOrRoles) {
  return hasRole(userOrRoles, 'coach') || hasRole(userOrRoles, 'admin');
}

/** 相容舊單一 role 欄位 */
function primaryRole(userOrRoles) {
  const roles = getRoles(userOrRoles);
  for (const p of PRIMARY_PRIORITY) {
    if (roles.includes(p)) return p;
  }
  return 'user';
}

/**
 * 由 roles 推導要寫入的 user.role（primary）
 */
function syncPrimaryRole(rolesInput) {
  return primaryRole(rolesInput);
}

/**
 * 正規化要寫入 DB 的 roles
 * - 空／只有無效 → ['user']
 * - 有能力角色時可唔強制留 user（仍允許同時有 user）
 */
function normalizeRolesInput(raw) {
  const list = getRoles(raw).filter((r) => ALL_ROLES.includes(r));
  if (!list.length) return ['user'];
  // admin 通常唔同其他能力角色混；若明確傳入仍保留
  return [...new Set(list)];
}

/**
 * 套用角色到 user doc（雙寫 role + roles）
 * @param {object} user - mongoose doc 或 plain
 * @param {string[]} roles
 * @param {{ athleteDays?: number, clearAthleteExpiry?: boolean }} opts
 */
function applyRolesToUser(user, roles, opts = {}) {
  const next = normalizeRolesInput(roles);
  user.roles = next;
  user.role = syncPrimaryRole(next);

  const isAthlete = next.includes('athlete');
  if (isAthlete) {
    if (opts.athleteDays != null || !user.roleExpiry) {
      const days = Number(opts.athleteDays) || 30;
      user.roleExpiry = new Date(Date.now() + days * 24 * 60 * 60 * 1000);
    }
  } else if (opts.clearAthleteExpiry !== false) {
    user.roleExpiry = null;
  }
  return user;
}

/**
 * 舊資料：只有 role、roles 空 → 補 roles
 */
function ensureRolesArray(user) {
  if (!user) return user;
  const existing = Array.isArray(user.roles) ? user.roles.filter(Boolean) : [];
  if (existing.length) {
    user.roles = normalizeRolesInput(existing);
    if (!user.role || !existing.includes(user.role)) {
      user.role = syncPrimaryRole(user.roles);
    }
    return user;
  }
  const legacy = normalizeRoleToken(user.role) || 'user';
  user.roles = [legacy];
  return user;
}

/** Mongo 查詢：擁有某能力角色（roles 含 或 舊 role 欄） */
function roleQuery(role) {
  const r = normalizeRoleToken(role);
  if (!r) return { _id: null };
  return {
    $or: [{ roles: r }, { role: r }],
  };
}

module.exports = {
  ALL_ROLES,
  CAPABILITY_ROLES,
  PRIMARY_PRIORITY,
  normalizeRoleToken,
  getRoles,
  hasRole,
  hasAnyRole,
  hasCoachAccess,
  primaryRole,
  syncPrimaryRole,
  normalizeRolesInput,
  applyRolesToUser,
  ensureRolesArray,
  roleQuery,
};
