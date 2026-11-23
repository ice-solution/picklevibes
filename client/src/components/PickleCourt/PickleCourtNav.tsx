import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { Bars3Icon, XMarkIcon, UserCircleIcon } from '@heroicons/react/24/outline';
import {
  PICKCOURT_HOME,
  PICKCOURT_BOOK,
  PICKCOURT_ACTIVITIES,
  PICKCOURT_ME,
  pickcourtHomeHash,
  PICKCOURT_ACCOUNT,
} from '../../utils/pickcourtRoutes';
import { useAuth } from '../../contexts/AuthContext';
import {
  getMembershipBadgeClass,
  getMembershipTierLabel,
  resolveDisplayMembership,
} from '../../utils/membershipDisplay';
import {
  canAccessAdminPortal,
  getAdminPortalLabel,
  getAdminPortalPath,
} from '../../utils/authRedirect';
import {
  PLATFORM_LOGO_FALLBACK_PATH,
  PLATFORM_LOGO_PATH,
  PLATFORM_NAME,
} from '../../constants/platformBrand';

type NavLink =
  | { to: string; label: string }
  | { href: string; label: string };

const navLinks: NavLink[] = [
  { href: pickcourtHomeHash('search'), label: '搵場' },
  { to: PICKCOURT_BOOK, label: '訂場' },
  { to: PICKCOURT_ACTIVITIES, label: '活動' },
  { to: PICKCOURT_ACCOUNT.vouchers, label: '兌換券' },
  { to: PICKCOURT_ME, label: '我的' },
];

const linkClass =
  'text-sm font-medium text-pickcourt-navy hover:text-pickcourt-gold transition-colors';

function NavItem({
  link,
  className,
  onClick,
}: {
  link: NavLink;
  className: string;
  onClick?: () => void;
}) {
  if ('to' in link) {
    return (
      <Link to={link.to} className={className} onClick={onClick}>
        {link.label}
      </Link>
    );
  }
  return (
    <a href={link.href} className={className} onClick={onClick}>
      {link.label}
    </a>
  );
}

