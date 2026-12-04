import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { MapPin, Phone, Mail, ShieldCheck, MessageCircle, ArrowRight } from 'lucide-react';
import { api } from '../../services/api';

const divisionLinks = [
  { to: '/products?category=micro-vickers-hardness-testers', label: 'Micro Vickers Hardness Testers' },
  { to: '/products?category=rockwell-hardness-testers', label: 'Rockwell & Brinell Hardness Testers' },
  { to: '/products?category=salt-spray-chambers', label: 'Salt Spray & Corrosion Chambers' },
  { to: '/products?category=abrasive-cutting-machines', label: 'Abrasive Cutting / Cut-Off Machines' },
  { to: '/products?category=polishing-machines', label: 'Polishing & Buffing Specimen Machines' },
  { to: '/products?category=profile-projectors', label: 'Profile Projectors & Vision Systems' },
];

const quickLinks = [
  { to: '/', label: 'Home' },
  { to: '/products', label: 'Complete Product Catalogue (224 Machines)' },
  { to: '/projects', label: 'Engineering Projects & Capabilities' },
  { to: '/compare', label: 'Compare Specifications' },
  { to: '/about-us', label: 'Company Heritage & Works' },
  { to: '/contact', label: 'Contact & Factory Location' },
];

const headingClass = 'text-[11.5px] font-extrabold uppercase tracking-widest text-[#171717] mb-2.5 flex items-center gap-1.5';
const linkClass = 'text-[13px] text-[#525252] hover:text-[#171717] transition-colors leading-snug block';

