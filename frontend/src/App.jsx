import React, { useEffect } from 'react';
import { BrowserRouter, Route, Routes, useLocation } from 'react-router-dom';
import { StoreProvider } from './context/StoreContext';
import HomePage from './pages/HomePage';
import CategoryPage from './pages/CategoryPage';
import ProductPage from './pages/ProductPage';
import SearchPage from './pages/SearchPage';
import { CartPage, CheckoutPage } from './pages/CartCheckoutPage';
import {
  AccountPage,
  AdminLoginPage,
  ForgotPasswordPage,
  LoginPage,
  RegisterPage,
  ResetPasswordPage
} from './pages/AuthAccountPages';
import { ContactPage, DocumentPageView } from './pages/CmsContactPages';
import AdminPage from './pages/AdminPage';
import SiteMapPage from './pages/SiteMapPage';
import FaqPage from './pages/FaqPage';
import { setSeoMeta } from './utils/seo';
import Layout from './components/Layout';
import CookieConsent from './components/CookieConsent';
import { trackPageView } from './utils/tracking';

/** Sends one page view per in-app navigation (the SPA never reloads the page). */
function RouteTracker() {
  const { pathname, search } = useLocation();
  useEffect(() => {
    trackPageView(pathname + search);
  }, [pathname, search]);
  return null;
}

function NotFoundPage() {
  useEffect(() => {
    setSeoMeta({
      title: 'Page Not Found | Station Bicycles',
      description: 'The page you requested could not be found.',
      robots: 'noindex'
    });
  }, []);

  return (
    <Layout showHero={false}>
      <div className="ec-section-heading" style={{ marginTop: 0 }}><span>Page Not Found</span></div>
      <p style={{ padding: 12 }}>Sorry, this page could not be found. <a href="/">Return to the homepage.</a></p>
    </Layout>
  );
}

/**
 * Resolves legacy CubeCart PHP SEO URLs without breaking indexed links:
 * - .../prod_1520.html
 * - .../cat_210.html
 * - .../info_9.html
 * - .../_saleItems.html
 * - /index.php?_a=viewProd&productId=1520 | viewCat&catId=210 | viewDoc&docId=9
 */
function LegacyRouteResolver() {
  const { pathname, search } = useLocation();
  const params = new URLSearchParams(search);

  const action = params.get('_a');
  if (pathname.endsWith('/index.php')) {
    if (!action) return <HomePage />;
    if ((action === 'viewProd' || action === 'tellafriend') && params.get('productId')) {
      return <ProductPage legacyId={params.get('productId')} />;
    }
    if (action === 'viewCat' && params.get('searchStr') !== null && !params.get('catId')) {
      return <SearchPage initialQuery={params.get('searchStr')} />;
    }
    if (action === 'viewCat' && params.get('catId')) {
      const catId = params.get('catId');
      if (catId === 'saleItems') return <SearchPage specialOnly />;
      return <CategoryPage legacyId={catId} />;
    }
    if (action === 'viewDoc' && params.get('docId')) {
      return <DocumentPageView legacyDocId={params.get('docId')} />;
    }
    if (action === 'contactus') return <ContactPage />;
    if (action === 'viewmap') return <SiteMapPage />;
    if (action === 'cart') return <CartPage />;
    if (action === 'login') return <LoginPage />;
    if (action === 'reg') return <RegisterPage />;
    if (action === 'account') return <AccountPage />;
    if (action === 'forgotPass') return <ForgotPasswordPage />;
    if (action === 'giftCert') return <SearchPage initialQuery="gift voucher" />;
  }

  const prodMatch = pathname.match(/\/(?:prod|tell)_(\d+)(?:\.[a-z]+)?$/i);
  if (prodMatch) return <ProductPage legacyId={prodMatch[1]} />;

  const catMatch = pathname.match(/\/cat_(\d+)(?:\.[a-z]+)?$/i);
  if (catMatch) return <CategoryPage legacyId={catMatch[1]} />;

  const infoMatch = pathname.match(/\/info_(\d+)(?:\.[a-z]+)?$/i);
  if (infoMatch) return <DocumentPageView legacyDocId={infoMatch[1]} />;

  if (/_saleItems(?:\.[a-z]+)?$/i.test(pathname)) {
    return <SearchPage specialOnly />;
  }

  const searchMatch = pathname.match(/\/search_(.+?)(?:\.html)?$/i);
  if (searchMatch) {
    return <SearchPage initialQuery={decodeURIComponent(searchMatch[1].replace(/\+/g, ' '))} />;
  }

  return <NotFoundPage />;
}

export default function App() {
  return (
    <StoreProvider>
      <BrowserRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
        <RouteTracker />
        <CookieConsent />
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/category/:id" element={<CategoryPage />} />
          <Route path="/product/:id" element={<ProductPage />} />
          <Route path="/search" element={<SearchPage />} />
          <Route path="/cart" element={<CartPage />} />
          <Route path="/checkout" element={<CheckoutPage />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/admin/login" element={<AdminLoginPage />} />
          <Route path="/register" element={<RegisterPage />} />
          <Route path="/forgot-password" element={<ForgotPasswordPage />} />
          <Route path="/reset-password" element={<ResetPasswordPage />} />
          <Route path="/account" element={<AccountPage />} />
          <Route path="/page/:slug" element={<DocumentPageView />} />
          <Route path="/contact" element={<ContactPage />} />
          <Route path="/faq" element={<FaqPage />} />
          <Route path="/admin" element={<AdminPage />} />
          <Route path="*" element={<LegacyRouteResolver />} />
        </Routes>
      </BrowserRouter>
    </StoreProvider>
  );
}
