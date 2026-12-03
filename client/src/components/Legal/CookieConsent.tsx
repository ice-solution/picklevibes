import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  COOKIE_CONSENT_STORAGE_KEY,
  LEGAL_PATHS,
  type CookieConsentChoice,
} from '../../constants/platformLegal';

function readStoredChoice(): CookieConsentChoice | null {
  try {
    const raw = localStorage.getItem(COOKIE_CONSENT_STORAGE_KEY);
    if (raw === 'essential' || raw === 'all' || raw === 'rejected_optional') return raw;
  } catch {
    /* ignore */
  }
  return null;
}

function persistChoice(choice: CookieConsentChoice) {
  try {
    localStorage.setItem(COOKIE_CONSENT_STORAGE_KEY, choice);
    window.dispatchEvent(new CustomEvent('pickcourt:cookie-consent', { detail: choice }));
  } catch {
    /* ignore */
  }
}

/**
 * Cookie 同意視窗：預設不預選「全部接受」；可只接受必要 Cookie。
 */
const CookieConsent: React.FC = () => {
  const { t } = useTranslation();
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    setVisible(readStoredChoice() == null);
  }, []);

  if (!visible) return null;

  const choose = (choice: CookieConsentChoice) => {
    persistChoice(choice);
    setVisible(false);
  };

  return (
    <div
      role="dialog"
      aria-modal="false"
      aria-labelledby="cookie-consent-title"
      aria-describedby="cookie-consent-desc"
      className="fixed inset-x-0 bottom-0 z-[80] p-4 sm:p-6 pointer-events-none"
    >
      <div className="pointer-events-auto mx-auto max-w-3xl rounded-2xl border border-pickcourt-gold/30 bg-white shadow-xl shadow-slate-900/15 p-5 sm:p-6">
        <h2 id="cookie-consent-title" className="text-lg font-bold text-pickcourt-navy">
          {t('pc.cookie.title')}
        </h2>
        <p id="cookie-consent-desc" className="mt-2 text-sm leading-relaxed text-slate-700">
          {t('pc.cookie.body')}{' '}
          <Link
            to={LEGAL_PATHS.cookies}
            className="font-medium text-pickcourt-navy underline underline-offset-2 focus:outline-none focus-visible:ring-2 focus-visible:ring-pickcourt-gold rounded"
          >
            {t('pc.legalNav.cookies')}
          </Link>
        </p>
        <div className="mt-4 flex flex-col-reverse sm:flex-row gap-2 sm:justify-end">
          <button
            type="button"
            onClick={() => choose('essential')}
            className="rounded-xl border border-slate-300 px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-pickcourt-gold focus-visible:ring-offset-2"
          >
            {t('pc.cookie.essentialOnly')}
          </button>
          <button
            type="button"
            onClick={() => choose('all')}
            className="rounded-xl bg-pickcourt-gold px-4 py-2.5 text-sm font-semibold text-pickcourt-navy-dark hover:bg-pickcourt-gold-light focus:outline-none focus-visible:ring-2 focus-visible:ring-pickcourt-navy focus-visible:ring-offset-2"
          >
            {t('pc.cookie.acceptAll')}
          </button>
        </div>
      </div>
    </div>
  );
};

export default CookieConsent;
