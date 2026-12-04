import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import {
  ShieldCheck, CheckCircle2, FileCheck, Star
} from 'lucide-react';
import { api } from '../services/api';
import { CompanyInfo } from '../types';

export const AboutPage: React.FC = () => {
  const [company, setCompany] = useState<CompanyInfo | null>(null);

  useEffect(() => {
    api.getCompanyInfo()
      .then(setCompany)
      .catch((err) => console.error(err));
  }, []);

  return (
    <div className="bg-[#F5F4F0] min-h-screen">
      <div className="container-site py-10 sm:py-14 space-y-12 sm:space-y-16">
        {/* 1. Header Banner */}
        <div className="border-b border-[#E5E5E5] pb-8 space-y-3">
          <div className="inline-flex items-center space-x-2 text-xs font-bold uppercase tracking-wider text-[#171717] bg-[#F5F4F0] px-3 py-1 rounded-md border border-[#E5E5E5]">
            <span className="w-1.5 h-1.5 rounded-full bg-[#E1C755]"></span>
            <ShieldCheck className="w-4 h-4 text-[#171717]" />
            <span>ISO 9001:2015 Certified Manufacturing Enterprise</span>
          </div>
          <h1 className="text-3xl sm:text-5xl font-black text-[#171717] tracking-tight">
            About HSMLE INDIA Corporation
          </h1>
          <p className="text-sm sm:text-base text-[#525252] max-w-3xl leading-relaxed">
            Pioneering high-precision dimensional metrology, hardness testing systems, and metallographic sample preparation instruments for engineering institutions, automotive tier-1 suppliers, foundries, and defense laboratories across India.
          </p>
        </div>

        {/* 2. Main Narrative & Core Facts */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-start">
          <div className="lg:col-span-7 space-y-6 text-sm text-[#525252] leading-relaxed">
            <div className="space-y-2">
              <span className="eyebrow-gold">Company Background</span>
              <h2 className="text-2xl font-bold text-[#171717] tracking-tight">
                Corporate Profile &amp; Engineering Heritage
              </h2>
            </div>
            <p>
              Established in <strong className="text-[#171717]">2019</strong>, <strong className="text-[#171717]">HSMLE INDIA Corporation</strong> is a recognized leader in precision material testing and dimensional metrology across India. Headquartered in <strong className="text-[#171717]">Ghaziabad, Uttar Pradesh</strong>, we engineer, manufacture, and supply comprehensive quality testing instruments.
            </p>
            <p>
              Our core product lines encompass Micro Vickers Hardness Testers, Rockwell and Brinell Hardness Testers, ASTM B117 compliant Salt Spray Chambers, Heavy-Duty Abrasive Cutting Machines, Variable Speed Specimen Polishers, Profile Projectors, and Vision Measuring Machines.
            </p>
            <p>
              We adhere to rigorous quality verification protocols. Every instrument delivered is tested for structural rigidity, drive motor calibration, optical measurement accuracy, and electrical safety to ensure seamless integration into manufacturing plants and NABL accredited laboratories.
            </p>

            {/* Facility Photo Grid */}
            <div className="pt-2 grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="rounded-lg overflow-hidden border border-[#E5E5E5] group bg-[#F5F4F0]">
                <div className="h-44 overflow-hidden">
                  <img
                    src="/images/facility/factory-exterior.webp"
                    alt="HSMLE Manufacturing Works — Meerut Road, Ghaziabad"
                    className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
                    loading="lazy"
                    decoding="async"
                  />
                </div>
                <div className="p-3 text-[11px] font-semibold text-[#171717] bg-white border-t border-[#E5E5E5] flex items-center justify-between">
                  <span>Meerut Road Works Facility</span>
                  <span className="text-[#777777] font-mono text-[10px]">Ghaziabad, UP</span>
                </div>
              </div>

              <div className="rounded-lg overflow-hidden border border-[#E5E5E5] group bg-[#F5F4F0]">
                <div className="h-44 overflow-hidden">
                  <img
                    src="/images/facility/fabrication-bay.webp"
                    alt="Structural Fabrication Bay & Metrology Assembly"
                    className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
                    loading="lazy"
                    decoding="async"
                  />
                </div>
                <div className="p-3 text-[11px] font-semibold text-[#171717] bg-white border-t border-[#E5E5E5] flex items-center justify-between">
                  <span>Assembly &amp; Fabrication</span>
                  <span className="text-[#777777] font-mono text-[10px]">Machining Line</span>
                </div>
              </div>
            </div>

            {/* Metrics */}
            <div className="pt-2 grid grid-cols-3 gap-4">
              <div className="p-4 bg-[#F5F4F0] border-l-2 border-[#E1C755] border-y border-r border-[#E5E5E5] rounded-r-lg">
                <span className="block text-2xl font-black text-[#171717]">2019</span>
                <span className="text-xs font-semibold text-[#525252]">Year Established</span>
              </div>
              <div className="p-4 bg-[#F5F4F0] border-l-2 border-[#E1C755] border-y border-r border-[#E5E5E5] rounded-r-lg">
                <span className="block text-2xl font-black text-[#171717]">ISO 9001</span>
                <span className="text-xs font-semibold text-[#525252]">Certified Quality</span>
              </div>
              <div className="p-4 bg-[#F5F4F0] border-l-2 border-[#E1C755] border-y border-r border-[#E5E5E5] rounded-r-lg">
                <span className="block text-2xl font-black text-[#171717]">125+</span>
                <span className="text-xs font-semibold text-[#525252]">Catalogue Models</span>
              </div>
            </div>
          </div>

          {/* Corporate Credentials Card */}
          <div className="lg:col-span-5 bg-white border-t-2 border-[#E1C755] border-x border-b border-[#E5E5E5] rounded-xl p-6 shadow-sm space-y-6">
            <div className="border-b border-[#E5E5E5] pb-3 flex items-center justify-between">
              <h3 className="font-bold text-sm text-[#171717] uppercase tracking-wider flex items-center">
                <FileCheck className="w-4 h-4 text-[#171717] mr-2" /> Verified Corporate Details
              </h3>
              <span className="text-[10px] font-bold uppercase tracking-wider bg-[#F5F4F0] text-[#171717] px-2 py-0.5 rounded border border-[#E5E5E5]">
                Active Records
              </span>
            </div>

            <div className="space-y-3 text-xs">
              <div className="flex justify-between py-2 border-b border-[#E5E5E5]">
                <span className="text-[#525252] font-medium">Legal Corporate Name:</span>
                <span className="font-bold text-[#171717] text-right">HSMLE INDIA Corporation</span>
              </div>
              <div className="flex justify-between py-2 border-b border-[#E5E5E5]">
                <span className="text-[#525252] font-medium">Quality Management System:</span>
                <span className="font-bold text-[#171717] text-right flex items-center">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-600 mr-1.5 inline-block"></span>
                  ISO 9001:2015
                </span>
              </div>
              <div className="flex justify-between py-2 border-b border-[#E5E5E5]">
                <span className="text-[#525252] font-medium">GST Identification:</span>
                <span className="font-mono font-bold text-[#171717] text-right">09AANFH3126K1Z4</span>
              </div>
              <div className="flex justify-between py-2 border-b border-[#E5E5E5]">
                <span className="text-[#525252] font-medium">Nature of Business:</span>
                <span className="font-semibold text-[#171717] text-right">Manufacturer &amp; Exporter</span>
              </div>
              <div className="flex justify-between py-2 border-b border-[#E5E5E5]">
                <span className="text-[#525252] font-medium">Head Office:</span>
                <span className="font-medium text-[#171717] text-right max-w-[210px] leading-snug">
                  UGF-12 / 12A, Ansal Plaza-1, Chiranjeev Vihar, Ghaziabad 201002
                </span>
              </div>
              <div className="flex justify-between py-2">
                <span className="text-[#525252] font-medium">Manufacturing Works:</span>
                <span className="font-medium text-[#171717] text-right max-w-[210px] leading-snug">
                  Khasra No. 1250, Near Morta Bijli Ghar, Pillar No. 663, Meerut Road, Ghaziabad-201003, Uttar Pradesh
                </span>
              </div>
            </div>

            <div className="pt-2">
              <Link
                to="/contact"
                className="btn-gold w-full py-2.5 text-xs uppercase tracking-wider text-center block"
              >
                Contact Sales &amp; Engineering Desk
              </Link>
            </div>
          </div>
        </div>

        {/* 3. Verified Directory Ratings Section */}
        <div className="bg-[#F5F4F0] border border-[#E5E5E5] rounded-xl p-6 sm:p-8 space-y-6">
          <div>
            <span className="eyebrow-gold">
              Public Directory Listings
            </span>
            <h2 className="text-xl sm:text-2xl font-black text-[#171717] tracking-tight mt-1">
              Verified Customer Ratings &amp; Profiles
            </h2>
            <p className="text-xs text-[#525252] mt-1">
              Ratings are displayed exclusively from verified public directory listings and certified business profiles.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="bg-white border border-[#E5E5E5] rounded-lg p-5 shadow-xs space-y-3">
              <div className="flex justify-between items-center">
                <span className="font-bold text-sm text-[#171717]">IndiaMART Trust Profile</span>
                <span className="text-xs font-bold text-[#171717] bg-[#F5F4F0] px-2.5 py-0.5 rounded border border-[#E5E5E5] flex items-center gap-1">
                  <Star className="w-3.5 h-3.5 fill-[#E1C755] text-[#E1C755]" />
                  <span>4.3 / 5.0</span>
                </span>
              </div>
              <p className="text-xs text-[#525252] leading-relaxed">
                Based on <strong className="text-[#171717]">7 verified customer ratings</strong> and active supplier status for testing instruments and hardness testers in Ghaziabad, UP.
              </p>
              <div className="text-[11px] text-[#777777] font-mono">
                Source: hsmleindia.in Schema.org &amp; IndiaMART
              </div>
            </div>

            <div className="bg-white border border-[#E5E5E5] rounded-lg p-5 shadow-xs space-y-3">
              <div className="flex justify-between items-center">
                <span className="font-bold text-sm text-[#171717]">TradeIndia Verified Directory</span>
                <span className="text-xs font-bold text-[#171717] bg-[#F5F4F0] px-2.5 py-0.5 rounded border border-[#E5E5E5] flex items-center gap-1">
                  <Star className="w-3.5 h-3.5 fill-[#E1C755] text-[#E1C755]" />
                  <span>4.0 / 5.0</span>
                </span>
              </div>
              <p className="text-xs text-[#525252] leading-relaxed">
                Published directory rating for HSMLE INDIA Corporation. Review count is unverified on the platform and thus transparently omitted.
              </p>
              <div className="text-[11px] text-[#777777] font-mono">
                Source: TradeIndia B2B Directory
              </div>
            </div>
          </div>
        </div>

        {/* 4. Transparency & Client Discrepancy Audit */}
        {company && company.discrepancy_audit && (
          <div className="border border-[#E5E5E5] rounded-xl p-6 sm:p-8 space-y-4 bg-white shadow-xs">
            <div className="flex items-center space-x-2 text-[#171717]">
              <CheckCircle2 className="w-5 h-5 shrink-0 text-[#171717]" />
              <h3 className="font-bold text-base text-[#171717]">
                Corporate Data Verification &amp; Client Confirmation Audit
              </h3>
            </div>
            <p className="text-xs text-[#525252] leading-relaxed">
              As mandated by our master implementation standards, discrepancies between published corporate records are audited below for client confirmation rather than arbitrarily mixed:
            </p>

            <div className="border border-[#E5E5E5] rounded-lg overflow-x-auto text-xs">
              <table className="min-w-full divide-y divide-[#E5E5E5]">
                <thead className="bg-[#F5F4F0]">
                  <tr>
                    <th className="px-4 py-3 text-left font-bold text-[#171717]">Parameter</th>
                    <th className="px-4 py-3 text-left font-bold text-[#171717]">Published Source A (hsmleindia.in)</th>
                    <th className="px-4 py-3 text-left font-bold text-[#171717]">Published Source B (hsmleindia.com)</th>
                    <th className="px-4 py-3 text-left font-bold text-[#171717]">Resolution &amp; Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E5E5E5] bg-white">
                  {company.discrepancy_audit.map((d, i) => (
                    <tr key={i} className={i % 2 === 0 ? 'bg-white' : 'bg-[#F5F4F0]/60'}>
                      <td className="px-4 py-3 font-bold text-[#171717]">{d.parameter}</td>
                      <td className="px-4 py-3 text-[#525252] font-mono text-[11px]">{d.source_a}</td>
                      <td className="px-4 py-3 text-[#525252] font-mono text-[11px]">{d.source_b}</td>
                      <td className="px-4 py-3 text-[#171717] font-medium">{d.status}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
