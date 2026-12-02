import React from 'react';
import { Link } from 'react-router-dom';
import { ShieldCheck, ArrowRight, CheckCircle2 } from 'lucide-react';

interface ValuePillar {
  id: string;
  number: string;
  title: string;
  tagline: string;
  image: string;
  imageAlt: string;
  description: string;
  keyPoints: string[];
  specsTag: string;
  exploreLink: string;
}

const MANUFACTURING_VALUES: ValuePillar[] = [
  {
    id: 'excellence',
    number: '01',
    title: 'Manufacturing Excellence',
    tagline: 'Heavy-Duty Mechanical Rigidity & Precision Cutting',
    image: '/images/hero/hsmle-values-precision-lineup.png',
    imageAlt: 'HSMLE Manufacturing Excellence — Precision hardness tester, metallurgical microscopes, and notch broaching machine lineup',
    description: 'Every cutting, polishing, and examination system is engineered with cast-iron stability, precision optics, and sealed electrical compartments to withstand demanding metallurgical shop-floor workloads with sub-micron repeatability.',
    keyPoints: [
      'Multi-scale hardness testers with closed-loop force feedback',
      'High-resolution inverted metallurgical and stereo zoom microscopes',
      'Engineered in Ghaziabad strictly to ASTM and ISO metallography standards'
    ],
    specsTag: 'Rockwell · Metallography · Notch Broaching',
    exploreLink: '/products?category=hardness-testers'
  },
  {
    id: 'precision',
    number: '02',
    title: 'Engineering Precision',
    tagline: 'Sub-Micron Calibration & Closed-Loop Load Application',
    image: '/images/hero/hsmle-hardness-testers-lineup.jpg?v=2',
    imageAlt: 'HSMLE Engineering Precision — Rockwell, Brinell and Vickers hardness testing systems lineup',
    description: 'Accurate mechanical force application and precision optics across our complete hardness testing and metallurgical inspection systems. Designed for repeatable, traceable material characterization across metals and alloys.',
    keyPoints: [
      'Closed-loop force feedback with micro-indentation measurement',
      'Direct-reading Rockwell, Brinell and Vickers hardness testing',
      'ASTM E18, ASTM E384 and ISO 6507 compliance'
    ],
    specsTag: 'Hardness Testers & Metrology Lineup',
    exploreLink: '/products?category=hardness-testers'
  },
  {
    id: 'commitment',
    number: '03',
    title: 'Quality Commitment',
    tagline: 'ISO 9001:2015 Certified Manufacturing & Pre-Dispatch QC',
    image: '/images/facility/machine-shop.jpg',
    imageAlt: 'HSMLE INDIA Corporation manufacturing works on Meerut Road, Ghaziabad',
    description: 'Operating from Khasra No. 1250, Near Morta Bijli Ghar, Pillar No. 663, Meerut Road, Ghaziabad-201003 and our registered facilities in Ghaziabad, UP, all machinery is subjected to comprehensive multi-stage electrical testing, mechanical alignment, and documented pre-dispatch inspection.',
    keyPoints: [
      'ISO 9001:2015 certified quality management processes',
      'Full factory operational pre-testing prior to customer delivery',
      'Direct manufacturer technical support, installation and spares'
    ],
    specsTag: 'Ghaziabad Works · Meerut Road',
    exploreLink: '/about-us'
  },
  {
    id: 'capability',
    number: '04',
    title: 'Industrial Capability',
    tagline: '125+ Equipment Models for Indian Infrastructure',
    image: '/images/hero/hero-showroom-lineup-2.jpg?v=3',
    imageAlt: 'HSMLE Industrial Capability — Plant floor lineup of precision testing machinery',
    description: 'A comprehensive catalogue of over 125 active machinery models serving automotive Tier-1 suppliers, defense laboratories, aerospace contractors, and metallurgy foundries across India.',
    keyPoints: [
      'Complete sample preparation, corrosion, UTM, and metrology solutions',
      'ASTM B117 & ISO 9227 compliant salt spray environmental chambers',
      'Centralized equipment service and quotation desk (+91 7065367774)'
    ],
    specsTag: 'Pan-India Industrial Supply · 125+ Models',
    exploreLink: '/products'
  }
];

