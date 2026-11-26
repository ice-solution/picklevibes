import React from 'react';
import {
  CheckCircleIcon,
  BuildingOffice2Icon,
  ArrowsUpDownIcon,
  SparklesIcon,
} from '@heroicons/react/24/outline';
import {
  buildVenueFacilityGroups,
  hasVenueFacilitiesToShow,
  type VenueFacilities,
  type VenueFacilityDisplayItem,
} from '../../constants/venueFacilities';

function FacilityIcon({ item }: { item: VenueFacilityDisplayItem }) {
  const cls = `h-5 w-5 shrink-0 ${
    item.highlight ? 'text-teal-600' : 'text-slate-500'
  }`;
  switch (item.icon) {
    case 'bathroom':
      return <SparklesIcon className={cls} aria-hidden />;
    case 'locker':
      return <BuildingOffice2Icon className={cls} aria-hidden />;
    case 'ceiling':
      return <ArrowsUpDownIcon className={cls} aria-hidden />;
    default:
      return <CheckCircleIcon className={cls} aria-hidden />;
  }
}

type Props = {
  venueFacilities?: VenueFacilities | null;
  className?: string;
};

/** Trip.com 式兩欄設施清單（公開店鋪頁） */
const StoreVenueFacilities: React.FC<Props> = ({ venueFacilities, className = '' }) => {
  if (!hasVenueFacilitiesToShow(venueFacilities)) return null;
  const groups = buildVenueFacilityGroups(venueFacilities);

  return (
    <section className={className}>
      <h2 className="text-xl font-bold text-gray-900 mb-5">場地設施</h2>
      <div className="space-y-6">
        {groups.map((group) => (
          <div key={group.title}>
            {group.title !== '設施重點' || groups.length > 1 ? (
              <h3 className="text-base font-bold text-gray-900 mb-3">{group.title}</h3>
            ) : null}
            <ul className="grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-3">
              {group.items.map((item) => (
                <li key={item.key} className="flex items-center gap-2.5 min-w-0">
                  <FacilityIcon item={item} />
                  {item.href ? (
                    <a
                      href={item.href}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={`text-sm truncate underline underline-offset-2 ${
                        item.highlight
                          ? 'font-semibold text-teal-800'
                          : 'text-pickcourt-navy'
                      }`}
                    >
                      {item.label}
                    </a>
                  ) : (
                    <span
                      className={`text-sm truncate ${
                        item.highlight ? 'font-semibold text-teal-800' : 'text-gray-800'
                      }`}
                    >
                      {item.label}
                    </span>
                  )}
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </section>
  );
};

export default StoreVenueFacilities;
