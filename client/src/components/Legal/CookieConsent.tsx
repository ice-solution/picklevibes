import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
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
 * 必要 Cookie（登入／預約／安全）不受阻；可選分析／行銷須用戶主動同意。
 */
const CookieConsent: React.FC = () => {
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
          Cookie 與類似技術
        </h2>
        <p id="cookie-consent-desc" className="mt-2 text-sm leading-relaxed text-slate-700">
          我們使用必要 Cookie 以維持登入、預約與保安。分析或行銷類 Cookie
          只有在您同意後才會啟用。詳情見{' '}
          <Link
            to={LEGAL_PATHS.cookies}
            className="font-medium text-pickcourt-navy underline underline-offset-2 focus:outline-none focus-visible:ring-2 focus-visible:ring-pickcourt-gold rounded"
          >
            Cookie 政策
          </Link>
          。
        </p>
        <div className="mt-4 flex flex-col-reverse sm:flex-row gap-2 sm:justify-end">
          <button
            type="button"
            onClick={() => choose('essential')}
            className="rounded-xl border border-slate-300 px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-pickcourt-gold focus-visible:ring-offset-2"
          >
            只接受必要 Cookie
          </button>
          <button
            type="button"
            onClick={() => choose('all')}
            className="rounded-xl bg-pickcourt-gold px-4 py-2.5 text-sm font-semibold text-pickcourt-navy-dark hover:bg-pickcourt-gold-light focus:outline-none focus-visible:ring-2 focus-visible:ring-pickcourt-navy focus-visible:ring-offset-2"
          >
            接受全部
          </button>
        </div>
      </div>
    </div>
  );
};

export default CookieConsent;
