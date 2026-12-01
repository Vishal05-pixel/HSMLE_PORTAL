import React, { createContext, useContext, useState, useEffect } from 'react';
import { RfqBasketItem, Product } from '../types';

interface RfqContextType {
  basket: RfqBasketItem[];
  addToBasket: (product: Product, quantity?: number, target_specs?: string) => void;
  removeFromBasket: (product_slug: string) => void;
  updateQuantity: (product_slug: string, quantity: number) => void;
  clearBasket: () => void;
  basketCount: number;

  // Comparison
  compareList: Product[];
  addToCompare: (product: Product) => void;
  removeFromCompare: (slug: string) => void;
  isInCompare: (slug: string) => boolean;
  clearCompare: () => void;

  // Modal triggers
  isRfqModalOpen: boolean;
  openRfqModal: (singleProduct?: Product) => void;
  closeRfqModal: () => void;
  singleRfqProduct: Product | null;
}

const RfqContext = createContext<RfqContextType | undefined>(undefined);

export const RfqProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  // RFQ Basket state
  const [basket, setBasket] = useState<RfqBasketItem[]>(() => {
    try {
      const saved = localStorage.getItem('hsmle_rfq_basket');
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  // Comparison state
  const [compareList, setCompareList] = useState<Product[]>(() => {
    try {
      const saved = localStorage.getItem('hsmle_compare_list');
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  // Modal state
  const [isRfqModalOpen, setIsRfqModalOpen] = useState(false);
  const [singleRfqProduct, setSingleRfqProduct] = useState<Product | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem('hsmle_rfq_basket', JSON.stringify(basket));
    } catch (e) {
      console.error(e);
    }
  }, [basket]);

  useEffect(() => {
    try {
      localStorage.setItem('hsmle_compare_list', JSON.stringify(compareList));
    } catch (e) {
      console.error(e);
    }
  }, [compareList]);

  const addToBasket = (product: Product, quantity = 1, target_specs?: string) => {
    setBasket((prev) => {
      const existing = prev.find((item) => item.product_slug === product.slug);
      if (existing) {
        return prev.map((item) =>
          item.product_slug === product.slug
            ? { ...item, quantity: item.quantity + quantity, target_specs: target_specs || item.target_specs }
            : item
        );
      }
      return [
        ...prev,
        {
          product_slug: product.slug,
          product_name: product.name,
          model_number: product.model_number,
          image: product.images?.[0] || null,
          quantity,
          target_specs,
        },
      ];
    });
  };

  const removeFromBasket = (product_slug: string) => {
    setBasket((prev) => prev.filter((item) => item.product_slug !== product_slug));
  };

  const updateQuantity = (product_slug: string, quantity: number) => {
    if (quantity <= 0) {
      removeFromBasket(product_slug);
    } else {
      setBasket((prev) =>
        prev.map((item) => (item.product_slug === product_slug ? { ...item, quantity } : item))
      );
    }
  };

  const clearBasket = () => {
    setBasket([]);
  };

  const basketCount = basket.reduce((acc, item) => acc + item.quantity, 0);

  // Comparison actions
  const addToCompare = (product: Product) => {
    setCompareList((prev) => {
      if (prev.some((p) => p.slug === product.slug)) return prev;
      if (prev.length >= 4) {
        alert('You can compare a maximum of 4 machines at once.');
        return prev;
      }
      return [...prev, product];
    });
  };

  const removeFromCompare = (slug: string) => {
    setCompareList((prev) => prev.filter((p) => p.slug !== slug));
  };

  const isInCompare = (slug: string) => {
    return compareList.some((p) => p.slug === slug);
  };

  const clearCompare = () => {
    setCompareList([]);
  };

  // RFQ modal
  const openRfqModal = (singleProduct?: Product) => {
    setSingleRfqProduct(singleProduct || null);
    setIsRfqModalOpen(true);
  };

  const closeRfqModal = () => {
    setIsRfqModalOpen(false);
    setSingleRfqProduct(null);
  };

  return (
    <RfqContext.Provider
      value={{
        basket,
        addToBasket,
        removeFromBasket,
        updateQuantity,
        clearBasket,
        basketCount,
        compareList,
        addToCompare,
        removeFromCompare,
        isInCompare,
        clearCompare,
        isRfqModalOpen,
        openRfqModal,
        closeRfqModal,
        singleRfqProduct,
      }}
    >
      {children}
    </RfqContext.Provider>
  );
};

export const useRfq = () => {
  const context = useContext(RfqContext);
  if (!context) {
    throw new Error('useRfq must be used within an RfqProvider');
  }
  return context;
};
