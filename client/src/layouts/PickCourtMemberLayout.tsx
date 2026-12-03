import React from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  CalendarDaysIcon,
  UserCircleIcon,
  CurrencyDollarIcon,
  ShoppingBagIcon,
  CreditCardIcon,
  TicketIcon,
} from '@heroicons/react/24/outline';
import PickleCourtNav from '../components/PickleCourt/PickleCourtNav';
import PickleCourtFooter from '../components/PickleCourt/PickleCourtFooter';
import SEO from '../components/SEO/SEO';
import { PICKCOURT_ACCOUNT } from '../utils/pickcourtRoutes';

const primaryTabs = [
  { to: PICKCOURT_ACCOUNT.bookings, labelKey: 'pc.account.bookings', icon: CalendarDaysIcon },
  { to: PICKCOURT_ACCOUNT.vouchers, labelKey: 'pc.account.vouchers', icon: TicketIcon },
  { to: PICKCOURT_ACCOUNT.balance, labelKey: 'pc.account.balance', icon: CurrencyDollarIcon },
];

const secondaryTabs = [
  { to: PICKCOURT_ACCOUNT.recharge, labelKey: 'pc.account.recharge', icon: CreditCardIcon },
  { to: PICKCOURT_ACCOUNT.orders, labelKey: 'pc.account.orders', icon: ShoppingBagIcon },
  { to: PICKCOURT_ACCOUNT.profile, labelKey: 'pc.account.settings', icon: UserCircleIcon },
];

type Props = {
  title: string;
  subtitle?: string;
  seoDescription?: string;
  children: React.ReactNode;
};

const PickCourtMemberLayout: React.FC<Props> = ({ title, subtitle, seoDescription, children }) => {
  const { t } = useTranslation();
  const { pathname } = useLocation();

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col pb-24 lg:pb-0">
      <SEO
        title={title}
        description={seoDescription || t('pc.account.seoSuffix', { title })}
        url={pathname}
        noindex
      />
      <PickleCourtNav />
      <div className="flex-1 pt-20 lg:pt-24 pb-12">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="mb-8">
            <h1 className="text-2xl sm:text-3xl font-bold text-pickcourt-navy">{title}</h1>
            {subtitle && <p className="mt-1 text-gray-600">{subtitle}</p>}
          </div>

          <div className="flex flex-col lg:flex-row gap-8">
            <aside className="lg:w-56 shrink-0">
              <nav className="bg-white rounded-xl border border-pickcourt-gold/20 shadow-sm p-2 space-y-3">
                <div className="space-y-1">
                  {primaryTabs.map(({ to, labelKey, icon: Icon }) => {
                    const active = pathname === to || pathname.startsWith(`${to}/`);
                    return (
                      <Link
                        key={to}
                        to={to}
                        className={`flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                          active
                            ? 'bg-pickcourt-gold/15 text-pickcourt-navy border border-pickcourt-gold/30'
                            : 'text-gray-600 hover:bg-slate-50 hover:text-pickcourt-navy'
                        }`}
                      >
                        <Icon className="w-5 h-5 shrink-0" />
                        {t(labelKey)}
                      </Link>
                    );
                  })}
                </div>
                <div className="border-t border-slate-100 pt-2 space-y-1">
                  <p className="px-3 text-[10px] font-semibold uppercase tracking-wide text-gray-400">{t('pc.account.more')}</p>
                  {secondaryTabs.map(({ to, labelKey, icon: Icon }) => {
                    const active = pathname === to || pathname.startsWith(`${to}/`);
                    return (
                      <Link
                        key={to}
                        to={to}
                        className={`flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm transition-colors ${
                          active
                            ? 'bg-pickcourt-gold/10 text-pickcourt-navy font-medium'
                            : 'text-gray-500 hover:bg-slate-50 hover:text-pickcourt-navy'
                        }`}
                      >
                        <Icon className="w-4 h-4 shrink-0" />
                        {t(labelKey)}
                      </Link>
                    );
                  })}
                </div>
              </nav>
            </aside>

            <div className="flex-1 min-w-0">{children}</div>
          </div>
        </div>
      </div>
      <PickleCourtFooter />
    </div>
  );
};

export default PickCourtMemberLayout;
