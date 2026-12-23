import React from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  MapPinIcon,
  ClockIcon,
  TruckIcon,
  CheckCircleIcon,
} from '@heroicons/react/24/outline';
import SEO from '../components/SEO/SEO';
import NotFound from './NotFound';
import siteSeo from '../seo/siteSeo.json';

export type SeoStore = (typeof siteSeo.stores)[number];

export function storeStructuredData(store: SeoStore) {
  return {
    '@context': 'https://schema.org',
    '@type': 'SportsActivityLocation',
    name: store.name,
    description: store.description,
    url: `${siteSeo.siteUrl}${store.path}`,
    image: `${siteSeo.siteUrl}${siteSeo.defaultImage}`,
    telephone: siteSeo.phone,
    email: siteSeo.email,
    sport: 'Pickleball',
    address: {
      '@type': 'PostalAddress',
      streetAddress: store.streetAddress,
      addressLocality: store.addressLocality,
      addressRegion: '香港',
      addressCountry: 'HK',
    },
    ...(store.geo
      ? { geo: { '@type': 'GeoCoordinates', ...store.geo } }
      : {}),
    ...(store.openingHours ? { openingHours: store.openingHours } : {}),
    amenityFeature: store.facilities.map((name) => ({
      '@type': 'LocationFeatureSpecification',
      name,
      value: true,
    })),
  };
}

const StoreLanding: React.FC = () => {
  const { slug } = useParams<{ slug: string }>();
  const store = siteSeo.stores.find((s) => s.slug === slug);
  if (!store) return <NotFound />;

  const otherStores = siteSeo.stores.filter((s) => s.slug !== store.slug);
  const mapUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
    store.address
  )}`;

  return (
    <>
      <SEO
        title={store.title}
        description={store.description}
        url={store.path}
        structuredData={storeStructuredData(store)}
      />
      <div className="min-h-screen bg-white">
        <section className="py-16 md:py-20 bg-gradient-to-br from-blue-50 to-green-50">
          <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">
            <p className="text-sm font-semibold text-primary-600 mb-3">
              {store.district}匹克球場
            </p>
            <h1 className="text-4xl md:text-5xl font-bold text-gray-900 mb-6">{store.name}</h1>
            <p className="text-lg text-gray-700 leading-relaxed">{store.intro}</p>
            <div className="mt-8 flex flex-col sm:flex-row gap-3">
              <Link
                to="/booking"
                className="inline-flex justify-center items-center rounded-full bg-primary-600 hover:bg-primary-700 text-white font-bold py-3 px-8"
              >
                立即預約
              </Link>
              <Link
                to="/courts"
                className="inline-flex justify-center items-center rounded-full border-2 border-primary-600 text-primary-700 hover:bg-primary-50 font-bold py-3 px-8"
              >
                睇場地及收費
              </Link>
            </div>
          </div>
        </section>

        <section className="py-12">
          <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 grid gap-4 md:grid-cols-3">
            <div className="rounded-2xl border border-gray-200 p-5">
              <MapPinIcon className="w-6 h-6 text-primary-600 mb-2" />
              <h2 className="font-semibold text-gray-900 mb-1">地址</h2>
              <p className="text-gray-700 text-sm">{store.address}</p>
              <a
                href={mapUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="text-sm text-primary-600 hover:underline mt-2 inline-block"
              >
                喺 Google 地圖打開
              </a>
            </div>
            <div className="rounded-2xl border border-gray-200 p-5">
              <TruckIcon className="w-6 h-6 text-primary-600 mb-2" />
              <h2 className="font-semibold text-gray-900 mb-1">交通</h2>
              <p className="text-gray-700 text-sm">
                {store.mtr}
                {store.mtrExit ? ` ${store.mtrExit}出口` : ''}
              </p>
            </div>
            <div className="rounded-2xl border border-gray-200 p-5">
              <ClockIcon className="w-6 h-6 text-primary-600 mb-2" />
              <h2 className="font-semibold text-gray-900 mb-1">營業時間</h2>
              <p className="text-gray-700 text-sm">{store.hours ?? '請於預約頁查看可預約時段'}</p>
            </div>
          </div>
        </section>

        <section className="pb-12">
          <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 grid gap-8 md:grid-cols-2">
            <div>
              <h2 className="text-2xl font-bold text-gray-900 mb-4">場地</h2>
              <ul className="space-y-2">
                {store.courts.map((c) => (
                  <li key={c} className="flex items-start gap-2 text-gray-700">
                    <CheckCircleIcon className="w-5 h-5 text-green-600 flex-shrink-0 mt-0.5" />
                    {c}
                  </li>
                ))}
              </ul>
            </div>
            <div>
              <h2 className="text-2xl font-bold text-gray-900 mb-4">設施</h2>
              <ul className="space-y-2">
                {store.facilities.map((f) => (
                  <li key={f} className="flex items-start gap-2 text-gray-700">
                    <CheckCircleIcon className="w-5 h-5 text-green-600 flex-shrink-0 mt-0.5" />
                    {f}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </section>

        <section className="py-12 bg-gray-50">
          <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6">
            <div>
              <h2 className="text-xl font-bold text-gray-900 mb-2">有冇提供球拍？</h2>
              <p className="text-gray-700">{store.rackets}</p>
            </div>
            <div>
              <h2 className="text-xl font-bold text-gray-900 mb-2">租場幾錢？</h2>
              <p className="text-gray-700">
                採用積分制（HKD 1 = 1 積分），收費按場地類型同時段計算。最新價錢請睇
                <Link to="/courts" className="text-primary-600 hover:underline mx-1">
                  場地及收費
                </Link>
                ；VIP 會員享場租 8 折。
              </p>
            </div>
            <div>
              <h2 className="text-xl font-bold text-gray-900 mb-2">公司團建、派對包場</h2>
              <p className="text-gray-700">
                想搞活動？睇下
                <Link to={siteSeo.teamBuilding.path} className="text-primary-600 hover:underline mx-1">
                  團建及派對包場
                </Link>
                。
              </p>
            </div>
            {otherStores.length > 0 && (
              <div>
                <h2 className="text-xl font-bold text-gray-900 mb-2">其他分店</h2>
                <ul className="space-y-1">
                  {otherStores.map((s) => (
                    <li key={s.slug}>
                      <Link to={s.path} className="text-primary-600 hover:underline">
                        {s.name}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </section>
      </div>
    </>
  );
};

export default StoreLanding;
