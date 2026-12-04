import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  Bars3Icon,
  XMarkIcon,
  UserCircleIcon,
  ChevronDownIcon,
} from '@heroicons/react/24/outline';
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
  'text-sm font-medium text-pickcourt-navy hover:text-pickcourt-gold transition-colors whitespace-nowrap';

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

/** 桌面：帳戶下拉（唔再橫向排晒 bookings／balance／vouchers） */
function AccountMenuDesktop() {
  const { t } = useTranslation();
  const { user, logout } = useAuth();
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', onDoc);
    return () => document.removeEventListener('mousedown', onDoc);
  }, [open]);

  if (!user) return null;

  const membership = resolveDisplayMembership(user);
  const tierLabel = getMembershipTierLabel(membership.tier, membership.isVipActive);
  const badgeClass = getMembershipBadgeClass(membership.tier, membership.isVipActive);
  const adminPath = getAdminPortalPath(user);
  const showAdmin = canAccessAdminPortal(user) && Boolean(adminPath);
  const adminLabel = getAdminPortalLabel(user);

  const itemClass =
    'block w-full text-left px-3 py-2 text-sm text-pickcourt-navy hover:bg-slate-50 rounded-md transition-colors';

  return (
    <div className="relative" ref={rootRef}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="inline-flex items-center gap-1.5 max-w-[11rem] rounded-lg border border-pickcourt-gold/30 bg-white px-2.5 py-1.5 text-sm font-semibold text-pickcourt-navy hover:border-pickcourt-gold/50 transition-colors"
        aria-haspopup="menu"
        aria-expanded={open}
      >
        <UserCircleIcon className="h-5 w-5 shrink-0" aria-hidden />
        <span className="truncate">{user.name}</span>
        <ChevronDownIcon
          className={`h-3.5 w-3.5 shrink-0 transition-transform ${open ? 'rotate-180' : ''}`}
          aria-hidden
        />
      </button>

      {open && (
        <div
          role="menu"
          className="absolute right-0 mt-2 w-56 rounded-xl border border-pickcourt-gold/20 bg-white py-2 shadow-lg z-50"
        >
          <div className="px-3 pb-2 mb-1 border-b border-slate-100">
            <p className="text-sm font-semibold text-pickcourt-navy truncate">{user.name}</p>
            <span
              className={`mt-1 inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold ${badgeClass}`}
            >
              {tierLabel}
            </span>
          </div>
          <Link
            to={PICKCOURT_ACCOUNT.profile}
            role="menuitem"
            className={itemClass}
            onClick={() => setOpen(false)}
          >
            {t('pc.account.settings')}
          </Link>
          <Link
            to={PICKCOURT_ACCOUNT.bookings}
            role="menuitem"
            className={itemClass}
            onClick={() => setOpen(false)}
          >
            {t('pc.nav.myBookings')}
          </Link>
          <Link
            to={PICKCOURT_ACCOUNT.balance}
            role="menuitem"
            className={itemClass}
            onClick={() => setOpen(false)}
          >
            {t('pc.nav.balance')}
          </Link>
          <Link
            to={PICKCOURT_ACCOUNT.vouchers}
            role="menuitem"
            className={itemClass}
            onClick={() => setOpen(false)}
          >
            {t('pc.nav.vouchers')}
          </Link>
          <Link
            to={PICKCOURT_ME}
            role="menuitem"
            className={itemClass}
            onClick={() => setOpen(false)}
          >
            {t('pc.nav.me')}
          </Link>
          {showAdmin && adminPath && (
            <Link
              to={adminPath}
              role="menuitem"
              className={`${itemClass} font-semibold`}
              onClick={() => setOpen(false)}
            >
              {adminLabel}
            </Link>
          )}
          <div className="my-1 border-t border-slate-100" />
          <button
            type="button"
            role="menuitem"
            className={`${itemClass} text-red-600 hover:bg-red-50`}
            onClick={() => {
              setOpen(false);
              logout();
            }}
          >
            {t('pc.nav.logout')}
          </button>
        </div>
      )}
    </div>
  );
}

