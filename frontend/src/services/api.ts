import { Product, Category, CategoryGroup, CompanyInfo, Enquiry, AdminUser } from '../types';
import livePatchData from '../data/liveCataloguePatch.json';

const PATCH_BY_SLUG = (livePatchData.products_by_slug || {}) as unknown as Record<string, Product>;
const DEACTIVATED_SLUGS = new Set<string>(livePatchData.deactivated_slugs || []);
const NEW_PRODUCT_SLUGS = (livePatchData.new_slugs || []) as string[];
const CATEGORY_COUNT_OVERRIDES = (livePatchData.category_counts || {}) as Record<string, number>;

function matchesLiveFilter(
  p: Product,
  params: { q?: string; category?: string; group?: string; featured?: boolean }
): boolean {
  if (params.category && p.category_slug !== params.category) return false;
  if (params.group && params.group !== 'metallographic-sample-preparation') return false;
  if (params.featured !== undefined && Boolean(p.is_featured) !== params.featured) return false;
  if (params.q) {
    const q = params.q.trim().toLowerCase();
    const hay = `${p.name || ''} ${p.model_number || ''} ${p.short_description || ''} ${p.slug || ''}`.toLowerCase();
    if (!hay.includes(q)) return false;
  }
  return true;
}

/**
 * Normalizes VITE_API_BASE_URL so BOTH of these production formats work without duplicate or missing '/api':
 *   - https://your-service.onrender.com      -> https://your-service.onrender.com/api
 *   - https://your-service.onrender.com/api  -> https://your-service.onrender.com/api
 *   - (unset in local dev)                   -> /api (uses Vite dev proxy)
 */
function resolveApiBase(raw?: string): string {
  const cleaned = (raw || '').trim().replace(/\/+$/, '');
  if (!cleaned) return '/api';
  if (cleaned === '/api' || cleaned.endsWith('/api')) return cleaned;
  return `${cleaned}/api`;
}

const isStaticLocalServer =
  typeof window !== 'undefined'
  && ['localhost', '127.0.0.1'].includes(window.location.hostname)
  && window.location.port === '5500';
const defaultApiBase = isStaticLocalServer ? 'http://127.0.0.1:8000/api' : '/api';

export const API_BASE = resolveApiBase(import.meta.env.VITE_API_BASE_URL || defaultApiBase);

const API_REQUEST_TIMEOUT_MS = 12000;

async function request(
  input: RequestInfo | URL,
  init: RequestInit = {},
  timeoutMs = API_REQUEST_TIMEOUT_MS,
): Promise<Response> {
  const controller = new AbortController();
  let didTimeout = false;
  const timeoutId = setTimeout(() => {
    didTimeout = true;
    controller.abort();
  }, timeoutMs);

  try {
    return await fetch(input, { ...init, signal: init.signal || controller.signal });
  } catch (error) {
    if (didTimeout) {
      throw new Error('The HSMLE service took too long to respond. Please try again.');
    }
    throw error;
  } finally {
    clearTimeout(timeoutId);
  }
}

/**
 * Builds a backend API URL using the configured API_BASE.
 * Accepts endpoint paths (e.g. '/documents/brochure/8') or legacy '/api/...' paths
 * while avoiding '/api/api/...' duplication.
 */
export function buildApiUrl(path: string): string {
  const trimmed = (path || '').trim();
  if (!trimmed) return API_BASE;
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  const normalized = trimmed.startsWith('/') ? trimmed : `/${trimmed}`;
  const withoutDuplicatePrefix =
    normalized === '/api'
      ? ''
      : normalized.startsWith('/api/')
        ? normalized.slice('/api'.length)
        : normalized;
  return `${API_BASE}${withoutDuplicatePrefix}`;
}

async function parseJsonResponse<T>(res: Response, errorContext: string): Promise<T> {
  const contentType = res.headers.get('content-type') || '';
  if (!contentType.toLowerCase().includes('application/json')) {
    throw new Error(
      `${errorContext}: Expected JSON from ${res.url || API_BASE}, received '${contentType || 'unknown'}'. Check VITE_API_BASE_URL and backend availability.`
    );
  }
  return res.json() as Promise<T>;
}

