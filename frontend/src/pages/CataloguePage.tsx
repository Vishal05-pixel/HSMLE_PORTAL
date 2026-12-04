import React, { useState, useEffect } from 'react';
import { useSearchParams, Link } from 'react-router-dom';
import { Search, Filter, X, ChevronRight, SlidersHorizontal, Phone, Check, ShieldCheck, ArrowRight, AlertCircle, RotateCcw } from 'lucide-react';
import { api } from '../services/api';
import { Product, Category, CategoryGroup } from '../types';
import { ProductCard } from '../components/common/ProductCard';
import { CategoryRail } from '../components/common/CategoryRail';
import { useRfq } from '../context/RfqContext';

export const CataloguePage: React.FC = () => {
  const { openRfqModal } = useRfq();
  const [searchParams, setSearchParams] = useSearchParams();

  // URL query params
  const currentCategory = searchParams.get('category') || '';
  const currentGroup = searchParams.get('group') || '';
  const currentSearch = searchParams.get('q') || '';
  const currentPage = parseInt(searchParams.get('page') || '1', 10);
  const currentSort = searchParams.get('sort') || 'name_asc';

  // State
  const [products, setProducts] = useState<Product[]>([]);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [categories, setCategories] = useState<Category[]>([]);
  const [groups, setGroups] = useState<CategoryGroup[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [retryAttempt, setRetryAttempt] = useState(0);
  const [searchInput, setSearchInput] = useState(currentSearch);
  const [mobileFilterOpen, setMobileFilterOpen] = useState(false);

  // Sync search input if URL changes externally
  useEffect(() => {
    setSearchInput(currentSearch);
  }, [currentSearch]);

  // Load categories & groups once
  useEffect(() => {
    Promise.all([api.getCategories(), api.getCategoryGroups()])
      .then(([cats, grps]) => {
        setCategories(cats);
        setGroups(grps);
      })
      .catch((err) => console.error(err));
  }, []);

  // Fetch products on filter change
  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    api.getProducts({
      q: currentSearch,
      category: currentCategory,
      group: currentGroup,
      page: currentPage,
      limit: 12,
      sort: currentSort,
    })
      .then((res) => {
        if (!active) return;
        setProducts(res.items);
        setTotal(res.total);
        setTotalPages(res.total_pages);
      })
      .catch((err) => {
        if (!active) return;
        console.error(err);
        setError(err instanceof Error ? err.message : 'The equipment catalogue could not be loaded.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [currentCategory, currentGroup, currentSearch, currentPage, currentSort, retryAttempt]);

  // Atomic update query params helper
  const updateParams = (updates: Record<string, string | null>) => {
    const next = new URLSearchParams(searchParams);
    for (const [key, value] of Object.entries(updates)) {
      if (value !== null && value !== undefined && value !== '') {
        next.set(key, value);
      } else {
        next.delete(key);
      }
    }
    if (!('page' in updates)) {
      next.set('page', '1');
    }
    setSearchParams(next);
  };

  const updateParam = (key: string, value: string | null) => {
    updateParams({ [key]: value });
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    updateParam('q', searchInput.trim() || null);
  };

  const handleClearAll = () => {
    setSearchInput('');
    setSearchParams(new URLSearchParams());
  };

  // Find active category / group object
  const activeCategoryObj = categories.find((c) => c.slug === currentCategory);
  const activeGroupObj = groups.find((g) => g.slug === currentGroup);
  const totalCatalogueCount = categories.reduce((acc, c) => acc + c.product_count, 0) || total || 224;

  return (
    <div className="bg-[#F5F4F0] min-h-screen">
      {/* 1. Category Quick Selector Banner */}
      <div className="border-b border-[#E5E5E5] bg-[#F5F4F0] py-3">
        <div className="w-full max-w-[1600px] 2xl:max-w-[1720px] mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between mb-2">
            <div className="flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-[#E1C755]"></span>
              <span className="eyebrow text-[#171717]">Category Navigation</span>
            </div>
            {(currentCategory || currentGroup || currentSearch) && (
              <button
                type="button"
                onClick={handleClearAll}
                className="text-xs font-bold text-[#171717] hover:text-[#8A7216] underline cursor-pointer"
              >
                Reset to All Equipment ({totalCatalogueCount})
              </button>
            )}
          </div>
          <CategoryRail activeSlug={currentCategory} compact />
        </div>
      </div>

      <div className="w-full max-w-[1600px] 2xl:max-w-[1720px] mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8">
        {/* Breadcrumb Navigation */}
        <nav className="flex items-center flex-wrap gap-1.5 text-xs text-[#525252] uppercase tracking-wider mb-6">
          <Link to="/" className="hover:text-[#171717] font-semibold">Home</Link>
          <span className="text-[#D4D4D4]">/</span>
          <Link to="/products" className="hover:text-[#171717] font-semibold">Equipment Catalogue</Link>
          {activeGroupObj && (
            <>
              <span className="text-[#D4D4D4]">/</span>
              <span className="text-[#525252]">{activeGroupObj.name}</span>
            </>
          )}
          {activeCategoryObj && (
            <>
              <span className="text-[#D4D4D4]">/</span>
              <span className="text-[#171717] font-bold">{activeCategoryObj.name}</span>
            </>
          )}
        </nav>

        {/* Main Catalogue Layout */}
        <div className="flex flex-col lg:flex-row gap-6 lg:gap-8 items-start w-full">
          {/* Left Sidebar: Filter Drawer */}
          <aside
            onClick={(e) => {
              if (e.target === e.currentTarget) setMobileFilterOpen(false);
            }}
            className={`${
              mobileFilterOpen
                ? 'block fixed inset-0 z-50 p-4 bg-black/60 backdrop-blur-xs overflow-y-auto'
                : 'hidden'
            } lg:block lg:sticky lg:top-24 w-full lg:w-[270px] xl:w-[285px] shrink-0`}
          >
            <div className="bg-white border border-[#E5E5E5] rounded-xl p-5 space-y-4 max-w-lg mx-auto lg:max-w-none shadow-xs lg:max-h-[calc(100vh-7rem)] lg:overflow-y-auto">
              {/* Sidebar Header */}
              <div className="flex justify-between items-center pb-3 border-b border-[#E5E5E5]">
                <div className="flex items-center space-x-2">
                  <Filter className="w-4 h-4 text-[#171717]" />
                  <h2 className="text-sm font-extrabold text-[#171717] uppercase tracking-wide">
                    Filter Equipment
                  </h2>
                </div>
                <div className="flex items-center space-x-2">
                  {(currentCategory || currentGroup || currentSearch) && (
                    <button
                      type="button"
                      onClick={handleClearAll}
                      className="text-xs font-semibold text-[#8A7216] hover:underline cursor-pointer"
                    >
                      Clear All
                    </button>
                  )}
                  {mobileFilterOpen && (
                    <button
                      type="button"
                      onClick={() => setMobileFilterOpen(false)}
                      className="lg:hidden p-1 text-[#525252] hover:text-[#171717] cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>

              {/* Keyword Search within results */}
              <form onSubmit={handleSearchSubmit} className="space-y-1.5">
                <label className="block text-[10.5px] font-bold text-[#171717] uppercase tracking-wider">
                  Model / Spec Search
                </label>
                <div className="relative">
                  <input
                    type="text"
                    placeholder="Search model, ASTM, spec..."
                    value={searchInput}
                    onChange={(e) => setSearchInput(e.target.value)}
                    className="w-full text-xs px-3 py-2 pr-8 border border-[#E5E5E5] rounded-md bg-[#F5F4F0] text-[#171717] focus:bg-white focus:outline-hidden focus:border-[#E1C755] transition-colors"
                  />
                  <button
                    type="submit"
                    className="absolute right-2.5 top-2.5 text-[#525252] hover:text-[#171717] cursor-pointer"
                    title="Search"
                  >
                    <Search className="w-3.5 h-3.5" />
                  </button>
                </div>
              </form>

              {/* Active Filter Chips */}
              {(currentCategory || currentGroup || currentSearch) && (
                <div className="pb-3 border-b border-[#E5E5E5] space-y-1.5">
                  <span className="text-[10px] font-bold text-[#777777] uppercase tracking-wider block">
                    Active Filters
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {currentSearch && (
                      <span className="inline-flex items-center text-xs text-[#171717] bg-[#F5F4F0] border border-[#E5E5E5] px-2 py-0.5 rounded-md">
                        <span className="truncate max-w-[130px]">"{currentSearch}"</span>
                        <button
                          type="button"
                          onClick={() => {
                            setSearchInput('');
                            updateParam('q', null);
                          }}
                          className="ml-1 text-[#525252] hover:text-[#171717] cursor-pointer"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </span>
                    )}
                    {activeCategoryObj && (
                      <span className="inline-flex items-center text-xs text-[#171717] bg-[#FAF8EE] border border-[#E5D57E] px-2 py-0.5 rounded-md font-semibold">
                        <span className="truncate max-w-[130px]">{activeCategoryObj.name}</span>
                        <button
                          type="button"
                          onClick={() => updateParam('category', null)}
                          className="ml-1 text-[#8A7216] hover:text-[#171717] cursor-pointer"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </span>
                    )}
                    {activeGroupObj && !currentCategory && (
                      <span className="inline-flex items-center text-xs text-[#171717] bg-[#FAF8EE] border border-[#E5D57E] px-2 py-0.5 rounded-md font-semibold">
                        <span className="truncate max-w-[130px]">{activeGroupObj.name}</span>
                        <button
                          type="button"
                          onClick={() => updateParam('group', null)}
                          className="ml-1 text-[#8A7216] hover:text-[#171717] cursor-pointer"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </span>
                    )}
                  </div>
                </div>
              )}

              {/* Equipment Divisions & Category Lists */}
              <div className="space-y-4">
                <div>
                  <h3 className="text-[10.5px] font-bold text-[#171717] uppercase tracking-wider mb-2 flex items-center justify-between">
                    <span>Machinery Divisions</span>
                    <span className="text-[10px] text-[#777777] font-normal">All 6 Divisions</span>
                  </h3>
                  <div className="space-y-1">
                    <button
                      type="button"
                      role="checkbox"
                      aria-checked={!currentCategory && !currentGroup}
                      onClick={() => {
                        updateParams({ category: null, group: null });
                      }}
                      className={`w-full text-left text-xs py-1.5 px-2.5 rounded-md flex items-center justify-between transition-all cursor-pointer ${
                        !currentCategory && !currentGroup
                          ? 'font-bold text-[#171717] bg-[#FAF8EE] border border-[#E5D57E]'
                          : 'text-[#525252] hover:bg-[#F5F4F0] hover:text-[#171717] border border-transparent'
                      }`}
                    >
                      <span className="flex items-center">
                        <span
                          className={`w-3.5 h-3.5 mr-2 rounded-xs border flex items-center justify-center text-[9px] font-bold transition-colors ${
                            !currentCategory && !currentGroup
                              ? 'bg-[#E1C755] border-[#E1C755] text-[#171717]'
                              : 'border-[#D4D4D4] bg-white text-transparent'
                          }`}
                        >
                          ✓
                        </span>
                        <span>All Equipment</span>
                      </span>
                      <span className="text-[11px] text-[#525252] font-mono font-semibold">{totalCatalogueCount}</span>
                    </button>

                    {groups.map((grp) => {
                      const isGrpActive = currentGroup === grp.slug && !currentCategory;
                      const count = grp.categories.reduce((acc, c) => acc + c.product_count, 0);
                      return (
                        <button
                          key={grp.slug}
                          type="button"
                          role="checkbox"
                          aria-checked={isGrpActive}
                          onClick={() => {
                            updateParams({
                              group: isGrpActive ? null : grp.slug,
                              category: null,
                            });
                          }}
                          className={`w-full text-left text-xs py-1.5 px-2.5 rounded-md flex items-center justify-between transition-all cursor-pointer ${
                            isGrpActive
                              ? 'font-bold text-[#171717] bg-[#FAF8EE] border border-[#E5D57E]'
                              : 'text-[#525252] hover:bg-[#F5F4F0] hover:text-[#171717] border border-transparent'
                          }`}
                        >
                          <span className="flex items-center truncate mr-2">
                            <span
                              className={`w-3.5 h-3.5 mr-2 rounded-xs border shrink-0 flex items-center justify-center text-[9px] font-bold transition-colors ${
                                isGrpActive
                                  ? 'bg-[#E1C755] border-[#E1C755] text-[#171717]'
                                  : 'border-[#D4D4D4] bg-white text-transparent'
                              }`}
                            >
                              ✓
                            </span>
                            <span className="truncate">{grp.name}</span>
                          </span>
                          <span className="text-[11px] text-[#777777] font-mono shrink-0">
                            {count}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="pt-3 border-t border-[#E5E5E5]">
                  <h3 className="text-[10.5px] font-bold text-[#171717] uppercase tracking-wider mb-2 flex items-center justify-between">
                    <span>Specific Categories</span>
                    <span className="text-[10px] text-[#777777] font-normal">({categories.length || 19})</span>
                  </h3>
                  <div className="space-y-0.5">
                    {categories.map((c) => {
                      const isCatActive = currentCategory === c.slug;
                      return (
                        <button
                          key={c.slug}
                          type="button"
                          role="checkbox"
                          aria-checked={isCatActive}
                          onClick={() => {
                            updateParams({
                              category: isCatActive ? null : c.slug,
                              group: null,
                            });
                          }}
                          className={`w-full text-left text-xs py-1 px-2 rounded-md flex items-center justify-between transition-colors cursor-pointer ${
                            isCatActive
                              ? 'font-bold text-[#171717] bg-[#FAF8EE] border border-[#E5D57E]'
                              : 'text-[#525252] hover:bg-[#F5F4F0] hover:text-[#171717] border border-transparent'
                          }`}
                        >
                          <span className="flex items-center truncate mr-2">
                            <span
                              className={`w-3 h-3 mr-2 rounded-xs border shrink-0 flex items-center justify-center text-[8px] font-bold transition-colors ${
                                isCatActive
                                  ? 'bg-[#E1C755] border-[#E1C755] text-[#171717]'
                                  : 'border-[#D4D4D4] bg-white text-transparent'
                              }`}
                            >
                              ✓
                            </span>
                            <span className="truncate">{c.name}</span>
                          </span>
                          <span
                            className={`text-[10.5px] font-mono shrink-0 ${
                              isCatActive ? 'text-[#171717] font-bold' : 'text-[#8C8C8C]'
                            }`}
                          >
                            ({c.product_count})
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Sidebar Action / Consultation CTA */}
              <div className="pt-4 border-t border-[#E5E5E5] space-y-2">
                <button
                  type="button"
                  onClick={() => openRfqModal()}
                  className="w-full btn btn-gold btn-sm flex items-center justify-center gap-1.5 font-bold shadow-xs cursor-pointer"
                >
                  <span>Request Custom Quote</span>
                </button>

                <a
                  href="tel:+917065367774"
                  className="flex items-center justify-center gap-1.5 text-[11px] font-semibold text-[#525252] hover:text-[#171717] transition-colors py-1"
                >
                  <Phone className="w-3.5 h-3.5 text-[#E1C755]" />
                  <span>Technical Desk: +91 7065367774</span>
                </a>

                {mobileFilterOpen && (
                  <button
                    type="button"
                    onClick={() => setMobileFilterOpen(false)}
                    className="w-full btn btn-primary lg:hidden mt-2 cursor-pointer"
                  >
                    Apply Filters ({total} Machines)
                  </button>
                )}
              </div>
            </div>
          </aside>

          {/* Right Column: Full-Width Machinery Listing */}
          <main className="flex-1 min-w-0 space-y-5 w-full">
            {/* Header: Title, Count & Reset Action */}
            <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-3 pb-2 border-b border-[#E5E5E5]">
              <div className="flex flex-wrap items-baseline gap-2.5">
                <h1 className="text-xl sm:text-2xl font-extrabold text-[#171717] tracking-tight">
                  {activeCategoryObj
                    ? activeCategoryObj.name
                    : activeGroupObj
                    ? activeGroupObj.name
                    : 'Industrial Material Testing Machinery'}
                </h1>
                <span className="text-xs font-mono font-bold bg-[#F5F4F0] text-[#171717] px-2 py-0.5 rounded border border-[#E5E5E5]">
                  {total} {total === 1 ? 'Machine' : 'Machines'}
                </span>
              </div>
              {(currentCategory || currentGroup || currentSearch) && (
                <button
                  type="button"
                  onClick={handleClearAll}
                  className="text-xs font-bold text-[#8A7216] hover:underline flex items-center gap-1 self-start sm:self-auto cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                  <span>Clear All Filters</span>
                </button>
              )}
            </div>

            {/* Filter & Sorting Toolbar */}
            <div className="bg-white border border-[#E5E5E5] rounded-xl p-3 sm:p-4 w-full space-y-3 shadow-2xs">
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 w-full">
                {/* Mobile Filter Drawer Button */}
                <button
                  type="button"
                  onClick={() => setMobileFilterOpen(true)}
                  className="lg:hidden flex items-center justify-center space-x-1.5 px-3 py-2 bg-[#F5F4F0] text-[#171717] text-xs font-bold rounded-lg border border-[#E5E5E5] shrink-0 cursor-pointer"
                >
                  <SlidersHorizontal className="w-3.5 h-3.5 text-[#171717]" />
                  <span>Filter Menu</span>
                </button>

                {/* Keyword Search Field */}
                <form onSubmit={handleSearchSubmit} className="relative flex-1 min-w-[220px]">
                  <Search className="w-4 h-4 text-[#777777] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    placeholder="Search model, ASTM standard, or machine name..."
                    value={searchInput}
                    onChange={(e) => setSearchInput(e.target.value)}
                    className="w-full text-xs pl-9 pr-8 py-2.5 border border-[#E5E5E5] rounded-lg bg-[#F5F4F0] text-[#171717] placeholder-[#777777] focus:bg-white focus:outline-hidden focus:border-[#E1C755] transition-colors"
                  />
                  {searchInput && (
                    <button
                      type="button"
                      onClick={() => {
                        setSearchInput('');
                        updateParam('q', null);
                      }}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#525252] hover:text-[#171717] cursor-pointer"
                      title="Clear search"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </form>

                {/* Category / Division Quick Dropdown */}
                <div className="w-full sm:w-60 shrink-0">
                  <select
                    value={
                      currentCategory
                        ? `cat:${currentCategory}`
                        : currentGroup
                        ? `grp:${currentGroup}`
                        : ''
                    }
                    onChange={(e) => {
                      const val = e.target.value;
                      if (!val) {
                        updateParams({ category: null, group: null });
                      } else if (val.startsWith('grp:')) {
                        updateParams({
                          group: val.replace('grp:', ''),
                          category: null,
                        });
                      } else if (val.startsWith('cat:')) {
                        updateParams({
                          category: val.replace('cat:', ''),
                          group: null,
                        });
                      }
                    }}
                    aria-label="Filter by category or division"
                    className="w-full px-3 py-2.5 border border-[#E5E5E5] rounded-lg bg-white text-[#171717] text-xs font-semibold focus:outline-hidden focus:border-[#E1C755] cursor-pointer"
                  >
                    <option value="">All Categories &amp; Divisions ({total})</option>
                    <optgroup label="Equipment Divisions">
                      {groups.map((g) => (
                        <option key={`grp-${g.slug}`} value={`grp:${g.slug}`}>
                          Division: {g.name}
                        </option>
                      ))}
                    </optgroup>
                    <optgroup label="Individual Categories">
                      {categories.map((c) => (
                        <option key={`cat-${c.slug}`} value={`cat:${c.slug}`}>
                          {c.name} ({c.product_count})
                        </option>
                      ))}
                    </optgroup>
                  </select>
                </div>

                {/* Sort Option Dropdown */}
                <div className="w-full sm:w-52 shrink-0">
                  <select
                    value={currentSort}
                    onChange={(e) => updateParam('sort', e.target.value)}
                    aria-label="Sort machinery"
                    className="w-full px-3 py-2.5 border border-[#E5E5E5] rounded-lg bg-white text-[#171717] text-xs font-semibold focus:outline-hidden focus:border-[#E1C755] cursor-pointer"
                  >
                    <option value="name_asc">Sort: Name (A-Z)</option>
                    <option value="name_desc">Sort: Name (Z-A)</option>
                    <option value="model">Sort: Model Number</option>
                    <option value="newest">Sort: Recently Catalogued</option>
                  </select>
                </div>
              </div>

              {/* Active Filter Badges Bar */}
              {(currentCategory || currentGroup || currentSearch) && (
                <div className="flex flex-wrap items-center gap-2 pt-2.5 border-t border-[#E5E5E5] text-xs">
                  <span className="text-[11px] font-bold text-[#525252] mr-1">Active Criteria:</span>
                  {currentSearch && (
                    <span className="inline-flex items-center text-xs text-[#171717] bg-[#F5F4F0] border border-[#E5E5E5] px-2.5 py-0.5 rounded-md">
                      <span>"{currentSearch}"</span>
                      <button
                        type="button"
                        onClick={() => {
                          setSearchInput('');
                          updateParam('q', null);
                        }}
                        className="ml-1 text-[#525252] hover:text-[#171717] cursor-pointer"
                        title="Remove search filter"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </span>
                  )}
                  {activeCategoryObj && (
                    <span className="inline-flex items-center text-xs text-[#171717] bg-[#FAF8EE] border border-[#E5D57E] px-2.5 py-0.5 rounded-md font-bold">
                      <span>Category: {activeCategoryObj.name}</span>
                      <button
                        type="button"
                        onClick={() => updateParam('category', null)}
                        className="ml-1 text-[#8A7216] hover:text-[#171717] cursor-pointer"
                        title="Remove category filter"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </span>
                  )}
                  {activeGroupObj && !currentCategory && (
                    <span className="inline-flex items-center text-xs text-[#171717] bg-[#FAF8EE] border border-[#E5D57E] px-2.5 py-0.5 rounded-md font-bold">
                      <span>Division: {activeGroupObj.name}</span>
                      <button
                        type="button"
                        onClick={() => updateParam('group', null)}
                        className="ml-1 text-[#8A7216] hover:text-[#171717] cursor-pointer"
                        title="Remove division filter"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={handleClearAll}
                    className="text-[11px] font-bold text-[#8A7216] hover:underline ml-auto cursor-pointer"
                  >
                    Reset All
                  </button>
                </div>
              )}
            </div>

            {/* Products Grid or Empty State */}
            {loading ? (
              <div className="py-24 text-center text-[#525252] text-sm bg-white border border-[#E5E5E5] rounded-xl p-8 shadow-xs">
                Loading equipment catalogue...
              </div>
            ) : error ? (
              <div className="p-10 text-center space-y-4 bg-white border border-red-200 rounded-xl shadow-xs">
                <div className="w-12 h-12 bg-red-50 text-red-600 rounded-full flex items-center justify-center mx-auto border border-red-200">
                  <AlertCircle className="w-6 h-6" />
                </div>
                <div className="space-y-1">
                  <h3 className="text-base font-bold text-[#171717]">Catalogue temporarily unavailable</h3>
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
            ) : products.length > 0 ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-5 lg:gap-6">
                {products.map((p) => (
                  <ProductCard key={p.slug} product={p} />
                ))}
              </div>
            ) : (
              <div className="p-12 text-center space-y-4 bg-white border border-[#E5E5E5] rounded-xl shadow-xs">
                <div className="w-14 h-14 bg-[#FAF8EE] text-[#8A7216] rounded-full flex items-center justify-center mx-auto border border-[#E5D57E]">
                  <Search className="w-7 h-7 text-[#E1C755]" />
                </div>
                <div className="space-y-1">
                  <h3 className="text-base font-bold text-[#171717]">No machines match the selected filter</h3>
                  <p className="text-xs sm:text-sm text-[#525252] max-w-md mx-auto leading-relaxed">
                    Try clearing your search keyword, resetting category filters, or requesting a custom equipment proposal directly from our engineering desk.
                  </p>
                </div>
                <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                  <button
                    type="button"
                    onClick={handleClearAll}
                    className="btn btn-outline btn-sm cursor-pointer"
                  >
                    Clear All Filters
                  </button>
                  <button
                    type="button"
                    onClick={() => openRfqModal()}
                    className="btn btn-gold btn-sm font-bold cursor-pointer"
                  >
                    Request Custom Equipment Quote
                  </button>
                </div>
              </div>
            )}

            {/* Pagination Controls */}
            {totalPages > 1 && (
              <div className="pt-6 border-t border-[#E5E5E5] flex flex-wrap items-center justify-between gap-3 text-xs">
                <span className="text-[#525252]">
                  Showing Page <strong className="text-[#171717]">{currentPage}</strong> of <strong className="text-[#171717]">{totalPages}</strong>
                </span>

                <div className="flex items-center space-x-1.5">
                  <button
                    type="button"
                    disabled={currentPage <= 1}
                    onClick={() => updateParam('page', String(currentPage - 1))}
                    className="px-3 py-1.5 border border-[#E5E5E5] rounded-md text-xs font-semibold text-[#171717] disabled:opacity-40 hover:bg-[#F5F4F0] transition-colors cursor-pointer"
                  >
                    Previous
                  </button>

                  {Array.from({ length: totalPages }, (_, i) => i + 1).map((pageNum) => {
                    if (
                      pageNum === 1 ||
                      pageNum === totalPages ||
                      (pageNum >= currentPage - 1 && pageNum <= currentPage + 1)
                    ) {
                      return (
                        <button
                          key={pageNum}
                          type="button"
                          onClick={() => updateParam('page', String(pageNum))}
                          className={`w-8 h-8 rounded-md text-xs font-bold transition-all cursor-pointer ${
                            pageNum === currentPage
                              ? 'bg-[#E1C755] text-[#171717] shadow-xs'
                              : 'border border-[#E5E5E5] text-[#171717] hover:bg-[#F5F4F0]'
                          }`}
                        >
                          {pageNum}
                        </button>
                      );
                    }
                    if (
                      pageNum === currentPage - 2 ||
                      pageNum === currentPage + 2
                    ) {
                      return <span key={pageNum} className="px-1 text-[#777777]">…</span>;
                    }
                    return null;
                  })}

                  <button
                    type="button"
                    disabled={currentPage >= totalPages}
                    onClick={() => updateParam('page', String(currentPage + 1))}
                    className="px-3 py-1.5 border border-[#E5E5E5] rounded-md text-xs font-semibold text-[#171717] disabled:opacity-40 hover:bg-[#F5F4F0] transition-colors cursor-pointer"
                  >
                    Next
                  </button>
                </div>
              </div>
            )}
          </main>
        </div>
      </div>
    </div>
  );
};
