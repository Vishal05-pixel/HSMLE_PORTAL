import registryData from '../data/approvedBrochuresRegistry.json';
import { buildApiUrl } from './api';

export interface BrochureRegistryEntry {
  machine_id: number;
  product_name: string;
  slug: string;
  model: string;
  category: string;
  approval_status: string;
  is_approved: boolean;
  canonical_filename: string | null;
  public_url: string | null;
  api_download_url: string | null;
  api_view_url: string | null;
  filesize_bytes: number | null;
  pdf_pages: number | null;
}

const registryMap: Record<string, BrochureRegistryEntry> = registryData as Record<string, BrochureRegistryEntry>;

// Index by slug as well
const slugIndex: Record<string, BrochureRegistryEntry> = {};
Object.values(registryMap).forEach((entry) => {
  if (entry.slug) {
    slugIndex[entry.slug] = entry;
  }
});

/**
 * Returns the brochure registry entry for a machine by its numeric ID or slug.
 */
export function getBrochureInfo(machineIdOrSlug: number | string): BrochureRegistryEntry | null {
  const keyStr = String(machineIdOrSlug);
  if (slugIndex[keyStr]) {
    return slugIndex[keyStr];
  }
  if (typeof machineIdOrSlug === 'number' || !isNaN(Number(machineIdOrSlug))) {
    return registryMap[keyStr] || null;
  }
  return null;
}

/**
 * Returns true if the product has a verified, approved canonical brochure.
 */
export function isBrochureApproved(machineIdOrSlug: number | string): boolean {
  const entry = getBrochureInfo(machineIdOrSlug);
  return Boolean(entry && entry.is_approved && entry.canonical_filename);
}

/**
 * Returns the direct download URL for the machine brochure (static CDN asset first, backend proxy fallback).
 */
export function getBrochureDownloadUrl(machineIdOrSlug: number | string): string {
  const entry = getBrochureInfo(machineIdOrSlug);
  if (!entry || !entry.is_approved) {
    return '';
  }
  if (entry.public_url) {
    return entry.public_url;
  }
  return buildApiUrl(`/documents/brochure/${entry.slug || entry.machine_id}?download=1`);
}

/**
 * Returns the browser viewing URL for the machine brochure.
 */
export function getBrochureViewUrl(machineIdOrSlug: number | string): string {
  const entry = getBrochureInfo(machineIdOrSlug);
  if (!entry || !entry.is_approved) {
    return '';
  }
  if (entry.public_url) {
    return entry.public_url;
  }
  return buildApiUrl(`/documents/brochure/${entry.slug || entry.machine_id}`);
}

/**
 * Returns human-readable file size string (e.g. "269 KB").
 */
export function formatBrochureSize(bytes: number | null | undefined): string {
  if (!bytes) return 'A4 PDF';
  const kb = Math.round(bytes / 1024);
  return `${kb} KB`;
}
