import React, { useState, useEffect, useCallback } from 'react';
import { ChevronLeft, ChevronRight, ShieldCheck } from 'lucide-react';

interface FacilitySlide {
  image: string;
  alt: string;
  eyebrow: string;
  title: string;
  subtitle: string;
  objectPosition?: string;
}

const FACILITY_SLIDES: FacilitySlide[] = [
  {
    image: '/images/facility/values-machining-bay.jpg',
    alt: 'HSMLE Precision Tooling, Lathe Machining & Welding Works at Ghaziabad',
    eyebrow: 'PRECISION TOOLING & MACHINING WORKS',
    title: 'In-House Lathe Turning, Grinding & Assembly Floor',
    subtitle: 'Khasra No. 1250, Near Morta Bijli Ghar, Pillar No. 663, Meerut Road, Ghaziabad-201003, Uttar Pradesh',
    objectPosition: 'object-center',
  },
  {
    image: '/images/facility/values-fabrication-bay.jpg',
    alt: 'HSMLE Heavy Structural Frame Fabrication & MIG/TIG Welding Bay',
    eyebrow: 'HEAVY STRUCTURAL FABRICATION BAY',
    title: 'Rigid Steel Chassis Engineering & Precision Frame Welding',
    subtitle: 'Stress-relieved frames built for 24/7 industrial test operations',
    objectPosition: 'object-center',
  },
  {
    image: '/images/hero/hero-showroom-dark.jpg?v=3',
    alt: 'HSMLE Metrology Calibration & Pre-Dispatch Machinery Lineup',
    eyebrow: 'METROLOGY CALIBRATION & QA FLOOR',
    title: 'Pre-Dispatch Load Cell Verification & Optical Calibration',
    subtitle: 'Every unit inspected to ASTM, ISO, IS, and DIN tolerances',
    objectPosition: 'object-center',
  },
  {
    image: '/images/hero/hero-showroom-lineup.jpg',
    alt: 'HSMLE Final Assembly & Equipment Dispatch Floor',
    eyebrow: 'FINAL ASSEMBLY & DISPATCH BAY',
    title: 'Factory-Tested Equipment Ready for Pan-India Commissioning',
    subtitle: 'Complete metallography, hardness testing & corrosion systems',
    objectPosition: 'object-center',
  },
];

const SLIDE_INTERVAL_MS = 3500;

