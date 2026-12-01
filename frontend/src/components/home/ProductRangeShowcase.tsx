import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, ArrowUpRight, Wrench } from 'lucide-react';
import { CategoryGroup } from '../../types';
import { useCategoryImages, CategoryImageInfo } from '../../hooks/useCategoryImages';
import { hiResImage, stdImage } from '../../utils/images';

interface ProductRangeShowcaseProps {
  groups: CategoryGroup[];
}

const groupImage = (grp: CategoryGroup, images: Record<string, CategoryImageInfo>) => {
  for (const c of grp.categories) {
    if (images[c.slug]) return images[c.slug];
  }
  return undefined;
};

const groupCount = (grp: CategoryGroup) => grp.categories.reduce((n, c) => n + c.product_count, 0);

/**
 * Near-footer, image-led overview of HSMLE's equipment divisions.
 * Every image is a real catalogue photograph drawn from that division;
 * every tile links to the existing catalogue filters.
 */
export const ProductRangeShowcase: React.FC<ProductRangeShowcaseProps> = ({ groups }) => {
  const { images } = useCategoryImages();
  if (!groups.length) return null;

  const [lead, ...rest] = groups;
  const leadInfo = groupImage(lead, images);
  const totalMachines = groups.reduce((n, g) => n + groupCount(g), 0);

  return (
    <section className="bg-[#F5F4F0] border-t border-[#E5E5E5] py-12 sm:py-16" aria-labelledby="range-showcase-title">
      <div className="container-site">
        <div className="mb-8 flex flex-col gap-2 md:flex-row md:items-end md:justify-between">
          <div className="max-w-2xl">
            <span className="eyebrow-gold">Equipment Divisions</span>
            <h2 id="range-showcase-title" className="text-2xl sm:text-3xl font-black text-[#171717] tracking-tight mt-1">
              Explore the HSMLE Equipment Range
            </h2>
            <p className="text-xs sm:text-sm text-[#525252] mt-1 leading-relaxed">
              Six specialized divisions covering hardness testing, metallographic preparation, corrosion simulation,
              material testing, and optical measurement.
            </p>
          </div>
          <Link to="/products" className="btn btn-outline self-start md:self-auto text-xs bg-white hover:bg-[#171717] hover:text-white">
            Full Catalogue <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4 lg:grid-rows-[auto_auto]">
          {/* Lead division — large tile */}
          <Link
            to={`/products?group=${lead.slug}`}
            className="group flex flex-col overflow-hidden sm:col-span-2 lg:row-span-2 bg-white border border-[#E5E5E5] hover:border-[#E1C755] rounded-xl card-interactive-elevate"
          >
            <div className="relative flex aspect-[16/11] items-center justify-center overflow-hidden p-6 bg-white lg:aspect-auto lg:flex-1 lg:min-h-[280px] image-zoom-stage">
              {leadInfo && (
                <img
                  src={hiResImage(leadInfo.image)}
                  alt={`${lead.name} — ${leadInfo.productName}`}
                  loading="lazy"
                  decoding="async"
                  className="max-h-[300px] h-full w-full object-contain transition-transform duration-500 group-hover:scale-105"
                  onError={(e) => {
                    const img = e.currentTarget;
                    if (img.dataset.fallback !== '1') {
                      img.dataset.fallback = '1';
                      img.src = leadInfo.image;
                    }
                  }}
                />
              )}
              <span className="absolute left-3.5 top-3.5 inline-flex items-center gap-1.5 text-[11px] font-bold text-[#171717] bg-[#F5F4F0] px-2.5 py-1 rounded-md border border-[#E5E5E5]">
                <span className="w-1.5 h-1.5 rounded-full bg-[#E1C755]"></span>
                {groupCount(lead)} machines
              </span>
            </div>
            <div className="border-t border-[#E5E5E5] p-5">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3 className="text-base font-bold text-[#171717] hover-gold-text transition-colors">
                    {lead.name}
                  </h3>
                  {lead.description && <p className="mt-1 text-xs leading-relaxed text-[#525252]">{lead.description}</p>}
                </div>
                <ArrowUpRight className="h-4 w-4 shrink-0 text-[#171717] transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
              </div>
              <div className="mt-3 flex flex-wrap gap-1.5">
                {lead.categories.filter((c) => c.product_count > 0).map((c) => (
                  <span key={c.slug} className="rounded bg-[#F5F4F0] px-2 py-0.5 text-[11px] font-medium text-[#525252] border border-[#E5E5E5]">
                    {c.name}
                  </span>
                ))}
              </div>
            </div>
          </Link>

          {/* Other divisions */}
          {rest.map((grp) => {
            const info = groupImage(grp, images);
            return (
              <Link
                key={grp.slug}
                to={`/products?group=${grp.slug}`}
                className="group flex flex-col overflow-hidden bg-white border border-[#E5E5E5] hover:border-[#E1C755] rounded-xl card-interactive-elevate"
              >
                <div className="relative flex aspect-[4/3] items-center justify-center overflow-hidden p-4 bg-white image-zoom-stage">
                  {info ? (
                    <img
                      src={stdImage(info.image)}
                      alt={`${grp.name} — ${info.productName}`}
                      loading="lazy"
                      decoding="async"
                      className="h-full w-full object-contain transition-transform duration-500 group-hover:scale-105"
                    />
                  ) : (
                    <span className="text-xs text-[#777777]">Image pending</span>
                  )}
                  <span className="absolute left-2.5 top-2.5 inline-flex items-center gap-1 text-[10px] font-bold text-[#171717] bg-[#F5F4F0] px-2 py-0.5 rounded border border-[#E5E5E5]">
                    <span className="w-1 h-1 rounded-full bg-[#E1C755]"></span>
                    {groupCount(grp)}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2 border-t border-[#E5E5E5] px-4 py-3">
                  <div className="min-w-0">
                    <h3 className="text-xs sm:text-sm font-bold leading-snug text-[#171717] hover-gold-text transition-colors">
                      {grp.name}
                    </h3>
                    <p className="truncate text-[11px] text-[#777777]">
                      {grp.categories.filter((c) => c.product_count > 0).map((c) => c.name).join(' · ')}
                    </p>
                  </div>
                  <ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-[#171717]" />
                </div>
              </Link>
            );
          })}

          {/* After-sales support */}
          <Link
            to="/contact"
            className="group flex flex-col justify-between p-5 bg-white border border-[#E5E5E5] hover:border-[#E1C755] rounded-xl card-interactive-elevate"
          >
            <div>
              <span className="flex h-10 w-10 items-center justify-center rounded-lg border border-[#E5E5E5] bg-[#F5F4F0] text-[#171717]">
                <Wrench className="h-5 w-5" />
              </span>
              <h3 className="mt-3.5 text-sm font-bold text-[#171717] transition-colors">
                Commissioning &amp; Technical Support
              </h3>
              <p className="mt-1 text-xs leading-relaxed text-[#525252]">
                Factory calibration, operator training, and maintenance support managed directly from our Ghaziabad works.
              </p>
            </div>
            <span className="mt-4 inline-flex items-center text-xs font-bold text-[#171717] group-hover:underline">
              Contact Engineering Desk <ArrowRight className="ml-1 h-3.5 w-3.5" />
            </span>
          </Link>

          {/* Complete range */}
          <Link
            to="/products"
            className="group relative flex flex-col justify-between overflow-hidden rounded-xl bg-[#171717] p-5 text-white transition-colors hover:bg-[#262626] border border-[#262626]"
          >
            <div>
              <span className="eyebrow-gold text-[10px]">Complete Catalogue</span>
              <p className="mt-2 text-3xl font-black text-white">{totalMachines || '125'}+</p>
              <p className="text-xs text-[#A3A3A3] mt-1">Machines across {groups.reduce((n, g) => n + g.categories.length, 0)} categories</p>
            </div>
            <span className="mt-4 inline-flex items-center text-xs font-bold text-[#E1C755]">
              View Complete Range <ArrowRight className="ml-1 h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
            </span>
          </Link>
        </div>
      </div>
    </section>
  );
};
