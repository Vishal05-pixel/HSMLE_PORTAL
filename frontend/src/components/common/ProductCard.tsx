import React from 'react';
import { Link } from 'react-router-dom';
import { Plus, Check, FileText, Image as ImageIcon, ArrowUpRight, Sparkles } from 'lucide-react';
import { Product } from '../../types';
import { useRfq } from '../../context/RfqContext';
import { productSrcSet, stdImage, fallbackToOriginal, isApprovedEnhancedImage } from '../../utils/images';
import { isBrochureApproved, getBrochureDownloadUrl } from '../../services/brochureRegistry';
import { buildApiUrl } from '../../services/api';

interface ProductCardProps {
  product: Product;
  actionVariant?: 'default' | 'view-and-quote';
}

const formatCategory = (p: Product) =>
  p.category_name || p.category_slug.replace(/-/g, ' ');

export const ProductCard: React.FC<ProductCardProps> = ({ product, actionVariant = 'default' }) => {
  const { addToBasket, openRfqModal, addToCompare, removeFromCompare, isInCompare, basket } = useRfq();
  const inCompare = isInCompare(product.slug);
  const inBasket = basket.some((b) => b.product_slug === product.slug);

  // Two verified key specifications keep cards scannable without crowding
  const topSpecs = (product.specs || []).slice(0, 2);
  const mainImage = product.images?.[0];
  const detailUrl = `/products/${product.category_slug}/${product.slug}`;
  const validModel = product.model_number && !['N/A', 'NA', 'NONE', '-', '--'].includes(product.model_number.trim().toUpperCase())
    ? product.model_number.trim()
    : null;
  const productIdentifier = product.slug || validModel;
  const isEnhanced = isApprovedEnhancedImage(mainImage, productIdentifier);

  return (
    <article className="group relative flex flex-col h-full bg-white border border-[#E5E5E5] hover:border-[#E1C755] rounded-xl shadow-2xs card-interactive-elevate overflow-hidden">
      {/* Product Image Stage */}
      <div className="relative border-b border-[#E5E5E5] bg-white aspect-[4/3] flex items-center justify-center p-3.5 overflow-hidden">
        {isEnhanced && (
          <div className="absolute bottom-2.5 left-2.5 z-10 pointer-events-none">
            <span className="inline-flex items-center gap-1 text-[9.5px] font-mono font-bold uppercase tracking-wider bg-[#171717] text-[#E1C755] px-2 py-0.5 rounded shadow-xs border border-[#333333]">
              <Sparkles className="w-2.5 h-2.5 text-[#E1C755]" /> Master 1200px
            </span>
          </div>
        )}
        <Link
          to={detailUrl}
          className="flex h-full w-full items-center justify-center overflow-hidden"
          aria-label={`View ${product.name}`}
        >
          {mainImage ? (
            <img
              src={stdImage(mainImage, productIdentifier)}
              srcSet={productSrcSet(mainImage, productIdentifier)}
              sizes="(min-width: 1280px) 380px, (min-width: 640px) 45vw, 90vw"
              alt={product.name}
              className="h-full w-full object-contain transition-transform duration-300 group-hover:scale-[1.04]"
              loading="lazy"
              decoding="async"
              onError={(e) => {
                const img = e.currentTarget;
                if (img.dataset.fallback !== '1') {
                  fallbackToOriginal(mainImage)(e);
                  return;
                }
                img.style.display = 'none';
                const placeholder = img.parentElement?.querySelector('.fallback-placeholder');
                if (placeholder) (placeholder as HTMLElement).style.display = 'flex';
              }}
            />
          ) : null}

          <div
            className={`fallback-placeholder ${mainImage ? 'hidden' : 'flex'} flex-col items-center justify-center text-center text-[#737373]`}
          >
            <ImageIcon className="mb-1 h-10 w-10 stroke-1 text-[#D4D4D4]" />
            <span className="text-[11px] font-medium text-[#777777]">Photo pending</span>
          </div>
        </Link>

        {/* Category Label with Gold Dot */}
        <span className="pointer-events-none absolute left-3 top-3 max-w-[62%] truncate rounded bg-[#F5F4F0] px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#171717] border border-[#E5E5E5] flex items-center gap-1.5 shadow-2xs">
          <span className="w-1.5 h-1.5 rounded-full bg-[#E1C755] shrink-0"></span>
          <span className="truncate">{formatCategory(product)}</span>
        </span>

        {/* Compare Toggle */}
        <button
          type="button"
          onClick={() => (inCompare ? removeFromCompare(product.slug) : addToCompare(product))}
          className={`absolute right-3 top-3 flex items-center gap-1.5 rounded px-2 py-0.5 text-[11px] font-semibold border transition-all cursor-pointer shadow-2xs ${
            inCompare
              ? 'bg-[#171717] text-white border-[#171717]'
              : 'bg-white text-[#525252] border-[#E5E5E5] hover:text-[#171717] hover:border-[#171717]'
          }`}
          title="Compare with another machine"
          aria-pressed={inCompare}
        >
          <span
            className={`flex h-3 w-3 items-center justify-center rounded-xs border text-[9px] leading-none ${
              inCompare ? 'border-[#E1C755] bg-[#E1C755] text-[#171717] font-bold' : 'border-[#A3A3A3] bg-white'
            }`}
          >
            {inCompare && '✓'}
          </span>
          Compare
        </button>
      </div>

      {/* Content Body */}
      <div className="flex flex-1 flex-col p-4 bg-white">
        {/* Model Number Pill */}
        <div className="min-h-[1.4rem] mb-1">
          {product.model_number ? (
            <span className="inline-flex items-center gap-1 text-[11px] font-mono font-bold bg-[#F5F4F0] text-[#171717] px-2 py-0.5 rounded border border-[#E5E5E5]">
              <span className="text-[#777777] font-sans font-normal text-[10px]">Model:</span> {product.model_number}
            </span>
          ) : (
            <span className="text-[#8C8C8C] text-[11px] font-medium uppercase tracking-wider">Industrial Series</span>
          )}
        </div>

        {/* Product Title */}
        <Link
          to={detailUrl}
          className="text-sm font-bold leading-snug text-[#171717] hover-gold-text line-clamp-2 min-h-[2.6rem] block"
          title={product.name}
        >
          {product.name}
        </Link>

        {/* Key Specifications (Aligned Fixed Height) */}
        <div className="mt-2.5 min-h-[3.25rem] flex flex-col justify-start">
          {topSpecs.length > 0 ? (
            <dl className="space-y-1 text-xs">
              {topSpecs.map((s, idx) => (
                <div key={idx} className="flex items-baseline justify-between gap-2 py-0.5 border-b border-[#F5F4F0] last:border-none">
                  <dt className="shrink-0 text-[#777777] text-[11px] font-medium">{s.label}</dt>
                  <dd className="min-w-0 truncate text-right font-semibold text-[#171717] text-[11.5px]" title={s.value}>
                    {s.value}
                  </dd>
                </div>
              ))}
            </dl>
          ) : product.short_description ? (
            <p className="line-clamp-2 text-xs leading-relaxed text-[#525252]">{product.short_description}</p>
          ) : (
            <p className="text-xs text-[#8C8C8C] italic">Official technical datasheet available</p>
          )}
        </div>

        {/* Card Footer Actions */}
        <div className="mt-auto pt-3 border-t border-[#E5E5E5]">
          <div className="mb-2.5 flex items-center justify-between text-xs">
            {product.price_approved && product.price ? (
              <span className="text-sm font-bold text-[#171717]">₹{product.price.toLocaleString('en-IN')}</span>
            ) : (
              <span className="font-semibold text-[#525252] text-[11.5px]">Price on request</span>
            )}

            {isBrochureApproved(product.slug || product.id) && (
              <a
                href={getBrochureDownloadUrl(product.slug || product.id) || buildApiUrl(`/documents/brochure/${product.slug || product.id}?download=1`)}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 rounded px-2 py-0.5 text-[11px] font-bold text-[#171717] bg-[#F5F4F0] hover:bg-[#E1C755] transition-colors border border-[#E5E5E5]"
                title="Download verified technical brochure PDF"
              >
                <FileText className="h-3 w-3 text-[#171717]" />
                <span>Brochure</span>
              </a>
            )}
          </div>

          {actionVariant === 'view-and-quote' ? (
            <div className="grid grid-cols-2 gap-2">
              <Link
                to={detailUrl}
                className="btn btn-outline btn-sm justify-center text-xs py-1.5"
              >
                View Details
              </Link>
              <button
                type="button"
                onClick={() => openRfqModal(product)}
                className="btn btn-gold btn-sm justify-center text-xs py-1.5 font-bold"
              >
                Get Quote
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => (inBasket ? openRfqModal() : addToBasket(product))}
                className={`btn btn-sm flex-1 justify-center transition-colors text-xs py-1.5 ${
                  inBasket
                    ? 'bg-[#F5F4F0] text-[#171717] border border-[#171717] font-bold'
                    : 'btn-outline'
                }`}
              >
                {inBasket ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-[#171717]" />
                    <span>In Basket</span>
                  </>
                ) : (
                  <>
                    <Plus className="h-3.5 w-3.5 text-[#171717]" />
                    <span>Add to RFQ</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={() => openRfqModal(product)}
                className="btn btn-gold btn-sm justify-center px-3 py-1.5 text-xs font-bold"
                title="Request immediate commercial quotation"
              >
                Quote
              </button>
            </div>
          )}
        </div>
      </div>
    </article>
  );
};
