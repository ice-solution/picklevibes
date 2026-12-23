import React from 'react';
import { Link } from 'react-router-dom';
import { CheckCircleIcon } from '@heroicons/react/24/outline';
import SEO from '../components/SEO/SEO';
import siteSeo from '../seo/siteSeo.json';

type TeamSection = { h2: string; list?: string[]; paragraphs?: string[] };

const TeamBuilding: React.FC = () => {
  const page = siteSeo.teamBuilding;
  const sections = page.sections as TeamSection[];

  return (
    <>
      <SEO title={page.title} description={page.description} url={page.path} />
      <div className="min-h-screen bg-white">
        <section className="py-16 md:py-20 bg-gradient-to-br from-blue-50 to-green-50">
          <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">
            <h1 className="text-4xl md:text-5xl font-bold text-gray-900 mb-6">{page.h1}</h1>
            <p className="text-lg text-gray-700 leading-relaxed">{page.intro}</p>
            <div className="mt-8 flex flex-col sm:flex-row gap-3">
              <a
                href={`tel:${siteSeo.phone.replace(/\s/g, '')}`}
                className="inline-flex justify-center items-center rounded-full bg-primary-600 hover:bg-primary-700 text-white font-bold py-3 px-8"
              >
                致電查詢包場
              </a>
              <a
                href={`mailto:${siteSeo.email}?subject=${encodeURIComponent('團建／派對包場查詢')}`}
                className="inline-flex justify-center items-center rounded-full border-2 border-primary-600 text-primary-700 hover:bg-primary-50 font-bold py-3 px-8"
              >
                電郵查詢
              </a>
            </div>
          </div>
        </section>

        <section className="py-12">
          <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 space-y-10">
            {sections.map((section) => (
              <div key={section.h2}>
                <h2 className="text-2xl font-bold text-gray-900 mb-4">{section.h2}</h2>
                {section.paragraphs?.map((p) => (
                  <p key={p} className="text-gray-700 leading-relaxed mb-3">
                    {p}
                  </p>
                ))}
                {section.list && (
                  <ul className="space-y-2">
                    {section.list.map((item) => (
                      <li key={item} className="flex items-start gap-2 text-gray-700">
                        <CheckCircleIcon className="w-5 h-5 text-green-600 flex-shrink-0 mt-0.5" />
                        {item}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            ))}

            <div>
              <h2 className="text-2xl font-bold text-gray-900 mb-4">分店</h2>
              <ul className="space-y-1">
                {siteSeo.stores.map((s) => (
                  <li key={s.slug}>
                    <Link to={s.path} className="text-primary-600 hover:underline">
                      {s.name}
                    </Link>
                    <span className="text-gray-500 text-sm ml-2">{s.address}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </section>
      </div>
    </>
  );
};

export default TeamBuilding;
