import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  ChevronLeft, ChevronRight,
  ArrowRight, ShieldCheck, Mail
} from 'lucide-react';
import { useRfq } from '../../context/RfqContext';

export interface HeroSlideData {
  id: number;
  image: string;
  theme: string;
  eyebrow: string;
  headlineFirst: string;
  headlineGold: string;
  description: string;
  primaryCtaText: string;
  primaryCtaLink: string;
  secondaryCtaText: string;
  secondaryCtaLink?: string;
  isSecondaryRfq?: boolean;
  imagePosition: string;
  specsBadge: string;
}

export const HERO_SLIDES: HeroSlideData[] = [
  // SLIDE 1: image(20261125-084458).png — NEWLY SUPPLIED PRIMARY MACHINERY LINEUP
  {
    id: 1,
    image: '/images/hero/hero-lineup-precision-2026.webp',
    theme: 'Showroom Machinery Lineup',
    eyebrow: 'HSMLE INDIA | INDUSTRIAL ENGINEERING',
    headlineFirst: 'Engineering Precision. ',
    headlineGold: 'Building Excellence.',
    description: 'Advanced industrial machinery, material testing equipment and precision engineering solutions.',
    primaryCtaText: 'Explore Equipment',
    primaryCtaLink: '/products',
    secondaryCtaText: 'Contact Our Team',
    secondaryCtaLink: '/contact',
    isSecondaryRfq: false,
    imagePosition: 'object-contain object-center lg:object-cover lg:object-center',
    specsBadge: 'Complete Showroom Range · ISO 9001:2015 Works',
  },
  // SLIDE 2: hsmle-hardness-testers-lineup.jpg — 5 HARDNESS TESTERS LINEUP
  {
    id: 2,
    image: '/images/hero/hsmle-hardness-testers-lineup.webp',
    theme: 'Hardness Testing Systems',
    eyebrow: 'PRECISION HARDNESS METROLOGY',
    headlineFirst: 'Precision Testing. ',
    headlineGold: 'Reliable Performance.',
    description: 'Multi-scale Micro Vickers, touchscreen Rockwell, and heavy-duty Brinell hardness testing systems engineered for ASTM and ISO compliance.',
    primaryCtaText: 'Explore Hardness Testers',
    primaryCtaLink: '/products?category=hardness-testers',
    secondaryCtaText: 'Request a Quote',
    isSecondaryRfq: true,
    imagePosition: 'object-contain object-center sm:object-right',
    specsBadge: 'Closed-Loop Load Cell · ASTM E18 / ASTM E384',
  },
  // SLIDE 3: hsmle-abrasive-cutting-machine.jpg — HEAVY DUTY CUTTING MACHINE HCM-150
  {
    id: 3,
    image: '/images/hero/hsmle-abrasive-cutting-machine.webp',
    theme: 'Abrasive Cutting Machines',
    eyebrow: 'SPECIMEN SECTIONING & METALLOGRAPHY',
    headlineFirst: 'Burr-Free Sectioning. ',
    headlineGold: 'High-Torque Power.',
    description: 'Industrial abrasive cutting machines with heavy cast frames and recirculating cooling systems for metallographic preparation.',
    primaryCtaText: 'Explore Cutting Machines',
    primaryCtaLink: '/products?category=cutting-machines',
    secondaryCtaText: 'Request a Quote',
    isSecondaryRfq: true,
    imagePosition: 'object-contain object-center sm:object-right-bottom',
    specsBadge: 'Heavy Cast Construction · High-Torque Spindle',
  },
  // SLIDE 4: hsmle-profile-projector-optical.jpg — VERTICAL PROFILE PROJECTOR
  {
    id: 4,
    image: '/images/hero/hsmle-profile-projector-optical.webp',
    theme: 'Optical Metrology & Profile Projectors',
    eyebrow: 'NON-CONTACT OPTICAL METROLOGY',
    headlineFirst: 'Sub-Micron Accuracy. ',
    headlineGold: 'Optical Inspection.',
    description: 'High-precision vertical profile projectors with digital readout and multi-element projection lenses for 2D dimensional inspection.',
    primaryCtaText: 'Explore Profile Projectors',
    primaryCtaLink: '/products?category=profile-projectors',
    secondaryCtaText: 'Request a Quote',
    isSecondaryRfq: true,
    imagePosition: 'object-contain object-center sm:object-right',
    specsBadge: 'Multi-Lens Magnification · Digital DRO Readout',
  },
  // SLIDE 5: hero-showroom-lineup-2.jpg — SHOWROOM PRODUCTION FACILITY
  {
    id: 5,
    image: '/images/hero/hero-showroom-lineup-2.webp',
    theme: 'Complete Testing Portfolio',
    eyebrow: 'COMPLETE QUALITY CONTROL SOLUTIONS',
    headlineFirst: 'Advanced Equipment. ',
    headlineGold: 'Accurate Results.',
    description: 'Over 125 active machinery models across hardness testing, metallography, environmental simulation, and optical metrology.',
    primaryCtaText: 'View Complete Catalogue',
    primaryCtaLink: '/products',
    secondaryCtaText: 'Contact Our Team',
    secondaryCtaLink: '/contact',
    isSecondaryRfq: false,
    imagePosition: 'object-cover object-center sm:object-center',
    specsBadge: '125+ Active Models · Pan-India Industrial Supply',
  },
];

