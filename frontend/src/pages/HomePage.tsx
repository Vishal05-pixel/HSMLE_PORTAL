import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { 
  ShieldCheck, ArrowRight, ChevronRight, Phone, MapPin, 
  CheckCircle2, Factory, Cog, Award,
  Target, Layers, AlertCircle, RotateCcw
} from 'lucide-react';
import { api } from '../services/api';
import { Product, CategoryGroup } from '../types';
import { ProductCard } from '../components/common/ProductCard';
import { ProductRangeShowcase } from '../components/home/ProductRangeShowcase';
import { FullScreenHero } from '../components/home/FullScreenHero';
import { ManufacturingValues } from '../components/home/ManufacturingValues';
import { ProjectsSection } from '../components/home/ProjectsSection';
import { ValuesFacilityCarousel } from '../components/home/ValuesFacilityCarousel';
import { SpotlightOverlay } from '../components/common/SpotlightOverlay';
import { useRfq } from '../context/RfqContext';
import { useCategoryImages } from '../hooks/useCategoryImages';

export const HomePage: React.FC = () => {
  const { openRfqModal } = useRfq();
  const { images: dynamicCategoryImages } = useCategoryImages();

  const [featuredProducts, setFeaturedProducts] = useState<Product[]>([]);
  const [groups, setGroups] = useState<CategoryGroup[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [retryAttempt, setRetryAttempt] = useState(0);

  useEffect(() => {
    // Fetch featured equipment and categorized groups
    let active = true;
    setLoading(true);
    setError(null);
    Promise.all([api.getProducts({ page: 1, limit: 8 }), api.getCategoryGroups()])
      .then(([productsRes, groupsRes]) => {
        if (!active) return;
        setFeaturedProducts(productsRes.items || []);
        setGroups(groupsRes || []);
      })
      .catch((err) => {
        if (!active) return;
        console.error(err);
        setError(err instanceof Error ? err.message : 'Verified machinery could not be loaded.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [retryAttempt]);

  // Standardized 6 Equipment Categories with Prominent Local Imagery
  const equipmentCategories = [
    {
      title: "Hardness Testers",
      slug: "hardness-testers",
      route: "/products?category=hardness-testers",
      image: "/images/products/hsmle-branded/Touch_Screen_Micro_Vickers_MVH-1000MT_AT_img.webp",
      tag: "Vickers, Rockwell & Brinell",
      specs: "ASTM E384 · ASTM E18 · ISO 6507",
      desc: "Micro Vickers with CCD indentation optics, touchscreen digital Rockwell, and high-capacity Brinell hardness testing systems."
    },
    {
      title: "Abrasive Cutting Machines",
      slug: "cutting-machines",
      route: "/products?category=cutting-machines",
      image: "/images/hero/hsmle-abrasive-cutting-machine.webp",
      tag: "Heavy-Duty Specimen Sectioners",
      specs: "High-Torque Burr-Free Cut",
      desc: "Industrial metallurgical cut-off machines with dual clamping vises, heavy cast frames, and recirculating cooling systems."
    },
    {
      title: "Polishing & Grinding Machines",
      slug: "polishing-machines",
      route: "/products?category=polishing-machines",
      image: "/images/products/hsmle-branded/Double_Disc_Variable_Speed_Grinding_MP-2B_img.webp",
      tag: "Single & Double Disc Polishers",
      specs: "50–1000 RPM Stepless Inverter",
      desc: "Variable-speed grinding and polishing stations with water flushing for scratch-free metallurgical specimen preparation."
    },
    {
      title: "Salt Spray Corrosion Chambers",
      slug: "salt-spray-chambers",
      route: "/products?category=salt-spray-chambers",
      image: "/images/products/hsmle-branded/Salt_Spray_Chamber_270_Litres_HSC-270L_img.webp",
      tag: "Accelerated Corrosion Testing",
      specs: "ASTM B117 · ISO 9227 · 108L–800L",
      desc: "Fiberglass reinforced corrosion test chambers with precision PID saturation and pneumatic atomization nozzles."
    },
    {
      title: "Universal Testing Machines (UTM)",
      slug: "universal-testing-machines",
      route: "/products?category=universal-testing-machines",
      image: "/images/products/hsmle-branded/Universal_Hardness_Tester_HBRV-250T_img.webp",
      tag: "Tensile, Compression & Flexure",
      specs: "Closed-Loop Force Control",
      desc: "High-tonnage universal tensile and compression systems with closed-loop digital load cell measurement."
    },
    {
      title: "Optical Metrology & Projectors",
      slug: "profile-projectors",
      route: "/products?category=profile-projectors",
      image: "/images/hero/hsmle-profile-projector-optical.webp",
      tag: "Sub-Micron Non-Contact Metrology",
      specs: "Digital Readout · Telecentric Optics",
      desc: "Vertical optical profile projectors with high-resolution geometric data processors and multi-lens magnification."
    }
  ];

  // Formexa-inspired Growth Story Timeline Data
  const growthStages = [
    {
      stage: "STAGE 1",
      year: "2019",
      title: "Formation of Engineering Foundation",
      desc: "HSMLE INDIA Corporation established in Ghaziabad, UP. Developed core precision lines for metallographic specimen preparation and Rockwell/Vickers hardness testers.",
      image: "/images/facility/machine-shop.webp",
      points: ["Foundry & metallurgy testing setups", "Manual & digital specimen cutting lines", "In-house machining of spindle assemblies"]
    },
    {
      stage: "STAGE 2",
      year: "2021",
      title: "Environmental Simulation Expansion",
      desc: "Commissioned dedicated manufacturing for ASTM B117 & ISO 9227 compliant Salt Spray Corrosion Chambers, scaling from 108L benchtop to 800L industrial floor models.",
      image: "/images/facility/fabrication-bay.webp",
      points: ["Pneumatic atomization & PID saturation", "Rigid fiberglass-reinforced polymer chassis", "Accelerated corrosion testing for automotive Tier-1"]
    },
    {
      stage: "STAGE 3",
      year: "2023",
      title: "ISO 9001 & Ghaziabad Works Infrastructure",
      desc: "Attained ISO 9001:2015 Quality Management certification. Operationalized heavy fabrication and CNC turning facilities at Meerut Road, Ghaziabad.",
      image: "/images/facility/factory-exterior.webp",
      points: ["ISO 9001:2015 certified processes", "Meerut Road Works demonstration & QA lab", "NABL traceable calibration readiness"]
    },
    {
      stage: "STAGE 4",
      year: "Present",
      title: "Comprehensive Pan-India Catalogue",
      desc: "Over 125 active machinery models supplied across India's premier engineering institutions, defense research laboratories, and automotive manufacturing clusters.",
      image: "/images/hero/hero-showroom-dark.webp",
      points: ["Touch-screen microhardness systems", "Non-contact video measuring machines", "Integrated customer quotation & support desk"]
    }
  ];

  // Verified Industrial Application Sectors
  const verifiedApplications = [
    {
      sector: "Metallurgy & Foundries",
      desc: "Microstructural grain size evaluation, case depth measurement, and hardness profiling of cast irons and alloy steels.",
      standards: "ASTM E384 · ISO 6507",
      scope: "Specimen prep, cut-off saws, microhardness testers"
    },
    {
      sector: "Automotive Tier-1 & OEMs",
      desc: "Critical component tensile qualification, transmission gear case hardness, and accelerated corrosion resistance testing.",
      standards: "ASTM B117 · ISO 9227",
      scope: "CASS salt spray chambers, Rockwell testers, UTM"
    },
    {
      sector: "Aerospace & Defense Works",
      desc: "Titanium and superalloy metallographic specimen preparation, microhardness indentation, and dimensional optical inspection.",
      standards: "NADCAP · ASTM E18",
      scope: "Double disc polishers, profile projectors, VMM"
    },
    {
      sector: "Fasteners, Wire & Cable",
      desc: "Core and surface hardness verification, plating thickness testing, and continuous salt fog accelerated weathering chambers.",
      standards: "ISO 898-1 · ASTM B117",
      scope: "108L–800L salt chambers, digital Rockwell testers"
    },
    {
      sector: "R&D & Engineering Institutes",
      desc: "Teaching and research laboratories performing material characterization, fracture mechanics, and optical metrology studies.",
      standards: "NABL Traceable Calibrations",
      scope: "Integrated metallography demonstration benches"
    }
  ];

  return (
    <div className="space-y-0 bg-white">
      {/* =========================================================================
          1. HERO — FULL-SCREEN INDUSTRIAL PHOTOGRAPHY HERO CAROUSEL
          ========================================================================= */}
      <FullScreenHero />

      {/* =========================================================================
          2. MANUFACTURING VALUES & INDUSTRIAL PRINCIPLES
          ========================================================================= */}
      <ManufacturingValues />

      {/* =========================================================================
          2. FORMEXA HAZARD STRIP DIVIDER STRIP
          ========================================================================= */}
      <div className="w-full bg-[#171717] border-y border-[#262626] py-2 overflow-hidden select-none">
        <div className="flex items-center justify-around gap-6 text-[10px] sm:text-[11px] font-black uppercase tracking-widest text-[#E1C755]">
          <span className="flex items-center gap-2">
            <span className="h-2 w-6 hazard-stripes inline-block rounded-xs"></span>
            HSMLE INDIA CORPORATION
          </span>
          <span className="hidden md:flex items-center gap-2">
            <span className="h-2 w-6 hazard-stripes inline-block rounded-xs"></span>
            METROLOGY &amp; HARDNESS TESTING
          </span>
          <span className="hidden sm:flex items-center gap-2">
            <span className="h-2 w-6 hazard-stripes inline-block rounded-xs"></span>
            MEERUT ROAD WORKS · GHAZIABAD
          </span>
          <span className="flex items-center gap-2">
            <span className="h-2 w-6 hazard-stripes inline-block rounded-xs"></span>
            ISO 9001:2015 CERTIFIED
          </span>
        </div>
      </div>

      {/* =========================================================================
          3. ABOUT HSMLE — MACHINPRO + FORMEXA ASYMMETRIC COMPOSITION
          ========================================================================= */}
      <section className="bg-[#F5F4F0] py-14 sm:py-20 border-b border-[#E5E5E5]">
        <div className="container-site">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
            
            {/* Left Column — MachinPro Style Editorial Text */}
            <div className="lg:col-span-6 space-y-5">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-md bg-[#171717] text-[#E1C755] text-[11px] font-black uppercase tracking-wider">
                <span className="h-1.5 w-3 hazard-stripes inline-block"></span>
                <span>ABOUT HSMLE INDIA //</span>
              </div>

              <h2 className="text-2xl sm:text-4xl font-black text-[#171717] tracking-tight leading-tight">
                Reputed Manufacturer of Metallurgical &amp; Material Testing Equipment in India
              </h2>

              {/* MachinPro Signature Gold Underline Accent */}
              <div className="w-24 h-1.5 bg-[#E1C755] rounded-full"></div>

              <p className="text-sm sm:text-[15px] text-[#525252] leading-relaxed">
                Established in <strong className="text-[#171717]">2019</strong>, <strong className="text-[#171717]">HSMLE INDIA Corporation</strong> is a recognized manufacturer and supplier of precision testing instruments. Headquartered in <strong className="text-[#171717]">Ghaziabad, Uttar Pradesh</strong>, we engineer and supply comprehensive testing solutions for automotive tier-1 suppliers, foundries, defense research laboratories, and engineering colleges across India.
              </p>

              {/* Formexa-inspired 3 Value Pill Mini-cards */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1 text-xs">
                <div className="bg-white border border-[#E5E5E5] rounded-lg p-3.5 shadow-2xs">
                  <span className="font-black text-[#171717] block">Wide Portfolio</span>
                  <p className="text-[11px] text-[#777777] mt-1 leading-snug">
                    Over 125 testing machines covering hardness, corrosion, metallurgy &amp; optics.
                  </p>
                </div>

                <div className="bg-white border border-[#E5E5E5] rounded-lg p-3.5 shadow-2xs">
                  <span className="font-black text-[#8A7216] block">Industry-Oriented</span>
                  <p className="text-[11px] text-[#777777] mt-1 leading-snug">
                    Meeting ASTM, ISO, IS and DIN standards for industrial production and R&amp;D.
                  </p>
                </div>

                <div className="bg-white border border-[#E5E5E5] rounded-lg p-3.5 shadow-2xs">
                  <span className="font-black text-[#171717] block">NABL Calibrated</span>
                  <p className="text-[11px] text-[#777777] mt-1 leading-snug">
                    ISO 9001:2015 certified quality with traceable pre-dispatch inspection.
                  </p>
                </div>
              </div>

              <div className="pt-2 flex items-center gap-4">
                <Link
                  to="/about-us"
                  className="btn btn-primary btn-md rounded-full px-5 text-xs font-bold"
                >
                  <span>Company Profile &amp; Heritage</span>
                  <ArrowRight className="w-3.5 h-3.5 ml-1 text-[#E1C755]" />
                </Link>
                <Link
                  to="/contact"
                  className="btn btn-outline btn-md rounded-full px-5 text-xs font-bold bg-white"
                >
                  <span>Visit Works</span>
                </Link>
              </div>
            </div>

            {/* Right Column — Professional Editorial Facility Framing */}
            <div className="lg:col-span-6 space-y-4">
              {/* Primary Facility Frame */}
              <div className="bg-[#171717] p-2 sm:p-2.5 rounded-2xl shadow-xl border border-[#262626] group overflow-hidden">
                <div className="relative overflow-hidden rounded-xl h-64 sm:h-72 w-full image-zoom-stage">
                  <img
                    src="/images/facility/factory-exterior.webp"
                    alt="HSMLE Manufacturing Works Facility at Meerut Road, Ghaziabad"
                    className="w-full h-full object-cover object-center group-hover:scale-105 transition-transform duration-700"
                    loading="lazy"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/20 to-transparent pointer-events-none" />
                  <div className="absolute top-3.5 left-3.5 flex items-center gap-2">
                    <span className="bg-[#E1C755] text-[#171717] text-[10px] font-black uppercase tracking-wider px-2.5 py-1 rounded shadow-md flex items-center gap-1.5">
                      <ShieldCheck className="w-3.5 h-3.5 text-[#171717]" />
                      ISO 9001:2015 Works
                    </span>
                  </div>
                  <div className="absolute bottom-3.5 left-3.5 right-3.5 flex items-center justify-between text-white text-xs">
                    <div>
                      <span className="text-[10px] font-mono text-[#E1C755] uppercase block font-bold">MANUFACTURING WORKS &amp; QA LAB</span>
                      <span className="font-bold text-sm">Khasra No. 1250, Near Morta Bijli Ghar, Pillar No. 663, Meerut Road, Ghaziabad-201003</span>
                    </div>
                    <span className="text-[10px] font-mono bg-black/60 px-2.5 py-1 rounded border border-white/20 text-neutral-300">EST. 2019</span>
                  </div>
                </div>
              </div>

              {/* Secondary Dual Precision Workshop Frames */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="bg-[#171717] p-2 rounded-xl shadow-lg border border-[#262626] group overflow-hidden">
                  <div className="relative overflow-hidden rounded-lg h-44 w-full image-zoom-stage">
                    <img
                      src="/images/facility/fabrication-bay.webp"
                      alt="Structural Welding & Fabrication Bay at HSMLE Works"
                      className="w-full h-full object-cover object-center group-hover:scale-105 transition-transform duration-700"
                      loading="lazy"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-transparent to-transparent pointer-events-none" />
                    <div className="absolute bottom-2.5 left-2.5 right-2.5 text-white">
                      <span className="text-[9.5px] font-mono font-bold text-[#E1C755] uppercase block">IN-HOUSE FABRICATION</span>
                      <span className="text-xs font-bold">Heavy Structural Assembly Bay</span>
                    </div>
                  </div>
                </div>

                <div className="bg-[#171717] p-2 rounded-xl shadow-lg border border-[#262626] group overflow-hidden">
                  <div className="relative overflow-hidden rounded-lg h-44 w-full image-zoom-stage">
                    <img
                      src="/images/facility/machine-shop.webp"
                      alt="CNC Lathe Turning and Spindle Machining Center"
                      className="w-full h-full object-cover object-center group-hover:scale-105 transition-transform duration-700"
                      loading="lazy"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-transparent to-transparent pointer-events-none" />
                    <div className="absolute bottom-2.5 left-2.5 right-2.5 text-white">
                      <span className="text-[9.5px] font-mono font-bold text-[#E1C755] uppercase block">PRECISION MACHINING</span>
                      <span className="text-xs font-bold">CNC Spindle Machining Centre</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>

          </div>
        </div>
      </section>

      {/* =========================================================================
          4. OUR VALUES — FORMEXA-INSPIRED DARK EDITORIAL SECTION
          ========================================================================= */}
      <section id="our-values-section" className="bg-[#171717] text-white py-16 sm:py-24 border-b border-[#262626] relative overflow-hidden">
        {/* Cursor-Reactive Subtle Gold Spotlight */}
        <SpotlightOverlay radius={700} intensity={0.07} />

        <div className="container-site space-y-12 relative z-10">
          
          {/* Header Block */}
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 pb-6 border-b border-white/10">
            <div>
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-sm bg-[#E1C755] text-[#171717] text-[11px] font-black uppercase tracking-wider mb-2">
                <span>OUR VALUES //</span>
              </div>
              <h2 className="text-2xl sm:text-4xl font-black tracking-tight text-white mt-1">
                Engineering Integrity &amp; Quality Commitment
              </h2>
            </div>
            <p className="text-xs sm:text-sm text-neutral-400 max-w-md leading-relaxed">
              HSMLE INDIA operates under strict metrological standards to deliver equipment with repeatable testing accuracy, verified calibration, and zero-defect structural reliability.
            </p>
          </div>

          {/* Refined Auto-Sliding Panoramic Facility Showcase */}
          <ValuesFacilityCarousel />

          {/* Formexa 4 Value Pillar Cards with Hazard Stripe Headers */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {/* Value 1 */}
            <div className="bg-[#1F2228] border border-[#2E323B] rounded-lg overflow-hidden flex flex-col justify-between group hover:border-[#E1C755] transition-all card-dark-elevate">
              <div className="h-2 hazard-stripes w-full"></div>
              <div className="p-5 space-y-3">
                <span className="text-[10px] font-bold text-[#E1C755] tracking-widest uppercase block">01 / METROLOGY</span>
                <h3 className="text-base font-black text-white hover-gold-text">ENGINEERING PRECISION</h3>
                <p className="text-xs text-neutral-300 leading-relaxed">
                  Micron-level tolerances on optical measuring lenses, lead screws, and load application spindles verified for repeatable hardness indentation.
                </p>
              </div>
              <div className="px-5 py-2.5 bg-[#171717] border-t border-[#2E323B] text-[10px] font-mono text-neutral-400">
                ±0.01 mm Tooling Tolerances
              </div>
            </div>

            {/* Value 2 */}
            <div className="bg-[#1F2228] border border-[#2E323B] rounded-lg overflow-hidden flex flex-col justify-between group hover:border-[#E1C755] transition-all card-dark-elevate">
              <div className="h-2 hazard-stripes w-full"></div>
              <div className="p-5 space-y-3">
                <span className="text-[10px] font-bold text-[#E1C755] tracking-widest uppercase block">02 / QUALITY</span>
                <h3 className="text-base font-black text-white hover-gold-text">QUALITY COMMITMENT</h3>
                <p className="text-xs text-neutral-300 leading-relaxed">
                  Every instrument is factory tested under ISO 9001:2015 protocols, including multi-point load cell verification and electrical insulation audits.
                </p>
              </div>
              <div className="px-5 py-2.5 bg-[#171717] border-t border-[#2E323B] text-[10px] font-mono text-neutral-400">
                ISO 9001:2015 Certified
              </div>
            </div>

            {/* Value 3 */}
            <div className="bg-[#1F2228] border border-[#2E323B] rounded-lg overflow-hidden flex flex-col justify-between group hover:border-[#E1C755] transition-all card-dark-elevate">
              <div className="h-2 hazard-stripes w-full"></div>
              <div className="p-5 space-y-3">
                <span className="text-[10px] font-bold text-[#E1C755] tracking-widest uppercase block">03 / STANDARDS</span>
                <h3 className="text-base font-black text-white hover-gold-text">RELIABILITY &amp; STANDARDS</h3>
                <p className="text-xs text-neutral-300 leading-relaxed">
                  Engineered to international ASTM, ISO, IS, and DIN testing standards. Built with heavy-duty structural steel for 24/7 industrial test operations.
                </p>
              </div>
              <div className="px-5 py-2.5 bg-[#171717] border-t border-[#2E323B] text-[10px] font-mono text-neutral-400">
                ASTM B117 · ASTM E384
              </div>
            </div>

            {/* Value 4 */}
            <div className="bg-[#1F2228] border border-[#2E323B] rounded-lg overflow-hidden flex flex-col justify-between group hover:border-[#E1C755] transition-all card-dark-elevate">
              <div className="h-2 hazard-stripes w-full"></div>
              <div className="p-5 space-y-3">
                <span className="text-[10px] font-bold text-[#E1C755] tracking-widest uppercase block">04 / SERVICE</span>
                <h3 className="text-base font-black text-white hover-gold-text">LONG-TERM PARTNERSHIP</h3>
                <p className="text-xs text-neutral-300 leading-relaxed">
                  Direct after-sales support, on-site commissioning, NABL calibration assistance, and spare parts managed directly from our Ghaziabad works.
                </p>
              </div>
              <div className="px-5 py-2.5 bg-[#171717] border-t border-[#2E323B] text-[10px] font-mono text-[#E1C755]">
                Direct Sales &amp; Service Desk
              </div>
            </div>
          </div>

        </div>
      </section>

      {/* =========================================================================
          5. EQUIPMENT CATEGORIES — 6 CORE INDUSTRIAL DIVISIONS
          ========================================================================= */}
      <section id="equipment-categories-section" className="container-site py-14 sm:py-18">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between mb-8 pb-4 border-b border-[#E5E5E5] gap-3">
          <div>
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-md bg-[#171717] text-[#E1C755] text-[11px] font-black uppercase tracking-wider mb-2">
              <span className="h-1.5 w-3 hazard-stripes inline-block"></span>
              <span>6 STANDARDIZED DIVISIONS //</span>
            </div>
            <h2 className="section-title mt-1">
              Industrial Equipment Categories
            </h2>
            <p className="text-xs sm:text-sm text-[#525252] mt-1 max-w-xl">
              Comprehensive metallurgical specimen preparation systems, hardness testing machinery, corrosion chambers, and optical inspection instruments.
            </p>
          </div>
          <Link
            to="/products"
            className="text-xs font-bold text-[#171717] hover:text-[#8A7216] flex items-center shrink-0 transition-colors"
          >
            Explore Complete Catalogue <ChevronRight className="w-4 h-4 ml-0.5 text-[#E1C755]" />
          </Link>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {equipmentCategories.map((cat) => (
            <Link
              key={cat.title}
              to={cat.route}
              className="group flex flex-col justify-between bg-white border border-[#E5E5E5] hover:border-[#E1C755] rounded-2xl p-5 sm:p-6 card-interactive-elevate transition-all duration-300 shadow-2xs hover:shadow-xl"
            >
              <div>
                {/* Prominent Machine Display Stage with object-contain */}
                <div className="aspect-[4/3] w-full flex items-center justify-center p-2.5 bg-[#F8F8F6] rounded-xl border border-[#EBEBE6] group-hover:bg-white group-hover:border-[#E1C755] transition-all image-zoom-stage overflow-hidden">
                  <img
                    src={cat.image}
                    alt={cat.title}
                    className="max-h-60 w-full object-contain transition-transform duration-500 group-hover:scale-105"
                    loading="lazy"
                  />
                </div>

                <div className="mt-4 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] font-mono font-bold uppercase tracking-widest text-[#E1C755] bg-[#171717] px-2.5 py-0.5 rounded">
                      {cat.tag}
                    </span>
                    <span className="text-[10px] font-mono text-[#777777] bg-[#F5F4F0] px-2 py-0.5 rounded border border-[#E5E5E5]">
                      {cat.specs}
                    </span>
                  </div>

                  <h3 className="text-base sm:text-lg font-bold text-[#171717] group-hover:text-[#8A7216] transition-colors leading-snug">
                    {cat.title}
                  </h3>

                  <p className="text-xs text-[#525252] leading-relaxed line-clamp-2">
                    {cat.desc}
                  </p>
                </div>
              </div>

              <div className="pt-4 mt-4 border-t border-[#EAEAE5] flex items-center justify-between text-xs font-bold text-[#171717] group-hover:text-[#8A7216] transition-colors">
                <span>Explore Category</span>
                <div className="w-7 h-7 rounded-full bg-[#F5F4F0] group-hover:bg-[#E1C755] group-hover:text-[#171717] flex items-center justify-center transition-colors">
                  <ArrowRight className="w-3.5 h-3.5" />
                </div>
              </div>
            </Link>
          ))}
        </div>
      </section>

      {/* =========================================================================
          6. FEATURED EQUIPMENT — MACHINPRO-STYLE PRODUCT MATRIX
          ========================================================================= */}
      <section className="bg-[#F5F4F0] py-14 sm:py-20 border-y border-[#E5E5E5]">
        <div className="container-site">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between mb-8 gap-3 pb-4 border-b border-[#E5E5E5]">
            <div>
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-md bg-[#171717] text-[#E1C755] text-[11px] font-black uppercase tracking-wider mb-2">
                <span className="h-1.5 w-3 hazard-stripes inline-block"></span>
                <span>FEATURED MACHINERY //</span>
              </div>
              <h2 className="section-title mt-1">
                Engineered Quality &amp; Precision Models
              </h2>
              <p className="text-xs sm:text-sm text-[#525252] mt-1 max-w-xl">
                Authentic machinery models manufactured to international standards with certified specifications and downloadable technical brochures.
              </p>
            </div>
            <Link
              to="/products"
              className="btn btn-outline btn-sm rounded-full bg-white text-xs font-bold flex items-center"
            >
              View Complete Catalogue <ArrowRight className="w-3.5 h-3.5 ml-1 text-[#E1C755]" />
            </Link>
          </div>

          {loading ? (
            <div className="py-20 text-center text-[#525252] text-sm card p-8 bg-white">
              Loading verified machines from HSMLE database...
            </div>
          ) : error ? (
            <div className="py-12 px-6 text-center space-y-4 bg-white card border border-red-200">
              <div className="w-12 h-12 bg-red-50 text-red-600 rounded-full flex items-center justify-center mx-auto border border-red-200">
                <AlertCircle className="w-6 h-6" />
              </div>
              <div className="space-y-1">
                <h3 className="text-base font-bold text-[#171717]">Featured machinery is temporarily unavailable</h3>
                <p className="text-xs sm:text-sm text-[#525252] max-w-md mx-auto leading-relaxed">{error}</p>
              </div>
              <button
                type="button"
                onClick={() => setRetryAttempt((attempt) => attempt + 1)}
                className="btn btn-outline btn-sm inline-flex items-center cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5 mr-1.5" /> Try Again
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-5">
              {featuredProducts.map((p) => (
                <ProductCard
                  key={p.slug}
                  product={p}
                  actionVariant="view-and-quote"
                />
              ))}
            </div>
          )}
        </div>
      </section>

      {/* =========================================================================
          7. MANUFACTURING CAPABILITIES — EDITORIAL FACILITY SHOWCASE
          ========================================================================= */}
      <section className="container-site py-14 sm:py-20">
        <div className="mb-8 pb-4 border-b border-[#E5E5E5] flex flex-col md:flex-row md:items-end md:justify-between gap-3">
          <div>
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-md bg-[#171717] text-[#E1C755] text-[11px] font-black uppercase tracking-wider mb-2">
              <span className="h-1.5 w-3 hazard-stripes inline-block"></span>
              <span>GHAZIABAD WORKS //</span>
            </div>
            <h2 className="section-title mt-1">
              Engineering &amp; In-House Manufacturing Capabilities
            </h2>
            <p className="text-xs sm:text-sm text-[#525252] mt-1 max-w-2xl leading-relaxed">
              Heavy precision machining, rigid structural fabrication, and metrological calibration executed under ISO 9001:2015 quality protocols at our Ghaziabad works.
            </p>
          </div>
          <div className="flex items-center gap-2 text-xs text-[#525252] shrink-0 font-medium bg-[#F5F4F0] px-3 py-1.5 rounded-full border border-[#E5E5E5]">
            <MapPin className="w-4 h-4 text-[#E1C755]" />
            <span>Khasra No. 1250, Near Morta Bijli Ghar, Pillar No. 663, Meerut Road, Ghaziabad-201003, Uttar Pradesh</span>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {/* Card 1: Machine Shop */}
          <div className="bg-white border border-[#E5E5E5] hover:border-[#E1C755] rounded-xl overflow-hidden shadow-2xs card-interactive-elevate group flex flex-col">
            <div className="aspect-[16/10] overflow-hidden bg-[#171717] relative image-zoom-stage">
              <img
                src="/images/facility/machine-shop.webp"
                alt="CNC Lathe Turning and Spindle Machining Center at HSMLE INDIA"
                className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500 filter brightness-95"
                loading="lazy"
              />
              <span className="absolute top-3 left-3 bg-[#171717]/85 text-white text-[10px] font-bold uppercase tracking-wider px-2.5 py-1 rounded backdrop-blur-xs border border-white/15">
                Machining Division
              </span>
            </div>
            <div className="p-5 flex-1 flex flex-col justify-between space-y-4">
              <div>
                <h3 className="text-base font-bold text-[#171717] hover-gold-text">
                  CNC &amp; Lathe Turning Center
                </h3>
                <p className="text-xs text-[#525252] leading-relaxed mt-2">
                  In-house precision turning of machine spindles, lead screws, optical column assemblies, and custom specimen clamping fixtures to ±0.01 mm engineering tolerances.
                </p>
              </div>
              <ul className="space-y-2 text-xs text-[#525252] pt-3 border-t border-[#E5E5E5]">
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="w-3.5 h-3.5 text-[#E1C755] shrink-0 stroke-[2.5]" />
                  <span>Precision ground shafts &amp; elevated columns</span>
                </li>
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="w-3.5 h-3.5 text-[#E1C755] shrink-0 stroke-[2.5]" />
                  <span>Hardened steel specimen gripping jaws</span>
                </li>
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="w-3.5 h-3.5 text-[#E1C755] shrink-0 stroke-[2.5]" />
                  <span>Tolerance verification to ±0.01 mm</span>
                </li>
              </ul>
            </div>
          </div>

          {/* Card 2: Fabrication Bay */}
          <div className="bg-white border border-[#E5E5E5] hover:border-[#E1C755] rounded-xl overflow-hidden shadow-2xs card-interactive-elevate group flex flex-col">
            <div className="aspect-[16/10] overflow-hidden bg-[#171717] relative image-zoom-stage">
              <img
                src="/images/facility/fabrication-bay.webp"
                alt="Heavy Structural Fabrication and MIG Welding Bay at HSMLE INDIA"
                className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500 filter brightness-95"
                loading="lazy"
              />
              <span className="absolute top-3 left-3 bg-[#171717]/85 text-white text-[10px] font-bold uppercase tracking-wider px-2.5 py-1 rounded backdrop-blur-xs border border-white/15">
                Structural Division
              </span>
            </div>
            <div className="p-5 flex-1 flex flex-col justify-between space-y-4">
              <div>
                <h3 className="text-base font-bold text-[#171717] hover-gold-text">
                  Heavy Structural Fabrication &amp; Welding
                </h3>
                <p className="text-xs text-[#525252] leading-relaxed mt-2">
                  Certified MIG/TIG welding of rigid machine frames, vibration-dampened beds, and reinforced chamber chassis built for continuous 24/7 industrial test operations.
                </p>
              </div>
              <ul className="space-y-2 text-xs text-[#525252] pt-3 border-t border-[#E5E5E5]">
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="w-3.5 h-3.5 text-[#E1C755] shrink-0 stroke-[2.5]" />
                  <span>Heavy-gauge box-section framing</span>
                </li>
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="w-3.5 h-3.5 text-[#E1C755] shrink-0 stroke-[2.5]" />
                  <span>Stress-relieved for zero frame deflection</span>
                </li>
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="w-3.5 h-3.5 text-[#E1C755] shrink-0 stroke-[2.5]" />
                  <span>Chemical resistant epoxy powder coating</span>
                </li>
              </ul>
            </div>
          </div>

          {/* Card 3: Metrology & Pre-Dispatch Testing */}
          <div className="bg-white border border-[#E5E5E5] hover:border-[#E1C755] rounded-xl overflow-hidden shadow-2xs card-interactive-elevate group flex flex-col">
            <div className="aspect-[16/10] overflow-hidden bg-[#171717] relative image-zoom-stage">
              <img
                src="/images/hero/hero-showroom-dark.webp"
                alt="Quality Assurance Metrology & Calibration Bay at HSMLE INDIA"
                className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500 filter brightness-95"
                loading="lazy"
              />
              <span className="absolute top-3 left-3 bg-[#E1C755] text-[#171717] text-[10px] font-bold uppercase tracking-wider px-2.5 py-1 rounded shadow-xs">
                Quality Assurance
              </span>
            </div>
            <div className="p-5 flex-1 flex flex-col justify-between space-y-4">
              <div>
                <h3 className="text-base font-bold text-[#171717] hover-gold-text">
                  Metrology &amp; Pre-Dispatch Calibration
                </h3>
                <p className="text-xs text-[#525252] leading-relaxed mt-2">
                  Every testing instrument undergoes multi-point load cell validation, optical alignment, and electrical safety inspection in compliance with ISO 9001:2015.
                </p>
              </div>
              <ul className="space-y-2 text-xs text-[#525252] pt-3 border-t border-[#E5E5E5]">
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="w-3.5 h-3.5 text-[#E1C755] shrink-0 stroke-[2.5]" />
                  <span>Multi-point load cell verification</span>
                </li>
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="w-3.5 h-3.5 text-[#E1C755] shrink-0 stroke-[2.5]" />
                  <span>NABL traceable calibration readiness</span>
                </li>
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="w-3.5 h-3.5 text-[#E1C755] shrink-0 stroke-[2.5]" />
                  <span>Full electrical and insulation inspection</span>
                </li>
              </ul>
            </div>
          </div>
        </div>
      </section>

      {/* =========================================================================
          8. PROJECTS — PROJECTS THAT DEMONSTRATE OUR CAPABILITIES
          ========================================================================= */}
      <ProjectsSection onInquire={openRfqModal} />

      {/* =========================================================================
          9. TESTING APPLICATIONS & SECTORS — DEMANDING INDUSTRIAL SECTORS
          ========================================================================= */}
      <section className="bg-[#171717] text-white py-16 sm:py-20 border-b border-[#262626] relative overflow-hidden">
        {/* Cursor-Reactive Subtle Gold Spotlight */}
        <SpotlightOverlay radius={700} intensity={0.07} />

        <div className="container-site space-y-10 relative z-10">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-4 border-b border-white/10">
            <div>
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-sm bg-[#E1C755] text-[#171717] text-[11px] font-black uppercase tracking-wider mb-2">
                <span>TESTING APPLICATIONS &amp; PROJECTS //</span>
              </div>
              <h2 className="text-2xl sm:text-4xl font-black tracking-tight text-white mt-1">
                Field-Proven Across Demanding Industrial Sectors
              </h2>
            </div>
            <p className="text-xs sm:text-sm text-neutral-400 max-w-md">
              Delivering repeatable test standards and certified calibration across major Indian manufacturing and defense sectors.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {verifiedApplications.map((app, idx) => (
              <div
                key={idx}
                className="p-5 bg-[#1F2228] border border-[#2E323B] rounded-xl hover:border-[#E1C755] transition-all space-y-3 flex flex-col justify-between card-dark-elevate"
              >
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <h3 className="text-sm font-bold text-white hover-gold-text tracking-tight">
                      {app.sector}
                    </h3>
                    <span className="w-2 h-2 rounded-full bg-[#E1C755]"></span>
                  </div>
                  <p className="text-xs text-neutral-300 leading-relaxed">
                    {app.desc}
                  </p>
                </div>

                <div className="space-y-2 pt-3 border-t border-white/10 text-[11px]">
                  <div className="flex justify-between items-center text-neutral-400">
                    <span>Standards:</span>
                    <span className="font-mono text-[#E1C755] font-semibold">{app.standards}</span>
                  </div>
                  <div className="text-[10px] text-neutral-400 bg-[#171717] p-2 rounded border border-[#262626]">
                    Scope: {app.scope}
                  </div>
                </div>
              </div>
            ))}

            {/* Quick Technical Consultation Card */}
            <div className="p-5 bg-[#E1C755] text-[#171717] rounded-xl flex flex-col justify-between space-y-4">
              <div>
                <span className="text-[10px] font-black uppercase tracking-wider text-[#171717]/80 block">
                  TECHNICAL APPLICATION DESK
                </span>
                <h3 className="text-base font-black text-[#171717] mt-1">
                  Have a Custom Testing Requirement?
                </h3>
                <p className="text-xs text-[#171717]/90 mt-1.5 leading-relaxed font-medium">
                  Our Ghaziabad application engineering team assists with test method selection, specimen fixture customization, and ASTM/ISO standard compliance.
                </p>
              </div>
              <button
                type="button"
                onClick={() => openRfqModal()}
                className="btn btn-primary btn-sm rounded-full w-full font-bold shadow-md cursor-pointer"
              >
                Consult Application Engineer
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* =========================================================================
          9. GROWTH STORY — FORMEXA-INSPIRED CHRONOLOGICAL TIMELINE
          ========================================================================= */}
      <section className="container-site py-16 sm:py-24">
        <div className="space-y-10">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-4 border-b border-[#E5E5E5]">
            <div>
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-md bg-[#171717] text-[#E1C755] text-[11px] font-black uppercase tracking-wider mb-2">
                <span className="h-1.5 w-3 hazard-stripes inline-block"></span>
                <span>GROWTH STORY //</span>
              </div>
              <h2 className="section-title mt-1">
                Engineering Heritage &amp; Milestone Roadmap
              </h2>
            </div>
            <p className="text-xs sm:text-sm text-[#525252] max-w-md">
              From local engineering foundation in 2019 to ISO 9001:2015 certified manufacturer supplying 125+ models across India.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {growthStages.map((stage) => (
              <div
                key={stage.year}
                className="bg-white border border-[#E5E5E5] hover:border-[#E1C755] rounded-xl overflow-hidden shadow-2xs card-interactive-elevate flex flex-col justify-between"
              >
                <div>
                  <div className="h-40 overflow-hidden relative bg-[#171717] image-zoom-stage">
                    <img
                      src={stage.image}
                      alt={stage.title}
                      className="w-full h-full object-cover filter brightness-95 transition-transform duration-500 hover:scale-105"
                      loading="lazy"
                    />
                    <div className="absolute top-3 left-3 bg-[#171717]/90 text-white text-[10px] font-bold px-2.5 py-0.5 rounded border border-white/20">
                      {stage.stage} · {stage.year}
                    </div>
                  </div>

                  <div className="p-5 space-y-2.5">
                    <h3 className="text-sm font-black text-[#171717] hover-gold-text">
                      {stage.title}
                    </h3>
                    <p className="text-xs text-[#525252] leading-relaxed">
                      {stage.desc}
                    </p>
                  </div>
                </div>

                <div className="p-4 bg-[#F5F4F0] border-t border-[#E5E5E5]">
                  <ul className="space-y-1 text-[11px] text-[#525252]">
                    {stage.points.map((pt, pIdx) => (
                      <li key={pIdx} className="flex items-center gap-1.5">
                        <span className="w-1.5 h-1.5 rounded-full bg-[#E1C755] shrink-0"></span>
                        <span className="truncate">{pt}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* =========================================================================
          10. FORMEXA-INSPIRED LARGE TYPOGRAPHIC BRAND STATEMENT
          ========================================================================= */}
      <section className="bg-[#171717] text-white py-20 sm:py-28 overflow-hidden relative border-y border-[#262626]">
        <div className="absolute inset-0 industrial-grid opacity-10 pointer-events-none"></div>
        
        {/* Cursor-Reactive Subtle Gold Spotlight */}
        <SpotlightOverlay radius={750} intensity={0.08} />

        <div className="container-site relative z-10">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center">
            
            {/* Massive Typographic Headline */}
            <div className="lg:col-span-6 space-y-3">
              <span className="text-[11px] font-mono font-bold uppercase tracking-widest text-[#E1C755] block">
                // HSMLE INDUSTRIAL PROMISE //
              </span>
              <h2 className="text-3xl sm:text-5xl lg:text-6xl font-black tracking-tighter uppercase leading-[0.98]">
                ENGINEERED FOR <br />
                <span className="text-[#E1C755]">PRECISION.</span> <br />
                BUILT FOR <br />
                <span className="text-white">INDUSTRIAL</span> <br />
                <span className="text-[#E1C755]">CONFIDENCE.</span>
              </h2>
              <p className="text-xs sm:text-sm text-neutral-300 max-w-lg pt-3 leading-relaxed">
                Every material testing machine, hardness tester, and corrosion chamber leaves our Ghaziabad works fully calibrated to ASTM, ISO, and IS international standards.
              </p>
            </div>

            {/* Dual High-Contrast Machinery Visuals */}
            <div className="lg:col-span-6 grid grid-cols-1 sm:grid-cols-2 gap-5 items-stretch">
              <Link
                to="/products/abrasive-cutting-machines/abrasive-cutting-machine-hcm-150"
                className="group relative p-5 bg-gradient-to-b from-[#262626] to-[#171717] rounded-2xl border border-[#383838] hover:border-[#E1C755] transition-colors shadow-2xl flex flex-col justify-between"
              >
                <div className="h-64 w-full flex items-center justify-center rounded-xl bg-white p-3 overflow-hidden">
                  <img
                    src="/images/products/hsmle-branded/Abrasive_Cutting_Machine_HCM-150_img.webp"
                    alt="HSMLE Abrasive Cutting Machine HCM-150"
                    className="max-h-full w-auto object-contain transition-transform duration-500 group-hover:scale-105"
                    loading="lazy"
                  />
                </div>
                <div className="mt-4 pt-3 border-t border-[#383838] flex items-center justify-between gap-2 text-[11px]">
                  <span className="font-mono text-[#E1C755] font-bold">HCM-150 ABRASIVE CUTTER</span>
                  <span className="text-neutral-400 shrink-0">HEAVY-DUTY CUT</span>
                </div>
              </Link>

              <Link
                to="/products/salt-spray-chambers/salt-spray-chamber-270-liter"
                className="group relative p-5 bg-gradient-to-b from-[#262626] to-[#171717] rounded-2xl border border-[#383838] hover:border-[#E1C755] transition-colors shadow-2xl flex flex-col justify-between"
              >
                <div className="h-64 w-full flex items-center justify-center rounded-xl bg-white p-3 overflow-hidden">
                  <img
                    src="/images/products/hsmle-branded/Salt_Spray_Chamber_270_Litres_HSC-270L_img.webp"
                    alt="HSMLE Salt Spray Chamber High-Performance Testing Machine"
                    className="max-h-full w-auto object-contain transition-transform duration-500 group-hover:scale-105"
                    loading="lazy"
                  />
                </div>
                <div className="mt-4 pt-3 border-t border-[#383838] flex items-center justify-between gap-2 text-[11px]">
                  <span className="font-mono text-[#E1C755] font-bold">HSC-270L CASS CHAMBER</span>
                  <span className="text-neutral-400 shrink-0">ASTM B117 READY</span>
                </div>
              </Link>
            </div>

          </div>
        </div>
      </section>

      {/* =========================================================================
          11. EQUIPMENT RANGE SHOWCASE — 6 ENGINEERING DIVISIONS
          ========================================================================= */}
      {groups.length > 0 && (
        <ProductRangeShowcase groups={groups} />
      )}

      {/* =========================================================================
          12. FINAL CONVERSION SECTION — HIGH-IMPACT INDUSTRIAL CTA
          ========================================================================= */}
      <section className="container-site py-16 sm:py-20">
        <div className="bg-[#171717] text-white rounded-2xl p-8 sm:p-12 lg:p-16 relative overflow-hidden shadow-2xl border border-[#262626]">
          {/* Subtle industrial gold gradient accent */}
          <div className="absolute top-0 right-0 w-96 h-96 bg-[#E1C755]/10 rounded-full blur-3xl pointer-events-none"></div>

          {/* Cursor-Reactive Subtle Gold Spotlight */}
          <SpotlightOverlay radius={600} intensity={0.09} />

          <div className="relative z-10 max-w-2xl space-y-5">
            <div className="inline-flex items-center gap-2 text-[11px] font-bold uppercase tracking-wider text-[#E1C755] bg-white/10 px-3.5 py-1 rounded-full border border-white/15 backdrop-blur-xs">
              <span className="h-1.5 w-3 hazard-stripes inline-block"></span>
              <span>DIRECT MANUFACTURER QUOTATIONS //</span>
            </div>

            <h2 className="text-2xl sm:text-3xl lg:text-4xl font-black tracking-tight text-white leading-tight">
              Let's Find the Right Equipment for Your Requirements.
            </h2>

            <p className="text-xs sm:text-sm text-neutral-300 leading-relaxed max-w-xl">
              Submit your technical specifications or select machinery directly from our verified catalogue. Our Ghaziabad sales engineering desk delivers formal commercial proposals, calibration certificates, and delivery timelines within 24 hours.
            </p>

            <div className="flex flex-wrap items-center gap-3.5 pt-2">
              <button
                type="button"
                onClick={() => openRfqModal()}
                className="btn btn-gold btn-md rounded-full px-6 font-bold shadow-md cursor-pointer text-sm"
              >
                Request a Technical Quote
              </button>
              <Link
                to="/contact"
                className="btn btn-outline btn-md rounded-full px-6 bg-transparent text-white border-white/30 hover:border-white hover:bg-white/10 font-bold text-sm"
              >
                Contact Sales Engineering
              </Link>
            </div>

            <div className="pt-6 border-t border-white/15 flex flex-wrap items-center gap-x-6 gap-y-2.5 text-xs text-neutral-400">
              <a href="tel:+917065367774" className="flex items-center gap-1.5 hover:text-[#E1C755] transition-colors font-medium">
                <Phone className="w-3.5 h-3.5 text-[#E1C755]" />
                <span>+91 7065367774 (Customer Helpline)</span>
              </a>
              <span className="hidden sm:inline text-neutral-600">|</span>
              <a href="mailto:info@hsmleindia.com" className="hover:text-white transition-colors">
                info@hsmleindia.com
              </a>
              <span className="hidden sm:inline text-neutral-600">|</span>
              <span>Khasra No. 1250, Near Morta Bijli Ghar, Pillar No. 663, Meerut Road, Ghaziabad-201003, Uttar Pradesh</span>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
};