export const ManufacturingValues: React.FC = () => {
  return (
    <section 
      aria-label="HSMLE Manufacturing Values and Industrial Capabilities"
      className="py-16 sm:py-20 lg:py-24 bg-[#F8F9FA] border-b border-[#E5E5E5] relative"
    >
      <div className="container-site space-y-12 sm:space-y-16">
        
        {/* Section Header */}
        <div className="max-w-3xl space-y-3.5">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#171717] text-[#E1C755] border border-[#333333] text-[11px] font-mono font-bold tracking-widest uppercase shadow-xs">
            <span className="w-1.5 h-1.5 rounded-full bg-[#E1C755]" />
            <span>MANUFACTURING VALUES &amp; INDUSTRIAL PRINCIPLES</span>
          </div>

          <h2 className="text-2xl sm:text-4xl lg:text-[40px] font-black tracking-tight text-[#171717] leading-tight">
            Engineered with Integrity. <br className="hidden sm:inline" />
            <span className="text-[#8A7216]">Built for Modern Industry.</span>
          </h2>

          <p className="text-sm sm:text-base text-[#525252] leading-relaxed">
            From heavy-duty specimen sectioning and metallurgical preparation to closed-loop hardness testing and accelerated corrosion simulation, our equipment is built to rigorous mechanical and metallurgical standards at our Ghaziabad works.
          </p>
        </div>

        {/* 4 Value Pillars — Consistent Grid with Flush Top Heading Alignment */}
        <div className="space-y-12 sm:space-y-16">
          {MANUFACTURING_VALUES.map((pillar, idx) => {
            const isEven = idx % 2 === 1;

            return (
              <div
                key={pillar.id}
                className={`grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-start bg-white border border-[#E5E5E5] rounded-2xl p-6 sm:p-8 lg:p-10 shadow-xs hover:border-[#E1C755] transition-colors ${
                  isEven ? 'lg:grid-flow-dense' : ''
                }`}
              >
                {/* Image Column (7 Cols) */}
                <div className={`lg:col-span-7 ${isEven ? 'lg:col-start-6' : ''}`}>
                  <div className="relative aspect-[16/10] sm:aspect-[16/9] w-full rounded-xl overflow-hidden bg-[#F0F2F5] border border-[#E5E5E5] shadow-xs group flex items-center justify-center p-2 sm:p-3">
                    <img
                      src={pillar.image}
                      alt={pillar.imageAlt}
                      className="w-full h-full object-contain object-center transition-transform duration-500 group-hover:scale-[1.02]"
                      loading="lazy"
                      decoding="async"
                    />
                    
                    {/* Subtle Overlay Badge */}
                    <div className="absolute bottom-3 left-3 right-3 flex items-center justify-between pointer-events-none">
                      <span className="text-[10px] font-mono font-bold bg-[#171717]/90 text-[#E1C755] border border-[#383838] px-2.5 py-1 rounded shadow-xs backdrop-blur-xs">
                        {pillar.specsTag}
                      </span>
                      <span className="text-[10px] font-mono font-bold bg-white/95 text-[#171717] px-2.5 py-1 rounded shadow-xs border border-zinc-200">
                        HSMLE Standard
                      </span>
                    </div>
                  </div>
                </div>

                {/* Content Column (5 Cols) — Top-aligned with top edge of Image */}
                <div className={`lg:col-span-5 space-y-4 pt-1 ${isEven ? 'lg:col-start-1' : ''}`}>
                  <div className="flex items-center gap-3">
                    <span className="font-mono text-2xl font-black text-[#8A7216]">
                      {pillar.number}
                    </span>
                    <div className="h-[2px] flex-1 bg-[#E5E5E5]" />
                  </div>

                  <h3 className="text-xl sm:text-2xl font-extrabold text-[#171717] tracking-tight">
                    {pillar.title}
                  </h3>

                  <div className="text-xs font-mono font-bold text-[#8A7216] uppercase tracking-wide">
                    {pillar.tagline}
                  </div>

                  <p className="text-sm text-[#525252] leading-relaxed">
                    {pillar.description}
                  </p>

                  {/* Bullet points */}
                  <ul className="space-y-2 pt-1 text-xs text-[#171717]">
                    {pillar.keyPoints.map((point, pIdx) => (
                      <li key={pIdx} className="flex items-start gap-2">
                        <CheckCircle2 className="w-3.5 h-3.5 text-[#8A7216] shrink-0 mt-0.5" />
                        <span className="leading-tight">{point}</span>
                      </li>
                    ))}
                  </ul>

                  {/* Action Link */}
                  <div className="pt-3">
                    <Link
                      to={pillar.exploreLink}
                      className="inline-flex items-center text-xs font-bold text-[#171717] hover:text-[#8A7216] group transition-colors"
                    >
                      <span>Explore Relevant Machinery</span>
                      <ArrowRight className="w-3.5 h-3.5 ml-1 text-[#8A7216] transition-transform group-hover:translate-x-1" />
                    </Link>
                  </div>
                </div>

              </div>
            );
          })}
        </div>

        {/* Bottom Facility Guarantee Bar */}
        <div className="bg-[#171717] text-white rounded-xl p-6 sm:p-8 flex flex-col md:flex-row items-center justify-between gap-6 border border-[#262626]">
          <div className="space-y-1.5 text-center md:text-left">
            <div className="flex items-center justify-center md:justify-start gap-2 text-xs font-mono font-bold text-[#E1C755]">
              <ShieldCheck className="w-4 h-4 text-[#E1C755]" />
              <span>OFFICIAL FACTORY CERTIFICATION &amp; INSPECTION</span>
            </div>
            <h4 className="text-base sm:text-lg font-bold text-white">
              Manufactured in Ghaziabad under ISO 9001:2015 Quality Standards
            </h4>
            <p className="text-xs text-neutral-400 max-w-2xl">
              All machines leave our Meerut Road, Ghaziabad works fully assembled, factory-inspected, and calibrated with documentation traceable to national and international metrology standards.
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-3 shrink-0">
            <Link
              to="/about-us"
              className="btn btn-gold text-xs font-bold px-5 py-2.5 rounded-lg shadow-sm"
            >
              Tour Manufacturing Works
            </Link>
            <Link
              to="/contact"
              className="btn btn-gold text-xs font-bold px-5 py-2.5 rounded-lg shadow-sm"
            >
              Contact Engineering Team
            </Link>
          </div>
        </div>

      </div>
    </section>
  );
};
