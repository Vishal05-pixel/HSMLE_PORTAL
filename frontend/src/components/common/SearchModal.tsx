import React, { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { Search, X, ChevronRight, Layers, ArrowRight, Loader2 } from 'lucide-react';
import { api } from '../../services/api';
import { Product } from '../../types';
import { stdImage } from '../../utils/images';

interface SearchModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const SearchModal: React.FC<SearchModalProps> = ({ isOpen, onClose }) => {
  const navigate = useNavigate();
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<Product[]>([]);
  const [loading, setLoading] = useState(false);
  const [selectedIndex, setSelectedIndex] = useState<number>(-1);
  const inputRef = useRef<HTMLInputElement>(null);
  const searchRequestRef = useRef(0);

  useEffect(() => {
    if (isOpen) {
      setTimeout(() => inputRef.current?.focus(), 50);
      setSelectedIndex(-1);
    } else {
      setQuery('');
      setResults([]);
      setSelectedIndex(-1);
    }
  }, [isOpen]);

  useEffect(() => {
    const requestId = ++searchRequestRef.current;

    if (!query.trim()) {
      setResults([]);
      setSelectedIndex(-1);
      setLoading(false);
      return;
    }

    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        const res = await api.getProducts({ q: query, limit: 6 });
        if (requestId !== searchRequestRef.current) return;
        setResults(res.items);
        setSelectedIndex(-1);
      } catch (err) {
        if (requestId !== searchRequestRef.current) return;
        console.error(err);
      } finally {
        if (requestId === searchRequestRef.current) setLoading(false);
      }
    }, 220);

    return () => clearTimeout(timer);
  }, [query]);

  // Keyboard navigation listener (Esc, ArrowDown, ArrowUp, Enter)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (!isOpen) return;

      if (e.key === 'Escape') {
        onClose();
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        setSelectedIndex((prev) => (results.length > 0 ? (prev + 1) % results.length : -1));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setSelectedIndex((prev) => (results.length > 0 ? (prev - 1 + results.length) % results.length : -1));
      } else if (e.key === 'Enter') {
        if (selectedIndex >= 0 && selectedIndex < results.length) {
          e.preventDefault();
          handleSelectProduct(results[selectedIndex]);
        } else if (query.trim()) {
          e.preventDefault();
          handleViewAll();
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, results, selectedIndex, query]);

  if (!isOpen) return null;

  const handleSelectProduct = (product: Product) => {
    onClose();
    navigate(`/products/${product.category_slug}/${product.slug}`);
  };

  const handleViewAll = () => {
    onClose();
    navigate(`/products?q=${encodeURIComponent(query)}`);
  };

  const popularSearches = ['Micro Vickers', 'Rockwell', 'Salt Spray', 'HCM-100', 'Polishing', 'Profile Projector'];

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center pt-16 sm:pt-20 px-3 sm:px-4 bg-slate-900/60 backdrop-blur-xs animate-fadeIn" role="dialog" aria-modal="true" aria-label="Search Equipment Catalogue">
      <div className="bg-white rounded-xl shadow-2xl border border-[#E5E5E5] w-full max-w-2xl overflow-hidden">
        {/* Search Input Bar */}
        <div className="p-3.5 sm:p-4 border-b border-[#E5E5E5] flex items-center space-x-3 bg-[#F5F5F5]">
          <Search className="w-5 h-5 text-[#171717] shrink-0" />
          <input
            ref={inputRef}
            type="text"
            placeholder="Search by machine, model (HCM-100, MHV-1000, 270L), or spec..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="w-full bg-transparent text-sm font-medium text-[#171717] placeholder-[#525252] focus:outline-hidden"
            aria-label="Search equipment"
          />
          {loading && <Loader2 className="w-4 h-4 text-[#171717] animate-spin shrink-0" />}
          {query && !loading && (
            <button
              type="button"
              onClick={() => setQuery('')}
              className="text-xs text-[#525252] hover:text-[#171717] px-1 font-semibold"
            >
              Clear
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-md text-[#525252] hover:text-[#171717] hover:bg-white transition-colors"
            title="Close (Esc)"
            aria-label="Close search"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Results Container */}
        <div className="max-h-96 overflow-y-auto p-2 divide-y divide-[#E5E5E5]">
          {loading && results.length === 0 ? (
            <div className="py-10 text-center text-xs text-[#525252] flex items-center justify-center space-x-2">
              <Loader2 className="w-4 h-4 animate-spin text-[#171717]" />
              <span>Searching HSMLE equipment catalogue...</span>
            </div>
          ) : results.length > 0 ? (
            <>
              {results.map((product, idx) => {
                const isSelected = selectedIndex === idx;
                return (
                  <div
                    key={product.slug}
                    onClick={() => handleSelectProduct(product)}
                    className={`p-3 rounded-lg cursor-pointer flex items-center justify-between transition-colors ${
                      isSelected ? 'bg-[#F5F5F5] border border-[#171717]' : 'hover:bg-[#F5F5F5]'
                    }`}
                  >
                    <div className="flex items-center space-x-3 min-w-0">
                      {product.images?.[0] ? (
                        <img
                          src={stdImage(product.images[0])}
                          alt={product.name}
                          className="w-12 h-12 object-contain rounded-md bg-white border border-[#E5E5E5] p-0.5 shrink-0"
                          loading="lazy"
                          decoding="async"
                        />
                      ) : (
                        <div className="w-12 h-12 bg-[#F5F5F5] rounded-md flex items-center justify-center text-[#171717] shrink-0 font-bold text-[10px]">
                          HSMLE
                        </div>
                      )}
                      <div className="min-w-0">
                        <div className="flex items-center space-x-2">
                          <span className="font-bold text-xs text-[#171717] truncate">
                            {product.name}
                          </span>
                          {product.model_number && (
                            <span className="text-[10px] font-mono font-semibold bg-white border border-[#E5E5E5] px-1.5 py-0.5 rounded text-[#171717] shrink-0">
                              {product.model_number}
                            </span>
                          )}
                        </div>
                        <span className="text-[11px] text-[#525252] capitalize block truncate">
                          {product.category_slug.replace(/-/g, ' ')}
                        </span>
                      </div>
                    </div>

                    <ChevronRight className="w-4 h-4 text-[#525252] shrink-0 ml-2" />
                  </div>
                );
              })}

              <div className="p-3 text-center border-t border-[#E5E5E5] bg-[#F5F5F5] -mx-2 -mb-2">
                <button
                  type="button"
                  onClick={handleViewAll}
                  className="text-xs font-bold text-[#171717] hover:underline inline-flex items-center transition-colors"
                >
                  View all matching results in catalogue <ArrowRight className="w-3.5 h-3.5 ml-1" />
                </button>
              </div>
            </>
          ) : query ? (
            <div className="py-8 text-center space-y-1">
              <p className="text-sm font-bold text-[#171717]">No matching machines found</p>
              <p className="text-xs text-[#525252]">
                Try checking the spelling or searching by category, such as 'Hardness', 'Cut-Off', or 'Chamber'.
              </p>
            </div>
          ) : (
            <div className="p-5 space-y-3">
              <span className="text-[11px] font-bold text-[#171717] uppercase tracking-wider block">
                Popular Searches
              </span>
              <div className="flex flex-wrap gap-2">
                {popularSearches.map((term) => (
                  <button
                    key={term}
                    type="button"
                    onClick={() => setQuery(term)}
                    className="text-xs text-[#171717] bg-[#F5F5F5] hover:bg-[#E5E5E5] border border-[#E5E5E5] px-2.5 py-1 rounded-md transition-colors"
                  >
                    {term}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
