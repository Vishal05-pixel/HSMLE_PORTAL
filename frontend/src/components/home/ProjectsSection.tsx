import React, { useState } from 'react';
import { Maximize2, X } from 'lucide-react';
import { SpotlightOverlay } from '../common/SpotlightOverlay';

export interface ProjectItem {
  id: string;
  title: string;
  subtitle: string;
  category: string;
  scope: string;
  image: string;
  tags: string[];
  specs: string;
  badge: string;
}

export const industrialProjects: ProjectItem[] = [
  {
    id: "proj-1",
    title: "Industrial Workshop Bay & Dual EOT Crane Commissioning",
    subtitle: "Heavy Material Handling & Maintenance Facility",
    category: "Material Handling & Heavy Machinery",
    scope: "Completed industrial maintenance depot equipped with dual high-capacity yellow EOT overhead travelling cranes, maintenance pit inspection tracks, aerial boom lift access, and operational staging.",
    image: "/images/projects/eot-crane-maintenance-bay.webp",
    tags: ["Dual EOT Cranes", "Overhead Travelling", "Maintenance Pit Track", "Commissioned"],
    specs: "Twin Overhead EOT Girders · Integrated Inspection Pit Track",
    badge: "Material Handling"
  },
  {
    id: "proj-2",
    title: "Heavy Structural Steel Industrial Shed & Railway Workshop",
    subtitle: "Open-Span Structural Fabrication & Infrastructure Erection",
    category: "Heavy Structural Engineering",
    scope: "High-bay structural steel truss erection, heavy column foundations, mobile crane heavy lifting, and dual railway siding track integration.",
    image: "/images/projects/railway-workshop-shed-construction.webp",
    tags: ["Structural Steel", "Open-Span Bay", "Mobile Crane Erection", "Railway Siding"],
    specs: "High-Tensile Fabricated Steelwork · Ballast Track Siding",
    badge: "Heavy Infrastructure"
  },
  {
    id: "proj-3",
    title: "Rail Track Infrastructure & Utility Pipeline Siding",
    subtitle: "Permanent Way & Industrial Transport Alignment",
    category: "Railway & Infrastructure Works",
    scope: "Pre-stressed concrete sleeper alignment, ballast bed consolidation, twin industrial utility pipeline installation, and permanent way siding infrastructure.",
    image: "/images/projects/rail-track-infrastructure-siding.webp",
    tags: ["Track-Laying", "Concrete Sleepers", "Utility Pipelines", "Permanent Way"],
    specs: "Heavy Ballast Trackway · Industrial Utility Pipeline Corridor",
    badge: "Track Infrastructure"
  }
];

interface ProjectsSectionProps {
  onInquire?: () => void;
}