function AuthActions({ compact, onNavigate }: { compact?: boolean; onNavigate?: () => void }) {
  const { user, loading, logout } = useAuth();

  const handleLogout = () => {
    onNavigate?.();
    logout();
  };

  if (loading) {
    return (
      <div
        className={`${compact ? 'h-9' : 'h-10'} w-24 bg-pickcourt-gold/10 rounded-lg animate-pulse`}
        aria-hidden
      />
    );
  }

  if (user) {
    const membership = resolveDisplayMembership(user);
    const tierLabel = getMembershipTierLabel(membership.tier, membership.isVipActive);
    const badgeClass = getMembershipBadgeClass(membership.tier, membership.isVipActive);
    const adminPath = getAdminPortalPath(user);
    const showAdmin = canAccessAdminPortal(user) && Boolean(adminPath);
    const adminLabel = getAdminPortalLabel(user);

    return (
      <div className={`flex items-center ${compact ? 'flex-col gap-2 w-full' : 'gap-3'}`}>
        <Link
          to={PICKCOURT_ACCOUNT.profile}
          onClick={onNavigate}
          className={`flex items-center gap-2 ${compact ? 'w-full justify-center py-2' : ''} text-sm font-semibold text-pickcourt-navy hover:text-pickcourt-gold transition-colors`}
        >
          <UserCircleIcon className="h-5 w-5 shrink-0" aria-hidden />
          <span className="truncate max-w-[8rem]">{user.name}</span>
        </Link>
        <span
          className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold ${badgeClass}`}
        >
          {tierLabel}
        </span>
        {!compact && (
          <>
            <Link
              to={PICKCOURT_ACCOUNT.bookings}
              onClick={onNavigate}
              className="text-sm font-medium text-pickcourt-navy/70 hover:text-pickcourt-gold transition-colors"
            >
              我的預約
            </Link>
            <Link
              to={PICKCOURT_ACCOUNT.balance}
              onClick={onNavigate}
              className="text-sm font-medium text-pickcourt-navy/70 hover:text-pickcourt-gold transition-colors"
            >
              餘額
            </Link>
            <Link
              to={PICKCOURT_ACCOUNT.vouchers}
              onClick={onNavigate}
              className="text-sm font-medium text-pickcourt-navy/70 hover:text-pickcourt-gold transition-colors"
            >
              兌換券
            </Link>
          </>
        )}
        {showAdmin && adminPath && (
          <Link
            to={adminPath}
            onClick={onNavigate}
            className={`text-sm font-semibold text-pickcourt-navy hover:text-pickcourt-gold transition-colors ${
              compact
                ? 'w-full py-2 text-center rounded-lg border border-pickcourt-gold/40 bg-pickcourt-gold/10'
                : ''
            }`}
          >
            {adminLabel}
          </Link>
        )}
        <button
          type="button"
          onClick={handleLogout}
          className={`text-sm font-medium text-pickcourt-navy/70 hover:text-red-600 transition-colors ${
            compact ? 'w-full py-2 text-center' : ''
          }`}
        >
          登出
        </button>
      </div>
    );
  }

  return (
    <Link
      to="/login"
      state={{ from: { pathname: PICKCOURT_ME } }}
      onClick={onNavigate}
      className={`text-sm font-semibold text-pickcourt-navy hover:text-pickcourt-gold transition-colors ${
        compact ? 'block py-2 text-center w-full' : 'px-4 py-2'
      }`}
    >
      球友登入
    </Link>
  );
}

const PickleCourtNav: React.FC = () => {
  const [open, setOpen] = useState(false);

  return (
    <header className="fixed top-0 inset-x-0 z-50 bg-white/95 backdrop-blur-md border-b border-pickcourt-gold/20 shadow-sm">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-16 lg:h-20">
          <Link to={PICKCOURT_HOME} className="flex items-center shrink-0" aria-label={PLATFORM_NAME}>
            <img
              src={PLATFORM_LOGO_PATH}
              alt={PLATFORM_NAME}
              width={160}
              height={160}
              className="h-11 w-auto lg:h-[3.25rem] max-w-[7.5rem] lg:max-w-[9rem] object-contain object-left"
              onError={(e) => {
                const img = e.currentTarget;
                if (img.src.includes(PLATFORM_LOGO_FALLBACK_PATH)) return;
                img.src = PLATFORM_LOGO_FALLBACK_PATH;
              }}
            />
          </Link>

          <nav className="hidden lg:flex items-center gap-8">
            {navLinks.map((link) => (
              <NavItem
                key={'to' in link ? link.to : link.href}
                link={link}
                className={linkClass}
              />
            ))}
          </nav>

          <div className="hidden lg:flex items-center gap-3">
            <AuthActions />
            <a
              href={pickcourtHomeHash('contact')}
              className="text-xs text-pickcourt-navy/50 hover:text-pickcourt-navy transition-colors"
            >
              場地合作
            </a>
          </div>

          <button
            type="button"
            className="lg:hidden p-2 text-pickcourt-navy"
            onClick={() => setOpen(!open)}
            aria-label="選單"
          >
            {open ? <XMarkIcon className="h-6 w-6" /> : <Bars3Icon className="h-6 w-6" />}
          </button>
        </div>
      </div>

      {open && (
        <div className="lg:hidden border-t border-pickcourt-gold/20 bg-white px-4 py-4 space-y-3">
          {navLinks.map((link) => (
            <NavItem
              key={'to' in link ? link.to : link.href}
              link={link}
              className="block text-pickcourt-navy font-medium py-2"
              onClick={() => setOpen(false)}
            />
          ))}
          <AuthActions compact onNavigate={() => setOpen(false)} />
          <a
            href={pickcourtHomeHash('contact')}
            className="block text-center text-sm text-pickcourt-navy/60 py-2"
            onClick={() => setOpen(false)}
          >
            場地合作（B2B）
          </a>
        </div>
      )}
    </header>
  );
};

export default PickleCourtNav;