export const ValuesFacilityCarousel: React.FC = () => {
  const [activeIndex, setActiveIndex] = useState(0);
  const total = FACILITY_SLIDES.length;

  const goToNext = useCallback(() => {
    setActiveIndex((prev) => (prev + 1) % total);
  }, [total]);

  const goToPrev = useCallback(() => {
    setActiveIndex((prev) => (prev - 1 + total) % total);
  }, [total]);

  // Continuous automatic shifting every 3.5 seconds; resets cleanly after manual navigation
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setActiveIndex((prev) => (prev + 1) % total);
    }, SLIDE_INTERVAL_MS);
    return () => window.clearTimeout(timer);
  }, [activeIndex, total]);

  const current = FACILITY_SLIDES[activeIndex];

  return (
    <div
      className="relative rounded-2xl overflow-hidden border border-[#333333] hover:border-[#E1C755]/60 transition-colors h-[300px] sm:h-[380px] lg:h-[430px] bg-[#111214] shadow-2xl group"
      aria-roledescription="carousel"
      aria-label="HSMLE Ghaziabad Works Facility Showcase"
    >
      {/* Horizontal Sliding Track */}
      <div
        className="flex h-full w-full transition-transform duration-700 ease-in-out will-change-transform"
        style={{ transform: `translateX(-${activeIndex * 100}%)` }}
      >
        {FACILITY_SLIDES.map((slide, idx) => (
          <div
            key={slide.image}
            className="relative h-full w-full shrink-0"
            aria-hidden={idx !== activeIndex}
          >
            <img
              src={slide.image}
              alt={slide.alt}
              className={`w-full h-full object-cover ${slide.objectPosition || 'object-center'} brightness-[0.96] contrast-[1.03]`}
              loading={idx === 0 ? 'eager' : 'lazy'}
              decoding="async"
            />
          </div>
        ))}
      </div>

      {/* Refined Bottom Gradient Scrim — Keeps Upper Photo Bright & Crisp */}
      <div className="absolute inset-0 z-20 bg-gradient-to-t from-[#111214]/95 via-[#111214]/25 to-transparent pointer-events-none" />

      {/* Top Overlay Bar: Slide Counter & ISO Certification Pill */}
      <div className="absolute top-4 left-4 right-4 sm:top-5 sm:left-5 sm:right-5 z-30 flex items-center justify-between gap-3 pointer-events-none">
        <div className="inline-flex items-center gap-2 bg-[#171717]/85 backdrop-blur-md text-white text-[11px] font-mono font-bold px-3 py-1.5 rounded-full border border-white/15 shadow-md">
          <span className="w-2 h-2 rounded-full bg-[#E1C755] animate-pulse" />
          <span className="text-[#E1C755]">{String(activeIndex + 1).padStart(2, '0')}</span>
          <span className="text-neutral-500">/</span>
          <span className="text-neutral-300">{String(total).padStart(2, '0')}</span>
          <span className="hidden sm:inline text-neutral-400 font-sans font-semibold ml-1">
            · Meerut Road Works Live Floor
          </span>
        </div>

        <span className="inline-flex items-center gap-1.5 text-xs font-black bg-[#E1C755] text-[#171717] px-3.5 py-1.5 rounded-full shadow-lg">
          <ShieldCheck className="w-3.5 h-3.5 text-[#171717]" />
          <span>ISO 9001:2015 Works</span>
        </span>
      </div>

      {/* Bottom Caption & Controls Bar */}
      <div className="absolute bottom-4 left-4 right-4 sm:bottom-6 sm:left-6 sm:right-6 z-30 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1 max-w-2xl">
          <span className="text-[10.5px] sm:text-[11px] font-mono font-bold uppercase tracking-widest text-[#E1C755] block">
            {current.eyebrow}
          </span>
          <h3 className="text-lg sm:text-2xl font-black text-white tracking-tight leading-snug drop-shadow-sm">
            {current.title}
          </h3>
          <p className="text-xs text-neutral-300 font-medium">
            {current.subtitle}
          </p>
        </div>

        {/* Navigation Arrows + Slide Indicators */}
        <div className="flex items-center gap-3 self-start sm:self-end shrink-0">
          <div className="flex items-center gap-1.5 bg-[#171717]/80 backdrop-blur-md px-2.5 py-1.5 rounded-full border border-white/15">
            {FACILITY_SLIDES.map((s, idx) => (
              <button
                key={s.image}
                type="button"
                onClick={() => setActiveIndex(idx)}
                aria-label={`View facility slide ${idx + 1}: ${s.title}`}
                aria-current={idx === activeIndex ? 'true' : undefined}
                className={`h-1.5 rounded-full transition-all duration-300 cursor-pointer ${
                  idx === activeIndex
                    ? 'w-7 bg-[#E1C755]'
                    : 'w-2 bg-white/35 hover:bg-white/65'
                }`}
              />
            ))}
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={goToPrev}
              aria-label="Previous facility slide"
              className="w-8 h-8 rounded-full bg-[#171717]/85 hover:bg-[#E1C755] text-white hover:text-[#171717] border border-white/20 hover:border-[#E1C755] flex items-center justify-center transition-colors backdrop-blur-md cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={goToNext}
              aria-label="Next facility slide"
              className="w-8 h-8 rounded-full bg-[#171717]/85 hover:bg-[#E1C755] text-white hover:text-[#171717] border border-white/20 hover:border-[#E1C755] flex items-center justify-center transition-colors backdrop-blur-md cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Bottom Slide Progress Track */}
      <div className="absolute bottom-0 left-0 right-0 h-1 bg-white/10 z-30">
        <div
          className="h-full bg-[#E1C755] transition-all duration-500 ease-out"
          style={{ width: `${((activeIndex + 1) / total) * 100}%` }}
        />
      </div>
    </div>
  );
};
