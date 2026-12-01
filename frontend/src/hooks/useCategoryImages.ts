import { useEffect, useState } from 'react';
import { api } from '../services/api';
import { Product } from '../types';

/**
 * Builds a lookup of one authentic catalogue photograph per category, using
 * the existing public products API (read-only). Results are cached for the session
 * so the header, homepage strip and showcase section share a single fetch.
 */
export interface CategoryImageInfo {
  image: string;
  productName: string;
  count: number;
}

let cache: Record<string, CategoryImageInfo> | null = null;
let inflight: Promise<Record<string, CategoryImageInfo>> | null = null;

const load = async (): Promise<Record<string, CategoryImageInfo>> => {
  if (cache) return cache;
  if (inflight) return inflight;

  inflight = (async () => {
    const all: Product[] = [];
    let page = 1;
    let totalPages = 1;
    do {
      const res = await api.getProducts({ page, limit: 100, sort: 'name_asc' });
      all.push(...res.items);
      totalPages = res.total_pages;
      page += 1;
    } while (page <= totalPages && page <= 5);

    const map: Record<string, CategoryImageInfo> = {};
    // Prefer featured products as the representative photograph of a category
    const ordered = [...all].sort((a, b) => Number(!!b.is_featured) - Number(!!a.is_featured));
    for (const p of ordered) {
      const img = p.images?.[0];
      if (!map[p.category_slug]) {
        if (img) map[p.category_slug] = { image: img, productName: p.name, count: 0 };
      }
      if (map[p.category_slug]) map[p.category_slug].count += 1;
    }
    cache = map;
    return map;
  })();

  try {
    return await inflight;
  } finally {
    inflight = null;
  }
};

export const useCategoryImages = () => {
  const [images, setImages] = useState<Record<string, CategoryImageInfo>>(cache || {});
  const [loading, setLoading] = useState(!cache);

  useEffect(() => {
    if (cache) return;
    let active = true;
    load()
      .then((m) => active && setImages(m))
      .catch((err) => console.error('Error loading category imagery:', err))
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, []);

  return { images, loading };
};