export const ProjectsSection: React.FC<ProjectsSectionProps> = ({ onInquire }) => {
  const [selectedProject, setSelectedProject] = useState<ProjectItem | null>(null);

  return (
    <section 
      id="projects-section" 
      className="bg-[#171717] text-white py-16 sm:py-24 border-y border-[#262626] relative overflow-hidden"
    >
      {/* Subtle industrial grid background */}
      <div className="absolute inset-0 industrial-grid opacity-10 pointer-events-none"></div>

      {/* Cursor-Reactive Subtle Gold Spotlight */}
      <SpotlightOverlay radius={700} intensity={0.08} />

      <div className="container-site relative z-10 space-y-10">
        
        {/* Section Header Block */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 pb-6 border-b border-white/10">
          <div>
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-sm bg-[#E1C755] text-[#171717] text-[11px] font-black uppercase tracking-wider mb-2">
              <span className="h-1.5 w-3 hazard-stripes inline-block"></span>
              <span>PROJECTS //</span>
            </div>
            <h2 className="text-2xl sm:text-4xl font-black tracking-tight text-white mt-1">
              Projects That Demonstrate Our Capabilities.
            </h2>
          </div>
          <p className="text-xs sm:text-sm text-neutral-300 max-w-xl leading-relaxed">
            Explore our project portfolio and the engineering work delivered across industrial and infrastructure applications.
          </p>
        </div>

        {/* Asymmetric Project Showcase Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
          
          {/* Left Column — Tall Feature Card (Project 01: EOT Crane Workshop Bay) */}
          <div className="lg:col-span-5 bg-[#1F2228] border border-[#2E323B] rounded-2xl overflow-hidden flex flex-col justify-between group hover:border-[#E1C755] transition-all duration-300 card-dark-elevate shadow-xl">
            <div 
              className="relative overflow-hidden bg-[#0F0F11] cursor-pointer image-zoom-stage" 
              onClick={() => setSelectedProject(industrialProjects[0])}
            >
              <div className="h-80 sm:h-96 lg:h-[430px] w-full overflow-hidden">
                <img
                  src={industrialProjects[0].image}
                  alt={industrialProjects[0].title}
                  className="w-full h-full object-cover object-center group-hover:scale-105 transition-transform duration-500"
                  loading="eager"
                  decoding="async"
                />
              </div>
              <div className="absolute inset-0 bg-gradient-to-t from-[#1F2228] via-transparent to-transparent opacity-80"></div>
              
              <div className="absolute top-4 left-4 flex items-center gap-2">
                <span className="bg-[#E1C755] text-[#171717] text-[10px] font-black uppercase tracking-wider px-2.5 py-1 rounded shadow-md">
                  {industrialProjects[0].badge}
                </span>
                <span className="bg-[#171717]/85 backdrop-blur-xs text-white text-[10px] font-mono px-2 py-0.5 rounded border border-white/20">
                  FEATURED WORK
                </span>
              </div>

              <button
                type="button"
                aria-label="Enlarge photograph"
                className="absolute bottom-4 right-4 w-9 h-9 rounded-full bg-[#171717]/80 backdrop-blur-xs text-[#E1C755] border border-white/20 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer shadow-lg"
              >
                <Maximize2 className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 flex-1 flex flex-col justify-between space-y-4">
              <div className="space-y-2">
                <span className="text-[11px] font-mono font-bold text-[#E1C755] tracking-widest uppercase block">
                  PROJECT 01 / MATERIAL HANDLING
                </span>
                <h3 className="text-lg sm:text-xl font-bold text-white hover-gold-text leading-snug">
                  {industrialProjects[0].title}
                </h3>
                <p className="text-xs text-neutral-300 leading-relaxed">
                  {industrialProjects[0].scope}
                </p>
              </div>

              <div className="space-y-3 pt-4 border-t border-white/10">
                <div className="text-[11px] font-mono text-[#E1C755]">
                  {industrialProjects[0].specs}
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {industrialProjects[0].tags.map((t, idx) => (
                    <span key={idx} className="text-[10px] bg-[#171717] text-neutral-300 px-2.5 py-1 rounded border border-[#2E323B]">
                      {t}
                    </span>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* Right Column — 2 Landscape Project Cards (Project 02 & Project 03) */}
          <div className="lg:col-span-7 flex flex-col gap-6 justify-between">
            
            {/* Project 02: Railway Workshop Shed Construction */}
            <div className="bg-[#1F2228] border border-[#2E323B] rounded-2xl overflow-hidden flex flex-col sm:flex-row group hover:border-[#E1C755] transition-all duration-300 card-dark-elevate shadow-xl flex-1">
              <div 
                className="sm:w-1/2 relative overflow-hidden bg-[#0F0F11] cursor-pointer" 
                onClick={() => setSelectedProject(industrialProjects[1])}
              >
                <div className="h-56 sm:h-full w-full overflow-hidden">
                  <img
                    src={industrialProjects[1].image}
                    alt={industrialProjects[1].title}
                    className="w-full h-full object-cover object-center group-hover:scale-105 transition-transform duration-500"
                    loading="eager"
                    decoding="async"
                  />
                </div>
                <div className="absolute top-3 left-3">
                  <span className="bg-[#171717]/85 backdrop-blur-xs text-[#E1C755] text-[10px] font-black uppercase tracking-wider px-2.5 py-1 rounded border border-white/15">
                    {industrialProjects[1].badge}
                  </span>
                </div>
                <button
                  type="button"
                  aria-label="Enlarge photograph"
                  className="absolute bottom-3 right-3 w-8 h-8 rounded-full bg-[#171717]/80 backdrop-blur-xs text-[#E1C755] border border-white/20 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer shadow-lg"
                >
                  <Maximize2 className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className="sm:w-1/2 p-5 sm:p-6 flex flex-col justify-between space-y-3">
                <div className="space-y-1.5">
                  <span className="text-[10px] font-mono font-bold text-[#E1C755] tracking-widest uppercase block">
                    PROJECT 02 / FABRICATION
                  </span>
                  <h3 className="text-base font-bold text-white hover-gold-text leading-snug">
                    {industrialProjects[1].title}
                  </h3>
                  <p className="text-xs text-neutral-300 leading-relaxed">
                    {industrialProjects[1].scope}
                  </p>
                </div>

                <div className="space-y-2 pt-3 border-t border-white/10">
                  <div className="text-[10.5px] font-mono text-[#E1C755]">
                    {industrialProjects[1].specs}
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {industrialProjects[1].tags.map((t, idx) => (
                      <span key={idx} className="text-[9.5px] bg-[#171717] text-neutral-300 px-2 py-0.5 rounded border border-[#2E323B]">
                        {t}
                      </span>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            {/* Project 03: Rail Track Infrastructure Siding */}
            <div className="bg-[#1F2228] border border-[#2E323B] rounded-2xl overflow-hidden flex flex-col sm:flex-row group hover:border-[#E1C755] transition-all duration-300 card-dark-elevate shadow-xl flex-1">
              <div 
                className="sm:w-1/2 relative overflow-hidden bg-[#0F0F11] cursor-pointer" 
                onClick={() => setSelectedProject(industrialProjects[2])}
              >
                <div className="h-56 sm:h-full w-full overflow-hidden">
                  <img
                    src={industrialProjects[2].image}
                    alt={industrialProjects[2].title}
                    className="w-full h-full object-cover object-center group-hover:scale-105 transition-transform duration-500"
                    loading="eager"
                    decoding="async"
                  />
                </div>
                <div className="absolute top-3 left-3">
                  <span className="bg-[#171717]/85 backdrop-blur-xs text-[#E1C755] text-[10px] font-black uppercase tracking-wider px-2.5 py-1 rounded border border-white/15">
                    {industrialProjects[2].badge}
                  </span>
                </div>
                <button
                  type="button"
                  aria-label="Enlarge photograph"
                  className="absolute bottom-3 right-3 w-8 h-8 rounded-full bg-[#171717]/80 backdrop-blur-xs text-[#E1C755] border border-white/20 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer shadow-lg"
                >
                  <Maximize2 className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className="sm:w-1/2 p-5 sm:p-6 flex flex-col justify-between space-y-3">
                <div className="space-y-1.5">
                  <span className="text-[10px] font-mono font-bold text-[#E1C755] tracking-widest uppercase block">
                    PROJECT 03 / INFRASTRUCTURE
                  </span>
                  <h3 className="text-base font-bold text-white hover-gold-text leading-snug">
                    {industrialProjects[2].title}
                  </h3>
                  <p className="text-xs text-neutral-300 leading-relaxed">
                    {industrialProjects[2].scope}
                  </p>
                </div>

                <div className="space-y-2 pt-3 border-t border-white/10">
                  <div className="text-[10.5px] font-mono text-[#E1C755]">
                    {industrialProjects[2].specs}
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {industrialProjects[2].tags.map((t, idx) => (
                      <span key={idx} className="text-[9.5px] bg-[#171717] text-neutral-300 px-2 py-0.5 rounded border border-[#2E323B]">
                        {t}
                      </span>
                    ))}
                  </div>
                </div>
              </div>
            </div>

          </div>

        </div>

        {/* Project Capabilities Callout Footer */}
        <div className="p-4 sm:p-5 rounded-xl bg-[#1F2228] border border-[#2E323B] flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-neutral-300">
          <div className="flex items-center gap-3">
            <span className="w-2.5 h-2.5 rounded-full bg-[#E1C755] shrink-0"></span>
            <span>
              Have a specialized engineering or heavy infrastructure project? Consult our engineering works for structural fabrication, material handling, and metrological testing.
            </span>
          </div>
          {onInquire && (
            <button
              type="button"
              onClick={onInquire}
              className="btn btn-gold btn-sm rounded-full px-5 font-bold shrink-0 shadow-md cursor-pointer text-xs"
            >
              Discuss Project Requirement
            </button>
          )}
        </div>

      </div>

      {/* Enlarged Lightbox Modal */}
      {selectedProject && (
        <div 
          className="fixed inset-0 z-50 bg-black/90 backdrop-blur-md flex items-center justify-center p-4 sm:p-6 animate-in fade-in duration-200"
          onClick={() => setSelectedProject(null)}
        >
          <div 
            className="relative max-w-4xl w-full bg-[#171717] border border-[#2E323B] rounded-2xl overflow-hidden shadow-2xl flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="p-4 sm:p-5 bg-[#1F2228] border-b border-[#2E323B] flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <span className="h-1.5 w-3 hazard-stripes inline-block"></span>
                <span className="bg-[#E1C755] text-[#171717] text-[10px] font-black uppercase tracking-wider px-2.5 py-0.5 rounded">
                  {selectedProject.badge}
                </span>
                <h3 className="text-sm sm:text-base font-bold text-white truncate max-w-lg">
                  {selectedProject.title}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedProject(null)}
                className="w-8 h-8 rounded-full bg-[#171717] text-neutral-400 hover:text-white hover:bg-neutral-800 flex items-center justify-center transition-colors cursor-pointer"
                aria-label="Close image viewer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Modal Image Viewport */}
            <div className="bg-[#0A0A0C] flex items-center justify-center p-2 sm:p-4 max-h-[65vh] overflow-hidden">
              <img
                src={selectedProject.image}
                alt={selectedProject.title}
                className="max-h-[60vh] w-auto max-w-full object-contain rounded-lg shadow-lg"
              />
            </div>

            {/* Modal Footer Scope Details */}
            <div className="p-4 sm:p-5 bg-[#1F2228] border-t border-[#2E323B] flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
              <div className="space-y-1">
                <span className="text-[10px] font-mono text-[#E1C755] block">
                  {selectedProject.specs}
                </span>
                <p className="text-neutral-300 leading-relaxed max-w-2xl">
                  {selectedProject.scope}
                </p>
              </div>
              {onInquire && (
                <button
                  type="button"
                  onClick={() => {
                    setSelectedProject(null);
                    onInquire();
                  }}
                  className="btn btn-gold btn-sm rounded-full px-5 font-bold shrink-0 shadow-md cursor-pointer text-xs"
                >
                  Inquire About Capabilities
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
