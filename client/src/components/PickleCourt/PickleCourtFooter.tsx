import React from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  PLATFORM_LOGO_FALLBACK_PATH,
  PLATFORM_LOGO_PATH,
  PLATFORM_NAME,
  PLATFORM_TAGLINE,
} from '../../constants/platformBrand';
import { LEGAL_NAV, PLATFORM_OPERATOR } from '../../constants/platformLegal';

const PickleCourtFooter: React.FC = () => {
  const { t } = useTranslation();

  return (
    <footer className="bg-pickcourt-navy-dark text-white">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-10">
          <div className="flex items-start gap-4">
            <img
              src={PLATFORM_LOGO_PATH}
              alt={PLATFORM_NAME}
              width={56}
              height={56}
              className="h-14 w-14 object-contain bg-white rounded-lg p-1"
              onError={(e) => {
                const img = e.currentTarget;
                if (img.src.includes(PLATFORM_LOGO_FALLBACK_PATH)) return;
                img.src = PLATFORM_LOGO_FALLBACK_PATH;
              }}
            />
            <div>
              <p className="text-pickcourt-gold font-semibold text-lg">{PLATFORM_TAGLINE}</p>
              <p className="text-white/70 text-sm mt-1 leading-relaxed">
                {t('pc.operator.tradingAs')}
              </p>
              <p className="text-white/50 text-sm mt-3">
                {t('pc.operator.region')}
                <br />
                <a
                  href={`mailto:${PLATFORM_OPERATOR.email}`}
                  className="underline underline-offset-2 hover:text-pickcourt-gold focus:outline-none focus-visible:ring-2 focus-visible:ring-pickcourt-gold rounded"
                >
                  {PLATFORM_OPERATOR.email}
                </a>
              </p>
            </div>
          </div>

          <div>
            <h2 className="text-sm font-semibold text-pickcourt-gold tracking-wide mb-4">
              {t('pc.footer.safeguards')}
            </h2>
            <ul className="space-y-2 text-sm">
              {LEGAL_NAV.map((item) => (
                <li key={item.href}>
                  <Link
                    to={item.href}
                    className="text-white/70 hover:text-white underline-offset-2 hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-pickcourt-gold rounded"
                  >
                    {t(item.nameKey)}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          <div>
            <h2 className="text-sm font-semibold text-pickcourt-gold tracking-wide mb-4">
              {t('pc.footer.dataRights')}
            </h2>
            <ul className="space-y-2 text-sm text-white/70">
              <li>
                <a
                  href={PLATFORM_OPERATOR.unsubscribeMailto}
                  className="hover:text-white underline underline-offset-2 focus:outline-none focus-visible:ring-2 focus-visible:ring-pickcourt-gold rounded"
                >
                  {t('pc.footer.unsubscribe')}
                </a>
              </li>
              <li>
                <a
                  href={PLATFORM_OPERATOR.deleteDataMailto}
                  className="hover:text-white underline underline-offset-2 focus:outline-none focus-visible:ring-2 focus-visible:ring-pickcourt-gold rounded"
                >
                  {t('pc.footer.deleteData')}
                </a>
              </li>
              <li className="pt-2 text-white/45 text-xs leading-relaxed">
                © {new Date().getFullYear()} {PLATFORM_NAME}. {t('pc.footer.rights')}
                <br />
                {PLATFORM_OPERATOR.domain}
              </li>
            </ul>
          </div>
        </div>
      </div>
    </footer>
  );
};

export default PickleCourtFooter;
