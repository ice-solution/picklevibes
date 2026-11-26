import React, { useState } from 'react';
import { PhotoIcon } from '@heroicons/react/24/outline';
import { resolveMediaUrl } from '../../utils/storeBrandUtils';

type Props = {
  images: string[];
  storeName: string;
};

/** 公開頁 Banner 下方橫向圖片列表 */
const StoreGalleryStrip: React.FC<Props> = ({ images, storeName }) => {
  const urls = images.map((u) => resolveMediaUrl(u)).filter(Boolean) as string[];
  const [active, setActive] = useState(0);

  if (urls.length === 0) return null;

  const current = urls[Math.min(active, urls.length - 1)];

  return (
    <section aria-label={`${storeName} 場地圖片`}>
      <div className="relative aspect-[16/9] sm:aspect-[21/9] max-h-[420px] w-full overflow-hidden rounded-2xl bg-slate-100">
        <img
          src={current}
          alt={`${storeName} 圖片 ${active + 1}`}
          className="absolute inset-0 w-full h-full object-cover"
        />
        <span className="absolute bottom-3 right-3 text-xs font-semibold px-2.5 py-1 rounded-md bg-black/55 text-white inline-flex items-center gap-1">
          <PhotoIcon className="h-3.5 w-3.5" />
          {active + 1}/{urls.length}
        </span>
      </div>
      {urls.length > 1 ? (
        <ul className="mt-3 flex gap-2 overflow-x-auto pb-1">
          {urls.map((src, i) => (
            <li key={src} className="shrink-0">
              <button
                type="button"
                onClick={() => setActive(i)}
                className={`block w-20 h-14 sm:w-24 sm:h-16 rounded-lg overflow-hidden border-2 transition-colors ${
                  i === active
                    ? 'border-pickcourt-navy'
                    : 'border-transparent opacity-80 hover:opacity-100'
                }`}
                aria-label={`查看圖片 ${i + 1}`}
                aria-current={i === active}
              >
                <img src={src} alt="" className="w-full h-full object-cover" />
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  );
};

export default StoreGalleryStrip;
