import React, { useState, useEffect, useMemo } from 'react';
import { useParams, Link } from 'react-router-dom';
import { 
  ChevronLeft, ChevronRight, Download, Send, Plus, Check, Layers, 
  ShieldCheck, Share2, MessageCircle, Phone, ArrowLeft, Eye,
  FileText, ExternalLink, Sparkles, ZoomIn, ZoomOut, Maximize2, X, RotateCcw
} from 'lucide-react';
import { api, buildApiUrl } from '../services/api';
import { Product } from '../types';
import { useRfq } from '../context/RfqContext';
import { ProductCard } from '../components/common/ProductCard';
import { hiResImage, stdImage, productSrcSet, fallbackToOriginal, isApprovedEnhancedImage, GALLERY_OVERRIDE_BY_SLUG } from '../utils/images';
import { sanitizeProductHtml } from '../utils/sanitizeHtml';
import { 
  DemonstrationVideoPlayer, 
  extractYoutubeId, 
  isDirectVideo 
} from '../components/common/DemonstrationVideoPlayer';
import { 
  getBrochureInfo, 
  isBrochureApproved, 
  getBrochureDownloadUrl, 
  getBrochureViewUrl, 
  formatBrochureSize 
} from '../services/brochureRegistry';

export const ProductDetailPage: React.FC = () => {
  const { slug } = useParams<{ category: string; slug: string }>();
  const { addToBasket, openRfqModal, addToCompare, removeFromCompare, isInCompare, basket } = useRfq();

  const [product, setProduct] = useState<Product | null>(null);
  const [selectedIndex, setSelectedIndex] = useState<number>(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [activeTab, setActiveTab] = useState<'specs' | 'description' | 'applications'>('specs');

  const safeDescriptionHtml = useMemo(
    () => sanitizeProductHtml(product?.description_html || ''),
    [product?.description_html]
  );
  const [copiedLink, setCopiedLink] = useState(false);
  const [whatsappNumber, setWhatsappNumber] = useState<string>('');
  const [isLightboxOpen, setIsLightboxOpen] = useState(false);
  const [lightboxZoom, setLightboxZoom] = useState(1);

  const validModel =
    product?.model_number &&
    !['N/A', 'NA', 'NONE', '-', '--'].includes(product.model_number.trim().toUpperCase())
      ? product.model_number.trim()
      : null;
  const productIdentifier = product ? (product.slug || validModel || '') : '';

  const galleryImages = useMemo(() => {
    const rawList = (product && GALLERY_OVERRIDE_BY_SLUG[product.slug]) || product?.images || [];
    if (rawList.length === 0) return [];
    const seen = new Set<string>();
    const items: Array<{ rawUrl: string; primaryKey: string | undefined; hiRes: string; thumb: string }> = [];

    rawList.forEach((rawUrl, idx) => {
      if (!rawUrl) return;
      const primaryKey = idx === 0 && productIdentifier ? productIdentifier : undefined;
      const hiRes = hiResImage(rawUrl, primaryKey);
      const thumb = stdImage(rawUrl, primaryKey);
      const dedupeKey = hiRes.split('?')[0].toLowerCase().trim();
      if (!dedupeKey || seen.has(dedupeKey)) return;
      seen.add(dedupeKey);
      items.push({ rawUrl, primaryKey, hiRes, thumb });
    });

    return items;
  }, [product, productIdentifier]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsLightboxOpen(false);
        setLightboxZoom(1);
      } else if (e.key === 'ArrowLeft' && galleryImages.length > 1) {
        setSelectedIndex((prev) => (prev - 1 + galleryImages.length) % galleryImages.length);
      } else if (e.key === 'ArrowRight' && galleryImages.length > 1) {
        setSelectedIndex((prev) => (prev + 1) % galleryImages.length);
      }
    };
    if (isLightboxOpen) {
      window.addEventListener('keydown', handleKeyDown);
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      document.body.style.overflow = '';
    };
  }, [isLightboxOpen, galleryImages.length]);

  useEffect(() => {
    api.getCompanyInfo()
      .then((info) => {
        if (info.whatsapp_number) {
          setWhatsappNumber(info.whatsapp_number);
        }
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    setSelectedIndex(0);

    if (!slug) {
      setProduct(null);
      setError('This product link is missing a product identifier. Please return to the equipment catalogue.');
      setLoading(false);
      return () => {
        active = false;
      };
    }

    setProduct(null);
    api.getProductDetail(slug)
      .then((data) => {
        if (!active) return;
        setProduct(data);
        setSelectedIndex(0);
      })
      .catch((err) => {
        if (!active) return;
        console.error(err);
        setError(err instanceof Error ? err.message : 'Product could not be loaded. Please try again.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [slug, loadAttempt]);

  if (loading) {
    return (
      <div className="bg-[#F5F4F0] min-h-screen">
        <div className="container-site py-20 text-center text-[#525252] text-sm card p-10 my-8">
          Loading product specifications from HSMLE database...
        </div>
      </div>
    );
  }

  if (error || !product) {
    return (
      <div className="bg-[#F5F4F0] min-h-screen">
        <div className="container-site py-16 text-center space-y-4">
          <div className="p-4 bg-red-50 text-red-700 max-w-md mx-auto rounded text-sm border border-red-200">
            {error || 'Product not found'}
          </div>
          <button
            type="button"
            onClick={() => setLoadAttempt((attempt) => attempt + 1)}
            className="inline-flex items-center px-3 py-2 text-xs font-bold text-[#171717] border border-[#E5E5E5] rounded-lg hover:border-[#171717] hover:bg-[#F5F4F0] transition-colors"
          >
            Try Again
          </button>
          <Link
            to="/products"
            className="inline-flex items-center text-xs font-bold text-[#171717] hover:underline"
          >
            <ArrowLeft className="w-3.5 h-3.5 mr-1 text-[#E1C755]" /> Return to Equipment Catalogue
          </Link>
        </div>
      </div>
    );
  }

  const inBasket = basket.some((b) => b.product_slug === product.slug);
  const inCompare = isInCompare(product.slug);

  const handleShare = () => {
    navigator.clipboard?.writeText(window.location.href);
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 2000);
  };

  const brochureInfo = getBrochureInfo(product.slug) || getBrochureInfo(product.id);
  const hasBrochure = Boolean(
    (brochureInfo && brochureInfo.is_approved) ||
    (product.brochures && product.brochures.length > 0)
  );
  const brochureViewUrl =
    brochureInfo?.public_url ||
    (brochureInfo?.api_view_url ? buildApiUrl(brochureInfo.api_view_url) : '') ||
    getBrochureViewUrl(product.slug || product.id) ||
    buildApiUrl(`/documents/brochure/${product.slug || product.id}`);
  const brochureDownloadUrl =
    brochureInfo?.public_url ||
    (brochureInfo?.api_download_url ? buildApiUrl(brochureInfo.api_download_url) : '') ||
    getBrochureDownloadUrl(product.slug || product.id) ||
    `${brochureViewUrl}?download=1`;
  const brochureFilename = brochureInfo?.canonical_filename || (() => {
    const rawName = product.model_number && !product.name.toLowerCase().includes(product.model_number.toLowerCase())
      ? `${product.name}-${product.model_number}`
      : product.name;
    const sanitized = rawName.replace(/[^A-Za-z0-9._-]+/g, '-').replace(/^-+|-+$/g, '');
    return `HSMLE-${sanitized || product.slug}-Brochure.pdf`;
  })();
  const whatsappUrl = whatsappNumber
    ? `https://wa.me/${whatsappNumber}?text=${encodeURIComponent(
        `Hello HSMLE INDIA Corporation, I would like to enquire about: ${product.name} ${product.model_number ? `(Model: ${product.model_number})` : ''}. Please provide technical specifications and commercial quotation.`
      )}`
    : '';

  const safeIndex = selectedIndex < galleryImages.length ? selectedIndex : 0;
  const currentGalleryItem = galleryImages[safeIndex] ?? null;
  const selectedImage = currentGalleryItem?.rawUrl ?? '';
  const selectedPrimaryKey = currentGalleryItem?.primaryKey;

  const handlePrevImage = () => {
    if (galleryImages.length <= 1) return;
    setSelectedIndex((prev) => (prev - 1 + galleryImages.length) % galleryImages.length);
  };

  const handleNextImage = () => {
    if (galleryImages.length <= 1) return;
    setSelectedIndex((prev) => (prev + 1) % galleryImages.length);
  };

  return (
    <div className="bg-[#F5F4F0] min-h-screen">
      <div className="container-site py-6 sm:py-8 space-y-8 sm:space-y-12">
        {/* Breadcrumb Navigation */}
        <nav aria-label="Breadcrumb" className="flex items-center flex-wrap gap-1.5 text-xs text-[#525252] uppercase tracking-wider">
          <Link to="/" className="hover:text-[#171717] font-semibold">Home</Link>
          <span className="text-[#D4D4D4]">/</span>
          <Link to="/products" className="hover:text-[#171717] font-semibold">Equipment Catalogue</Link>
          {product.category_slug && (
            <>
              <span className="text-[#D4D4D4]">/</span>
              <Link
                to={`/products?category=${product.category_slug}`}
                className="hover:text-[#8A7216] font-bold text-[#171717]"
              >
                {product.category_name || product.category_slug.replace(/-/g, ' ')}
              </Link>
            </>
          )}
          <span className="text-[#D4D4D4]">/</span>
          <span className="text-[#171717] font-bold truncate max-w-xs">{product.name}</span>
        </nav>

        {/* Main Product Showcase Section — 2 Columns */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-start">
          {/* Left Column: Product Photography Gallery (6 Cols) */}
          <div className="lg:col-span-6 space-y-3.5">
            {/* Main Stage with High-Res Support & Lightbox trigger */}
            <div className="card p-6 sm:p-10 h-[380px] sm:h-[480px] flex items-center justify-center overflow-hidden relative bg-white border border-[#E5E5E5] rounded-xl shadow-xs group">
              {selectedImage ? (
                <button
                  type="button"
                  onClick={() => {
                    setLightboxZoom(1);
                    setIsLightboxOpen(true);
                  }}
                  className="w-full h-full flex items-center justify-center cursor-zoom-in"
                  aria-label="Click to enlarge high-resolution product photograph"
                >
                  <img
                    src={hiResImage(selectedImage, selectedPrimaryKey)}
                    srcSet={productSrcSet(selectedImage, selectedPrimaryKey)}
                    sizes="(min-width: 1024px) 520px, 90vw"
                    alt={product.name}
                    className="max-h-full max-w-full object-contain transition-transform duration-300 group-hover:scale-[1.03]"
                    loading="eager"
                    decoding="async"
                    fetchPriority="high"
                    onError={(e) => {
                      const img = e.currentTarget;
                      if (img.dataset.fallback !== '1') {
                        fallbackToOriginal(selectedImage)(e);
                        return;
                      }
                      img.style.display = 'none';
                    }}
                  />
                </button>
              ) : (
                <div className="text-[#777777] text-xs">Authentic product photograph pending</div>
              )}

              {galleryImages.length > 1 && (
                <>
                  <button
                    type="button"
                    onClick={handlePrevImage}
                    className="absolute left-3 top-1/2 -translate-y-1/2 p-2 rounded-full bg-white/90 hover:bg-[#171717] text-[#171717] hover:text-white border border-[#E5E5E5] shadow-sm transition-colors cursor-pointer z-10"
                    aria-label="Previous product image"
                    title="Previous image"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={handleNextImage}
                    className="absolute right-3 top-1/2 -translate-y-1/2 p-2 rounded-full bg-white/90 hover:bg-[#171717] text-[#171717] hover:text-white border border-[#E5E5E5] shadow-sm transition-colors cursor-pointer z-10"
                    aria-label="Next product image"
                    title="Next image"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </>
              )}

              {/* Quick Inspect pill button on hover */}
              {selectedImage && (
                <button
                  type="button"
                  onClick={() => {
                    setLightboxZoom(1);
                    setIsLightboxOpen(true);
                  }}
                  className="absolute top-3 right-3 inline-flex items-center gap-1 px-2.5 py-1 sm:px-3 sm:py-1.5 bg-[#171717]/85 hover:bg-[#171717] text-white text-[11px] sm:text-xs font-semibold rounded-lg shadow-sm opacity-95 sm:opacity-0 group-hover:opacity-100 transition-opacity backdrop-blur-xs cursor-pointer z-10"
                  title="Inspect High-Resolution Master"
                >
                  <ZoomIn className="w-3.5 h-3.5 text-[#E1C755]" />
                  <span className="hidden xs:inline sm:inline">Inspect High-Res</span>
                  <span className="xs:hidden sm:hidden">Zoom</span>
                </button>
              )}
              
              <div className="absolute bottom-3.5 left-3.5 right-3.5 flex items-center justify-between pointer-events-none z-10">
                {isApprovedEnhancedImage(selectedImage, selectedPrimaryKey) ? (
                  <span className="text-[10px] font-mono font-bold bg-[#171717] text-[#E1C755] border border-[#333333] px-2.5 py-1 rounded shadow-xs flex items-center gap-1.5">
                    <Sparkles className="w-3 h-3 text-[#E1C755]" />
                    <span>Calibrated Master (1200px)</span>
                  </span>
                ) : (
                  <span className="text-[10px] font-mono font-bold bg-[#171717] text-white px-2.5 py-1 rounded shadow-xs">
                    HSMLE Calibrated
                  </span>
                )}
                <span className="text-[10px] font-semibold bg-[#F5F4F0] text-[#171717] border border-[#E5E5E5] px-2 py-0.5 rounded shadow-2xs">
                  ISO 9001:2015 Compliant
                </span>
              </div>
            </div>

            {/* Thumbnail Strip */}
            {galleryImages.length > 1 && (
              <div className="flex items-center space-x-2.5 overflow-x-auto pb-1 no-scrollbar">
                {galleryImages.map((item, idx) => {
                  const isActive = safeIndex === idx;
                  return (
                    <button
                      key={item.hiRes}
                      type="button"
                      onClick={() => setSelectedIndex(idx)}
                      className={`w-16 h-16 sm:w-20 sm:h-20 rounded-lg border p-1 bg-white shrink-0 overflow-hidden transition-all cursor-pointer ${
                        isActive
                          ? 'border-[#E1C755] ring-2 ring-[#E1C755]'
                          : 'border-[#E5E5E5] hover:border-[#171717] opacity-80 hover:opacity-100'
                      }`}
                      aria-label={`Select product image ${idx + 1}`}
                    >
                      <img
                        src={item.thumb}
                        alt={`${product.name} view ${idx + 1}`}
                        className="w-full h-full object-contain"
                        loading="lazy"
                        onError={(e) => {
                          const img = e.currentTarget;
                          if (img.dataset.fallback !== '1') {
                            fallbackToOriginal(item.rawUrl)(e);
                            return;
                          }
                          img.style.display = 'none';
                        }}
                      />
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Right Column: Information, Specs & Commercial Action (6 Cols) */}
          <div className="lg:col-span-6 space-y-5">
            {/* Header & Badges */}
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                {product.model_number && (
                  <span className="font-mono font-extrabold bg-[#171717] text-[#E1C755] px-2.5 py-1 rounded text-xs tracking-wider border border-[#333333]">
                    Model: {product.model_number}
                  </span>
                )}
                <span className="bg-[#F5F4F0] text-[#171717] font-bold px-2.5 py-1 rounded border border-[#E5E5E5] uppercase text-[10.5px] tracking-wide">
                  {product.category_name || product.category_slug.replace(/-/g, ' ')}
                </span>
                <span className="text-[#525252] bg-white px-2.5 py-1 rounded border border-[#E5E5E5] font-semibold flex items-center text-[10.5px]">
                  <ShieldCheck className="w-3.5 h-3.5 mr-1 text-[#E1C755] stroke-[2.5]" /> Standard ASTM/ISO
                </span>
              </div>

              <h1 className="text-2xl sm:text-3xl font-extrabold text-[#171717] tracking-tight leading-tight">
                {product.name}
              </h1>
            </div>

            {/* Short Description */}
            {product.short_description && (
              <p className="text-xs sm:text-sm text-[#525252] leading-relaxed border-l-2 border-[#E1C755] pl-3.5">
                {product.short_description}
              </p>
            )}

            {/* Key Specs Snapshot Table */}
            {product.specs && product.specs.length > 0 && (
              <div className="card p-3.5 bg-[#F5F4F0] border border-[#E5E5E5] rounded-lg grid grid-cols-2 gap-3 text-xs">
                {product.specs.slice(0, 4).map((s, i) => (
                  <div key={i} className="space-y-0.5">
                    <span className="text-[#777777] block text-[11px] font-medium">{s.label}:</span>
                    <span className="text-[#171717] font-bold text-xs">{s.value}</span>
                  </div>
                ))}
              </div>
            )}

            {/* Commercial Action Box */}
            <div className="card p-5 sm:p-6 border border-[#E5E5E5] rounded-xl space-y-4 bg-white shadow-xs">
              {/* Header: Commercial Status & Reference */}
              <div className="flex items-center justify-between pb-3.5 border-b border-[#E5E5E5]">
                <div>
                  <span className="block text-[10px] text-[#777777] uppercase font-bold tracking-wider">
                    Commercial Status
                  </span>
                  {product.price_approved && product.price ? (
                    <span className="text-xl sm:text-2xl font-extrabold text-[#171717]">
                      ₹{product.price.toLocaleString('en-IN')}
                      <span className="text-xs text-[#525252] font-normal ml-1">/ {product.price_unit || 'Piece'}</span>
                    </span>
                  ) : (
                    <span className="text-base sm:text-lg font-extrabold text-[#171717]">
                      Commercial Quotation on Request
                    </span>
                  )}
                </div>

                <span className="text-[11px] font-mono font-bold text-[#171717] bg-[#F5F4F0] px-3 py-1 rounded border border-[#E5E5E5]">
                  {product.model_number || 'Direct Factory Supply'}
                </span>
              </div>

              {/* Tier 1: Primary Action (Signature Gold Button) */}
              <div>
                <button
                  type="button"
                  onClick={() => openRfqModal(product)}
                  className="btn btn-gold btn-lg w-full py-3.5 text-sm tracking-wide font-extrabold shadow-sm cursor-pointer"
                >
                  <Send className="w-4 h-4 mr-1.5" />
                  <span>Request Official Quotation</span>
                </button>
              </div>

              {/* Tier 2: Secondary Exploration Actions */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => addToBasket(product)}
                  className={`btn btn-md w-full justify-center ${
                    inBasket ? 'bg-[#F5F4F0] text-[#171717] border border-[#171717] font-bold' : 'btn-outline'
                  }`}
                  title="Add this machine to multi-item RFQ quotation basket"
                >
                  {inBasket ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-[#171717]" />
                      <span>In RFQ Basket</span>
                    </>
                  ) : (
                    <>
                      <Plus className="w-3.5 h-3.5 text-[#525252]" />
                      <span>Add to RFQ Basket</span>
                    </>
                  )}
                </button>

                {hasBrochure ? (
                  <a
                    href={brochureDownloadUrl}
                    download={brochureFilename}
                    className="btn btn-outline btn-md w-full justify-center font-bold"
                    title="Download verified technical brochure PDF"
                  >
                    <Download className="w-3.5 h-3.5 text-[#E1C755]" />
                    <span>Download Brochure</span>
                  </a>
                ) : (
                  <button
                    type="button"
                    onClick={() => openRfqModal(product)}
                    className="btn btn-outline btn-md w-full justify-center font-semibold"
                    title="Request technical datasheet"
                  >
                    <FileText className="w-3.5 h-3.5 text-[#525252]" />
                    <span>Request Datasheet</span>
                  </button>
                )}
              </div>

              {/* Tier 3: Consolidated Technical Utility Strip */}
              <div className="pt-3.5 border-t border-[#E5E5E5] grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                <button
                  type="button"
                  onClick={handleShare}
                  className="flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-md border border-[#E5E5E5] bg-white hover:bg-[#F5F4F0] text-[#525252] hover:text-[#171717] transition-colors"
                  title="Copy direct product link"
                >
                  <Share2 className="w-3.5 h-3.5" />
                  <span className="text-[11px] font-medium">{copiedLink ? 'Copied' : 'Share'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => (inCompare ? removeFromCompare(product.slug) : addToCompare(product))}
                  className={`flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-md border transition-colors ${
                    inCompare
                      ? 'bg-[#171717] text-white border-[#171717]'
                      : 'bg-white hover:bg-[#F5F4F0] text-[#525252] hover:text-[#171717] border-[#E5E5E5]'
                  }`}
                  title="Compare with another machine"
                >
                  <Layers className="w-3.5 h-3.5" />
                  <span className="text-[11px] font-medium">{inCompare ? 'Compared' : 'Compare'}</span>
                </button>

                {whatsappUrl ? (
                  <a
                    href={whatsappUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-md border border-[#E5E5E5] bg-white hover:bg-[#F5F4F0] text-[#171717] transition-colors font-semibold"
                    title="Chat directly with HSMLE Sales Desk on WhatsApp"
                  >
                    <MessageCircle className="w-3.5 h-3.5 text-[#171717]" />
                    <span className="text-[11px]">WhatsApp</span>
                  </a>
                ) : (
                  <span className="hidden sm:block"></span>
                )}

                <a
                  href="tel:+917065367774"
                  className="flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-md border border-[#E5E5E5] bg-white hover:bg-[#F5F4F0] text-[#171717] transition-colors font-semibold"
                  title="Call HSMLE Customer Sales Desk"
                >
                  <Phone className="w-3.5 h-3.5 text-[#171717]" />
                  <span className="text-[11px]">Call Desk</span>
                </a>
              </div>
            </div>
          </div>
        </div>

        {/* Tabbed Technical Specifications & Overview Section */}
        <div className="card overflow-hidden border border-[#E5E5E5] rounded-xl shadow-xs">
          {/* Tab Headers */}
          <div className="flex border-b border-[#E5E5E5] bg-[#F5F4F0] overflow-x-auto no-scrollbar">
            <button
              type="button"
              onClick={() => setActiveTab('specs')}
              className={`px-6 py-3.5 text-xs font-bold uppercase tracking-wider transition-all border-b-2 shrink-0 cursor-pointer ${
                activeTab === 'specs'
                  ? 'border-[#E1C755] text-[#171717] bg-white'
                  : 'border-transparent text-[#525252] hover:text-[#171717]'
              }`}
            >
              Technical Specifications ({product.specs?.length || 0})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('description')}
              className={`px-6 py-3.5 text-xs font-bold uppercase tracking-wider transition-all border-b-2 shrink-0 cursor-pointer ${
                activeTab === 'description'
                  ? 'border-[#E1C755] text-[#171717] bg-white'
                  : 'border-transparent text-[#525252] hover:text-[#171717]'
              }`}
            >
              Engineering Overview
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('applications')}
              className={`px-6 py-3.5 text-xs font-bold uppercase tracking-wider transition-all border-b-2 shrink-0 cursor-pointer ${
                activeTab === 'applications'
                  ? 'border-[#E1C755] text-[#171717] bg-white'
                  : 'border-transparent text-[#525252] hover:text-[#171717]'
              }`}
            >
              Standards &amp; Calibration
            </button>
          </div>

          {/* Tab Content */}
          <div className="p-6 sm:p-8">
            {activeTab === 'specs' && (
              <div className="space-y-4">
                <h3 className="text-base font-bold text-[#171717]">
                  Verified Specifications: {product.name}
                </h3>
                {product.specs && product.specs.length > 0 ? (
                  <div className="border border-[#E5E5E5] rounded-lg overflow-x-auto shadow-2xs">
                    <table className="min-w-full divide-y divide-[#E5E5E5] text-xs sm:text-sm">
                      <thead className="bg-[#F5F4F0]">
                        <tr>
                          <th className="px-5 py-3 text-left font-bold text-[#171717] w-1/3">
                            Parameter / Technical Feature
                          </th>
                          <th className="px-5 py-3 text-left font-bold text-[#171717]">
                            Specification / Measurement Range
                          </th>
                        </tr>
                      </thead>
                      <tbody className="bg-white divide-y divide-[#E5E5E5]">
                        {product.specs.map((s, idx) => (
                          <tr key={idx} className={idx % 2 === 0 ? 'bg-white' : 'bg-[#F5F4F0]/60'}>
                            <td className="px-5 py-2.5 font-medium text-[#525252] border-r border-[#E5E5E5]">
                              {s.label}
                            </td>
                            <td className="px-5 py-2.5 font-bold text-[#171717]">
                              {s.value}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <p className="text-xs text-[#525252] italic">
                    Specification sheet verified from HSMLE published technical catalog.
                  </p>
                )}
              </div>
            )}

            {activeTab === 'description' && (
              <div className="space-y-3.5 text-xs sm:text-sm text-[#525252] leading-relaxed max-w-4xl">
                {safeDescriptionHtml ? (
                  <div
                    className="max-w-none space-y-2.5 [&_p]:mb-3 [&_h4]:font-bold [&_h4]:text-[#171717] [&_h4]:text-sm [&_h4]:mt-5 [&_h4]:mb-2 [&_ul]:list-disc [&_ul]:pl-5 [&_ul]:space-y-1.5 [&_ol]:list-decimal [&_ol]:pl-5 [&_ol]:space-y-1.5 [&_strong]:text-[#171717]"
                    dangerouslySetInnerHTML={{ __html: safeDescriptionHtml }}
                  />
                ) : (
                  <p>{product.short_description || 'High performance precision testing instrument engineered for industrial durability.'}</p>
                )}
              </div>
            )}

            {activeTab === 'applications' && (
              <div className="space-y-4 text-xs sm:text-sm">
                <h3 className="font-bold text-[#171717] text-base">Applicable Testing Standards</h3>
                <p className="text-[#525252] leading-relaxed max-w-3xl">
                  This instrument is engineered to comply with ASTM, ISO, DIN, and IS standards for quality assurance in material science, metallurgical inspection, heat treatment shops, and calibration laboratories.
                </p>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
                  <div className="p-5 bg-[#F5F4F0] border border-[#E5E5E5] rounded-xl space-y-1">
                    <span className="font-bold text-[#171717] block text-sm">Calibration &amp; Traceability</span>
                    <p className="text-xs text-[#525252] leading-relaxed">
                      Each unit is supplied with manufacturer inspection report. NABL-accredited calibration certification available upon customer request.
                    </p>
                  </div>
                  <div className="p-5 bg-[#F5F4F0] border border-[#E5E5E5] rounded-xl space-y-1">
                    <span className="font-bold text-[#171717] block text-sm">Factory Warranty &amp; Support</span>
                    <p className="text-xs text-[#525252] leading-relaxed">
                      Standard 12-month manufacturer warranty supported directly from our Ghaziabad facility, including commissioning, operator training, and calibration maintenance.
                    </p>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Dedicated Product Brochure Section */}
        {hasBrochure && (
          <section className="card p-6 sm:p-7 border border-[#E5E5E5] rounded-xl bg-white shadow-xs space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-[#E5E5E5]">
              <div className="space-y-1">
                <div className="flex items-center space-x-2">
                  <span className="eyebrow flex items-center gap-1.5 text-xs text-[#525252]">
                    <FileText className="w-3.5 h-3.5 text-[#171717]" />
                    Official Technical Documentation
                  </span>
                  <span className="text-[11px] font-mono font-bold text-[#171717] bg-[#E1C755] px-2 py-0.5 rounded shadow-2xs">
                    PDF Brochure Ready
                  </span>
                </div>
                <h3 className="text-base sm:text-lg font-bold text-[#171717]">
                  Product Brochure: {product.name} {product.model_number ? `(${product.model_number})` : ''}
                </h3>
              </div>

              {/* View & Download Actions */}
              <div className="flex items-center gap-2.5">
                <a
                  href={brochureViewUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn btn-outline btn-sm inline-flex items-center gap-1.5 font-semibold text-xs"
                  title="View technical brochure in browser tab"
                >
                  <Eye className="w-3.5 h-3.5 text-[#525252]" />
                  <span>View Brochure</span>
                  <ExternalLink className="w-3 h-3 text-[#777777]" />
                </a>

                <a
                  href={brochureDownloadUrl}
                  download={brochureFilename}
                  className="btn btn-gold btn-sm inline-flex items-center gap-1.5 font-bold text-xs"
                  title="Download verified PDF specification sheet"
                >
                  <Download className="w-3.5 h-3.5 text-[#171717]" />
                  <span>Download Brochure</span>
                </a>
              </div>
            </div>

            {/* Document Details & Compliance Note */}
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 text-xs text-[#525252] bg-[#F5F4F0] p-4 rounded-lg border border-[#E5E5E5]">
              <div>
                <span className="font-bold text-[#171717] block mb-0.5">Document Format</span>
                <span>Authorized Adobe PDF (2-Page A4)</span>
              </div>
              <div>
                <span className="font-bold text-[#171717] block mb-0.5">Document Size</span>
                <span>{formatBrochureSize(brochureInfo?.filesize_bytes)}</span>
              </div>
              <div>
                <span className="font-bold text-[#171717] block mb-0.5">Machine Model</span>
                <span className="font-mono">{brochureInfo?.model || product.model_number || 'HSMLE Standard Series'}</span>
              </div>
              <div>
                <span className="font-bold text-[#171717] block mb-0.5">Quality Compliance</span>
                <span>ISO 9001:2015 Manufacturer Specs</span>
              </div>
            </div>
          </section>
        )}

        {/* Machine Demonstration Video Section */}
        {product.videos && product.videos.some((u) => Boolean(extractYoutubeId(u)) || isDirectVideo(u)) && (
          <section className="space-y-4">
            {product.videos
              .filter((u) => Boolean(extractYoutubeId(u)) || isDirectVideo(u))
              .map((vidUrl, index) => (
                <DemonstrationVideoPlayer
                  key={`${product.slug}-${index}`}
                  videoUrl={vidUrl}
                  productName={product.name}
                  modelNumber={product.model_number}
                />
              ))}
          </section>
        )}

        {/* Related Products in the same category */}
        {product.related && product.related.length > 0 && (
          <section className="space-y-5 pt-8 border-t border-[#E5E5E5]">
            <div className="flex justify-between items-center">
              <div>
                <span className="eyebrow block">Related Equipment</span>
                <h3 className="text-lg font-bold text-[#171717] mt-0.5">
                  Similar Machines in this Category
                </h3>
              </div>
              <Link
                to={`/products?category=${product.category_slug}`}
                className="text-xs font-bold text-[#171717] hover:text-[#8A7216] flex items-center transition-colors"
              >
                View Category Range <ChevronRight className="w-4 h-4 ml-0.5 text-[#E1C755]" />
              </Link>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-5">
              {product.related.map((rel) => (
                <ProductCard key={rel.slug} product={rel} />
              ))}
            </div>
          </section>
        )}
      </div>

      {/* High-Resolution Machinery Inspection Lightbox Modal */}
      {isLightboxOpen && selectedImage && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="High-Resolution Machine Inspection"
          className="fixed inset-0 z-50 bg-[#0A0A0A]/95 backdrop-blur-md flex flex-col justify-between"
          onClick={() => {
            setIsLightboxOpen(false);
            setLightboxZoom(1);
          }}
        >
          {/* Top Bar */}
          <div
            className="flex items-center justify-between px-4 sm:px-8 py-4 bg-[#171717]/90 border-b border-[#262626] text-white z-10"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-3">
              {product.model_number && (
                <span className="font-mono text-xs font-bold bg-[#E1C755] text-[#171717] px-2 py-0.5 rounded">
                  {product.model_number}
                </span>
              )}
              <h2 className="text-sm sm:text-base font-bold text-white truncate max-w-xs sm:max-w-md">
                {product.name}
              </h2>
              {isApprovedEnhancedImage(selectedImage, selectedPrimaryKey) && (
                <span className="hidden sm:inline-flex items-center gap-1 text-[11px] font-mono text-[#E1C755] bg-[#262626] px-2 py-0.5 rounded border border-[#333333]">
                  <Sparkles className="w-3 h-3" /> 1200x1200px Master Asset
                </span>
              )}
            </div>

            {/* Controls */}
            <div className="flex items-center gap-2">
              <div className="hidden sm:flex items-center gap-1 bg-[#262626] rounded-lg p-1 border border-[#333333]">
                <button
                  type="button"
                  onClick={() => setLightboxZoom((z) => Math.max(1, z - 0.5))}
                  disabled={lightboxZoom <= 1}
                  className="p-1.5 text-zinc-300 hover:text-white disabled:opacity-30 disabled:cursor-not-allowed rounded"
                  title="Zoom Out"
                  aria-label="Zoom Out"
                >
                  <ZoomOut className="w-4 h-4" />
                </button>
                <span className="px-2 text-xs font-mono text-[#E1C755]">
                  {Math.round(lightboxZoom * 100)}%
                </span>
                <button
                  type="button"
                  onClick={() => setLightboxZoom((z) => Math.min(3, z + 0.5))}
                  disabled={lightboxZoom >= 3}
                  className="p-1.5 text-zinc-300 hover:text-white disabled:opacity-30 disabled:cursor-not-allowed rounded"
                  title="Zoom In"
                  aria-label="Zoom In"
                >
                  <ZoomIn className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setLightboxZoom(1)}
                  className="p-1.5 text-zinc-300 hover:text-white rounded ml-1 border-l border-[#404040]"
                  title="Reset Zoom"
                  aria-label="Reset Zoom"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                </button>
              </div>

              <button
                type="button"
                onClick={() => {
                  setIsLightboxOpen(false);
                  setLightboxZoom(1);
                }}
                className="p-2 text-zinc-400 hover:text-white hover:bg-[#262626] rounded-lg transition-colors cursor-pointer"
                title="Close Lightbox (Esc)"
                aria-label="Close Lightbox"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          {/* Central Image Canvas */}
          <div
            className="flex-1 overflow-auto flex items-center justify-center p-4 sm:p-8 relative"
            onClick={(e) => {
              if (e.target === e.currentTarget) {
                setIsLightboxOpen(false);
                setLightboxZoom(1);
              }
            }}
          >
            {galleryImages.length > 1 && (
              <>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    handlePrevImage();
                  }}
                  className="absolute left-3 sm:left-6 top-1/2 -translate-y-1/2 p-2.5 rounded-full bg-[#171717]/85 hover:bg-[#171717] text-white border border-[#333333] shadow-lg transition-colors cursor-pointer z-20"
                  aria-label="Previous lightbox image"
                  title="Previous image (Left Arrow)"
                >
                  <ChevronLeft className="w-5 h-5" />
                </button>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleNextImage();
                  }}
                  className="absolute right-3 sm:right-6 top-1/2 -translate-y-1/2 p-2.5 rounded-full bg-[#171717]/85 hover:bg-[#171717] text-white border border-[#333333] shadow-lg transition-colors cursor-pointer z-20"
                  aria-label="Next lightbox image"
                  title="Next image (Right Arrow)"
                >
                  <ChevronRight className="w-5 h-5" />
                </button>
              </>
            )}
            <div
              className="relative max-w-full max-h-full flex items-center justify-center transition-transform duration-200"
              style={{ transform: `scale(${lightboxZoom})` }}
              onClick={(e) => {
                e.stopPropagation();
                setLightboxZoom((z) => (z >= 2 ? 1 : z + 0.5));
              }}
            >
              <img
                src={hiResImage(selectedImage, selectedPrimaryKey)}
                alt={`${product.name} High Resolution View`}
                className="max-h-[75vh] max-w-[90vw] object-contain rounded-lg shadow-2xl bg-white p-4 cursor-zoom-in"
                loading="eager"
                decoding="async"
                fetchPriority="high"
                onError={(e) => {
                  const img = e.currentTarget;
                  if (img.dataset.fallback !== '1') {
                    fallbackToOriginal(selectedImage)(e);
                    return;
                  }
                  img.style.display = 'none';
                }}
              />
            </div>
          </div>

          {/* Bottom Bar Info */}
          <div
            className="px-4 sm:px-8 py-3 bg-[#171717]/90 border-t border-[#262626] flex items-center justify-between text-xs text-zinc-400 z-10"
            onClick={(e) => e.stopPropagation()}
          >
            <span>
              HSMLE INDIA Corporation · Verified Product Photography
              {galleryImages.length > 1 ? ` · Image ${safeIndex + 1} of ${galleryImages.length}` : ''}
            </span>
            <span className="hidden sm:inline font-mono text-[11px]">
              Click image to cycle zoom (100% → 150% → 200%) · Press Esc to close
            </span>
          </div>
        </div>
      )}
    </div>
  );
};