const normalizeSlideIndex = (value: string | null, totalSlides: number): number => {
  const parsed = Number.parseInt(value || '', 10);
  if (!Number.isFinite(parsed)) return 0;
  return ((parsed % totalSlides) + totalSlides) % totalSlides;
};

export const HeroCarousel: React.FC = () => {
  const { openRfqModal } = useRfq();
  const [searchParams] = useSearchParams();
  const urlSlide = searchParams.get('slide');
  const initialSlideIndex = normalizeSlideIndex(urlSlide, HERO_SLIDES.length);

  const [currentSlide, setCurrentSlide] = useState(initialSlideIndex);
  const [isPaused, setIsPaused] = useState(false);
  const [isTabHidden, setIsTabHidden] = useState(false);
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(false);

  const touchStartXRef = useRef<number | null>(null);
  const touchEndXRef = useRef<number | null>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const totalSlides = HERO_SLIDES.length;
  const slideDuration = 5500; // 5.5 seconds per slide

  // Preload only the next slide so the first render does not fetch the entire carousel.
  useEffect(() => {
    const nextIndex = (currentSlide + 1) % totalSlides;
    const img = new Image();
    img.src = HERO_SLIDES[nextIndex].image;
  }, [currentSlide, totalSlides]);

  // 2. URL parameter override support for direct testing (?slide=0..4)
  useEffect(() => {
    if (urlSlide !== null) {
      const idx = normalizeSlideIndex(urlSlide, totalSlides);
      setCurrentSlide(idx);
      setIsPaused(true);
    }
  }, [urlSlide, totalSlides]);

  // 3. Detect prefers-reduced-motion
  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    setPrefersReducedMotion(mq.matches);
    const handler = (e: MediaQueryListEvent) => setPrefersReducedMotion(e.matches);
    mq.addEventListener('change', handler);
    return () => mq.removeEventListener('change', handler);
  }, []);

  // 4. Inactive browser tab detection (pause auto-rotation when user switches tab)
  useEffect(() => {
    const handleVisibilityChange = () => {
      setIsTabHidden(document.hidden);
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => document.removeEventListener('visibilitychange', handleVisibilityChange);
  }, []);

  // Next / Prev slide handlers
  const nextSlide = useCallback(() => {
    setCurrentSlide((prev) => (prev + 1) % totalSlides);
  }, [totalSlides]);

  const prevSlide = useCallback(() => {
    setCurrentSlide((prev) => (prev - 1 + totalSlides) % totalSlides);
  }, [totalSlides]);

  // Reset timer on manual interaction
  const resetTimer = useCallback(() => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (!isPaused && !isTabHidden && !prefersReducedMotion) {
      timerRef.current = setInterval(() => {
        nextSlide();
      }, slideDuration);
    }
  }, [isPaused, isTabHidden, prefersReducedMotion, nextSlide, slideDuration]);

  // 5. Automatic Movement: changes hero image every 5.5 seconds
  useEffect(() => {
    if (isPaused || isTabHidden || prefersReducedMotion) {
      if (timerRef.current) {
        clearInterval(timerRef.current);
        timerRef.current = null;
      }
      return;
    }

    timerRef.current = setInterval(() => {
      nextSlide();
    }, slideDuration);

    return () => {
      if (timerRef.current) {
        clearInterval(timerRef.current);
        timerRef.current = null;
      }
    };
  }, [isPaused, isTabHidden, prefersReducedMotion, nextSlide, slideDuration, currentSlide]);

  // Manual navigation triggers
  const handlePrev = () => {
    prevSlide();
    resetTimer();
  };

  const handleNext = () => {
    nextSlide();
    resetTimer();
  };

  const handleGoTo = (index: number) => {
    setCurrentSlide(index);
    resetTimer();
  };

  const handleTogglePause = () => {
    setIsPaused((prev) => !prev);
  };

  // Keyboard navigation
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (document.activeElement?.tagName === 'INPUT' || document.activeElement?.tagName === 'TEXTAREA') return;
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        handlePrev();
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        handleNext();
      } else if (e.key === ' ') {
        e.preventDefault();
        handleTogglePause();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  });

  // Touch gesture handlers for mobile swipe
  const handleTouchStart = (e: React.TouchEvent) => {
    touchStartXRef.current = e.targetTouches[0].clientX;
    touchEndXRef.current = null;
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    touchEndXRef.current = e.targetTouches[0].clientX;
  };

  const handleTouchEnd = () => {
    if (!touchStartXRef.current || !touchEndXRef.current) return;
    const distance = touchStartXRef.current - touchEndXRef.current;
    if (distance > 50) {
      handleNext();
    } else if (distance < -50) {
      handlePrev();
    }
    touchStartXRef.current = null;
    touchEndXRef.current = null;
  };

  return (
    <section
      id="hero-carousel-section"
      aria-label="HSMLE Industrial Machinery Full-Screen Showcase"
      className="relative w-full h-[100svh] min-h-[560px] max-h-[860px] overflow-hidden bg-[#121316] select-none"
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
    >
      {/* =========================================================================
          SLIDES STACK WITH 1000MS SMOOTH CROSSFADE & PROPORTIONAL MACHINERY FRAMING
          ========================================================================= */}
      {HERO_SLIDES.map((slide, index) => {
        const isActive = index === currentSlide;

        return (
          <div
            key={slide.id}
            aria-hidden={!isActive}
            className={`absolute inset-0 w-full h-full transition-opacity duration-1000 ease-in-out ${isActive ? 'opacity-100 z-10 pointer-events-auto' : 'opacity-0 z-0 pointer-events-none'
              }`}
          >
            {/* Background Image Container */}
            <div className="absolute inset-0 w-full h-full overflow-hidden bg-[#121316]">
              {/* Subtle background industrial grid pattern */}
              <div className="absolute inset-0 industrial-grid opacity-[0.04] pointer-events-none z-0" />

              {/* Responsive machine photograph — Full machinery visible without cropping */}
              <img
                src={slide.image}
                alt={`${slide.theme} — ${slide.headlineFirst}${slide.headlineGold}`}
                className={`w-full h-full ${slide.imagePosition} filter contrast-[1.03] ${!prefersReducedMotion && isActive
                    ? 'scale-105 transition-transform duration-[6000ms] ease-out'
                    : 'scale-100 transition-transform duration-700 ease-out'
                  }`}
                loading={index === 0 ? 'eager' : 'lazy'}
                decoding="async"
                fetchPriority={index === 0 ? 'high' : 'auto'}
              />

              {/* Directional Negative Space Shadowing on Left (replaces opaque blurred panel) */}
              <div
                className="absolute inset-0 pointer-events-none z-1 bg-gradient-to-r from-black/90 via-black/55 sm:via-black/35 md:w-[54%] lg:w-[48%] to-transparent"
              />

              {/* Mobile-only Top Header & Text Backdrop (ensures text readability above machine on small screens) */}
              <div className="sm:hidden absolute top-0 left-0 right-0 h-[62%] bg-gradient-to-b from-[#121316] via-[#121316]/90 to-transparent pointer-events-none z-1" />

              {/* Top Header Protection Gradient (transparent header nav is always crisp) */}
              <div className="absolute top-0 left-0 right-0 h-24 bg-gradient-to-b from-black/75 via-black/25 to-transparent pointer-events-none z-1" />

              {/* Bottom Controls Protection Gradient */}
              <div className="absolute bottom-0 left-0 right-0 h-36 bg-gradient-to-t from-black/90 via-black/40 to-transparent pointer-events-none z-1" />
            </div>

            {/* =========================================================================
                SLIDE TEXT & EDITORIAL OVERLAY — PREVIOUS APPROVED LEFT POSITION
                (Oversized blurred card removed; text sits clean with directional shadow)
                ========================================================================= */}
            <div className="container-site relative z-10 h-full flex flex-col justify-end pt-28 sm:pt-32 md:pt-36 pb-28 sm:pb-32">
              <div className="max-w-xl lg:max-w-2xl space-y-3 sm:space-y-4 text-white rounded-2xl border border-white/10 bg-black/30 p-5 sm:p-7 backdrop-blur-[2px]">

                {/* Eyebrow & Category Tag */}
                <div className="flex items-center">
                  <span className="inline-flex items-center gap-2 text-[10px] sm:text-xs font-mono font-bold tracking-[0.14em] text-[#E1C755] uppercase">
                    <span className="w-2 h-2 rounded-full bg-[#E1C755] animate-pulse" />
                    <span>{slide.eyebrow}</span>
                  </span>
                </div>

                {/* Main Headline with Signature Gold Accents */}
                <h1 className="text-3xl sm:text-4xl lg:text-5xl font-black tracking-tight leading-[1.05] text-white drop-shadow-[0_2px_12px_rgba(0,0,0,0.9)]">
                  <span>{slide.headlineFirst}</span>
                  <br className="hidden sm:inline" />
                  <span className="text-[#E1C755] inline-block">{slide.headlineGold}</span>
                </h1>

                {/* Readable Description */}
                <p className="text-sm sm:text-base text-neutral-200 leading-relaxed font-normal max-w-lg drop-shadow-[0_1px_4px_rgba(0,0,0,0.9)]">
                  {slide.description}
                </p>

                {/* Primary & Secondary Action CTAs */}
                <div className="flex flex-wrap items-center gap-2.5 pt-1">
                  <Link
                    to={slide.primaryCtaLink}
                    className="btn btn-gold btn-md rounded-full px-5 sm:px-6 shadow-lg font-bold text-xs sm:text-sm tracking-wide hover:shadow-[0_0_25px_rgba(225,199,85,0.45)] transition-all flex items-center gap-2 group cursor-pointer"
                  >
                    <span>{slide.primaryCtaText}</span>
                    <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-1" />
                  </Link>

                  {slide.isSecondaryRfq ? (
                    <button
                      type="button"
                      onClick={() => openRfqModal()}
                      className="btn btn-outline btn-md rounded-full px-5 sm:px-6 font-bold text-xs sm:text-sm text-white bg-black/40 backdrop-blur-xs border-white/30 hover:bg-white hover:text-[#171717] hover:border-white transition-all cursor-pointer shadow-md"
                    >
                      {slide.secondaryCtaText}
                    </button>
                  ) : (
                    <Link
                      to={slide.secondaryCtaLink || '/contact'}
                      className="btn btn-outline btn-md rounded-full px-5 sm:px-6 font-bold text-xs sm:text-sm text-white bg-black/40 backdrop-blur-xs border-white/30 hover:bg-white hover:text-[#171717] hover:border-white transition-all cursor-pointer shadow-md flex items-center gap-1.5"
                    >
                      <Mail className="w-3.5 h-3.5 text-[#E1C755]" />
                      <span>{slide.secondaryCtaText}</span>
                    </Link>
                  )}

                </div>

                {/* Single trust signal keeps the hero informative without competing with the CTA. */}
                <div className="pt-1 text-[10.5px] sm:text-[11px] font-mono text-zinc-300 flex items-center gap-1.5">
                  <span className="flex items-center gap-1 text-white">
                    <ShieldCheck className="w-3.5 h-3.5 text-[#E1C755]" />
                    <span>ISO 9001:2015 Certified</span>
                  </span>
                </div>

              </div>
            </div>
          </div>
        );
      })}

      {/* =========================================================================
          PREVIOUS & NEXT ARROWS
          ========================================================================= */}
      <button
        type="button"
        onClick={handlePrev}
        onMouseEnter={() => setIsPaused(true)}
        onMouseLeave={() => setIsPaused(false)}
        aria-label="Previous slide"
        className="hidden sm:flex absolute left-4 sm:left-6 top-1/2 -translate-y-1/2 z-20 w-11 h-11 sm:w-13 sm:h-13 rounded-full bg-black/60 hover:bg-[#E1C755] text-white hover:text-[#171717] border border-white/20 hover:border-[#E1C755] items-center justify-center transition-all duration-200 shadow-xl backdrop-blur-xs cursor-pointer group"
      >
        <ChevronLeft className="w-6 h-6 transition-transform group-hover:-translate-x-0.5" />
      </button>

      <button
        type="button"
        onClick={handleNext}
        onMouseEnter={() => setIsPaused(true)}
        onMouseLeave={() => setIsPaused(false)}
        aria-label="Next slide"
        className="hidden sm:flex absolute right-4 sm:right-6 top-1/2 -translate-y-1/2 z-20 w-11 h-11 sm:w-13 sm:h-13 rounded-full bg-black/60 hover:bg-[#E1C755] text-white hover:text-[#171717] border border-white/20 hover:border-[#E1C755] items-center justify-center transition-all duration-200 shadow-xl backdrop-blur-xs cursor-pointer group"
      >
        <ChevronRight className="w-6 h-6 transition-transform group-hover:translate-x-0.5" />
      </button>

      {/* =========================================================================
          BOTTOM DOCK: 5 SLIDE INDICATOR DOTS & PLAY/PAUSE CONTROLS
          ========================================================================= */}
      <div
        className="absolute bottom-5 sm:bottom-8 left-0 right-0 z-20"
        onMouseEnter={() => setIsPaused(true)}
        onMouseLeave={() => setIsPaused(false)}
      >
        <div className="container-site flex items-center justify-between gap-3">

          {/* Slide Indicator Buttons / Dots */}
          <div className="flex items-center gap-2 sm:gap-2.5 overflow-x-auto no-scrollbar py-1">
            {HERO_SLIDES.map((slide, idx) => {
              const isActive = idx === currentSlide;
              return (
                <button
                  key={slide.id}
                  type="button"
                  onClick={() => handleGoTo(idx)}
                  className={`relative flex items-center gap-2 px-3 py-1.5 rounded-full text-xs transition-all cursor-pointer ${isActive
                      ? 'bg-black/85 text-white border border-[#E1C755] shadow-lg ring-1 ring-[#E1C755]/40'
                      : 'bg-black/55 text-zinc-400 hover:text-white border border-white/10 hover:border-white/30'
                    }`}
                  aria-label={`Go to slide ${idx + 1}: ${slide.theme}`}
                  aria-current={isActive ? 'true' : 'false'}
                >
                  <span className={`font-mono text-[11px] font-bold ${isActive ? 'text-[#E1C755]' : 'text-zinc-500'}`}>
                    0{idx + 1}
                  </span>
                  <span className="hidden sm:inline font-semibold text-[11px] tracking-tight">
                    {slide.theme.split(' ')[0]}
                  </span>
                  {isActive && (
                    <span className="w-1.5 h-1.5 rounded-full bg-[#E1C755] shrink-0 animate-ping" />
                  )}
                </button>
              );
            })}
          </div>

        </div>
      </div>
    </section>
  );
};

// Aliases for seamless imports across components
export const FullScreenHero = HeroCarousel;
export default HeroCarousel;
