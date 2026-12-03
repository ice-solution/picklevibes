import React from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  HomeIcon,
  CalendarDaysIcon,
  FireIcon,
  UserCircleIcon,
} from '@heroicons/react/24/outline';
import {
  HomeIcon as HomeSolid,
  CalendarDaysIcon as CalendarSolid,
  FireIcon as FireSolid,
  UserCircleIcon as UserSolid,
} from '@heroicons/react/24/solid';
import {
  PICKCOURT_HOME,
  PICKCOURT_BOOK,
  PICKCOURT_ACTIVITIES,
  PICKCOURT_ME,
  PICKCOURT_ACCOUNT,
} from '../../utils/pickcourtRoutes';

/** 窄屏固定底欄：首頁｜訂場｜活動｜我的 */
const PickCourtBottomNav: React.FC = () => {
  const { pathname } = useLocation();
  const { t } = useTranslation();

  const tabs = [
    {
      to: PICKCOURT_HOME,
      labelKey: 'pc.nav.home',
      match: (p: string) => p === '/' || p === '/search',
      Icon: HomeIcon,
      IconActive: HomeSolid,
    },
    {
      to: PICKCOURT_BOOK,
      labelKey: 'pc.nav.book',
      match: (p: string) => p === PICKCOURT_BOOK || p.startsWith(`${PICKCOURT_BOOK}/`),
      Icon: CalendarDaysIcon,
      IconActive: CalendarSolid,
    },
    {
      to: PICKCOURT_ACTIVITIES,
      labelKey: 'pc.nav.activities',
      match: (p: string) =>
        p === PICKCOURT_ACTIVITIES ||
        p.startsWith(`${PICKCOURT_ACTIVITIES}/`) ||
        p.startsWith('/tournaments'),
      Icon: FireIcon,
      IconActive: FireSolid,
    },
    {
      to: PICKCOURT_ME,
      labelKey: 'pc.nav.me',
      match: (p: string) => p === PICKCOURT_ME || p.startsWith(PICKCOURT_ACCOUNT.root),
      Icon: UserCircleIcon,
      IconActive: UserSolid,
    },
  ] as const;

  return (
    <nav
      className="lg:hidden fixed bottom-0 inset-x-0 z-50 border-t border-pickcourt-gold/25 bg-white/95 backdrop-blur-md pb-[env(safe-area-inset-bottom)]"
      aria-label={t('pc.nav.ariaMain')}
    >
      <ul className="grid grid-cols-4 max-w-lg mx-auto">
        {tabs.map((tab) => {
          const active = tab.match(pathname);
          const Icon = active ? tab.IconActive : tab.Icon;
          return (
            <li key={tab.labelKey}>
              <Link
                to={tab.to}
                className={`flex flex-col items-center justify-center gap-0.5 py-2.5 text-[11px] font-medium ${
                  active ? 'text-pickcourt-navy' : 'text-gray-400'
                }`}
              >
                <Icon className={`h-6 w-6 ${active ? 'text-[#E11D48]' : ''}`} aria-hidden />
                {t(tab.labelKey)}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
};

export default PickCourtBottomNav;
