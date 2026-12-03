import React, { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import PickleCourtNav from '../components/PickleCourt/PickleCourtNav';
import PickleCourtFooter from '../components/PickleCourt/PickleCourtFooter';
import { PICKCOURT_HOME } from '../utils/pickcourtRoutes';
import {
  PLATFORM_LOGO_FALLBACK_PATH,
  PLATFORM_LOGO_PATH,
  PLATFORM_NAME,
} from '../constants/platformBrand';

type PickCourtAuthLayoutProps = {
  title: string;
  /** 標題下短句（唔用嚟放註冊連結——註冊請用 secondaryAction） */
  subtitle?: ReactNode;
  children: ReactNode;
  /** 左側品牌欄說明（desktop） */
  brandLine?: string;
  /** 鮮明次要行動（例如「立即註冊」整條 CTA） */
  secondaryAction?: ReactNode;
};

/**
 * PickCourt 會員登入／註冊版面：navy／gold split gate（非店鋪白標）
 */
const PickCourtAuthLayout: React.FC<PickCourtAuthLayoutProps> = ({
  title,
  subtitle,
  children,
  brandLine = '聯盟場地即時訂場 ・ 活動報名 ・ 平台積分',
  secondaryAction,
}) => {
  const { t } = useTranslation();

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-pickcourt-navy">
      <PickleCourtNav />
      {/* fixed nav = h-16 / lg:h-20；同首頁搵場區一樣留位 */}
      <div className="flex-1 grid lg:grid-cols-2 pt-20 lg:pt-24">
        <aside className="relative hidden lg:flex flex-col bg-pickcourt-navy text-white px-12 xl:px-16 py-12 xl:py-14">
          <div
            className="pointer-events-none absolute inset-0 opacity-[0.18]"
            style={{
              backgroundImage:
                'radial-gradient(ellipse 90% 70% at 10% 0%, #c9a227 0%, transparent 50%), radial-gradient(ellipse 60% 50% at 100% 100%, #243b66 0%, transparent 55%)',
            }}
            aria-hidden
          />
          <div className="relative z-10 flex flex-col flex-1 min-h-0">
            <div className="max-w-md">
              <h1 className="text-4xl xl:text-[2.75rem] font-bold tracking-tight leading-[1.12] text-white">
                {title}
              </h1>
              <p className="mt-5 text-base text-white/80 leading-relaxed">{brandLine}</p>
              <ul className="mt-10 space-y-3 text-sm text-white/70">
                <li className="flex gap-3">
                  <span className="mt-1.5 h-1.5 w-1.5 rounded-full bg-pickcourt-gold shrink-0" aria-hidden />
                  {t('pc.auth.point1')}
                </li>
                <li className="flex gap-3">
                  <span className="mt-1.5 h-1.5 w-1.5 rounded-full bg-pickcourt-gold shrink-0" aria-hidden />
                  {t('pc.auth.point2')}
                </li>
                <li className="flex gap-3">
                  <span className="mt-1.5 h-1.5 w-1.5 rounded-full bg-pickcourt-gold shrink-0" aria-hidden />
                  {t('pc.auth.point3')}
                </li>
              </ul>
            </div>
            <p className="mt-auto pt-12 text-xs text-white/45">{t('pc.auth.tagline')}</p>
          </div>
        </aside>

        <main className="flex flex-col justify-center px-4 sm:px-8 py-10 sm:py-14">
          <div className="w-full max-w-md mx-auto">
            <div className="lg:hidden mb-8">
              <Link to={PICKCOURT_HOME} className="inline-flex items-center gap-2.5">
                <img
                  src={PLATFORM_LOGO_PATH}
                  alt={PLATFORM_NAME}
                  width={48}
                  height={48}
                  className="h-12 w-12 object-contain"
                  onError={(e) => {
                    const img = e.currentTarget;
                    if (img.src.includes(PLATFORM_LOGO_FALLBACK_PATH)) return;
                    img.src = PLATFORM_LOGO_FALLBACK_PATH;
                  }}
                />
                <span className="font-semibold tracking-tight text-lg text-pickcourt-navy">
                  Pick<span className="text-pickcourt-gold">Court</span>
                </span>
              </Link>
              <h1 className="mt-5 text-3xl font-bold tracking-tight text-pickcourt-navy">{title}</h1>
              {subtitle ? <div className="mt-2 text-sm text-slate-600">{subtitle}</div> : null}
            </div>

            <div className="hidden lg:block mb-6">
              {subtitle ? <div className="text-sm text-slate-600">{subtitle}</div> : null}
            </div>

            <div className="rounded-2xl border border-pickcourt-navy/10 bg-white px-5 py-7 sm:px-8 sm:py-8 shadow-[0_12px_40px_-12px_rgba(15,31,61,0.28)]">
              {children}
            </div>

            {secondaryAction ? <div className="mt-5">{secondaryAction}</div> : null}
          </div>
        </main>
      </div>
      <PickleCourtFooter />
    </div>
  );
};

export default PickCourtAuthLayout;
