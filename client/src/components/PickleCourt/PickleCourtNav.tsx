import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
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
import LanguageSwitcher from '../Common/LanguageSwitcher';

type NavLink =
  | { to: string; labelKey: string }
  | { href: string; labelKey: string };

const linkClass =
  'text-sm font-medium text-pickcourt-navy hover:text-pickcourt-gold transition-colors';

function NavItem({
  link,
  label,
  className,
  onClick,
}: {
  link: NavLink;
  label: string;
  className: string;
  onClick?: () => void;
}) {
  if ('to' in link) {
    return (
      <Link to={link.to} className={className} onClick={onClick}>
        {label}
      </Link>
    );
  }
  return (
    <a href={link.href} className={className} onClick={onClick}>
      {label}
    </a>
  );
}

function AuthActions({ compact, onNavigate }: { compact?: boolean; onNavigate?: () => void }) {
  const { t } = useTranslation();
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
              {t('pc.nav.myBookings')}
            </Link>
            <Link
              to={PICKCOURT_ACCOUNT.balance}
              onClick={onNavigate}
              className="text-sm font-medium text-pickcourt-navy/70 hover:text-pickcourt-gold transition-colors"
            >
              {t('pc.nav.balance')}
            </Link>
            <Link
              to={PICKCOURT_ACCOUNT.vouchers}
              onClick={onNavigate}
              className="text-sm font-medium text-pickcourt-navy/70 hover:text-pickcourt-gold transition-colors"
            >
              {t('pc.nav.vouchers')}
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
          {t('pc.nav.logout')}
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
      {t('pc.nav.playerLogin')}
    </Link>
  );
}

const PickleCourtNav: React.FC = () => {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);

  const navLinks: NavLink[] = [
    { href: pickcourtHomeHash('search'), labelKey: 'pc.nav.search' },
    { to: PICKCOURT_BOOK, labelKey: 'pc.nav.book' },
    { to: PICKCOURT_ACTIVITIES, labelKey: 'pc.nav.activities' },
    { to: PICKCOURT_ACCOUNT.vouchers, labelKey: 'pc.nav.vouchers' },
    { to: PICKCOURT_ME, labelKey: 'pc.nav.me' },
  ];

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
                label={t(link.labelKey)}
                className={linkClass}
              />
            ))}
          </nav>

          <div className="hidden lg:flex items-center gap-3">
            <LanguageSwitcher variant="pickcourt" />
            <AuthActions />
            <a
              href={pickcourtHomeHash('contact')}
              className="text-xs text-pickcourt-navy/50 hover:text-pickcourt-navy transition-colors"
            >
              {t('pc.nav.partner')}
            </a>
          </div>

          <div className="lg:hidden flex items-center gap-1.5">
            <LanguageSwitcher variant="pickcourt" compact />
            <button
              type="button"
              className="p-2 text-pickcourt-navy"
              onClick={() => setOpen(!open)}
              aria-label={t('pc.nav.menu')}
            >
              {open ? <XMarkIcon className="h-6 w-6" /> : <Bars3Icon className="h-6 w-6" />}
            </button>
          </div>
        </div>
      </div>

      {open && (
        <div className="lg:hidden border-t border-pickcourt-gold/20 bg-white px-4 py-4 space-y-3">
          {navLinks.map((link) => (
            <NavItem
              key={'to' in link ? link.to : link.href}
              link={link}
              label={t(link.labelKey)}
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
            {t('pc.nav.partnerB2b')}
          </a>
        </div>
      )}
    </header>
  );
};

export default PickleCourtNav;