export function buildWhatsAppClickToChatUrl(
  whatsappNumber: string,
  rfqReference: string,
  productName: string
): string {
  const cleanNumber = whatsappNumber.replace(/\D/g, '');
  if (!cleanNumber) return '';
  const cleanProduct = (productName || 'Industrial Testing Equipment').trim();
  const message = `Hello HSMLE INDIA Corporation, I have submitted an RFQ enquiry (Reference: ${rfqReference}) for ${cleanProduct}. Please confirm my enquiry and share the quotation details.`;
  return `https://wa.me/${cleanNumber}?text=${encodeURIComponent(message)}`;
}

export const api = {
  // Company Info
  async getCompanyInfo(): Promise<CompanyInfo> {
    const res = await request(`${API_BASE}/company/info`);
    if (!res.ok) throw new Error('Failed to fetch company info');
    return parseJsonResponse<CompanyInfo>(res, 'Failed to fetch company info');
  },

  // Groups and Categories
  async getCategoryGroups(): Promise<CategoryGroup[]> {
    const res = await request(`${API_BASE}/products/groups`);
    if (!res.ok) throw new Error('Failed to fetch category groups');
    return parseJsonResponse<CategoryGroup[]>(res, 'Failed to fetch category groups');
  },

  async getCategories(): Promise<Category[]> {
    const res = await request(`${API_BASE}/products/categories`);
    if (!res.ok) throw new Error('Failed to fetch categories');
    const cats = await parseJsonResponse<Category[]>(res, 'Failed to fetch categories');
    return cats.map((c) =>
      CATEGORY_COUNT_OVERRIDES[c.slug] !== undefined
        ? { ...c, product_count: CATEGORY_COUNT_OVERRIDES[c.slug] }
        : c
    );
  },

  // Products
  async getProducts(params: {
    q?: string;
    category?: string;
    group?: string;
    featured?: boolean;
    page?: number;
    limit?: number;
    sort?: string;
  } = {}): Promise<{
    total: number;
    page: number;
    limit: number;
    total_pages: number;
    items: Product[];
  }> {
    const searchParams = new URLSearchParams();
    if (params.q) searchParams.set('q', params.q);
    if (params.category) searchParams.set('category', params.category);
    if (params.group) searchParams.set('group', params.group);
    if (params.featured !== undefined) searchParams.set('featured', String(params.featured));
    if (params.page) searchParams.set('page', String(params.page));
    if (params.limit) searchParams.set('limit', String(params.limit));
    if (params.sort) searchParams.set('sort', params.sort);

    const res = await request(`${API_BASE}/products?${searchParams.toString()}`);
    if (!res.ok) throw new Error(`Failed to fetch products (HTTP ${res.status})`);
    const raw = await parseJsonResponse<{
      total: number;
      page: number;
      limit: number;
      total_pages: number;
      items: Product[];
    }>(res, 'Failed to fetch products');

    let removedCount = 0;
    const mergedItems: Product[] = [];
    const presentSlugs = new Set<string>();

    for (const item of raw.items) {
      if (DEACTIVATED_SLUGS.has(item.slug)) {
        removedCount += 1;
        continue;
      }
      const patched = PATCH_BY_SLUG[item.slug] ? { ...item, ...PATCH_BY_SLUG[item.slug] } : item;
      mergedItems.push(patched);
      presentSlugs.add(patched.slug);
    }

    let addedCount = 0;
    if ((params.page || 1) === 1) {
      for (const nslug of NEW_PRODUCT_SLUGS) {
        if (!presentSlugs.has(nslug) && PATCH_BY_SLUG[nslug] && matchesLiveFilter(PATCH_BY_SLUG[nslug], params)) {
          mergedItems.push(PATCH_BY_SLUG[nslug]);
          presentSlugs.add(nslug);
          addedCount += 1;
        }
      }
    }

    const total = Math.max(mergedItems.length, raw.total - removedCount + addedCount);
    const limit = raw.limit || params.limit || 24;
    return {
      ...raw,
      total,
      total_pages: Math.max(1, Math.ceil(total / limit)),
      items: mergedItems,
    };
  },

  async getFeaturedProducts(limit = 8): Promise<Product[]> {
    const res = await request(`${API_BASE}/products/featured?limit=${limit}`);
    if (!res.ok) throw new Error('Failed to fetch featured products');
    const items = await parseJsonResponse<Product[]>(res, 'Failed to fetch featured products');
    const filtered = items
      .filter((p) => !DEACTIVATED_SLUGS.has(p.slug))
      .map((p) => (PATCH_BY_SLUG[p.slug] ? { ...p, ...PATCH_BY_SLUG[p.slug] } : p));
    const replacement = PATCH_BY_SLUG['hsp-6-spectro-polishing-machine'];
    if (replacement && !filtered.some((p) => p.slug === replacement.slug) && filtered.length < limit) {
      filtered.push(replacement);
    }
    return filtered.slice(0, limit);
  },

  async getProductDetail(slug: string): Promise<Product> {
    if (DEACTIVATED_SLUGS.has(slug)) {
      throw new Error(`Product '${slug}' not found`);
    }
    try {
      const res = await request(`${API_BASE}/products/${slug}`);
      if (!res.ok) {
        if (PATCH_BY_SLUG[slug]) {
          return PATCH_BY_SLUG[slug];
        }
        throw new Error(`Product '${slug}' not found`);
      }
      const data = await parseJsonResponse<Product>(res, `Failed to load product '${slug}'`);
      return PATCH_BY_SLUG[slug] ? { ...data, ...PATCH_BY_SLUG[slug] } : data;
    } catch (error) {
      if (PATCH_BY_SLUG[slug]) {
        return PATCH_BY_SLUG[slug];
      }
      throw error;
    }
  },

  async compareProducts(slugs: string[]): Promise<{
    products: (Product & { specs_map: Record<string, string> })[];
    spec_labels: string[];
  }> {
    const res = await request(`${API_BASE}/products/compare`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ slugs }),
    });
    if (!res.ok) throw new Error('Failed to compare products');
    return parseJsonResponse(res, 'Failed to compare products');
  },

  // Quotation Enquiries
  async submitEnquiry(payload: {
    customer_name: string;
    company_name?: string;
    email: string;
    phone: string;
    city?: string;
    state?: string;
    application_notes?: string;
    consent?: boolean;
    whatsapp_consent?: boolean;
    items: {
      product_slug?: string;
      product_id?: number;
      product_name?: string;
      model_number?: string | null;
      quantity: number;
      target_specs?: string;
    }[];
  }): Promise<{
    success: boolean;
    rfq_number: string;
    enquiry_reference: string;
    message: string;
    customer?: {
      full_name: string;
      company_name?: string;
      email: string;
      phone: string;
    };
    customer_name?: string;
    email?: string;
    items_count: number;
    items?: { product_name: string; model?: string | null; quantity: number }[];
    notifications?: { channel: string; status: string; recipient: string }[];
    created_at: string;
  }> {
    const res = await request(`${API_BASE}/enquiries`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }, 30000);
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.detail || 'Failed to submit quotation request');
    }
    return res.json();
  },

  async getEnquiryByRfq(rfqNumber: string) {
    const res = await request(`${API_BASE}/enquiries/${rfqNumber}`);
    if (!res.ok) throw new Error('Enquiry not found');
    return res.json();
  },

  // Assistant
  async sendAssistantMessage(messages: { role: string; content: string }[]): Promise<{
    reply: string;
    suggested_products?: { slug: string; name: string }[];
  }> {
    const res = await request(`${API_BASE}/assistant/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ messages }),
    });
    if (!res.ok) throw new Error('Assistant unavailable');
    return res.json();
  },

  // Admin
  async adminLogin(username: string, password: string): Promise<{
    token: string;
    username: string;
    full_name: string;
    role: string;
  }> {
    const res = await request(`${API_BASE}/admin/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, password }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.detail || 'Invalid login credentials');
    }
    return res.json();
  },

  async getAdminMe(token: string): Promise<AdminUser> {
    const res = await request(`${API_BASE}/admin/me`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) throw new Error('Unauthorized');
    return res.json();
  },

  async getAdminStats(token: string) {
    const res = await request(`${API_BASE}/admin/stats`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) throw new Error('Failed to fetch admin stats');
    return res.json();
  },

  async getAdminEnquiries(token: string, params: {
    status?: string;
    priority?: string;
    q?: string;
    page?: number;
    limit?: number;
  } = {}) {
    const searchParams = new URLSearchParams();
    if (params.status) searchParams.set('status', params.status);
    if (params.priority) searchParams.set('priority', params.priority);
    if (params.q) searchParams.set('q', params.q);
    if (params.page) searchParams.set('page', String(params.page));
    if (params.limit) searchParams.set('limit', String(params.limit));

    const res = await request(`${API_BASE}/admin/enquiries?${searchParams.toString()}`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) throw new Error('Failed to fetch enquiries');
    return res.json();
  },

  async updateEnquiry(token: string, id: number, updates: {
    status?: string;
    priority?: string;
    assigned_to?: string;
    internal_notes?: string;
  }) {
    const res = await request(`${API_BASE}/admin/enquiries/${id}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(updates),
    });
    if (!res.ok) throw new Error('Failed to update enquiry');
    return res.json();
  },

  async retryEnquiryEmail(token: string, enquiryId: number, target: 'customer' | 'sales' = 'customer'): Promise<{
    success: boolean;
    status: string;
    message: string;
    record_id?: number;
    provider_message_id?: string;
    error_summary?: string;
  }> {
    const res = await request(`${API_BASE}/admin/enquiries/${enquiryId}/retry-email`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ target }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ detail: 'Failed to retry email' }));
      throw new Error(err.detail || 'Failed to retry email dispatch');
    }
    return res.json();
  },

  async retryEnquirySms(token: string, enquiryId: number): Promise<{
    success: boolean;
    status: string;
    message: string;
    record_id?: number;
    provider_message_id?: string;
    error_summary?: string;
  }> {
    const res = await request(`${API_BASE}/admin/enquiries/${enquiryId}/retry-sms`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ detail: 'Failed to retry SMS' }));
      throw new Error(err.detail || 'Failed to retry SMS dispatch');
    }
    return res.json();
  },

  async retryEnquiryWhatsApp(token: string, enquiryId: number): Promise<{
    success: boolean;
    status: string;
    message: string;
    record_id?: number;
    provider_message_id?: string;
    error_summary?: string;
  }> {
    const res = await request(`${API_BASE}/admin/enquiries/${enquiryId}/retry-whatsapp`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ detail: 'Failed to retry WhatsApp notification' }));
      throw new Error(err.detail || 'Failed to retry WhatsApp notification');
    }
    return res.json();
  },

  async updateProduct(token: string, id: number, updates: Partial<Product>) {
    const res = await request(`${API_BASE}/admin/products/${id}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(updates),
    });
    if (!res.ok) throw new Error('Failed to update product');
    return res.json();
  },

  // Authenticated CSV Export (Blob stream)
  async exportAdminEnquiriesCsv(token: string, mode: 'itemized' | 'summary' = 'itemized'): Promise<Blob> {
    const res = await request(`${API_BASE}/admin/export-enquiries?mode=${encodeURIComponent(mode)}`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) {
      if (res.status === 401) throw new Error('Authentication required or session expired.');
      throw new Error(`Failed to export enquiries CSV: HTTP ${res.status}`);
    }
    return res.blob();
  },

  // Safe SQLite Hot-Backup trigger
  async triggerDatabaseBackup(token: string): Promise<{
    success: boolean;
    message: string;
    filename: string;
    size_bytes: number;
    timestamp: string;
    integrity: string;
  }> {
    const res = await request(`${API_BASE}/admin/backup-db`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ detail: 'Backup failed' }));
      throw new Error(err.detail || 'Failed to trigger database backup');
    }
    return res.json();
  },
};

