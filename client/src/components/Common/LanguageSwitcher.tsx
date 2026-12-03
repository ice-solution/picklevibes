import React, { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ChevronDownIcon, LanguageIcon } from '@heroicons/react/24/outline';

interface Language {
  code: string;
  name: string;
  short: string;
}

const languages: Language[] = [
  { code: 'zh-TW', name: '中文', short: '中' },
  { code: 'en-US', name: 'English', short: 'EN' },
];

type Props = {
  /** PickCourt 導覽用 navy／gold 樣式 */
  variant?: 'default' | 'pickcourt';
  /** 只顯示短標（中／EN） */
  compact?: boolean;
};

const LanguageSwitcher: React.FC<Props> = ({ variant = 'default', compact = false }) => {
  const { i18n, t } = useTranslation();
  const [isOpen, setIsOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  const normalized = i18n.language?.startsWith('en') ? 'en-US' : 'zh-TW';
  const currentLanguage = languages.find((lang) => lang.code === normalized) || languages[0];

  useEffect(() => {
    if (!isOpen) return;
    const onDoc = (e: MouseEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setIsOpen(false);
    };
    document.addEventListener('mousedown', onDoc);
    return () => document.removeEventListener('mousedown', onDoc);
  }, [isOpen]);

  const handleLanguageChange = (languageCode: string) => {
    void i18n.changeLanguage(languageCode);
    setIsOpen(false);
  };

  const isPc = variant === 'pickcourt';
  const btnClass = isPc
    ? 'flex items-center gap-1 px-2.5 py-1.5 text-sm font-semibold text-pickcourt-navy hover:text-pickcourt-gold rounded-lg border border-pickcourt-gold/30 bg-white/80 transition-colors'
    : 'flex items-center space-x-2 px-3 py-2 text-sm font-medium text-gray-700 hover:text-primary-600 transition-colors duration-200';

  return (
    <div className="relative" ref={rootRef}>
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        className={btnClass}
        title={t('language.switch')}
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        aria-label={t('language.switch')}
      >
        {isPc && <LanguageIcon className="h-4 w-4 shrink-0" aria-hidden />}
        <span>{compact || isPc ? currentLanguage.short : currentLanguage.name}</span>
        <ChevronDownIcon
          className={`w-3 h-3 transition-transform duration-200 ${isOpen ? 'rotate-180' : ''}`}
        />
      </button>

      {isOpen && (
        <div
          className={`absolute right-0 mt-2 w-36 rounded-md shadow-lg ring-1 ring-black/5 z-50 ${
            isPc ? 'bg-white border border-pickcourt-gold/20' : 'bg-white'
          }`}
          role="listbox"
        >
          <div className="py-1">
            {languages.map((language) => {
              const active = currentLanguage.code === language.code;
              return (
                <button
                  key={language.code}
                  type="button"
                  role="option"
                  aria-selected={active}
                  onClick={() => handleLanguageChange(language.code)}
                  className={`w-full text-left px-4 py-2 text-sm transition-colors ${
                    active
                      ? isPc
                        ? 'bg-pickcourt-gold/15 text-pickcourt-navy font-semibold'
                        : 'bg-primary-50 text-primary-700'
                      : isPc
                        ? 'text-pickcourt-navy/80 hover:bg-slate-50'
                        : 'text-gray-700 hover:bg-gray-100'
                  }`}
                >
                  {language.name}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};

export default LanguageSwitcher;
