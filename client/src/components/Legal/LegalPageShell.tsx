import React from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import SEO from '../SEO/SEO';
import PickleCourtFooter from '../PickleCourt/PickleCourtFooter';
import PickleCourtNav from '../PickleCourt/PickleCourtNav';
import { LEGAL_NAV, PLATFORM_OPERATOR } from '../../constants/platformLegal';
import { PLATFORM_NAME } from '../../constants/platformBrand';

type LegalPageShellProps = {
  title: string;
  description: string;
  path: string;
  children: React.ReactNode;
};

const LegalPageShell: React.FC<LegalPageShellProps> = ({ title, description, path, children }) => {
  const { t } = useTranslation();

  return (
    <>
      <SEO title={`${title} | ${PLATFORM_NAME}`} description={description} url={path} />
      <div className="min-h-screen bg-slate-50 text-slate-800 flex flex-col">
        <PickleCourtNav />
        <main className="flex-1 pt-16 lg:pt-20">
          <header className="border-b border-pickcourt-gold/20 bg-pickcourt-navy text-white">
            <div className="max-w-3xl mx-auto px-4 sm:px-6 py-10 sm:py-14">
              <p className="text-pickcourt-gold text-sm font-medium mb-2">
                {t('pc.operator.tradingAs')}
              </p>
              <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-white">{title}</h1>
              <p className="mt-3 text-white/80 max-w-2xl leading-relaxed">{description}</p>
              <p className="mt-4 text-sm text-white/55">
                {t('pc.legalNav.lastUpdated', { date: t('pc.legalNav.lastUpdatedValue') })}
              </p>
            </div>
          </header>

          <nav
            aria-label={t('pc.legalNav.aria')}
            className="border-b border-slate-200 bg-white"
          >
            <div className="max-w-3xl mx-auto px-4 sm:px-6 py-3 flex flex-wrap gap-x-4 gap-y-2">
              {LEGAL_NAV.map((item) => {
                const active = item.href === path;
                return (
                  <Link
                    key={item.href}
                    to={item.href}
                    className={`text-sm font-medium underline-offset-4 focus:outline-none focus-visible:ring-2 focus-visible:ring-pickcourt-gold focus-visible:ring-offset-2 rounded ${
                      active
                        ? 'text-pickcourt-navy underline'
                        : 'text-slate-600 hover:text-pickcourt-navy hover:underline'
                    }`}
                  >
                    {t(item.nameKey)}
                  </Link>
                );
              })}
            </div>
          </nav>

          <article className="max-w-3xl mx-auto px-4 sm:px-6 py-10 sm:py-14">
            <div className="legal-prose space-y-10 text-[15px] sm:text-base leading-relaxed text-slate-700">
              {children}
            </div>

            <aside className="mt-14 rounded-2xl border border-pickcourt-gold/25 bg-white p-5 sm:p-6">
              <h2 className="text-lg font-bold text-pickcourt-navy">
                {t('pc.legalNav.operatorTitle')}
              </h2>
              <dl className="mt-3 grid gap-2 text-sm text-slate-700">
                <div>
                  <dt className="inline font-medium text-slate-900">{t('pc.legalNav.name')}</dt>
                  <dd className="inline">
                    {PLATFORM_OPERATOR.legalName}（{t('pc.operator.tradingAs')}）
                  </dd>
                </div>
                <div>
                  <dt className="inline font-medium text-slate-900">{t('pc.legalNav.region')}</dt>
                  <dd className="inline">{t('pc.operator.region')}</dd>
                </div>
                <div>
                  <dt className="inline font-medium text-slate-900">{t('pc.legalNav.website')}</dt>
                  <dd className="inline">
                    <a
                      href={PLATFORM_OPERATOR.website}
                      className="text-pickcourt-navy underline underline-offset-2 focus-visible:ring-2 focus-visible:ring-pickcourt-gold rounded"
                    >
                      {PLATFORM_OPERATOR.domain}
                    </a>
                  </dd>
                </div>
                <div>
                  <dt className="inline font-medium text-slate-900">{t('pc.legalNav.email')}</dt>
                  <dd className="inline">
                    <a
                      href={`mailto:${PLATFORM_OPERATOR.email}`}
                      className="text-pickcourt-navy underline underline-offset-2 focus-visible:ring-2 focus-visible:ring-pickcourt-gold rounded"
                    >
                      {PLATFORM_OPERATOR.email}
                    </a>
                  </dd>
                </div>
              </dl>
            </aside>
          </article>
        </main>
        <PickleCourtFooter />
      </div>
    </>
  );
};

export default LegalPageShell;