export const Footer: React.FC = () => {
  const [whatsappNumber, setWhatsappNumber] = useState<string>('');

  useEffect(() => {
    api.getCompanyInfo()
      .then((info) => {
        if (info.whatsapp_number) {
          setWhatsappNumber(info.whatsapp_number);
        }
      })
      .catch(() => {});
  }, []);

  return (
    <footer className="bg-[#F5F4F0] border-t border-[#E5E5E5] text-sm text-[#525252]">
      {/* Formexa-inspired Industrial Hazard Stripe Line */}
      <div className="h-1.5 hazard-stripes w-full" aria-hidden="true"></div>

      {/* 1. Quality & Direct Helpline Header Strip */}
      <div className="border-b border-[#E5E5E5] bg-white">
        <div className="container-site flex flex-col md:flex-row items-start md:items-center justify-between gap-4 py-4">
          <div className="flex items-center gap-3.5">
            <span className="flex h-11 w-11 items-center justify-center rounded-lg border border-[#E5D57E] bg-[#FAF8EE] text-[#171717] shadow-2xs">
              <ShieldCheck className="h-6 w-6 text-[#E1C755] stroke-[2.5]" />
            </span>
            <div>
              <p className="text-[14px] font-extrabold text-[#171717] tracking-tight">
                ISO 9001:2015 Certified Manufacturing &amp; Precision Metrology
              </p>
              <p className="text-[12px] text-[#525252]">
                Supplying calibrated hardness testers, corrosion test chambers, and metallographic preparation systems across India.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-3">
            <a
              href="tel:+917065367774"
              className="rounded-lg border border-[#E5E5E5] bg-[#F5F4F0] px-4 py-2 hover:border-[#E1C755] hover:bg-white transition-all shadow-2xs"
            >
              <span className="block text-[10px] font-bold uppercase tracking-wider text-[#777777]">Sales &amp; Customer Helpline</span>
              <span className="text-sm font-bold text-[#171717]">+91 7065367774</span>
            </a>
            <a
              href="tel:01204017357"
              className="rounded-lg border border-[#E5E5E5] bg-[#F5F4F0] px-4 py-2 hover:border-[#171717] hover:bg-white transition-all shadow-2xs"
            >
              <span className="block text-[10px] font-bold uppercase tracking-wider text-[#777777]">Head Office Landline</span>
              <span className="text-sm font-bold text-[#171717]">0120-4017357</span>
            </a>
          </div>
        </div>
      </div>

      {/* 2. Main Multi-Column Editorial Grid */}
      <div className="container-site grid grid-cols-1 gap-8 py-8 sm:grid-cols-2 lg:grid-cols-12">
        {/* Brand & Identity — 4 Cols */}
        <div className="lg:col-span-4 space-y-3">
          <Link to="/" className="flex items-center gap-3">
            <div className="p-1 rounded bg-white border border-[#E5E5E5] shadow-2xs">
              <img
                src="/images/brand/hsmle-logo.webp"
                alt="HSMLE INDIA logo"
                width={40}
                height={40}
                className="h-9 w-auto object-contain"
                loading="lazy"
                decoding="async"
              />
            </div>
            <div className="leading-tight">
              <span className="text-base font-extrabold tracking-tight text-[#171717] block">
                HSMLE INDIA
              </span>
              <span className="text-[10px] font-medium text-[#777777]">
                Corporation
              </span>
            </div>
          </Link>

          <p className="text-[13px] leading-relaxed text-[#525252]">
            Manufacturer, supplier, and distributor of industrial material testing machinery, metallographic preparation systems, dimensional metrology instruments, and environmental test chambers.
          </p>

          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-[12px] pt-1.5 border-t border-[#E5E5E5]">
            <dt className="font-bold text-[#171717]">GSTIN</dt>
            <dd className="font-mono font-bold text-[#171717]">09AANFH3126K1Z4</dd>
            <dt className="font-bold text-[#171717]">Established</dt>
            <dd className="text-[#525252]">2019 (Ghaziabad Works)</dd>
            <dt className="font-bold text-[#171717]">Standard</dt>
            <dd className="text-[#525252]">ISO 9001:2015 Certified</dd>
          </dl>
        </div>

        {/* Divisions — 3 Cols */}
        <div className="lg:col-span-3">
          <h4 className={headingClass}>
            <span className="w-1.5 h-1.5 rounded-full bg-[#E1C755]"></span>
            Machinery Divisions
          </h4>
          <ul className="space-y-1.5">
            {divisionLinks.map((l) => (
              <li key={l.to}>
                <Link to={l.to} className={linkClass}>{l.label}</Link>
              </li>
            ))}
          </ul>
        </div>

        {/* Company & Ratings — 2 Cols */}
        <div className="lg:col-span-2">
          <h4 className={headingClass}>
            <span className="w-1.5 h-1.5 rounded-full bg-[#E1C755]"></span>
            Company
          </h4>
          <ul className="space-y-1.5">
            {quickLinks.map((l) => (
              <li key={l.to}>
                <Link to={l.to} className={linkClass}>{l.label}</Link>
              </li>
            ))}
          </ul>

          <h4 className={`${headingClass} mt-4`}>
            <span className="w-1.5 h-1.5 rounded-full bg-[#E1C755]"></span>
            Verified Ratings
          </h4>
          <ul className="space-y-1.5 text-[12px]">
            <li className="bg-white p-2 rounded border border-[#E5E5E5]">
              <span className="text-[#777777] block text-[10.5px]">IndiaMART Verified:</span>
              <strong className="text-[#171717] font-bold">4.3 / 5.0</strong>
              <span className="text-[11px] text-[#777777] ml-1">(7 Reviews)</span>
            </li>
            <li className="bg-white p-2 rounded border border-[#E5E5E5]">
              <span className="text-[#777777] block text-[10.5px]">TradeIndia Listing:</span>
              <strong className="text-[#171717] font-bold">4.0 / 5.0</strong>
              <span className="text-[11px] text-[#777777] ml-1">Verified Supplier</span>
            </li>
          </ul>
        </div>

        {/* Locations — 3 Cols */}
        <div className="lg:col-span-3">
          <h4 className={headingClass}>
            <span className="w-1.5 h-1.5 rounded-full bg-[#E1C755]"></span>
            Registered Office &amp; Works
          </h4>
          <ul className="space-y-2.5 text-[12px]">
            <li className="flex gap-2">
              <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-[#171717]" />
              <span className="leading-snug">
                <strong className="block text-[#171717] font-bold">Registered Head Office</strong>
                UGF-12 / 12A, Ansal Plaza-1, Chiranjeev Vihar, Ghaziabad, UP 201002, India
              </span>
            </li>
            <li className="flex gap-2">
              <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-[#E1C755]" />
              <span className="leading-snug">
                <strong className="block text-[#171717] font-bold">Factory Works</strong>
                Khasra No. 1250, Near Morta Bijli Ghar, Pillar No. 663, Meerut Road, Ghaziabad-201003, Uttar Pradesh
              </span>
            </li>
            <li className="flex items-center gap-2 pt-1 border-t border-[#E5E5E5]">
              <Mail className="h-4 w-4 shrink-0 text-[#777777]" />
              <a href="mailto:info@hsmleindia.com" className="font-semibold text-[#171717] hover:text-[#8A7216]">
                info@hsmleindia.com
              </a>
            </li>
            <li className="flex items-center gap-2">
              <Mail className="h-4 w-4 shrink-0 text-[#777777]" />
              <a href="mailto:sales@hsmleindia.com" className="font-semibold text-[#171717] hover:text-[#8A7216]">
                sales@hsmleindia.com
              </a>
            </li>
          </ul>
        </div>
      </div>

      {/* 3. Sub-Footer Bottom Bar */}
      <div className="border-t border-[#E5E5E5] bg-white text-[12px] text-[#777777]">
        <div className="container-site flex flex-col md:flex-row items-center justify-between gap-3 py-3">
          <p>© {new Date().getFullYear()} HSMLE INDIA Corporation. All Rights Reserved.</p>
          <div className="flex items-center gap-4 text-[11.5px]">
            <Link to="/about-us" className="hover:text-[#171717]">About</Link>
            <span>·</span>
            <Link to="/products" className="hover:text-[#171717]">Catalogue</Link>
            <span>·</span>
            <Link to="/contact" className="hover:text-[#171717]">Contact</Link>
            <span>·</span>
            <Link to="/admin" className="hover:text-[#171717]">Staff Portal</Link>
          </div>
        </div>
      </div>
    </footer>
  );
};