function AuthActionsMobile({ onNavigate }: { onNavigate?: () => void }) {
  const { t } = useTranslation();
  const { user, loading, logout } = useAuth();

  if (loading) {
    return <div className="h-9 w-full bg-pickcourt-gold/10 rounded-lg animate-pulse" aria-hidden />;
  }

  if (!user) {
    return (
      <Link
        to="/login"
        state={{ from: { pathname: PICKCOURT_ME } }}
        onClick={onNavigate}
        className="block py-2 text-center w-full text-sm font-semibold text-pickcourt-navy"
      >
        {t('pc.nav.playerLogin')}
      </Link>
    );
  }

  const membership = resolveDisplayMembership(user);
  const tierLabel = getMembershipTierLabel(membership.tier, membership.isVipActive);
  const badgeClass = getMembershipBadgeClass(membership.tier, membership.isVipActive);
  const adminPath = getAdminPortalPath(user);
  const showAdmin = canAccessAdminPortal(user) && Boolean(adminPath);
  const adminLabel = getAdminPortalLabel(user);

  return (
    <div className="flex flex-col gap-1 w-full border-t border-slate-100 pt-3">
      <div className="flex items-center justify-center gap-2 py-1">
        <UserCircleIcon className="h-5 w-5 text-pickcourt-navy" aria-hidden />
        <span className="font-semibold text-pickcourt-navy truncate max-w-[12rem]">{user.name}</span>
        <span className={`inline-flex px-2 py-0.5 rounded-full text-[11px] font-semibold ${badgeClass}`}>
          {tierLabel}
        </span>
      </div>
      <Link to={PICKCOURT_ACCOUNT.bookings} onClick={onNavigate} className="block py-2 text-center text-sm text-pickcourt-navy">
        {t('pc.nav.myBookings')}
      </Link>
      <Link to={PICKCOURT_ACCOUNT.balance} onClick={onNavigate} className="block py-2 text-center text-sm text-pickcourt-navy">
        {t('pc.nav.balance')}
      </Link>
      <Link to={PICKCOURT_ACCOUNT.vouchers} onClick={onNavigate} className="block py-2 text-center text-sm text-pickcourt-navy">
        {t('pc.nav.vouchers')}
      </Link>
      <Link to={PICKCOURT_ACCOUNT.profile} onClick={onNavigate} className="block py-2 text-center text-sm text-pickcourt-navy">
        {t('pc.account.settings')}
      </Link>
      {showAdmin && adminPath && (
        <Link
          to={adminPath}
          onClick={onNavigate}
          className="w-full py-2 text-center rounded-lg border border-pickcourt-gold/40 bg-pickcourt-gold/10 text-sm font-semibold text-pickcourt-navy"
        >
          {adminLabel}
        </Link>
      )}
      <button
        type="button"
        onClick={() => {
          onNavigate?.();
          logout();
        }}
        className="w-full py-2 text-center text-sm text-red-600"
      >
        {t('pc.nav.logout')}
      </button>
    </div>
  );
}

const PickleCourtNav: React.FC = () => {
  const { t } = useTranslation();
  const { user, loading } = useAuth();
  const [open, setOpen] = useState(false);

  // 主欄只留核心：搵場／訂場／活動／我的（兌換券改入帳戶選單，避免英文撐爆）
  const navLinks: NavLink[] = [
    { href: pickcourtHomeHash('search'), labelKey: 'pc.nav.search' },
    { to: PICKCOURT_BOOK, labelKey: 'pc.nav.book' },
    { to: PICKCOURT_ACTIVITIES, labelKey: 'pc.nav.activities' },
    { to: PICKCOURT_ME, labelKey: 'pc.nav.me' },
  ];

  return (
    <header className="fixed top-0 inset-x-0 z-50 bg-white/95 backdrop-blur-md border-b border-pickcourt-gold/20 shadow-sm">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between gap-3 h-16 lg:h-20 min-w-0">
          <Link to={PICKCOURT_HOME} className="flex items-center shrink-0" aria-label={PLATFORM_NAME}>
            <img
              src={PLATFORM_LOGO_PATH}
              alt={PLATFORM_NAME}
              width={160}
              height={160}
              className="h-10 w-auto lg:h-12 max-w-[6.5rem] lg:max-w-[8rem] object-contain object-left"
              onError={(e) => {
                const img = e.currentTarget;
                if (img.src.includes(PLATFORM_LOGO_FALLBACK_PATH)) return;
                img.src = PLATFORM_LOGO_FALLBACK_PATH;
              }}
            />
          </Link>

          <nav className="hidden lg:flex items-center gap-5 xl:gap-7 min-w-0">
            {navLinks.map((link) => (
              <NavItem
                key={'to' in link ? link.to : link.href}
                link={link}
                label={t(link.labelKey)}
                className={linkClass}
              />
            ))}
          </nav>

          <div className="hidden lg:flex items-center gap-2 xl:gap-3 shrink-0">
            <LanguageSwitcher variant="pickcourt" />
            {loading ? (
              <div className="h-9 w-24 bg-pickcourt-gold/10 rounded-lg animate-pulse" aria-hidden />
            ) : user ? (
              <AccountMenuDesktop />
            ) : (
              <>
                <Link
                  to="/login"
                  state={{ from: { pathname: PICKCOURT_ME } }}
                  className="text-sm font-semibold text-pickcourt-navy hover:text-pickcourt-gold whitespace-nowrap px-2"
                >
                  {t('pc.nav.playerLogin')}
                </Link>
                <a
                  href={pickcourtHomeHash('contact')}
                  className="text-xs text-pickcourt-navy/50 hover:text-pickcourt-navy whitespace-nowrap hidden xl:inline"
                >
                  {t('pc.nav.partner')}
                </a>
              </>
            )}
          </div>

          <div className="lg:hidden flex items-center gap-1.5 shrink-0">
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
        <div className="lg:hidden border-t border-pickcourt-gold/20 bg-white px-4 py-4 space-y-1">
          {navLinks.map((link) => (
            <NavItem
              key={'to' in link ? link.to : link.href}
              link={link}
              label={t(link.labelKey)}
              className="block text-pickcourt-navy font-medium py-2"
              onClick={() => setOpen(false)}
            />
          ))}
          <AuthActionsMobile onNavigate={() => setOpen(false)} />
          {!user && (
            <a
              href={pickcourtHomeHash('contact')}
              className="block text-center text-sm text-pickcourt-navy/60 py-2"
              onClick={() => setOpen(false)}
            >
              {t('pc.nav.partnerB2b')}
            </a>
          )}
        </div>
      )}
    </header>
  );
};

export default PickleCourtNav;
