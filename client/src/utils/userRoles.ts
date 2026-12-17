/** 前端多角色相容（對齊 server/utils/userRoles.js） */

export type AppRole = 'user' | 'admin' | 'coach' | 'staff' | 'athlete';

const ALL_ROLES: AppRole[] = ['user', 'admin', 'coach', 'staff', 'athlete'];

export interface RoleBearing {
  role?: string | null;
  roles?: string[] | null;
}

function normalize(raw: unknown): AppRole | null {
  const r = String(raw || '')
    .trim()
    .toLowerCase();
  return (ALL_ROLES as string[]).includes(r) ? (r as AppRole) : null;
}

export function getRoles(user: RoleBearing | null | undefined): AppRole[] {
  if (!user) return ['user'];
  const fromArr = Array.isArray(user.roles)
    ? (user.roles.map(normalize).filter(Boolean) as AppRole[])
    : [];
  if (fromArr.length) {
    return fromArr.filter((role, i) => fromArr.indexOf(role) === i);
  }
  const legacy = normalize(user.role);
  return legacy ? [legacy] : ['user'];
}

export function hasRole(
  user: RoleBearing | null | undefined,
  role: AppRole | string
): boolean {
  const want = normalize(role);
  if (!want) return false;
  return getRoles(user).includes(want);
}

export function hasAnyRole(
  user: RoleBearing | null | undefined,
  roles: Array<AppRole | string>
): boolean {
  return roles.some((r) => hasRole(user, r));
}

/** 教練功能入口：教練或管理員皆可 */
export function hasCoachAccess(user: RoleBearing | null | undefined): boolean {
  return hasRole(user, 'coach') || hasRole(user, 'admin');
}

export const ROLE_LABEL_ZH: Record<AppRole, string> = {
  user: '用戶',
  admin: '管理員',
  coach: '教練',
  staff: '員工',
  athlete: '選手',
};
