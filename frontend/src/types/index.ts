export interface SpecItem {
  label: string;
  value: string;
}

export interface Product {
  id: number;
  slug: string;
  name: string;
  model_number?: string | null;
  category_slug: string;
  category_name?: string;
  category_group?: string | null;
  short_description?: string | null;
  description_html?: string | null;
  specs: SpecItem[];
  images: string[];
  brochures?: string[];
  videos?: string[];
  price?: number | null;
  price_unit?: string;
  price_approved?: boolean;
  moq?: string | null;
  source_urls?: string[];
  verification_status?: string;
  is_featured?: boolean;
  is_active?: boolean;
  created_at?: string;
  related?: Product[];
}

export interface Category {
  id: number;
  slug: string;
  name: string;
  parent_group_slug?: string | null;
  product_count: number;
}

export interface CategoryGroup {
  id: number;
  slug: string;
  name: string;
  description?: string | null;
  categories: Category[];
}

export interface RfqBasketItem {
  product_slug: string;
  product_name: string;
  model_number?: string | null;
  image?: string | null;
  quantity: number;
  target_specs?: string;
}

export interface EnquiryItem {
  id: number;
  product_slug?: string;
  product_name: string;
  model_number?: string;
  quantity: number;
  target_specs?: string;
}

export interface Enquiry {
  id: number;
  rfq_number: string;
  customer_name: string;
  company_name?: string;
  email: string;
  phone: string;
  city?: string;
  state?: string;
  application_notes?: string;
  status: string;
  priority: string;
  assigned_to?: string;
  internal_notes?: string;
  created_at: string;
  items: EnquiryItem[];
}

export interface VerifiedRating {
  platform: string;
  rating: number;
  max_rating: number;
  review_count: number | null;
  source_url: string;
  notes: string;
}

export interface DiscrepancyItem {
  parameter: string;
  source_a: string;
  source_b: string;
  status: string;
}

export interface CompanyInfo {
  name: string;
  legal_status: string;
  founded_year: number;
  gstin: string;
  office_address: string;
  factory_address: string;
  primary_phone: string;
  landline_phone: string;
  whatsapp_number: string;
  official_email: string;
  sales_email: string;
  primary_domain: string;
  secondary_domain: string;
  geo: {
    latitude: number;
    longitude: number;
  };
  verified_ratings: VerifiedRating[];
  discrepancy_audit: DiscrepancyItem[];
}

export interface AdminUser {
  username: string;
  full_name: string;
  role: string;
}
