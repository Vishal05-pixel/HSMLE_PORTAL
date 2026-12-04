import React, { useState, useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import { Layers, Trash2, ArrowLeft, Loader2 } from 'lucide-react';
import { useRfq } from '../context/RfqContext';
import { api } from '../services/api';
import { stdImage } from '../utils/images';

export const ComparePage: React.FC = () => {
  const { compareList, removeFromCompare, clearCompare, openRfqModal } = useRfq();
  const [comparisonData, setComparisonData] = useState<{
    products: any[];
    spec_labels: string[];
  } | null>(null);
  const [loading, setLoading] = useState(false);
  const previousCompareSlugsRef = useRef<string[]>([]);
  const currentCompareSlugsRef = useRef<string[]>([]);

  useEffect(() => {
    const currentSlugs = compareList.map((product) => product.slug);
    const previousSlugs = previousCompareSlugsRef.current;
    const isRemovalOnly =
      previousSlugs.length > currentSlugs.length &&
      currentSlugs.every((slug) => previousSlugs.includes(slug));

    previousCompareSlugsRef.current = currentSlugs;
    currentCompareSlugsRef.current = currentSlugs;

    if (currentSlugs.length >= 2 && !isRemovalOnly) {
      setLoading(true);
      const requestedSlugs = currentSlugs;
      api.compareProducts(requestedSlugs)
        .then((data) => {
          const latestSlugs = currentCompareSlugsRef.current;
          const latestListIsRemovalOnly = latestSlugs.every((slug) => requestedSlugs.includes(slug));

          if (!latestListIsRemovalOnly) return;

          setComparisonData({
            ...data,
            products: data.products.filter((product) => latestSlugs.includes(product.slug)),
          });
        })
        .catch((err) => console.error(err))
        .finally(() => {
          const latestSlugs = currentCompareSlugsRef.current;
          if (latestSlugs.every((slug) => requestedSlugs.includes(slug))) {
            setLoading(false);
          }
        });
    } else if (isRemovalOnly) {
      setComparisonData((previousData) => {
        if (!previousData) return previousData;

        return {
          ...previousData,
          products: previousData.products.filter((product) => currentSlugs.includes(product.slug)),
        };
      });
    } else {
      setComparisonData(null);
    }
  }, [compareList]);

  if (compareList.length < 2) {
    const singleMachine = compareList[0];
    return (
      <div className="bg-[#F5F4F0] min-h-screen">
        <div className="container-site py-16 text-center space-y-6 max-w-xl mx-auto">
          <div className="w-16 h-16 bg-[#F5F4F0] text-[#171717] rounded-full flex items-center justify-center mx-auto border border-[#E5E5E5]">
            <Layers className="w-8 h-8" />
          </div>
          <div className="space-y-2">
            <span className="eyebrow-gold">Side-by-Side Metrology Analysis</span>
            <h2 className="text-2xl sm:text-3xl font-black text-[#171717]">Compare Industrial Equipment</h2>
            <p className="text-xs sm:text-sm text-[#525252] leading-relaxed">
              {singleMachine
                ? 'You have selected 1 machine. Add at least one more machine from the catalogue to compare technical parameters side-by-side.'
                : 'Select at least 2 machines from the catalogue to compare technical specifications, load capacities, and operating parameters side-by-side.'}
            </p>
          </div>

          {singleMachine && (
            <div className="p-4 bg-[#F5F4F0] border border-[#E5E5E5] rounded-xl flex items-center justify-between text-left gap-3 max-w-md mx-auto">
              <div className="flex items-center space-x-3 min-w-0">
                {singleMachine.images?.[0] ? (
                  <img
                    src={stdImage(singleMachine.images[0])}
                    alt={singleMachine.name}
                    className="w-12 h-12 object-contain bg-white rounded border border-[#E5E5E5] p-1 shrink-0"
                    loading="lazy"
                    decoding="async"
                  />
                ) : (
                  <div className="w-12 h-12 bg-white rounded border border-[#E5E5E5] flex items-center justify-center text-[10px] font-bold text-[#171717] shrink-0">
                    HSMLE
                  </div>
                )}
                <div className="min-w-0">
                  <span className="font-bold text-xs text-[#171717] truncate block">{singleMachine.name}</span>
                  {singleMachine.model_number && (
                    <span className="text-[10px] font-mono text-[#525252] font-semibold">
                      Model: {singleMachine.model_number}
                    </span>
                  )}
                </div>
              </div>
              <button
                type="button"
                onClick={() => removeFromCompare(singleMachine.slug)}
                className="text-xs text-red-600 hover:text-red-700 font-semibold p-1 shrink-0"
                title="Remove"
              >
                Remove
              </button>
            </div>
          )}

          <div className="pt-2 flex flex-col sm:flex-row items-center justify-center gap-3">
            <Link
              to="/products"
              className="btn-gold btn-md inline-flex items-center"
            >
              <ArrowLeft className="w-4 h-4 mr-1.5" />
              <span>Browse Catalogue to Add Machines</span>
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="bg-[#F5F4F0] min-h-screen">
      <div className="container-site py-8 sm:py-10 space-y-6">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-4 border-b border-[#E5E5E5] gap-3">
          <div>
            <span className="eyebrow-gold">
              Side-by-Side Analysis
            </span>
            <h1 className="text-2xl sm:text-3xl font-black text-[#171717] tracking-tight mt-0.5">
              Equipment Specification Matrix
            </h1>
            <p className="text-xs text-[#525252] mt-0.5">
              Comparing <strong className="text-[#171717]">{compareList.length}</strong> machines across verified engineering parameters.
            </p>
          </div>

          <div className="flex items-center space-x-3">
            <button
              type="button"
              onClick={clearCompare}
              className="px-3 py-1.5 text-xs text-red-600 hover:text-red-700 font-semibold flex items-center border border-red-200 rounded-lg hover:bg-red-50 transition-colors"
            >
              <Trash2 className="w-3.5 h-3.5 mr-1" /> Clear Comparison
            </button>
            <Link
              to="/products"
              className="btn btn-outline btn-sm bg-white hover:bg-[#171717] hover:text-white"
            >
              + Add Another Machine
            </Link>
          </div>
        </div>

        {/* Comparison Table */}
        {loading ? (
          <div className="py-24 text-center text-[#525252] text-sm bg-white border border-[#E5E5E5] rounded-xl p-12 flex items-center justify-center space-x-2">
            <Loader2 className="w-4 h-4 animate-spin text-[#171717]" />
            <span>Aligning machine parameters and specifications...</span>
          </div>
        ) : comparisonData ? (
          <div className="bg-white border border-[#E5E5E5] rounded-xl overflow-x-auto shadow-xs">
            <table className="min-w-full divide-y divide-[#E5E5E5] text-xs">
              {/* Header Row: Images & Titles */}
              <thead className="bg-[#F5F4F0]">
                <tr>
                  <th className="p-4 text-left font-bold text-[#171717] w-56 uppercase tracking-wider text-[11px] border-r border-[#E5E5E5] sticky left-0 bg-[#F5F4F0] z-10">
                    Technical Parameter
                  </th>
                  {comparisonData.products.map((prod) => (
                    <th key={prod.slug} className="p-4 text-left font-bold text-[#171717] min-w-64 align-top border-r border-[#E5E5E5] last:border-r-0">
                      <div className="space-y-3">
                        <div className="h-40 flex items-center justify-center bg-white p-3 border border-[#E5E5E5] rounded-lg">
                          {prod.images?.[0] ? (
                            <img
                              src={stdImage(prod.images[0])}
                              alt={prod.name}
                              className="max-h-full max-w-full object-contain"
                              loading="lazy"
                              decoding="async"
                            />
                          ) : (
                            <span className="text-[#525252] text-xs">No image preview</span>
                          )}
                        </div>

                        <div className="space-y-1">
                          <Link
                            to={`/products/${prod.category_slug}/${prod.slug}`}
                            className="font-bold text-xs text-[#171717] hover:text-[#525252] block line-clamp-2 transition-colors min-h-[2rem]"
                            title={prod.name}
                          >
                            {prod.name}
                          </Link>
                          {prod.model_number && (
                            <span className="font-mono text-[10px] font-semibold bg-white border border-[#E5E5E5] px-1.5 py-0.5 rounded text-[#171717] inline-block">
                              Model: {prod.model_number}
                            </span>
                          )}
                        </div>

                        <div className="flex items-center space-x-2 pt-1">
                          <button
                            type="button"
                            onClick={() => openRfqModal(prod)}
                            className="flex-1 btn-gold btn-sm"
                          >
                            Get Quote
                          </button>
                          <button
                            type="button"
                            onClick={() => removeFromCompare(prod.slug)}
                            className="p-2 text-slate-400 hover:text-red-600 rounded-lg border border-[#E5E5E5] hover:bg-red-50 transition-colors"
                            title="Remove from comparison"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    </th>
                  ))}
                </tr>
              </thead>

              {/* Spec Rows */}
              <tbody className="divide-y divide-[#E5E5E5] bg-white">
                <tr className="bg-[#F5F4F0] font-semibold text-[#171717]">
                  <td className="p-3 font-bold text-[#171717] border-r border-[#E5E5E5] sticky left-0 bg-[#F5F4F0] z-10">Category</td>
                  {comparisonData.products.map((prod) => (
                    <td key={prod.slug} className="p-3 capitalize font-bold text-[#171717] border-r border-[#E5E5E5] last:border-r-0">
                      {prod.category_slug.replace(/-/g, ' ')}
                    </td>
                  ))}
                </tr>

                {comparisonData.spec_labels.map((label, idx) => {
                  const isEven = idx % 2 === 0;
                  return (
                    <tr key={idx} className={isEven ? 'bg-white' : 'bg-[#F5F4F0]/50'}>
                      <td className={`p-3 font-semibold text-[#525252] border-r border-[#E5E5E5] sticky left-0 z-10 ${isEven ? 'bg-white' : 'bg-[#F9F8F5]'}`}>
                        {label}
                      </td>
                      {comparisonData.products.map((prod) => {
                        const val = prod.specs_map[label];
                        return (
                          <td key={prod.slug} className="p-3 text-[#171717] font-medium border-r border-[#E5E5E5] last:border-r-0">
                            {val ? (
                              <span className="font-bold text-[#171717] font-mono">{val}</span>
                            ) : (
                              <span className="text-slate-400 italic">Not applicable</span>
                            )}
                          </td>
                        );
                      })}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : null}
      </div>
    </div>
  );
};
