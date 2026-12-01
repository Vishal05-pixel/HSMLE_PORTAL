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
  if (typeof machineIdOrSlug === 'number' || !isNaN(Number(machineIdOrSlug))) {
    const idKey = String(machineIdOrSlug);
    return registryMap[idKey] || null;
  }
  return slugIndex[String(machineIdOrSlug)] || null;
}

/**
 * Returns true if the product has a verified, approved canonical brochure.
 */
export function isBrochureApproved(machineIdOrSlug: number | string): boolean {
  const entry = getBrochureInfo(machineIdOrSlug);
  return Boolean(entry && entry.is_approved && entry.canonical_filename);
}

/**
 * Returns the direct download URL for the machine brochure (via backend proxy or static assets).
 */
export function getBrochureDownloadUrl(machineIdOrSlug: number | string): string {
  const entry = getBrochureInfo(machineIdOrSlug);
  if (!entry || !entry.is_approved) {
    return '';
  }
  // Return canonical download endpoint with force download query via configured API_BASE
  return buildApiUrl(`/documents/brochure/${entry.machine_id}?download=1`);
}

/**
 * Returns the browser viewing URL for the machine brochure.
 */
export function getBrochureViewUrl(machineIdOrSlug: number | string): string {
  const entry = getBrochureInfo(machineIdOrSlug);
  if (!entry || !entry.is_approved) {
    return '';
  }
  return buildApiUrl(`/documents/brochure/${entry.machine_id}`);
}

/**
 * Returns human-readable file size string (e.g. "269 KB").
 */
export function formatBrochureSize(bytes: number | null | undefined): string {
  if (!bytes) return 'A4 PDF';
  const kb = Math.round(bytes / 1024);
  return `${kb} KB`;
}
