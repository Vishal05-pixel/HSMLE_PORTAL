import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Category } from '../../types';
import { api } from '../../services/api';
import { useCategoryImages } from '../../hooks/useCategoryImages';
import { stdImage } from '../../utils/images';

interface CategoryRailProps {
  /** Currently selected category slug (highlights the matching tile). */
  activeSlug?: string;
  /** Optional pre-loaded categories to avoid a second request. */
  categories?: Category[];
  /** Compact variant used at the top of the catalogue page. */
  compact?: boolean;
}

/**
 * Horizontal strip of product categories, each represented by a real HSMLE
 * catalogue photograph. Links reuse the existing `/products?category=` filter.
 */
export const CategoryRail: React.FC<CategoryRailProps> = ({ activeSlug, categories: provided, compact }) => {
  const [categories, setCategories] = useState<Category[]>(provided || []);
  const { images } = useCategoryImages();

  useEffect(() => {
    if (provided && provided.length) {
      setCategories(provided);
      return;
    }
    api.getCategories().then(setCategories).catch((err) => console.error(err));
  }, [provided]);

  // Only categories that currently contain products are shown in the visual rail;
  // the catalogue sidebar still lists every category.
  const visible = categories.filter((c) => c.product_count > 0);
  if (!visible.length) return null;

  const tile = compact ? 'w-[104px]' : 'w-[120px] sm:w-[130px]';
  const imgBox = compact ? 'h-16' : 'h-20 sm:h-22';

  return (
    <div className="relative">
      <ul className="no-scrollbar flex gap-2 overflow-x-auto pb-1 snap-x" aria-label="Product categories">
        {visible.map((c) => {
          const info = images[c.slug];
          const active = activeSlug === c.slug;
          return (
            <li key={c.slug} className={`${tile} shrink-0 snap-start`}>
              <Link
                to={`/products?category=${c.slug}`}
                className={`group flex h-full flex-col items-center rounded border p-2 text-center transition-colors ${
                  active
                    ? 'border-[#171717] bg-[#F5F5F5]'
                    : 'border-[#E5E5E5] bg-white hover:border-[#171717] hover:bg-[#F5F5F5]'
                }`}
                aria-current={active ? 'true' : undefined}
              >
                <span className={`flex ${imgBox} w-full items-center justify-center overflow-hidden rounded bg-white border border-[#E5E5E5]`}>
                  {info ? (
                    <img
                      src={stdImage(info.image)}
                      alt={c.name}
                      loading="lazy"
                      decoding="async"
                      className="h-full w-full object-contain transition-transform duration-200 group-hover:scale-[1.03]"
                    />
                  ) : (
                    <span className="h-full w-full rounded bg-[#F5F5F5]" />
                  )}
                </span>
                <span
                  className={`mt-1.5 line-clamp-2 text-[11px] font-semibold leading-tight ${
                    active ? 'text-[#171717]' : 'text-[#525252] group-hover:text-[#171717]'
                  }`}
                >
                  {c.name}
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  );
};
