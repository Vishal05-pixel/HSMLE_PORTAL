import React from 'react';
import { Link } from 'react-router-dom';
import {
  ShieldCheck,
  ArrowRight,
  MapPin,
  Phone,
  Mail,
  Wrench,
  Layers,
  CheckCircle2,
  Building2,
} from 'lucide-react';
import { ProjectsSection } from '../components/home/ProjectsSection';
import { useRfq } from '../context/RfqContext';

const executionCapabilities = [
  {
    title: 'Heavy Structural Fabrication',
    desc: 'In-house fabrication of heavy steelwork, open-span shed trusses, column foundations, and rigid industrial frames at our Ghaziabad works.',
    icon: Layers,
  },
  {
    title: 'Material Handling & EOT Commissioning',
    desc: 'Industrial maintenance bay integration including dual overhead travelling EOT crane girders, inspection pit tracks, and staging platforms.',
    icon: Wrench,
  },
  {
    title: 'Railway & Siding Infrastructure',
    desc: 'Permanent way track alignment, pre-stressed concrete sleeper laying, ballast bed consolidation, and utility pipeline corridors.',
    icon: Building2,
  },
  {
    title: 'ISO 9001:2015 Quality Assurance',
    desc: 'Structured inspection protocols covering structural tolerances, welding integrity, alignment verification, and pre-handover validation.',
    icon: CheckCircle2,
  },
];

