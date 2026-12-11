import React, { createContext, useContext, useEffect, useState } from 'react';
import { api } from '../services/api';

const StoreContext = createContext(null);

// The shop data shown first (banners, menus) is kept between visits, and the prerendered homepage
// carries a copy (window.__HOME_SNAPSHOT__), so the banner shows at once. Prices and stock
// (specialOffers, topSellers) are never kept: they always come fresh from the API.
const HOME_KEEP = 'station_home_v1';
function keptHome() {
  try {
    const kept = JSON.parse(localStorage.getItem(HOME_KEEP) || 'null');
    if (kept?.success && Array.isArray(kept.banners)) return kept;
  } catch { /* nothing kept */ }
  const snap = typeof window !== 'undefined' ? window.__HOME_SNAPSHOT__ : null;
  return snap?.success && Array.isArray(snap.banners) ? snap : null;
}
function keepHome(data) {
  try {
    const { specialOffers, topSellers, ...shown } = data;
    localStorage.setItem(HOME_KEEP, JSON.stringify(shown));
  } catch { /* storage full or blocked: the page still works */ }
}

export function StoreProvider({ children }) {
  const [homeData, setHomeData] = useState(keptHome);
  const [cart, setCart] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem('station_cart') || '[]');
    } catch {
      return [];
    }
  });
  const [user, setUser] = useState(null);
  const [serviceModalOpen, setServiceModalOpen] = useState(false);
  const [storeError, setStoreError] = useState('');

  useEffect(() => {
    localStorage.setItem('station_cart', JSON.stringify(cart));
  }, [cart]);

  useEffect(() => {
    // index.html already started this request while the scripts were loading (window.__homeP).
    const early = window.__homeP;
    window.__homeP = null;
    const loadHome = () => api.get('/store/home').then((res) => res.data);
    (early ? early.then((d) => (d?.success ? d : loadHome())) : loadHome())
      .then((data) => {
        if (data?.success) {
          setHomeData(data);
          keepHome(data);
        }
      })
      .catch(() => setStoreError('Some shop information could not be loaded. Please refresh the page.'));

    const token = localStorage.getItem('station_token');
    if (token) {
      api.get('/auth/me')
        .then((res) => {
          if (res.data?.success) setUser(res.data.user);
        })
        .catch(() => localStorage.removeItem('station_token'));
    }
  }, []);

  const addToCart = (product, quantity = 1) => {
    const unitPrice = product.salePrice > 0 && product.salePrice < product.price ? product.salePrice : product.price;
    setCart((prev) => {
      const idx = prev.findIndex((i) => i.productId === product._id);
      if (idx > -1) {
        const updated = [...prev];
        updated[idx] = { ...updated[idx], quantity: updated[idx].quantity + quantity };
        return updated;
      }
      return [
        ...prev,
        {
          productId: product._id,
          name: product.name,
          productCode: product.productCode || '',
          price: Number(unitPrice || 0),
          image: product.image || '',
          quantity
        }
      ];
    });
  };

  const updateCartQty = (productId, quantity) => {
    if (quantity <= 0) {
      setCart((prev) => prev.filter((i) => i.productId !== productId));
    } else {
      setCart((prev) => prev.map((i) => (i.productId === productId ? { ...i, quantity } : i)));
    }
  };

  const removeFromCart = (productId) => {
    setCart((prev) => prev.filter((i) => i.productId !== productId));
  };

  const clearCart = () => setCart([]);

  const cartCount = cart.reduce((sum, i) => sum + i.quantity, 0);
  const cartTotal = cart.reduce((sum, i) => sum + i.price * i.quantity, 0);

  const loginUser = (token, userData) => {
    localStorage.setItem('station_token', token);
    setUser(userData);
  };

  const logoutUser = () => {
    localStorage.removeItem('station_token');
    setUser(null);
  };

  const updateUser = (userData) => setUser(userData);

  return (
    <StoreContext.Provider
      value={{
        homeData,
        cart,
        cartCount,
        cartTotal,
        addToCart,
        updateCartQty,
        removeFromCart,
        clearCart,
        user,
        loginUser,
        logoutUser,
        updateUser,
        serviceModalOpen,
        setServiceModalOpen,
        storeError
      }}
    >
      {children}
    </StoreContext.Provider>
  );
}

export const useStore = () => useContext(StoreContext);
