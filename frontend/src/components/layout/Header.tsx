import React, { useState, useEffect } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import {
  Phone, Mail, MapPin, Search, ShoppingBag,
  Layers, ChevronDown, Menu, X, ShieldCheck, ArrowRight, MessageCircle
} from 'lucide-react';
import { useRfq } from '../../context/RfqContext';
import { api } from '../../services/api';
import { CategoryGroup } from '../../types';

interface HeaderProps {
  onOpenSearch: () => void;
}

export const Header: React.FC<HeaderProps> = ({ onOpenSearch }) => {
  const location = useLocation();
  const { basketCount, openRfqModal, compareList } = useRfq();
  const [groups, setGroups] = useState<CategoryGroup[]>([]);
  const [whatsappNumber, setWhatsappNumber] = useState<string>('');
  const [isMegaMenuOpen, setIsMegaMenuOpen] = useState(false);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [isScrolled, setIsScrolled] = useState(false);

  const isHome = location.pathname === '/';
  const isTransparent = isHome && !isScrolled && !isMobileMenuOpen;

  useEffect(() => {
    api.getCategoryGroups()
      .then(setGroups)
      .catch((err) => console.error("Error loading groups in header:", err));
    api.getCompanyInfo()
      .then((info) => {
        if (info.whatsapp_number) {
          setWhatsappNumber(info.whatsapp_number);
        }
      })
      .catch(() => {});
  }, []);

  // Listen to window scroll for transparent-to-solid transition on homepage
  useEffect(() => {
    if (!isHome) {
      setIsScrolled(true);
      return;
    }
    const handleScroll = () => {
      setIsScrolled(window.scrollY > 25);
    };
    handleScroll();
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, [isHome]);

  // Close menus on navigation
  useEffect(() => {
    setIsMobileMenuOpen(false);
    setIsMegaMenuOpen(false);
  }, [location.pathname, location.search]);

  const totalCategories = groups.reduce((n, g) => n + g.categories.length, 0);
  const isProductsActive = location.pathname.startsWith('/products');

  const navLinkClass = ({ isActive }: { isActive: boolean }) =>
    `relative px-3.5 py-2 text-[13px] font-semibold tracking-tight transition-all duration-150 ${
      isActive
        ? `${isTransparent ? 'text-white' : 'text-[#171717]'} font-bold after:content-[""] after:absolute after:bottom-0 after:left-3 after:right-3 after:h-[2px] after:bg-[#E1C755]`
        : isTransparent
        ? 'text-zinc-200 hover:text-[#E1C755] hover:bg-white/10 rounded'
        : 'text-[#525252] hover:text-[#171717] hover:bg-[#F5F4F0] rounded'
    }`;

  return (
    <header
      className={`z-40 transition-all duration-300 ${
        isHome ? 'fixed top-0 left-0 right-0' : 'sticky top-0'
      } ${
        isTransparent
          ? 'bg-gradient-to-b from-black/85 via-black/55 to-transparent border-b border-white/10 text-white backdrop-blur-xs'
          : 'bg-white/95 backdrop-blur-md border-b border-[#E5E5E5] text-[#171717] shadow-xs'
      }`}
    >
      {/* Formexa-inspired Industrial Hazard Stripe Accent */}
      <div className="h-1 hazard-stripes w-full" aria-hidden="true"></div>

      {/* 1. Technical Utility Bar */}
      <div
        className={`border-b text-[11px] transition-colors duration-300 ${
          isTransparent
            ? 'bg-black/35 border-white/10 text-zinc-300'
            : 'bg-[#F5F4F0] border-[#E5E5E5] text-[#525252]'
        }`}
      >
        <div className="container-site flex flex-wrap items-center justify-between gap-x-4 gap-y-1 py-1.5">
          <div className="flex items-center gap-4">
            <span
              className={`flex items-center font-bold tracking-tight ${
                isTransparent ? 'text-white' : 'text-[#171717]'
              }`}
            >
              <ShieldCheck className="w-3.5 h-3.5 mr-1 text-[#E1C755] stroke-[2.5]" />
              ISO 9001:2015 Certified
            </span>
            <span
              className={`hidden md:flex items-center ${
                isTransparent ? 'text-zinc-300' : 'text-[#525252]'
              }`}
            >
              <MapPin
                className={`w-3 h-3 mr-1 ${
                  isTransparent ? 'text-[#E1C755]' : 'text-[#777777]'
                }`}
              />
              Ghaziabad Works (Meerut Road) &amp; Registered Office
            </span>
            <span
              className={`hidden xl:inline font-medium ${
                isTransparent ? 'text-zinc-400' : 'text-[#777777]'
              }`}
            >
              Verified: IndiaMART 4.3/5 · TradeIndia 4.0/5
            </span>
          </div>

          <div className="flex items-center gap-4 font-medium">
            {whatsappNumber && (
              <a
                href={`https://wa.me/${whatsappNumber}?text=${encodeURIComponent(
                  'Hello HSMLE, I would like to enquire about your industrial testing instruments'
                )}`}
                target="_blank"
                rel="noopener noreferrer"
                className={`hidden sm:flex items-center font-semibold transition-colors ${
                  isTransparent
                    ? 'text-white hover:text-[#E1C755]'
                    : 'text-[#171717] hover:text-[#8A7216]'
                }`}
                title="Chat directly with HSMLE Sales on WhatsApp"
              >
                <MessageCircle
                  className={`w-3.5 h-3.5 mr-1 ${
                    isTransparent ? 'text-[#E1C755]' : 'text-[#171717]'
                  }`}
                />
                WhatsApp
              </a>
            )}
            <a
              href="tel:+917065367774"
              className={`flex items-center font-bold transition-colors ${
                isTransparent
                  ? 'text-white hover:text-[#E1C755]'
                  : 'text-[#171717] hover:text-[#8A7216]'
              }`}
            >
              <Phone
                className={`w-3 h-3 mr-1 ${
                  isTransparent ? 'text-[#E1C755]' : 'text-[#171717]'
                }`}
              />
              +91 7065367774
              <span
                className={`hidden sm:inline font-normal ml-1 ${
                  isTransparent ? 'text-zinc-400' : 'text-[#777777]'
                }`}
              >
                (Sales Desk)
              </span>
            </a>
            <a
              href="mailto:info@hsmleindia.com"
              className={`hidden md:flex items-center transition-colors ${
                isTransparent
                  ? 'text-zinc-300 hover:text-white'
                  : 'text-[#525252] hover:text-[#171717]'
              }`}
            >
              <Mail
                className={`w-3 h-3 mr-1 ${
                  isTransparent ? 'text-zinc-400' : 'text-[#777777]'
                }`}
              />
              info@hsmleindia.com
            </a>
            <Link
              to="/admin"
              className={`hidden sm:inline transition-colors text-[10px] font-bold uppercase tracking-wider ${
                isTransparent
                  ? 'text-zinc-400 hover:text-[#E1C755]'
                  : 'text-[#777777] hover:text-[#171717]'
              }`}
            >
              Staff Portal
            </Link>
          </div>
        </div>
      </div>

      {/* 2. Main Navigation Bar */}
      <div className="container-site flex items-center justify-between gap-4 py-3">
        {/* Brand / Logo */}
        <Link to="/" className="flex items-center gap-3 shrink-0 group" aria-label="HSMLE INDIA — Home">
          <div
            className={`relative flex items-center justify-center p-1 rounded border transition-colors shadow-2xs ${
              isTransparent
                ? 'bg-white/95 border-white/30 group-hover:border-[#E1C755]'
                : 'bg-white border-[#E5E5E5] group-hover:border-[#E1C755]'
            }`}
          >
            <img
              src="/images/brand/hsmle-logo.png"
              alt="HSMLE INDIA logo"
              width={44}
              height={44}
              className="h-9 sm:h-10 w-auto object-contain"
              onError={(e) => {
                (e.target as HTMLElement).style.display = 'none';
              }}
            />
          </div>
          <div className="leading-tight">
            <div className="flex items-center gap-1.5">
              <span
                className={`block text-lg sm:text-xl font-extrabold tracking-tight transition-colors ${
                  isTransparent ? 'text-white' : 'text-[#171717]'
                }`}
              >
                HSMLE INDIA
              </span>
              <span className="inline-block w-1.5 h-1.5 rounded-full bg-[#E1C755]"></span>
            </div>
            <span
              className={`hidden sm:block text-[10.5px] font-medium tracking-tight transition-colors ${
                isTransparent ? 'text-zinc-300' : 'text-[#525252]'
              }`}
            >
              Precision Material Testing &amp; Metrology Equipment
            </span>
          </div>
        </Link>

        {/* Desktop Primary Navigation */}
        <nav className="hidden lg:flex items-center gap-1" aria-label="Primary">
          <NavLink to="/" end className={navLinkClass}>
            Home
          </NavLink>

          {/* MegaMenu Trigger */}
          <div
            className="relative"
            onMouseEnter={() => setIsMegaMenuOpen(true)}
            onMouseLeave={() => setIsMegaMenuOpen(false)}
          >
            <Link
              to="/products"
              className={`px-3.5 py-2 text-[13px] font-semibold tracking-tight rounded flex items-center transition-colors ${
                isProductsActive
                  ? isTransparent
                    ? 'text-white font-bold bg-white/15'
                    : 'text-[#171717] font-bold bg-[#F5F4F0]'
                  : isTransparent
                  ? 'text-zinc-200 hover:text-[#E1C755] hover:bg-white/10'
                  : 'text-[#525252] hover:text-[#171717] hover:bg-[#F5F4F0]'
              }`}
              aria-haspopup="true"
              aria-expanded={isMegaMenuOpen}
              onFocus={() => setIsMegaMenuOpen(true)}
            >
              Equipment Catalogue
              <ChevronDown
                className={`w-3.5 h-3.5 ml-1 transition-transform duration-200 ${
                  isMegaMenuOpen ? 'rotate-180 text-[#E1C755]' : isTransparent ? 'text-zinc-300' : 'text-[#777777]'
                }`}
              />
            </Link>

            {isMegaMenuOpen && (
              <div className="absolute top-full left-1/2 -translate-x-1/2 pt-2 z-50">
                <div className="w-[840px] bg-white border border-[#E5E5E5] rounded-lg shadow-2xl animate-fadeIn overflow-hidden text-[#171717]">
                  <div className="bg-[#171717] text-white px-6 py-2.5 flex items-center justify-between border-b border-[#262626]">
                    <div className="flex items-center gap-2">
                      <span className="w-1.5 h-1.5 rounded-full bg-[#E1C755]"></span>
                      <span className="text-[11px] font-bold uppercase tracking-wider text-white">
                        Standardized Machinery Divisions
                      </span>
                    </div>
                    <span className="text-[11px] text-[#A3A3A3]">
                      ASTM · ISO · IS · DIN Compliant Systems
                    </span>
                  </div>

                  <div className="grid grid-cols-3 gap-x-6 gap-y-5 p-6 bg-white">
                    {groups.map((grp) => (
                      <div key={grp.slug} className="space-y-1.5">
                        <Link
                          to={`/products?group=${grp.slug}`}
                          className="block text-[12.5px] font-bold text-[#171717] hover:text-[#8A7216] pb-1 border-b border-[#E5E5E5] transition-colors"
                        >
                          {grp.name}
                        </Link>
                        <ul className="space-y-0.5">
                          {grp.categories.map((c) => (
                            <li key={c.slug}>
                              <Link
                                to={`/products?category=${c.slug}`}
                                className="flex items-center justify-between gap-2 rounded px-2 py-1 text-[12px] text-[#525252] hover:bg-[#F5F4F0] hover:text-[#171717] transition-colors"
                              >
                                <span className="truncate">{c.name}</span>
                                <span className="text-[10px] font-mono text-[#8C8C8C] bg-[#F5F4F0] px-1.5 py-0.2 rounded">
                                  {c.product_count}
                                </span>
                              </Link>
                            </li>
                          ))}
                        </ul>
                      </div>
                    ))}
                  </div>

                  <div className="flex items-center justify-between bg-[#F5F4F0] border-t border-[#E5E5E5] px-6 py-3">
                    <span className="text-xs text-[#525252]">
                      Full verified manufacturer catalogue: <strong className="text-[#171717]">224 machines</strong> with approved technical specifications
                    </span>
                    <Link
                      to="/products"
                      className="text-xs font-bold text-[#171717] hover:text-[#8A7216] flex items-center transition-colors"
                    >
                      Browse All {totalCategories || 19} Divisions
                      <ArrowRight className="w-3.5 h-3.5 ml-1 text-[#E1C755]" />
                    </Link>
                  </div>
                </div>
              </div>
            )}
          </div>

          <NavLink to="/about-us" className={navLinkClass}>
            About Us
          </NavLink>
          <NavLink to="/projects" className={navLinkClass}>
            Projects
          </NavLink>
          <NavLink to="/contact" className={navLinkClass}>
            Contact &amp; Works
          </NavLink>
        </nav>

        {/* Actions & Utilities */}
        <div className="flex items-center gap-2 sm:gap-2.5">
          {/* Search Trigger */}
          <button
            type="button"
            onClick={onOpenSearch}
            className={`flex items-center gap-2 rounded-md border px-2.5 py-1.5 text-xs transition-colors ${
              isTransparent
                ? 'bg-white/10 border-white/20 text-white hover:bg-white/20 hover:border-white/40'
                : 'border-[#E5E5E5] bg-[#F5F4F0] text-[#525252] hover:border-[#171717] hover:text-[#171717]'
            }`}
            title="Search Products (Ctrl+K or /)"
            aria-label="Search products"
          >
            <Search className={`w-3.5 h-3.5 ${isTransparent ? 'text-[#E1C755]' : 'text-[#171717]'}`} />
            <span className={`hidden sm:inline ${isTransparent ? 'text-zinc-200' : 'text-[#777777]'}`}>Search</span>
            <kbd
              className={`hidden md:inline text-[9px] font-mono border px-1 py-0.2 rounded ${
                isTransparent
                  ? 'bg-black/40 text-zinc-300 border-white/20'
                  : 'bg-white text-[#777777] border-[#E5E5E5]'
              }`}
            >
              /
            </kbd>
          </button>

          {/* Compare Count */}
          <Link
            to="/compare"
            className={`hidden sm:flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-semibold border transition-colors ${
              isTransparent
                ? 'bg-white/10 border-white/20 text-white hover:bg-white/20'
                : 'border-[#E5E5E5] bg-white text-[#171717] hover:bg-[#F5F4F0]'
            }`}
            title="Compare Selected Machines"
          >
            <Layers className={`w-3.5 h-3.5 ${isTransparent ? 'text-[#E1C755]' : 'text-[#171717]'}`} />
            <span className="hidden md:inline">Compare</span>
            {compareList.length > 0 && (
              <span className="bg-[#171717] text-[#E1C755] border border-[#333333] text-[10px] font-bold px-1.5 py-0.2 rounded-full">
                {compareList.length}
              </span>
            )}
          </Link>

          {/* RFQ Basket */}
          <button
            type="button"
            onClick={() => openRfqModal()}
            className={`relative flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-semibold border transition-colors cursor-pointer ${
              isTransparent
                ? 'bg-white/10 border-white/20 text-white hover:bg-white/20 hover:border-white/40'
                : 'bg-white hover:bg-[#F5F4F0] text-[#171717] border-[#E5E5E5] hover:border-[#171717]'
            }`}
            title="View Multi-Product Quotation Basket"
          >
            <ShoppingBag className={`w-3.5 h-3.5 ${isTransparent ? 'text-[#E1C755]' : 'text-[#171717]'}`} />
            <span className="hidden md:inline">RFQ Basket</span>
            <span
              className={`text-[10px] font-bold px-1.5 rounded-full min-w-[18px] leading-[18px] text-center transition-colors ${
                basketCount > 0
                  ? 'bg-[#E1C755] text-[#171717]'
                  : isTransparent
                  ? 'bg-white/20 text-zinc-300'
                  : 'bg-[#F5F4F0] text-[#777777]'
              }`}
            >
              {basketCount}
            </span>
          </button>

          {/* Phone Quick Call Pill */}
          <a
            href="tel:+917065367774"
            className={`hidden xl:inline-flex items-center gap-1.5 text-xs font-bold px-3 py-1.5 rounded-full border transition-colors shadow-2xs ${
              isTransparent
                ? 'bg-white/10 text-white border-white/20 hover:bg-white/20'
                : 'bg-[#F5F4F0] text-[#171717] border-[#E5E5E5] hover:bg-white'
            }`}
            title="Call HSMLE Sales Desk directly"
          >
            <Phone className="w-3.5 h-3.5 text-[#E1C755]" />
            <span>+91 7065367774</span>
          </a>

          {/* Signature Gold Request Quote CTA */}
          <button
            type="button"
            onClick={() => openRfqModal()}
            className="btn btn-gold text-xs font-bold px-3.5 py-2 rounded-md shadow-xs flex items-center shrink-0"
          >
            Request a Quote
          </button>

          {/* Mobile Menu Button */}
          <button
            type="button"
            onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
            className={`lg:hidden p-2 rounded-md transition-colors ${
              isTransparent
                ? 'text-white hover:bg-white/10'
                : 'text-[#525252] hover:text-[#171717] hover:bg-[#F5F4F0]'
            }`}
            aria-label="Toggle navigation menu"
            aria-expanded={isMobileMenuOpen}
          >
            {isMobileMenuOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
          </button>
        </div>
      </div>

      {/* 3. Mobile Navigation Drawer */}
      {isMobileMenuOpen && (
        <div className="lg:hidden bg-white border-b border-[#E5E5E5] px-4 py-4 space-y-4 animate-fadeIn shadow-lg text-[#171717]">
          <nav className="flex flex-col space-y-1">
            <NavLink
              to="/"
              end
              className={({ isActive }) =>
                `px-3 py-2 text-sm font-semibold rounded ${
                  isActive ? 'bg-[#F5F4F0] text-[#171717] font-bold' : 'text-[#525252]'
                }`
              }
            >
              Home
            </NavLink>
            <NavLink
              to="/products"
              className={({ isActive }) =>
                `px-3 py-2 text-sm font-semibold rounded ${
                  isActive ? 'bg-[#F5F4F0] text-[#171717] font-bold' : 'text-[#525252]'
                }`
              }
            >
              Equipment Catalogue ({totalCategories} Divisions)
            </NavLink>
            <NavLink
              to="/about-us"
              className={({ isActive }) =>
                `px-3 py-2 text-sm font-semibold rounded ${
                  isActive ? 'bg-[#F5F4F0] text-[#171717] font-bold' : 'text-[#525252]'
                }`
              }
            >
              About Us &amp; Manufacturing
            </NavLink>
            <NavLink
              to="/projects"
              onClick={() => setIsMobileMenuOpen(false)}
              className={({ isActive }) =>
                `px-3 py-2 text-sm font-semibold rounded ${
                  isActive ? 'bg-[#F5F4F0] text-[#171717] font-bold' : 'text-[#525252]'
                }`
              }
            >
              Projects &amp; Infrastructure
            </NavLink>
            <NavLink
              to="/contact"
              className={({ isActive }) =>
                `px-3 py-2 text-sm font-semibold rounded ${
                  isActive ? 'bg-[#F5F4F0] text-[#171717] font-bold' : 'text-[#525252]'
                }`
              }
            >
              Contact &amp; Meerut Road Works
            </NavLink>
            <Link
              to="/admin"
              className="px-3 py-2 text-sm font-bold text-[#8A7216] uppercase tracking-wider"
            >
              Staff Portal Access
            </Link>
          </nav>

          <div className="pt-3 border-t border-[#E5E5E5] space-y-2 text-xs text-[#525252]">
            <div className="flex items-center justify-between">
              <span>Direct Sales Desk:</span>
              <a href="tel:+917065367774" className="font-bold text-[#171717]">
                +91 7065367774
              </a>
            </div>
            {whatsappNumber && (
              <div className="flex items-center justify-between">
                <span>Official WhatsApp:</span>
                <a
                  href={`https://wa.me/${whatsappNumber}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-bold text-[#8A7216]"
                >
                  +{whatsappNumber}
                </a>
              </div>
            )}
            <div className="flex items-center justify-between">
              <span>Corporate Email:</span>
              <a href="mailto:info@hsmleindia.com" className="font-semibold text-[#171717]">
                info@hsmleindia.com
              </a>
            </div>
          </div>
        </div>
      )}
    </header>
  );
};