export const ProjectsPage: React.FC = () => {
  const { openRfqModal } = useRfq();

  return (
    <div className="bg-[#F5F4F0] min-h-screen">
      {/* 1. Dedicated Standalone Header Banner (matches AboutPage aesthetic) */}
      <div className="container-site py-10 sm:py-14 space-y-8">
        <div className="border-b border-[#E5E5E5] pb-8 space-y-4">
          <div className="inline-flex items-center space-x-2 text-xs font-bold uppercase tracking-wider text-[#171717] bg-[#F5F4F0] px-3 py-1 rounded-md border border-[#E5E5E5]">
            <span className="w-1.5 h-1.5 rounded-full bg-[#E1C755]"></span>
            <ShieldCheck className="w-4 h-4 text-[#171717]" />
            <span>ISO 9001:2015 Certified Engineering &amp; Fabrication Works</span>
          </div>

          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
            <div className="space-y-3 max-w-3xl">
              <h1 className="text-3xl sm:text-5xl font-black text-[#171717] tracking-tight">
                Industrial &amp; Infrastructure Projects
              </h1>
              <p className="text-sm sm:text-base text-[#525252] leading-relaxed">
                Explore commissioned engineering, heavy structural fabrication, material handling, and railway siding infrastructure delivered by{' '}
                <strong className="text-[#171717]">HSMLE INDIA Corporation</strong> from our Ghaziabad works.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3 shrink-0">
              <button
                type="button"
                onClick={() => openRfqModal()}
                className="btn btn-gold btn-md rounded-full px-6 text-xs font-bold shadow-sm cursor-pointer"
              >
                <span>Discuss Project Requirement</span>
                <ArrowRight className="w-3.5 h-3.5 ml-1" />
              </button>
              <Link
                to="/products"
                className="btn btn-outline btn-md rounded-full px-5 text-xs font-bold bg-white"
              >
                <span>Explore Equipment Catalogue</span>
              </Link>
            </div>
          </div>
        </div>

        {/* Verified Summary Strip */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="p-4 bg-[#F5F4F0] border-l-2 border-[#E1C755] border-y border-r border-[#E5E5E5] rounded-r-lg">
            <span className="block text-xl font-black text-[#171717]">ISO 9001:2015</span>
            <span className="text-xs font-semibold text-[#525252]">Certified Quality Management</span>
          </div>
          <div className="p-4 bg-[#F5F4F0] border-l-2 border-[#E1C755] border-y border-r border-[#E5E5E5] rounded-r-lg">
            <span className="block text-xl font-black text-[#171717]">Meerut Road Works</span>
            <span className="text-xs font-semibold text-[#525252]">Khasra No. 1250, Ghaziabad-201003</span>
          </div>
          <div className="p-4 bg-[#F5F4F0] border-l-2 border-[#E1C755] border-y border-r border-[#E5E5E5] rounded-r-lg">
            <span className="block text-xl font-black text-[#171717]">Turnkey Support</span>
            <span className="text-xs font-semibold text-[#525252]">Fabrication, EOT &amp; Testing Labs</span>
          </div>
        </div>
      </div>

      {/* 2. Featured Industrial Projects Showcase & Interactive Lightbox */}
      <ProjectsSection onInquire={() => openRfqModal()} />

      {/* 3. Engineering Execution Capabilities & Direct Consultation */}
      <div className="container-site py-12 sm:py-16 space-y-12">
        <div className="space-y-6">
          <div className="space-y-2 border-b border-[#E5E5E5] pb-4">
            <span className="eyebrow-gold">Execution Capabilities</span>
            <h2 className="text-2xl sm:text-3xl font-black text-[#171717] tracking-tight">
              From Structural Fabrication to Commissioned Facilities
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
            {executionCapabilities.map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.title}
                  className="bg-white border border-[#E5E5E5] hover:border-[#E1C755] rounded-xl p-5 space-y-3 transition-colors shadow-2xs"
                >
                  <div className="w-9 h-9 rounded-lg bg-[#F5F4F0] border border-[#E5E5E5] flex items-center justify-center text-[#171717]">
                    <Icon className="w-4 h-4 text-[#171717]" />
                  </div>
                  <h3 className="text-sm font-bold text-[#171717]">{item.title}</h3>
                  <p className="text-xs text-[#525252] leading-relaxed">{item.desc}</p>
                </div>
              );
            })}
          </div>
        </div>

        {/* Direct Engineering Works Consultation Box */}
        <div className="bg-[#F5F4F0] border border-[#E5E5E5] border-t-2 border-t-[#E1C755] rounded-xl p-6 sm:p-8 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="space-y-2 max-w-2xl">
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#8A7216]">
              HSMLE INDIA Corporation · Engineering Desk
            </span>
            <h3 className="text-xl sm:text-2xl font-black text-[#171717] tracking-tight">
              Planning an Industrial Bay, Testing Facility, or Infrastructure Project?
            </h3>
            <p className="text-xs sm:text-sm text-[#525252] leading-relaxed">
              Connect directly with our Ghaziabad engineering and fabrication team for technical discussions, site requirements, and formal project quotations.
            </p>
            <div className="pt-2 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-[#525252]">
              <span className="inline-flex items-center gap-1.5">
                <MapPin className="w-3.5 h-3.5 text-[#171717]" />
                Khasra No. 1250, Near Morta Bijli Ghar, Pillar No. 663, Meerut Road, Ghaziabad-201003, Uttar Pradesh
              </span>
              <a
                href="tel:+917065367774"
                className="inline-flex items-center gap-1.5 font-semibold text-[#171717] hover:underline"
              >
                <Phone className="w-3.5 h-3.5 text-[#171717]" />
                +91 7065367774
              </a>
              <a
                href="mailto:info@hsmleindia.com"
                className="inline-flex items-center gap-1.5 font-semibold text-[#171717] hover:underline"
              >
                <Mail className="w-3.5 h-3.5 text-[#171717]" />
                info@hsmleindia.com
              </a>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => openRfqModal()}
              className="btn btn-primary btn-md rounded-full px-6 text-xs font-bold cursor-pointer"
            >
              <span>Request Project Consultation</span>
              <ArrowRight className="w-3.5 h-3.5 ml-1 text-[#E1C755]" />
            </button>
            <Link
              to="/contact"
              className="btn btn-outline btn-md rounded-full px-5 text-xs font-bold bg-white"
            >
              <span>Contact &amp; Works</span>
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
};
