import React from 'react';
import {
  PLATFORM_LOGO_FALLBACK_PATH,
  PLATFORM_LOGO_PATH,
  PLATFORM_NAME,
  PLATFORM_TAGLINE,
} from '../../constants/platformBrand';

const PickleCourtFooter: React.FC = () => (
  <footer className="bg-pickcourt-navy-dark text-white">
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-8">
        <div className="flex items-center gap-4">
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
            <p className="text-white/60 text-sm mt-1">聯盟式匹克球場地與球友平台</p>
          </div>
        </div>
        <div className="text-sm text-white/50 space-y-1">
          <p>© {new Date().getFullYear()} PickCourt. All rights reserved.</p>
          <p className="text-white/40">pickcourt.hk · PickCourt SaaS</p>
        </div>
      </div>
    </div>
  </footer>
);

export default PickleCourtFooter;
