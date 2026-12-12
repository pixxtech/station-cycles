import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api, assetUrl } from '../services/api';
import { useStore } from '../context/StoreContext';
import '../styles/admin.css';
import { prodHref } from '../utils/links';
import EmailLogSection from '../components/admin/EmailLogSection';
import WhatsAppLogSection from '../components/admin/WhatsAppLogSection';
import RichTextEditor from '../components/admin/RichTextEditor';

const emptyProduct = {
  name: '',
  productCode: '',
  brand: '',
  bikeType: '',
  price: '',
  salePrice: '',
  stockLevel: 0,
  useStockLevel: false,
  showFeatured: true,
  disabled: false,
  primaryLegacyCatId: '',
  // More categories the product also shows in (e.g. its brand as well as its type), as legacy category IDs.
  extraCatIds: [],
  description: '',
  image: '',
  specifications: [],
  metaTitle: '',
  metaDesc: '',
  metaKeywords: ''
};

const emptyCategory = {
  name: '',
  parentLegacyId: 0,
  priority: 0,
  hide: false,
  image: '',
  description: ''
};

const emptyBanner = {
  title: '',
  image: '',
  link: '#',
  active: true,
  priority: 0
};

const emptyDoc = {
  title: '',
  content: '',
  order: 0,
  metaTitle: '',
  metaDesc: ''
};

const adminPermissionModules = [
  ['dashboard', 'Dashboard'],
  ['settings', 'Settings'],
  ['products', 'Products'],
  ['categories', 'Categories'],
  ['orders', 'Orders'],
  ['bookings', 'Bookings'],
  ['reviews', 'Reviews'],
  ['customers', 'Customers'],
  ['pages', 'Pages'],
  ['banners', 'Banners'],
  ['inquiries', 'Inquiries'],
  ['newsletter', 'Newsletter'],
  ['filemanager', 'File manager'],
  ['administrators', 'Administrators']
];
const adminPermissionActions = ['read', 'write', 'edit', 'delete'];

function createEmptyAdminPermissions() {
  return Object.fromEntries(adminPermissionModules.map(([moduleName]) => [
    moduleName,
    Object.fromEntries(adminPermissionActions.map((action) => [action, false]))
  ]));
}

function createEmptyAdmin() {
  return {
    firstName: '',
    lastName: '',
    email: '',
    username: '',
    notes: '',
    password: '',
    isSuperAdmin: false,
    permissions: createEmptyAdminPermissions()
  };
}

export default function AdminPage() {
  const { user, loginUser, logoutUser } = useStore();
  const navigate = useNavigate();

  const [section, setSection] = useState('home');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [notice, setNotice] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  // Login state for direct /admin login matching CubeCart admin.php
  const [loginIdentifier, setLoginIdentifier] = useState('');
  const [loginPass, setLoginPass] = useState('');
  const [showLoginPass, setShowLoginPass] = useState(false);
  const [loginErr, setLoginErr] = useState('');

  // Data stores
  const [stats, setStats] = useState(null);
  const [dashboard, setDashboard] = useState(null);
  const [products, setProducts] = useState([]);
  const [prodTotal, setProdTotal] = useState(0);
  const [prodPage, setProdPage] = useState(1);
  const [prodSearch, setProdSearch] = useState('');
  const [categories, setCategories] = useState([]);
  const [catFilter, setCatFilter] = useState('');
  const [orders, setOrders] = useState([]);
  const [orderSearch, setOrderSearch] = useState('');
  const [bookings, setBookings] = useState([]);
  const [docs, setDocs] = useState([]);
  const [banners, setBanners] = useState([]);
  const [reviews, setReviews] = useState([]);
  const [reviewFilter, setReviewFilter] = useState('all');
  const [customers, setCustomers] = useState([]);
  const [customerSearch, setCustomerSearch] = useState('');
  const [inquiries, setInquiries] = useState([]);
  const [subscribers, setSubscribers] = useState([]);
  const [adminUsers, setAdminUsers] = useState([]);
  const [settingsForm, setSettingsForm] = useState(null);

  // Forms
  const [prodForm, setProdForm] = useState(emptyProduct);
  const [editingProdId, setEditingProdId] = useState(null);
  const [catForm, setCatForm] = useState(emptyCategory);
  const [editingCatId, setEditingCatId] = useState(null);
  const [collapsedCats, setCollapsedCats] = useState(() => new Set());
  const [catSearch, setCatSearch] = useState('');
  const [extraCatFind, setExtraCatFind] = useState('');
  const [bannerForm, setBannerForm] = useState(emptyBanner);
  const [editingBannerId, setEditingBannerId] = useState(null);
  const [docForm, setDocForm] = useState(emptyDoc);
  const [editingDocId, setEditingDocId] = useState(null);
  const [newAdmin, setNewAdmin] = useState(createEmptyAdmin);
  const [quickOrderId, setQuickOrderId] = useState('');
  const [quickCustQuery, setQuickCustQuery] = useState('');
  const [dashOrderPage, setDashOrderPage] = useState(1);
  const [dashReviewPage, setDashReviewPage] = useState(1);
  const [dashStockPage, setDashStockPage] = useState(1);

  const showMsg = (msg, isError = false) => {
    if (isError) {
      setErrorMsg(msg);
      setNotice('');
    } else {
      setNotice(msg);
      setErrorMsg('');
    }
  };

  const can = (moduleName, action = 'read') => (
    user?.isSuperAdmin === true ||
    user?.permissions == null ||
    user.permissions[moduleName]?.[action] === true
  );
  const sectionModules = {
    home: 'dashboard',
    settings: 'settings',
    banners: 'banners',
    products: 'products',
    'product-form': 'products',
    categories: 'categories',
    reviews: 'reviews',
    orders: 'orders',
    emails: 'orders',
    customers: 'customers',
    bookings: 'bookings',
    inquiries: 'inquiries',
    subscribers: 'newsletter',
    pages: 'pages',
    stats: 'dashboard',
    users: 'administrators'
  };

  const loadAll = async (pageOverride = prodPage, searchOverride = prodSearch) => {
    try {
      // Each list loads on its own: one failing request no longer blanks the whole dashboard.
      const failed = [];
      const skipped = [];
      const request = (moduleName, loader) => {
        if (!can(moduleName)) {
          skipped.push(moduleName);
          return Promise.resolve({ data: {} });
        }
        return loader().catch((err) => {
          failed.push(`${moduleName}: ${err.response?.data?.message || err.message}`);
          return { data: {} };
        });
      };
      const [st, pr, ct, or, bk, dc, bn, rv, cu, iq, sb, us, cfg] = await Promise.all([
        request('dashboard', () => api.get('/admin/stats')),
        request('products', () => api.get('/admin/products', { params: { q: searchOverride, page: pageOverride, limit: 30 } })),
        // Product editors need the category list for the product form, even without Categories access.
        (can('categories') || can('products', 'write') || can('products', 'edit')
          ? api.get('/admin/categories').catch((err) => {
            failed.push(`categories: ${err.response?.data?.message || err.message}`);
            return { data: {} };
          })
          : Promise.resolve({ data: {} })),
        request('orders', () => api.get('/admin/orders')),
        request('bookings', () => api.get('/admin/bookings')),
        request('pages', () => api.get('/admin/docs')),
        request('banners', () => api.get('/admin/banners')),
        request('reviews', () => api.get('/admin/reviews')),
        request('customers', () => api.get('/admin/customers')),
        request('inquiries', () => api.get('/admin/inquiries')),
        request('newsletter', () => api.get('/admin/newsletter-subscribers')),
        request('administrators', () => api.get('/admin/users')),
        request('settings', () => api.get('/admin/settings'))
      ]);
      setStats(st.data?.stats || null);
      setDashboard(st.data?.dashboard || null);
      setProducts(pr.data?.products || []);
      setProdTotal(pr.data?.total || 0);
      setCategories(ct.data?.categories || []);
      setOrders(or.data?.orders || []);
      setBookings(bk.data?.bookings || []);
      setDocs(dc.data?.docs || []);
      setBanners(bn.data?.banners || []);
      setReviews(rv.data?.reviews || []);
      setCustomers(cu.data?.customers || []);
      setInquiries(iq.data?.inquiries || []);
      setSubscribers(sb.data?.subscribers || []);
      setAdminUsers(us.data?.users || []);
      setSettingsForm(cfg.data?.settings || null);
      if (failed.length) {
        showMsg(`Could not load: ${failed.join('; ')}`, true);
      } else if (skipped.length === 13) {
        showMsg('This administrator account has no permissions yet. A super administrator can grant them under Administrators.', true);
      }
    } catch (err) {
      showMsg(err.response?.data?.message || 'Failed to load admin data.', true);
    }
  };

  useEffect(() => {
    if (user?.role === 'admin') {
      loadAll();
    }
  }, [user, prodPage, prodSearch]);

  useEffect(() => {
    const [moduleName, requiredAction = 'read'] = (sectionModules[section] || 'dashboard').split(':');
    if (!can(moduleName, requiredAction)) {
      const firstAllowed = Object.entries(sectionModules).find(([name, value]) => {
        const [candidateModule, candidateAction = 'read'] = value.split(':');
        return can(candidateModule, candidateAction) && name !== 'product-form';
      });
      setSection(firstAllowed?.[0] || 'home');
    }
  }, [section, user]);

  const handleAdminLogin = async (e) => {
    e.preventDefault();
    setLoginErr('');
    try {
      const res = await api.post('/auth/admin-login', { usernameOrEmail: loginIdentifier, password: loginPass });
      if (res.data?.success) {
        loginUser(res.data.token, res.data.user);
      }
    } catch (err) {
      setLoginErr(err.response?.data?.message || 'Invalid login credentials.');
    }
  };

  if (!user || user.role !== 'admin') {
    return (
      <div className="cc-admin-shell" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <form onSubmit={handleAdminLogin} className="cc-installerForm" style={{ width: 380, padding: 16 }}>
          <div style={{ textAlign: 'center', marginBottom: 12 }}>
            <img src="/styleImages/logo.png" alt="Station Bicycles Admin" style={{ width: 160 }} />
          </div>
          <table className="cc-main-table">
            <thead>
              <tr><th colSpan={2} className="cc-td-title">Station Bicycles Administration Login</th></tr>
            </thead>
            <tbody>
              <tr>
                <td className="cc-td-odd"><strong>Username or email:</strong></td>
                <td className="cc-td-odd">
                  <input type="text" required autoComplete="username" className="cc-textbox" style={{ width: '100%' }} value={loginIdentifier} onChange={(e) => setLoginIdentifier(e.target.value)} />
                </td>
              </tr>
              <tr>
                <td className="cc-td-even"><strong>Password:</strong></td>
                <td className="cc-td-even">
                  <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}><input type={showLoginPass ? 'text' : 'password'} required className="cc-textbox" style={{ width: '100%', paddingRight: 28 }} value={loginPass} onChange={(e) => setLoginPass(e.target.value)} /><button type="button" onClick={() => setShowLoginPass((v) => !v)} aria-label={showLoginPass ? 'Hide password' : 'Show password'} style={{ position: 'absolute', right: 4, background: 'none', border: 'none', cursor: 'pointer', fontSize: 14, padding: 2 }}>{showLoginPass ? '🙈' : '👁️'}</button></div>
                </td>
              </tr>
              <tr>
                <td colSpan={2} className="cc-td-odd" style={{ textAlign: 'right' }}>
                  <Link to="/" style={{ marginRight: 12, color: '#050F72' }}>← Back to Store</Link>
                  <button type="submit" className="cc-submit">Login</button>
                </td>
              </tr>
              <tr><td colSpan={2} className="cc-td-even" style={{ textAlign: 'right' }}><Link to="/forgot-password">Forgot your password?</Link></td></tr>
            </tbody>
          </table>
          {loginErr && <div className="cc-warn-text">{loginErr}</div>}
          {user && user.role !== 'admin' && (
            <div className="cc-warn-text">Logged in as customer ({user.email}). Please login with an Admin account.</div>
          )}
        </form>
      </div>
    );
  }

  const handleImageUpload = async (e, target = 'product') => {
    const file = e.target.files?.[0];
    if (!file) return;
    const fd = new FormData();
    fd.append('image', file);
    try {
      const res = await api.post('/admin/upload', fd);
      if (res.data?.url) {
        if (target === 'category') setCatForm((p) => ({ ...p, image: res.data.url }));
        else if (target === 'banner') setBannerForm((p) => ({ ...p, image: res.data.url }));
        else setProdForm((p) => ({ ...p, image: res.data.url }));
        showMsg('Image uploaded successfully.');
      }
    } catch (err) {
      showMsg(err.response?.data?.message || 'Image upload failed.', true);
    }
  };

  const saveProduct = async (e) => {
    e.preventDefault();
    try {
      const catIdNum = Number(prodForm.primaryLegacyCatId || 0);
      const allCatIds = [...new Set([catIdNum, ...(prodForm.extraCatIds || []).map(Number)].filter((id) => Number.isInteger(id) && id > 0))];
      const payload = {
        name: prodForm.name,
        productCode: prodForm.productCode || '',
        brand: prodForm.brand || '',
        bikeType: prodForm.bikeType || '',
        price: Number(prodForm.price || 0),
        salePrice: Number(prodForm.salePrice || 0),
        stockLevel: Math.max(0, Math.round(Number(prodForm.stockLevel || 0))),
        useStockLevel: Boolean(prodForm.useStockLevel),
        showFeatured: Boolean(prodForm.showFeatured),
        disabled: Boolean(prodForm.disabled),
        primaryLegacyCatId: catIdNum,
        // Every category the product shows in: the primary one first, then the others (brand etc.).
        ...(allCatIds.length ? {
          legacyCatIds: allCatIds,
          categoryIds: allCatIds.map((id) => categories.find((c) => c.legacyCatId === id)?._id).filter(Boolean)
        } : {}),
        description: prodForm.description || '',
        image: prodForm.image || '',
        specifications: (prodForm.specifications || [])
          .filter((s) => s.label.trim() && s.value.trim())
          .map((s) => ({ label: s.label.trim(), value: s.value.trim() })),
        metaTitle: (prodForm.metaTitle || '').trim(),
        metaDesc: (prodForm.metaDesc || '').trim(),
        metaKeywords: (prodForm.metaKeywords || '').split(',').map((k) => k.trim()).filter(Boolean).join(', ')
      };
      if (editingProdId) {
        await api.put(`/admin/products/${editingProdId}`, payload);
        showMsg('Product updated successfully.');
      } else {
        await api.post('/admin/products', payload);
        showMsg('Product added successfully.');
      }
      setProdForm(emptyProduct);
      setEditingProdId(null);
      setSection('products');
      loadAll();
    } catch (err) {
      showMsg(err.response?.data?.message || 'Failed to save product.', true);
    }
  };

  const toggleProductStatus = async (p) => {
    try {
      await api.put(`/admin/products/${p._id}`, { disabled: !p.disabled });
      showMsg(`Product "${p.name}" ${p.disabled ? 'enabled' : 'disabled'}.`);
      loadAll();
    } catch (err) {
      showMsg(err.response?.data?.message || 'Status update failed.', true);
    }
  };

  const deleteProduct = async (id) => {
    if (!window.confirm('Delete this product?')) return;
    try {
      await api.delete(`/admin/products/${id}`);
      showMsg('Product deleted.');
      loadAll();
    } catch (err) {
      showMsg(err.response?.data?.message || 'Delete failed.', true);
    }
  };

  const saveCategory = async (e) => {
    e.preventDefault();
    try {
      const payload = {
        name: catForm.name,
        parentLegacyId: Number(catForm.parentLegacyId || 0),
        priority: Number(catForm.priority || 0),
        hide: Boolean(catForm.hide),
        image: catForm.image || '',
        description: catForm.description || ''
      };
      if (editingCatId) {
        await api.put(`/admin/categories/${editingCatId}`, payload);
        showMsg('Category updated.');
      } else {
        await api.post('/admin/categories', payload);
        showMsg('Category created.');
      }
      setCatForm(emptyCategory);
      setEditingCatId(null);
      loadAll();
    } catch (err) {
      showMsg(err.response?.data?.message || 'Category save failed.', true);
    }
  };

  const toggleCategoryHide = async (c) => {
    try {
      await api.put(`/admin/categories/${c._id}`, { hide: !c.hide });
      showMsg(`Category "${c.name}" ${c.hide ? 'shown' : 'hidden'}.`);
      loadAll();
    } catch (err) {
      showMsg(err.response?.data?.message || 'Failed to update category.', true);
    }
  };

  const deleteCategory = async (id) => {
    if (!window.confirm('Delete this category?')) return;
    try {
      await api.delete(`/admin/categories/${id}`);
      showMsg('Category deleted.');
      loadAll();
    } catch (err) {
      showMsg(err.response?.data?.message || 'Delete failed.', true);
    }
  };

  const saveBanner = async (e) => {
    e.preventDefault();
    try {
      const payload = {
        title: bannerForm.title,
        image: bannerForm.image,
        link: bannerForm.link || '#',
        active: Boolean(bannerForm.active),
        priority: Number(bannerForm.priority || 0)
      };
      if (editingBannerId) {
        await api.put(`/admin/banners/${editingBannerId}`, payload);
        showMsg('Flash banner updated.');
      } else {
        await api.post('/admin/banners', payload);
        showMsg('Flash banner added.');
      }
      setBannerForm(emptyBanner);
      setEditingBannerId(null);
      loadAll();
    } catch (err) {
      showMsg(err.response?.data?.message || 'Failed to save banner.', true);
    }
  };

  const saveDoc = async (e) => {
    e.preventDefault();
    try {
      const payload = {
        title: docForm.title,
        content: docForm.content,
        order: Number(docForm.order || 0),
        metaTitle: docForm.metaTitle || '',
        metaDesc: docForm.metaDesc || ''
      };
      if (editingDocId) {
        await api.put(`/admin/docs/${editingDocId}`, payload);
        showMsg('Document page updated.');
      } else {
        await api.post('/admin/docs', payload);
        showMsg('Document page created.');
      }
      setDocForm(emptyDoc);
      setEditingDocId(null);
      loadAll();
    } catch (err) {
      showMsg(err.response?.data?.message || 'Failed to save document page.', true);
    }
  };

  const saveSettings = async (e) => {
    e.preventDefault();
    if (!can('settings', 'edit')) {
      showMsg('You do not have permission to change store settings.', true);
      return;
    }
    try {
      await api.put('/admin/settings', settingsForm);
      showMsg('Store settings saved.');
      loadAll();
    } catch (err) {
      showMsg(err.response?.data?.message || 'Failed to update settings.', true);
    }
  };

  const createAdminAccount = async (e) => {
    e.preventDefault();
    try {
      await api.post('/admin/users', newAdmin);
      setNewAdmin(createEmptyAdmin());
      showMsg('New administrator added.');
      loadAll();
    } catch (err) {
      showMsg(err.response?.data?.message || 'Failed to create admin user.', true);
    }
  };

  const saveAdminAccount = async (admin) => {
    try {
      const updates = {
        firstName: admin.firstName,
        lastName: admin.lastName,
        email: admin.email,
        username: admin.username,
        notes: admin.notes,
        permissions: admin.permissions
      };
      if (user.isSuperAdmin === true) updates.isSuperAdmin = admin.isSuperAdmin === true;
      await api.put(`/admin/users/${admin._id}`, updates);
      showMsg(`Administrator ${admin.username || admin.email} updated.`);
      await loadAll();
    } catch (err) {
      showMsg(err.response?.data?.message || 'Failed to update administrator.', true);
    }
  };

  const updateNewAdminPermission = (moduleName, action, checked) => {
    setNewAdmin((admin) => ({
      ...admin,
      permissions: {
        ...admin.permissions,
        [moduleName]: { ...admin.permissions[moduleName], [action]: checked }
      }
    }));
  };

  const updateAdminUser = (adminId, field, value) => {
    setAdminUsers((admins) => admins.map((admin) =>
      admin._id === adminId ? { ...admin, [field]: value } : admin
    ));
  };

  const updateExistingAdminPermission = (adminId, moduleName, action, checked) => {
    setAdminUsers((admins) => admins.map((admin) => admin._id === adminId
      ? {
        ...admin,
        permissions: {
          ...(admin.permissions || createEmptyAdminPermissions()),
          [moduleName]: {
            ...(admin.permissions?.[moduleName] || {}),
            [action]: checked
          }
        }
      }
      : admin
    ));
  };

  const switchSection = (sec, action) => {
    const [moduleName, sectionAction = 'read'] = (sectionModules[sec] || 'dashboard').split(':');
    if (!can(moduleName, action || sectionAction)) {
      showMsg('You do not have permission to open this admin section.', true);
      return;
    }
    setSection(sec);
    setMobileNavOpen(false);
    setNotice('');
    setErrorMsg('');
  };

  const catNameById = new Map(categories.map((c) => [c.legacyCatId, c.name]));
  // Categories as a tree, A–Z at every level: each category followed by its sub categories (and theirs), indented.
  const catChildren = categories.reduce((m, c) => {
    const p = c.parentLegacyId || 0;
    if (!m.has(p)) m.set(p, []);
    m.get(p).push(c);
    return m;
  }, new Map());
  for (const list of catChildren.values()) list.sort((a, b) => a.name.trim().localeCompare(b.name.trim(), 'en', { sensitivity: 'base', numeric: true }));
  const categoryTree = [];
  const placedCats = new Set();
  const addCatBranch = (parentId, depth, trail) => {
    for (const c of catChildren.get(parentId) || []) {
      if (placedCats.has(c._id)) continue;
      placedCats.add(c._id);
      const kids = c.legacyCatId ? (catChildren.get(c.legacyCatId) || []).filter((k) => k._id !== c._id) : [];
      categoryTree.push({ c, depth, kidCount: kids.length, trail });
      if (c.legacyCatId) addCatBranch(c.legacyCatId, depth + 1, [...trail, c.legacyCatId]);
    }
  };
  addCatBranch(0, 0, []);
  // Categories whose parent no longer exists still show, at the end (A–Z, with their own sub categories).
  const catIds = new Set(categories.map((c) => c.legacyCatId).filter(Boolean));
  const orphanCats = [...catChildren.entries()].filter(([p]) => p && !catIds.has(p)).flatMap(([, list]) => list)
    .sort((x, y) => x.name.trim().localeCompare(y.name.trim(), 'en', { sensitivity: 'base', numeric: true }));
  for (const c of [...orphanCats, ...categories]) {
    if (placedCats.has(c._id)) continue;
    placedCats.add(c._id);
    const kids = c.legacyCatId ? (catChildren.get(c.legacyCatId) || []).filter((k) => k._id !== c._id) : [];
    categoryTree.push({ c, depth: 0, kidCount: kids.length, trail: [], orphan: true });
    if (c.legacyCatId) addCatBranch(c.legacyCatId, 1, [c.legacyCatId]);
  }
  const catPath = (row) => row.trail.map((id) => catNameById.get(id) || `#${id}`).join(' › ');
  const catQuery = catSearch.trim().toLowerCase();
  const shownCategoryRows = catQuery
    ? categoryTree.filter((row) => row.c.name.toLowerCase().includes(catQuery) || String(row.c.legacyCatId || '') === catQuery)
    : categoryTree.filter((row) => !row.trail.some((id) => collapsedCats.has(id)));
  const toggleCatOpen = (id) => setCollapsedCats((prev) => {
    const next = new Set(prev);
    if (next.has(id)) next.delete(id); else next.add(id);
    return next;
  });
  // Parent choices for the category form: the same tree, without the category being edited and its own sub categories.
  const editingCatRow = editingCatId ? categoryTree.find((row) => row.c._id === editingCatId) : null;
  // Product form: every category with its full path ("New Bicycles › New Bicycles by Brand › Coyote").
  const catFullName = (row) => [...row.trail.map((id) => catNameById.get(id) || `#${id}`), row.c.name].join(' › ');
  const catRowById = new Map(categoryTree.filter((row) => row.c.legacyCatId).map((row) => [row.c.legacyCatId, row]));
  const extraCatIdsNow = (prodForm.extraCatIds || []).map(Number);
  const primaryCatNum = Number(prodForm.primaryLegacyCatId || 0);
  const addExtraCat = (id) => {
    const n = Number(id);
    if (!n || n === primaryCatNum) return;
    setProdForm((f) => ({ ...f, extraCatIds: [...new Set([...(f.extraCatIds || []).map(Number), n])] }));
  };
  const removeExtraCat = (id) => setProdForm((f) => ({ ...f, extraCatIds: (f.extraCatIds || []).map(Number).filter((x) => x !== Number(id)) }));
  // Brand choices: the categories inside any "... by Brand" category, those under the same main
  // category as the primary one first (a new bicycle gets the New Bicycles brands).
  const primaryRoot = catRowById.get(primaryCatNum)?.trail[0] || primaryCatNum || 0;
  const brandGroupIds = new Set(categories.filter((c) => /by\s*brands?/i.test(c.name) && c.legacyCatId).map((c) => c.legacyCatId));
  const brandRows = categoryTree.filter((row) => row.c.legacyCatId && row.trail.some((id) => brandGroupIds.has(id)));
  const sameRootBrands = brandRows.filter((row) => row.trail[0] === primaryRoot);
  const brandChoices = (sameRootBrands.length ? sameRootBrands : brandRows)
    .filter((row) => row.c.legacyCatId !== primaryCatNum && !extraCatIdsNow.includes(row.c.legacyCatId));
  const extraFindQuery = extraCatFind.trim().toLowerCase();
  const extraFindResults = extraFindQuery
    ? categoryTree.filter((row) => row.c.legacyCatId && row.c.legacyCatId !== primaryCatNum && !extraCatIdsNow.includes(row.c.legacyCatId)
      && catFullName(row).toLowerCase().includes(extraFindQuery)).slice(0, 12)
    : [];
  const parentCatOptions = categoryTree.filter((row) => row.c.legacyCatId && (!editingCatRow
    || (row.c._id !== editingCatId && !row.trail.includes(editingCatRow.c.legacyCatId))));
  // Category list for the product form: A–Z, with the parent shown when two categories share a name.
  const nameCounts = categories.reduce((m, c) => m.set(c.name, (m.get(c.name) || 0) + 1), new Map());
  const sortedCategoryOptions = categories
    .map((c) => {
      const parent = c.parentLegacyId ? catNameById.get(c.parentLegacyId) : '';
      return { key: c._id, value: c.legacyCatId || '', label: nameCounts.get(c.name) > 1 && parent ? `${c.name} (${parent})` : c.name };
    })
    .sort((a, b) => a.label.localeCompare(b.label, 'en', { sensitivity: 'base', numeric: true }));
  const totalProdPages = Math.max(1, Math.ceil(prodTotal / 30));

  const filteredOrders = orders.filter((o) =>
    !orderSearch.trim() ||
    (o.orderNumber || '').toLowerCase().includes(orderSearch.toLowerCase()) ||
    `${o.customer?.firstName || ''} ${o.customer?.lastName || ''} ${o.customer?.email || ''}`.toLowerCase().includes(orderSearch.toLowerCase())
  );

  const filteredCustomers = customers.filter((c) =>
    !customerSearch.trim() ||
    `${c.firstName || ''} ${c.lastName || ''} ${c.email || ''} ${c.phone || ''}`.toLowerCase().includes(customerSearch.toLowerCase())
  );

  const filteredReviews = reviews.filter((r) =>
    reviewFilter === 'all' ? true : reviewFilter === 'pending' ? !r.approved : r.approved
  );

  return (
    <div className="cc-admin-shell">
      <div className="cc-admin-frame">
        {/* Classic CubeCart Left Sidebar */}
        <aside className={`cc-admin-sidebar ${mobileNavOpen ? 'open' : ''}`}>
          <div className="cc-admin-logo-wrap">
            <img
              src="/styleImages/logo.png"
              alt="Station Bicycles Admin"
              style={{ cursor: 'pointer' }}
              onClick={() => switchSection('home')}
            />
          </div>

          <div className="cc-nav-title"><span>Navigation</span></div>
          <ul className="cc-nav-list">
            {can('dashboard') && <li><button className={`cc-nav-link ${section === 'home' ? 'active' : ''}`} onClick={() => switchSection('home')}>Admin Home</button></li>}
            <li><Link className="cc-nav-link" to="/" target="_blank">Store Home ↗</Link></li>
            <li><a className="cc-nav-link" href="https://blog.stationbicycles.co.uk/" target="_blank" rel="noreferrer">Blog Home ↗</a></li>
          </ul>

          <div className="cc-nav-title"><span>Store Config</span></div>
          <ul className="cc-nav-list">
            {can('settings') && <li><button className={`cc-nav-link ${section === 'settings' ? 'active' : ''}`} onClick={() => switchSection('settings')}>General Settings</button></li>}
            {can('banners') && <li><button className={`cc-nav-link ${section === 'banners' ? 'active' : ''}`} onClick={() => switchSection('banners')}>Flash Banners ({banners.length})</button></li>}
          </ul>

          <div className="cc-nav-title"><span>Catalog</span></div>
          <ul className="cc-nav-list">
            {can('products') && <li><button className={`cc-nav-link ${section === 'products' ? 'active' : ''}`} onClick={() => switchSection('products')}>View Products ({stats?.products ?? 0})</button></li>}
            {can('products', 'write') && <li>
              <button
                className={`cc-nav-link ${section === 'product-form' ? 'active' : ''}`}
                onClick={() => { setEditingProdId(null); setProdForm(emptyProduct); switchSection('product-form', 'write'); }}
              >
                Add Product
              </button>
            </li>}
            {can('categories') && <li><button className={`cc-nav-link ${section === 'categories' ? 'active' : ''}`} onClick={() => switchSection('categories')}>Categories ({categories.length})</button></li>}
            {can('reviews') && <li>
              <button className={`cc-nav-link ${section === 'reviews' ? 'active' : ''}`} onClick={() => switchSection('reviews')}>
                <span>Product Reviews</span>
                {stats?.pendingReviews > 0 && <span className="cc-nav-badge">{stats.pendingReviews}</span>}
              </button>
            </li>}
          </ul>

          <div className="cc-nav-title"><span>Customers &amp; Orders</span></div>
          <ul className="cc-nav-list">
            {can('orders') && <li><button className={`cc-nav-link ${section === 'orders' ? 'active' : ''}`} onClick={() => switchSection('orders')}>Orders ({orders.length})</button></li>}
            {can('orders') && <li><button className={`cc-nav-link ${section === 'emails' ? 'active' : ''}`} onClick={() => switchSection('emails')}>Email Log</button></li>}
            {can('orders') && <li><button className={`cc-nav-link ${section === 'whatsapp' ? 'active' : ''}`} onClick={() => switchSection('whatsapp')}>WhatsApp Log</button></li>}
            {can('customers') && <li><button className={`cc-nav-link ${section === 'customers' ? 'active' : ''}`} onClick={() => switchSection('customers')}>View Customers ({customers.length})</button></li>}
            {can('bookings') && <li><button className={`cc-nav-link ${section === 'bookings' ? 'active' : ''}`} onClick={() => switchSection('bookings')}>Service Bookings ({bookings.length})</button></li>}
            {can('inquiries') && <li>
              <button className={`cc-nav-link ${section === 'inquiries' ? 'active' : ''}`} onClick={() => switchSection('inquiries')}>
                <span>Contact Enquiries</span>
                {stats?.messages > 0 && <span className="cc-nav-badge">{stats.messages}</span>}
              </button>
            </li>}
            {can('newsletter') && <li><button className={`cc-nav-link ${section === 'subscribers' ? 'active' : ''}`} onClick={() => switchSection('subscribers')}>Newsletter ({subscribers.length})</button></li>}
          </ul>

          <div className="cc-nav-title"><span>Documents &amp; Reports</span></div>
          <ul className="cc-nav-list">
            {can('pages') && <li><button className={`cc-nav-link ${section === 'pages' ? 'active' : ''}`} onClick={() => switchSection('pages')}>Site Documents ({docs.length})</button></li>}
            {can('dashboard') && <li><button className={`cc-nav-link ${section === 'stats' ? 'active' : ''}`} onClick={() => switchSection('stats')}>Store Statistics</button></li>}
            {can('administrators') && <li><button className={`cc-nav-link ${section === 'users' ? 'active' : ''}`} onClick={() => switchSection('users')}>Admin Users ({adminUsers.length})</button></li>}
          </ul>
        </aside>

        {/* Right Main Admin Content */}
        <div className="cc-admin-main">
          <div className="cc-top-bar">
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <button className="cc-mobile-menu-btn" onClick={() => setMobileNavOpen((v) => !v)}>☰ Admin Menu</button>
              <span>
                Logged in as: <strong>{user.username || `${user.firstName || ''} ${user.lastName || ''}`.trim() || user.email}</strong>
                {' '}[ <button onClick={() => { logoutUser(); navigate('/'); }}>Logout</button> | <Link to="/">Store Front</Link> ]
              </span>
            </div>
            <div style={{ fontSize: 11 }}>{new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</div>
          </div>

          <div className="cc-content-pad">
            {notice && <div className="cc-info-text">{notice}</div>}
            {errorMsg && <div className="cc-warn-text">{errorMsg}</div>}

            {/* 1. ADMIN HOME DASHBOARD */}
            {section === 'home' && (() => {
              const pendingOrders = dashboard?.pendingOrdersList || [];
              const pendingReviews = dashboard?.pendingReviewsList || [];
              const lowStockItems = dashboard?.lowStockList || [];

              const renderDashPager = (total, page, perPage, setPage) => {
                const totalPages = Math.max(1, Math.ceil(total / perPage));
                if (totalPages <= 1) return null;
                const pages = Array.from({ length: Math.min(3, totalPages) }, (_, i) => i + 1);
                return (
                  <div style={{ marginTop: 6, display: 'flex', gap: 4, alignItems: 'center', fontSize: 11 }}>
                    {pages.map((p) => (
                      <button
                        key={p}
                        type="button"
                        onClick={() => setPage(p)}
                        style={{
                          padding: '1px 5px',
                          border: '1px solid #333',
                          background: page === p ? '#000' : '#fff',
                          color: page === p ? '#fff' : '#000',
                          fontWeight: 700,
                          cursor: 'pointer'
                        }}
                      >
                        {p}
                      </button>
                    ))}
                    {page < totalPages && (
                      <>
                        <button type="button" className="cc-icon-btn" onClick={() => setPage(page + 1)}>&gt;</button>
                        <button type="button" className="cc-icon-btn" onClick={() => setPage(totalPages)}>&gt;&gt;</button>
                      </>
                    )}
                  </div>
                );
              };

              return (
              <>
                <h1 className="cc-page-title">Welcome to the Administration Control Panel</h1>
                <div className="cc-info-text">
                  Store Status: Online | Total Products: {stats?.products ?? 0} | Categories: {stats?.categories ?? 0} | Total Revenue: £{Number(stats?.revenue || 0).toFixed(2)}
                </div>

                <div className="cc-dash-grid">
                  {/* Left Column: Pending / Processing Orders & Quick Search */}
                  <div>
                    <table className="cc-todo-table">
                      <thead>
                        <tr><th className="cc-todo-title">Pending / Processing Orders</th></tr>
                      </thead>
                      <tbody>
                        <tr>
                          <td className="cc-todo-body">
                            {pendingOrders.length === 0 ? (
                              <span>No pending orders right now.</span>
                            ) : (
                              <>
                                {pendingOrders.slice((dashOrderPage - 1) * 12, dashOrderPage * 12).map((o) => (
                                  <div key={o._id} style={{ marginBottom: 4 }}>
                                    <button className="cc-icon-btn" style={{ textAlign: 'left' }} onClick={() => { setOrderSearch(o.orderNumber); switchSection('orders'); }}>
                                      <div><strong>{o.orderNumber}</strong> - {o.customer?.firstName} {o.customer?.lastName}</div>
                                      <div style={{ color: '#333' }}>({new Date(o.createdAt).toLocaleDateString('en-GB', { month: 'short', day: '2-digit', year: 'numeric' })})</div>
                                    </button>
                                  </div>
                                ))}
                                {renderDashPager(pendingOrders.length, dashOrderPage, 12, setDashOrderPage)}
                              </>
                            )}
                          </td>
                        </tr>
                      </tbody>
                    </table>

                    <table className="cc-main-table">
                      <thead>
                        <tr><th colSpan={2} className="cc-td-title">Quick Search:</th></tr>
                      </thead>
                      <tbody>
                        <tr>
                          <td className="cc-td-odd" style={{ width: 120 }}><strong>Order Number:</strong></td>
                          <td className="cc-td-odd">
                            <form
                              onSubmit={(e) => { e.preventDefault(); setOrderSearch(quickOrderId); switchSection('orders'); }}
                              style={{ display: 'flex', gap: 6 }}
                            >
                              <input className="cc-textbox" style={{ flex: 1 }} placeholder="Order #" value={quickOrderId} onChange={(e) => setQuickOrderId(e.target.value)} />
                              <button type="submit" className="cc-submit">Search Now</button>
                            </form>
                          </td>
                        </tr>
                        <tr>
                          <td className="cc-td-even"><strong>Customer:</strong></td>
                          <td className="cc-td-even">
                            <form
                              onSubmit={(e) => { e.preventDefault(); setCustomerSearch(quickCustQuery); switchSection('customers'); }}
                              style={{ display: 'flex', gap: 6 }}
                            >
                              <input className="cc-textbox" style={{ flex: 1 }} placeholder="Name or email..." value={quickCustQuery} onChange={(e) => setQuickCustQuery(e.target.value)} />
                              <button type="submit" className="cc-submit">Search Now</button>
                            </form>
                          </td>
                        </tr>
                      </tbody>
                    </table>
                  </div>

                  {/* Right Column: Product Reviews, Stock Warnings & Store Overview */}
                  <div>
                    <table className="cc-todo-table">
                      <thead>
                        <tr><th className="cc-todo-title">Product Reviews</th></tr>
                      </thead>
                      <tbody>
                        <tr>
                          <td className="cc-todo-body">
                            {pendingReviews.length === 0 ? (
                              <span>No pending product reviews.</span>
                            ) : (
                              <>
                                {pendingReviews.slice((dashReviewPage - 1) * 5, dashReviewPage * 5).map((r) => (
                                  <div key={r._id}>
                                    <button className="cc-icon-btn" onClick={() => { setReviewFilter('pending'); switchSection('reviews'); }}>
                                      {r.name} ({new Date(r.createdAt).toLocaleDateString('en-GB', { month: 'short', day: '2-digit', year: 'numeric' })})
                                    </button>
                                  </div>
                                ))}
                                {renderDashPager(pendingReviews.length, dashReviewPage, 5, setDashReviewPage)}
                              </>
                            )}
                          </td>
                        </tr>
                      </tbody>
                    </table>

                    <table className="cc-todo-table">
                      <thead>
                        <tr><th className="cc-todo-title">Stock Warnings</th></tr>
                      </thead>
                      <tbody>
                        <tr>
                          <td className="cc-todo-body">
                            {lowStockItems.length === 0 ? (
                              <span>No low stock warnings.</span>
                            ) : (
                              <>
                                {lowStockItems.slice((dashStockPage - 1) * 15, dashStockPage * 15).map((p) => (
                                  <div key={p._id}>
                                    <button className="cc-icon-btn" style={{ textAlign: 'left' }} onClick={() => { setProdSearch(p.name); setProdPage(1); switchSection('products'); }}>
                                      {p.name} ({p.stockLevel})
                                    </button>
                                  </div>
                                ))}
                                {renderDashPager(lowStockItems.length, dashStockPage, 15, setDashStockPage)}
                              </>
                            )}
                          </td>
                        </tr>
                      </tbody>
                    </table>

                    <table className="cc-main-table">
                      <thead>
                        <tr><th colSpan={2} className="cc-td-title">Store Overview:</th></tr>
                      </thead>
                      <tbody>
                        <tr><td className="cc-td-odd" style={{ width: 150 }}><strong>Platform:</strong></td><td className="cc-td-odd">MERN Stack (React + Node.js)</td></tr>
                        <tr><td className="cc-td-even"><strong>Database:</strong></td><td className="cc-td-even">MongoDB Atlas</td></tr>
                        <tr><td className="cc-td-odd"><strong>Total Products:</strong></td><td className="cc-td-odd">{stats?.products ?? 0}</td></tr>
                        <tr><td className="cc-td-even"><strong>Total Categories:</strong></td><td className="cc-td-even">{stats?.categories ?? 0}</td></tr>
                        <tr><td className="cc-td-odd"><strong>Total Customers:</strong></td><td className="cc-td-odd">{customers.length}</td></tr>
                        <tr><td className="cc-td-even"><strong>Total Orders:</strong></td><td className="cc-td-even">{stats?.orders ?? 0}</td></tr>
                      </tbody>
                    </table>
                  </div>
                </div>
              </>
              );
            })()}

            {/* 2. VIEW PRODUCTS WITH PAGINATION */}
            {section === 'products' && (
              <>
                <h1 className="cc-page-title">Inventory / Products</h1>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10, gap: 8, flexWrap: 'wrap' }}>
                  <div style={{ display: 'flex', gap: 6, flex: 1, minWidth: 250 }}>
                    <input
                      className="cc-textbox"
                      style={{ flex: 1, maxWidth: 320 }}
                      placeholder="Filter products by name..."
                      value={prodSearch}
                      onChange={(e) => { setProdSearch(e.target.value); setProdPage(1); }}
                    />
                    {prodSearch && <button className="cc-btn-secondary" onClick={() => { setProdSearch(''); setProdPage(1); }}>Clear</button>}
                  </div>
                  {can('products', 'write') && <button
                    className="cc-submit"
                    onClick={() => { setEditingProdId(null); setProdForm(emptyProduct); switchSection('product-form', 'write'); }}
                  >
                    + Add New Product
                  </button>}
                </div>

                <table className="cc-main-table">
                  <thead>
                    <tr><th colSpan={7} className="cc-td-title">Products ({prodTotal} total — Page {prodPage} of {totalProdPages})</th></tr>
                    <tr className="cc-sub-head">
                      <th>Image</th>
                      <th>Product Name &amp; Brand</th>
                      <th>Code</th>
                      <th>Category</th>
                      <th>Price</th>
                      <th>Stock</th>
                      <th>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {products.map((p, idx) => (
                      <tr key={p._id} className={idx % 2 === 0 ? 'cc-td-odd' : 'cc-td-even'}>
                        <td style={{ width: 52, textAlign: 'center' }}>
                          <img
                            src={assetUrl(p.image)}
                            alt={p.name}
                            style={{ width: 42, height: 34, objectFit: 'contain' }}
                            onError={(e) => { e.currentTarget.src = '/styleImages/catnophoto.gif'; }}
                          />
                        </td>
                        <td>
                          <strong>{p.name}</strong>
                          {p.brand && <div style={{ fontSize: 10, color: '#555' }}>Brand: {p.brand}</div>}
                        </td>
                        <td>{p.productCode || '-'}</td>
                        <td>{catNameById.get(p.primaryLegacyCatId) || `#${p.primaryLegacyCatId || '-'}`}{(() => { const more = [...new Set((p.legacyCatIds || []).filter((id) => id && id !== p.primaryLegacyCatId))]; return more.length ? <span style={{ color: '#666', fontSize: 11 }} title={`Also in: ${more.map((id) => catNameById.get(id) || `#${id}`).join(', ')}`}> +{more.length} more</span> : null; })()}</td>
                        <td>
                          £{Number(p.price || 0).toFixed(2)}
                          {p.salePrice > 0 && <div style={{ color: '#c62828', fontSize: 11 }}>Sale: £{Number(p.salePrice).toFixed(2)}</div>}
                        </td>
                        <td>{p.useStockLevel ? p.stockLevel : 'Unlimited'}</td>
                        <td style={{ whiteSpace: 'nowrap' }}>
                          {can('products', 'edit') && <button className="cc-icon-btn" title={p.disabled ? 'Click to Enable' : 'Click to Disable'} onClick={() => toggleProductStatus(p)}>
                            <img src={p.disabled ? '/adminImages/disable.png' : '/adminImages/enable.png'} alt={p.disabled ? 'Disabled' : 'Enabled'} />
                          </button>}
                          {can('products', 'edit') && <button
                            className="cc-icon-btn"
                            title="Edit Product"
                            onClick={() => {
                              setEditingProdId(p._id);
                              setProdForm({
                                name: p.name || '',
                                productCode: p.productCode || '',
                                brand: p.brand || '',
                                bikeType: p.bikeType || '',
                                price: p.price || 0,
                                salePrice: p.salePrice || 0,
                                stockLevel: p.stockLevel || 0,
                                useStockLevel: Boolean(p.useStockLevel),
                                showFeatured: Boolean(p.showFeatured),
                                disabled: Boolean(p.disabled),
                                primaryLegacyCatId: p.primaryLegacyCatId || '',
                                // Keep the other categories it is already in, so saving never drops them.
                                extraCatIds: [...new Set((p.legacyCatIds || []).filter((id) => id && id !== p.primaryLegacyCatId))],
                                description: p.description || '',
                                image: p.image || '',
                                specifications: Array.isArray(p.specifications) ? p.specifications : [],
                                metaTitle: p.metaTitle || '',
                                metaDesc: p.metaDesc || '',
                                metaKeywords: p.metaKeywords || ''
                              });
                              switchSection('product-form', 'edit');
                            }}
                          >
                            <img src="/adminImages/edit.png" alt="Edit" /> Edit
                          </button>}
                          {can('products', 'delete') && <button className="cc-icon-btn" title="Delete Product" onClick={() => deleteProduct(p._id)} style={{ color: '#b71c1c' }}>
                            <img src="/adminImages/delete.png" alt="Delete" /> Delete
                          </button>}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>

                {/* Pagination */}
                <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                  <button className="cc-btn-secondary" disabled={prodPage <= 1} onClick={() => setProdPage((p) => Math.max(1, p - 1))}>« Prev</button>
                  <span>Page <strong>{prodPage}</strong> of <strong>{totalProdPages}</strong></span>
                  <button className="cc-btn-secondary" disabled={prodPage >= totalProdPages} onClick={() => setProdPage((p) => Math.min(totalProdPages, p + 1))}>Next »</button>
                </div>
              </>
            )}

            {/* 3. ADD / EDIT PRODUCT FORM */}
            {section === 'product-form' && (
              <>
                <h1 className="cc-page-title">{editingProdId ? 'Edit Product' : 'Add New Product'}</h1>
                {can('products', editingProdId ? 'edit' : 'write') && <form onSubmit={saveProduct}>
                  <table className="cc-main-table">
                    <thead>
                      <tr><th colSpan={2} className="cc-td-title">{editingProdId ? 'Modify Product Details' : 'New Product Details'}</th></tr>
                    </thead>
                    <tbody>
                      <tr>
                        <td className="cc-td-odd" style={{ width: 180 }}><strong>Product Name *</strong></td>
                        <td className="cc-td-odd"><input required className="cc-textbox" style={{ width: '100%' }} value={prodForm.name} onChange={(e) => setProdForm({ ...prodForm, name: e.target.value })} /></td>
                      </tr>
                      <tr>
                        <td className="cc-td-even"><strong>Product Code / SKU</strong></td>
                        <td className="cc-td-even"><input className="cc-textbox" style={{ width: 220 }} value={prodForm.productCode} onChange={(e) => setProdForm({ ...prodForm, productCode: e.target.value })} /></td>
                      </tr>
                      <tr>
                        <td className="cc-td-odd"><strong>Brand &amp; Condition</strong></td>
                        <td className="cc-td-odd" style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                          <input className="cc-textbox" placeholder="Brand (e.g. Coyote)" value={prodForm.brand} onChange={(e) => setProdForm({ ...prodForm, brand: e.target.value })} />
                          <input className="cc-textbox" placeholder="Condition (New / Used)" value={prodForm.bikeType} onChange={(e) => setProdForm({ ...prodForm, bikeType: e.target.value })} />
                        </td>
                      </tr>
                      <tr>
                        <td className="cc-td-even"><strong>Price (£) &amp; Sale Price (£)</strong></td>
                        <td className="cc-td-even" style={{ display: 'flex', gap: 8 }}>
                          <input required type="number" step="0.01" className="cc-textbox" placeholder="Price" value={prodForm.price} onChange={(e) => setProdForm({ ...prodForm, price: e.target.value })} />
                          <input type="number" step="0.01" className="cc-textbox" placeholder="Sale Price (optional)" value={prodForm.salePrice} onChange={(e) => setProdForm({ ...prodForm, salePrice: e.target.value })} />
                        </td>
                      </tr>
                      <tr>
                        <td className="cc-td-odd"><strong>Primary Category</strong></td>
                        <td className="cc-td-odd">
                          <input
                            className="cc-textbox"
                            style={{ width: 170, marginRight: 6 }}
                            placeholder="Type to filter…"
                            aria-label="Filter categories"
                            value={catFilter}
                            onChange={(e) => setCatFilter(e.target.value)}
                          />
                          <select className="cc-textbox" value={prodForm.primaryLegacyCatId} onChange={(e) => setProdForm({ ...prodForm, primaryLegacyCatId: e.target.value })}>
                            <option value="">-- Select Category --</option>
                            {sortedCategoryOptions
                              .filter((o) => !catFilter.trim() || o.label.toLowerCase().includes(catFilter.trim().toLowerCase()) || String(o.value) === String(prodForm.primaryLegacyCatId))
                              .map((o) => <option key={o.key} value={o.value}>{o.label}</option>)}
                          </select>
                        </td>
                      </tr>
                      <tr>
                        <td className="cc-td-even" style={{ verticalAlign: 'top' }}><strong>Also show in</strong><br /><span style={{ fontSize: 11, color: '#666' }}>e.g. its brand as well as its type</span></td>
                        <td className="cc-td-even">
                          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center', marginBottom: 6 }}>
                            <select className="cc-textbox" aria-label="Add a brand category" value="" onChange={(e) => addExtraCat(e.target.value)} disabled={!brandChoices.length}>
                              <option value="">+ Add brand category…</option>
                              {brandChoices.map((row) => <option key={row.c._id} value={row.c.legacyCatId}>{row.c.name} ({catNameById.get(row.trail[row.trail.length - 1]) || 'Brand'})</option>)}
                            </select>
                            <input className="cc-textbox" style={{ width: 230 }} placeholder="Find any other category…" aria-label="Find another category" value={extraCatFind} onChange={(e) => setExtraCatFind(e.target.value)} />
                          </div>
                          {extraFindResults.length > 0 && (
                            <div style={{ border: '1px solid #ccc', background: '#fff', marginBottom: 6, maxHeight: 220, overflowY: 'auto' }}>
                              {extraFindResults.map((row) => (
                                <button type="button" key={row.c._id} className="cc-icon-btn" style={{ display: 'block', width: '100%', textAlign: 'left', padding: '4px 8px' }}
                                  onClick={() => { addExtraCat(row.c.legacyCatId); setExtraCatFind(''); }}>
                                  + {catFullName(row)}{row.c.hide ? ' (Hidden)' : ''}
                                </button>
                              ))}
                            </div>
                          )}
                          {extraFindQuery && extraFindResults.length === 0 && <div style={{ fontSize: 11, color: '#666', marginBottom: 6 }}>No other category matches "{extraCatFind}".</div>}
                          {extraCatIdsNow.length === 0
                            ? <span style={{ fontSize: 11, color: '#666' }}>Only in the primary category.</span>
                            : (
                              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                                {extraCatIdsNow.map((id) => {
                                  const row = catRowById.get(id);
                                  return (
                                    <span key={id} style={{ background: '#e8f1f4', border: '1px solid #9cc3cf', borderRadius: 12, padding: '2px 4px 2px 10px', fontSize: 12 }}>
                                      {row ? catFullName(row) : `Category #${id} (no longer exists)`}
                                      <button type="button" className="cc-icon-btn" style={{ marginLeft: 4, color: '#b71c1c' }} aria-label={`Remove ${row ? row.c.name : id}`} onClick={() => removeExtraCat(id)}>×</button>
                                    </span>
                                  );
                                })}
                              </div>
                            )}
                        </td>
                      </tr>
                      <tr>
                        <td className="cc-td-even"><strong>Stock &amp; Flags</strong></td>
                        <td className="cc-td-even" style={{ display: 'flex', gap: 14, flexWrap: 'wrap', alignItems: 'center' }}>
                          <label><input type="checkbox" checked={prodForm.useStockLevel} onChange={(e) => setProdForm({ ...prodForm, useStockLevel: e.target.checked })} /> Track Stock</label>
                          <input type="number" className="cc-textbox" style={{ width: 80 }} value={prodForm.stockLevel} onChange={(e) => setProdForm({ ...prodForm, stockLevel: e.target.value })} />
                          <label><input type="checkbox" checked={prodForm.showFeatured} onChange={(e) => setProdForm({ ...prodForm, showFeatured: e.target.checked })} /> Featured</label>
                          <label><input type="checkbox" checked={prodForm.disabled} onChange={(e) => setProdForm({ ...prodForm, disabled: e.target.checked })} /> Disabled</label>
                        </td>
                      </tr>
                      <tr>
                        <td className="cc-td-odd"><strong>Product Image</strong></td>
                        <td className="cc-td-odd">
                          <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
                            <input className="cc-textbox" style={{ flex: 1, minWidth: 220 }} placeholder="/images/uploads/..." value={prodForm.image} onChange={(e) => setProdForm({ ...prodForm, image: e.target.value })} />
                            {can('filemanager', 'write') && <input type="file" accept="image/*" onChange={(e) => handleImageUpload(e, 'product')} />}
                            {prodForm.image && <img src={assetUrl(prodForm.image)} alt="Preview" style={{ height: 48, border: '1px solid #999' }} />}
                          </div>
                        </td>
                      </tr>
                      <tr>
                        <td className="cc-td-even"><strong>Description</strong><div style={{ fontSize: 10, color: '#666', fontWeight: 'normal' }}>Paste from Word to keep tables and bold text</div></td>
                        <td className="cc-td-even">
                          <RichTextEditor value={prodForm.description} onChange={(html) => setProdForm((f) => ({ ...f, description: html }))} placeholder="Type or paste the product description and specification table here…" />
                        </td>
                      </tr>
                      <tr>
                        <td className="cc-td-odd"><strong>SEO Browser Title</strong><div style={{ fontSize: 10, color: '#666', fontWeight: 'normal' }}>Optional. Shown in Google results and the browser tab</div></td>
                        <td className="cc-td-odd">
                          <input className="cc-textbox" style={{ width: '100%' }} maxLength={120} placeholder={prodForm.name || 'e.g. Trek 7.2 FX Used Hybrid Bike London'} value={prodForm.metaTitle} onChange={(e) => setProdForm({ ...prodForm, metaTitle: e.target.value })} />
                        </td>
                      </tr>
                      <tr>
                        <td className="cc-td-even"><strong>SEO Meta Description</strong><div style={{ fontSize: 10, color: '#666', fontWeight: 'normal' }}>Optional. The short text under the title in Google ({(prodForm.metaDesc || '').length}/160)</div></td>
                        <td className="cc-td-even">
                          <textarea rows={2} className="cc-textbox" style={{ width: '100%' }} maxLength={300} placeholder="e.g. Used Trek 7.2 FX hybrid bike, 17.5 inch frame, 24 gears, serviced and ready to ride. £299 at Station Bicycles, Walthamstow." value={prodForm.metaDesc} onChange={(e) => setProdForm({ ...prodForm, metaDesc: e.target.value })} />
                        </td>
                      </tr>
                      <tr>
                        <td className="cc-td-odd"><strong>SEO Keywords / Tags</strong><div style={{ fontSize: 10, color: '#666', fontWeight: 'normal' }}>Separate with commas</div></td>
                        <td className="cc-td-odd">
                          <input className="cc-textbox" style={{ width: '100%' }} maxLength={500} placeholder="e.g. used hybrid bike, trek 7.2 fx, second hand bike walthamstow" value={prodForm.metaKeywords} onChange={(e) => setProdForm({ ...prodForm, metaKeywords: e.target.value })} />
                        </td>
                      </tr>
                      <tr>
                        <td className="cc-td-odd"><strong>Specifications</strong></td>
                        <td className="cc-td-odd">
                          {(prodForm.specifications || []).map((spec, idx) => (
                            <div key={idx} style={{ display: 'flex', gap: 6, marginBottom: 4 }}>
                              <input className="cc-textbox" placeholder="Attribute (e.g. Frame Size)" value={spec.label} onChange={(e) => {
                                const next = [...prodForm.specifications];
                                next[idx] = { ...next[idx], label: e.target.value };
                                setProdForm({ ...prodForm, specifications: next });
                              }} style={{ flex: 1 }} />
                              <input className="cc-textbox" placeholder="Value (e.g. 54cm / 700c)" value={spec.value} onChange={(e) => {
                                const next = [...prodForm.specifications];
                                next[idx] = { ...next[idx], value: e.target.value };
                                setProdForm({ ...prodForm, specifications: next });
                              }} style={{ flex: 1 }} />
                              <button type="button" className="cc-btn-secondary" onClick={() => setProdForm({ ...prodForm, specifications: prodForm.specifications.filter((_, i) => i !== idx) })}>Remove</button>
                            </div>
                          ))}
                          <button type="button" className="cc-btn-secondary" onClick={() => setProdForm({ ...prodForm, specifications: [...(prodForm.specifications || []), { label: '', value: '' }] })}>+ Add Spec Row</button>
                        </td>
                      </tr>
                      <tr>
                        <td colSpan={2} className="cc-td-even" style={{ textAlign: 'right' }}>
                          <button type="button" className="cc-btn-secondary" style={{ marginRight: 8 }} onClick={() => switchSection('products')}>Cancel</button>
                          <button type="submit" className="cc-submit">{editingProdId ? 'Update Product' : 'Save Product'}</button>
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </form>}
              </>
            )}

            {/* 4. CATEGORIES */}
            {section === 'categories' && (
              <>
                <h1 className="cc-page-title">Categories</h1>
                {(editingCatId ? can('categories', 'edit') : can('categories', 'write')) && <form onSubmit={saveCategory}>
                  <table className="cc-main-table">
                    <thead>
                      <tr><th colSpan={2} className="cc-td-title">{editingCatId ? 'Edit Category' : 'Add New Category'}</th></tr>
                    </thead>
                    <tbody>
                      <tr>
                        <td className="cc-td-odd" style={{ width: 170 }}><strong>Category Name *</strong></td>
                        <td className="cc-td-odd"><input required className="cc-textbox" style={{ width: '100%' }} value={catForm.name} onChange={(e) => setCatForm({ ...catForm, name: e.target.value })} /></td>
                      </tr>
                      <tr>
                        <td className="cc-td-even"><strong>Parent Category</strong></td>
                        <td className="cc-td-even" style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
                          <select className="cc-textbox" value={catForm.parentLegacyId} onChange={(e) => setCatForm({ ...catForm, parentLegacyId: Number(e.target.value) })}>
                            <option value={0}>Top Level (Root)</option>
                            {parentCatOptions.map(({ c, depth }) => <option key={c._id} value={c.legacyCatId}>{'\u00a0\u00a0\u00a0'.repeat(depth)}{depth ? '└ ' : ''}{c.name}</option>)}
                          </select>
                          <label>Priority: <input type="number" className="cc-textbox" style={{ width: 70 }} value={catForm.priority} onChange={(e) => setCatForm({ ...catForm, priority: e.target.value })} /></label>
                          <label><input type="checkbox" checked={catForm.hide} onChange={(e) => setCatForm({ ...catForm, hide: e.target.checked })} /> Hide Category</label>
                        </td>
                      </tr>
                      <tr>
                        <td className="cc-td-odd"><strong>Image &amp; Description</strong></td>
                        <td className="cc-td-odd">
                          <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginBottom: 6, flexWrap: 'wrap' }}>
                            <input className="cc-textbox" style={{ flex: 1 }} placeholder="Image path" value={catForm.image} onChange={(e) => setCatForm({ ...catForm, image: e.target.value })} />
                            {can('filemanager', 'write') && <input type="file" accept="image/*" onChange={(e) => handleImageUpload(e, 'category')} />}
                          </div>
                          <textarea rows={2} className="cc-textbox" style={{ width: '100%' }} placeholder="Category description" value={catForm.description} onChange={(e) => setCatForm({ ...catForm, description: e.target.value })} />
                        </td>
                      </tr>
                      <tr>
                        <td colSpan={2} className="cc-td-even" style={{ textAlign: 'right' }}>
                          {editingCatId && <button type="button" className="cc-btn-secondary" style={{ marginRight: 8 }} onClick={() => { setEditingCatId(null); setCatForm(emptyCategory); }}>Cancel</button>}
                          <button type="submit" className="cc-submit">{editingCatId ? 'Update Category' : 'Add Category'}</button>
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </form>}

                <table className="cc-main-table">
                  <thead>
                    <tr><th colSpan={5} className="cc-td-title">All Categories ({categories.length}: {catChildren.get(0)?.length || 0} main, {categories.length - (catChildren.get(0)?.length || 0)} sub categories)</th></tr>
                    <tr>
                      <td colSpan={5} className="cc-td-even">
                        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                        <input type="search" className="cc-textbox" style={{ width: 260 }} placeholder="Find a category by name or ID" aria-label="Find a category" value={catSearch} onChange={(e) => setCatSearch(e.target.value)} />
                        <button type="button" className="cc-btn-secondary" onClick={() => setCollapsedCats(new Set())}>Open all</button>
                        <button type="button" className="cc-btn-secondary" onClick={() => setCollapsedCats(new Set(categoryTree.filter((row) => row.kidCount > 0).map((row) => row.c.legacyCatId)))}>Close all</button>
                        </div>
                      </td>
                    </tr>
                    <tr className="cc-sub-head">
                      <th>ID</th>
                      <th>Name</th>
                      <th>Parent</th>
                      <th>Priority</th>
                      <th>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {shownCategoryRows.length === 0 && <tr><td colSpan={5} className="cc-td-odd">No category matches "{catSearch}".</td></tr>}
                    {shownCategoryRows.map((row, idx) => { const { c, depth, kidCount } = row; return (
                      <tr key={c._id} className={idx % 2 === 0 ? 'cc-td-odd' : 'cc-td-even'}>
                        <td>{c.legacyCatId || '-'}</td>
                        <td style={{ paddingLeft: 8 + (catQuery ? 0 : depth * 22) }}>
                          {!catQuery && kidCount > 0 ? (
                            <button type="button" className="cc-icon-btn" style={{ width: 22, padding: 0 }} aria-expanded={!collapsedCats.has(c.legacyCatId)} aria-label={`${collapsedCats.has(c.legacyCatId) ? 'Show' : 'Hide'} sub categories of ${c.name}`} onClick={() => toggleCatOpen(c.legacyCatId)}>
                              {collapsedCats.has(c.legacyCatId) ? '▸' : '▾'}
                            </button>
                          ) : <span style={{ display: 'inline-block', width: 22, color: '#999' }}>{depth && !catQuery ? '└' : ''}</span>}
                          {depth === 0 ? <strong>{c.name}</strong> : c.name}
                          {kidCount > 0 && <span style={{ color: '#666', fontSize: 11 }}> ({kidCount} sub {kidCount === 1 ? 'category' : 'categories'})</span>}
                          {c.hide && <span style={{ color: '#c62828', fontSize: 10 }}> (Hidden)</span>}
                          {row.orphan && c.parentLegacyId ? <span style={{ color: '#c62828', fontSize: 10 }}> ({c.parentLegacyId === c.legacyCatId ? 'set as its own parent' : catNameById.has(c.parentLegacyId) ? `parent "${catNameById.get(c.parentLegacyId)}" loops back to it` : `parent #${c.parentLegacyId} not found`})</span> : null}
                        </td>
                        <td>{c.parentLegacyId ? (catQuery && row.trail.length ? catPath(row) : (catNameById.get(c.parentLegacyId) || `#${c.parentLegacyId}`)) : 'Root'}</td>
                        <td>{c.priority}</td>
                        <td style={{ whiteSpace: 'nowrap' }}>
                          {can('categories', 'edit') && <button className="cc-icon-btn" onClick={() => toggleCategoryHide(c)} title={c.hide ? 'Show Category' : 'Hide Category'}>
                            <img src={c.hide ? '/adminImages/hide.png' : '/adminImages/show.png'} alt={c.hide ? 'Hidden' : 'Visible'} />
                          </button>}
                          {can('categories', 'edit') && <button className="cc-icon-btn" onClick={() => {
                            setEditingCatId(c._id);
                            setCatForm({ name: c.name, parentLegacyId: c.parentLegacyId || 0, priority: c.priority || 0, hide: Boolean(c.hide), image: c.image || '', description: c.description || '' });
                            // The form is above the (long) list: bring it into view.
                            window.scrollTo({ top: 0, behavior: 'smooth' });
                          }}><img src="/adminImages/edit.png" alt="Edit" /> Edit</button>}
                          {can('categories', 'delete') && <button className="cc-icon-btn" onClick={() => deleteCategory(c._id)} style={{ color: '#b71c1c' }}><img src="/adminImages/delete.png" alt="Delete" /> Delete</button>}
                        </td>
                      </tr>
                    ); })}
                  </tbody>
                </table>
              </>
            )}

            {/* 5. FLASH BANNERS MANAGER */}
            {section === 'banners' && (
              <>
                <h1 className="cc-page-title">Homepage Flash Banners</h1>
                {(editingBannerId ? can('banners', 'edit') : can('banners', 'write')) && <form onSubmit={saveBanner}>
                  <table className="cc-main-table">
                    <thead>
                      <tr><th colSpan={2} className="cc-td-title">{editingBannerId ? 'Edit Flash Banner' : 'Add New Flash Banner (717 × 308 px)'}</th></tr>
                    </thead>
                    <tbody>
                      <tr>
                        <td className="cc-td-odd" style={{ width: 170 }}><strong>Banner Title *</strong></td>
                        <td className="cc-td-odd"><input required className="cc-textbox" style={{ width: '100%' }} value={bannerForm.title} onChange={(e) => setBannerForm({ ...bannerForm, title: e.target.value })} /></td>
                      </tr>
                      <tr>
                        <td className="cc-td-even"><strong>Banner Image *</strong></td>
                        <td className="cc-td-even">
                          <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                            <input required className="cc-textbox" style={{ flex: 1 }} placeholder="/images/uploads/flashbanner/..." value={bannerForm.image} onChange={(e) => setBannerForm({ ...bannerForm, image: e.target.value })} />
                            {can('filemanager', 'write') && <input type="file" accept="image/*" onChange={(e) => handleImageUpload(e, 'banner')} />}
                          </div>
                          {bannerForm.image && <img src={assetUrl(bannerForm.image)} alt="Preview" style={{ marginTop: 6, maxHeight: 90, border: '1px solid #999' }} />}
                        </td>
                      </tr>
                      <tr>
                        <td className="cc-td-odd"><strong>Link, Priority &amp; Status</strong></td>
                        <td className="cc-td-odd" style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
                          <input className="cc-textbox" placeholder="Link URL (#)" value={bannerForm.link} onChange={(e) => setBannerForm({ ...bannerForm, link: e.target.value })} />
                          <label>Priority: <input type="number" className="cc-textbox" style={{ width: 70 }} value={bannerForm.priority} onChange={(e) => setBannerForm({ ...bannerForm, priority: e.target.value })} /></label>
                          <label><input type="checkbox" checked={bannerForm.active} onChange={(e) => setBannerForm({ ...bannerForm, active: e.target.checked })} /> Active</label>
                        </td>
                      </tr>
                      <tr>
                        <td colSpan={2} className="cc-td-even" style={{ textAlign: 'right' }}>
                          {editingBannerId && <button type="button" className="cc-btn-secondary" style={{ marginRight: 8 }} onClick={() => { setEditingBannerId(null); setBannerForm(emptyBanner); }}>Cancel</button>}
                          <button type="submit" className="cc-submit">{editingBannerId ? 'Update Banner' : 'Add Banner'}</button>
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </form>}

                <table className="cc-main-table">
                  <thead>
                    <tr><th colSpan={5} className="cc-td-title">Active &amp; Saved Banners ({banners.length})</th></tr>
                    <tr className="cc-sub-head"><th>Preview</th><th>Title</th><th>Priority</th><th>Status</th><th>Actions</th></tr>
                  </thead>
                  <tbody>
                    {banners.map((b, idx) => (
                      <tr key={b._id} className={idx % 2 === 0 ? 'cc-td-odd' : 'cc-td-even'}>
                        <td><img src={assetUrl(b.image)} alt={b.title} style={{ height: 48, maxWidth: 130, objectFit: 'cover' }} /></td>
                        <td><strong>{b.title}</strong><div style={{ fontSize: 10, color: '#666' }}>{b.image}</div></td>
                        <td>{b.priority}</td>
                        <td>{b.active ? 'Active' : 'Inactive'}</td>
                        <td style={{ whiteSpace: 'nowrap' }}>
                          {can('banners', 'edit') && <button className="cc-icon-btn" onClick={async () => { await api.put(`/admin/banners/${b._id}`, { active: !b.active }); loadAll(); }}>
                            <img src={b.active ? '/adminImages/enable.png' : '/adminImages/disable.png'} alt="Toggle" />
                          </button>}
                          {can('banners', 'edit') && <button className="cc-icon-btn" onClick={() => {
                            setEditingBannerId(b._id);
                            setBannerForm({ title: b.title || '', image: b.image || '', link: b.link || '#', active: Boolean(b.active), priority: b.priority || 0 });
                          }}><img src="/adminImages/edit.png" alt="Edit" /> Edit</button>}
                          {can('banners', 'delete') && <button className="cc-icon-btn" style={{ color: '#b71c1c' }} onClick={async () => {
                            if (!window.confirm('Delete this banner?')) return;
                            await api.delete(`/admin/banners/${b._id}`);
                            loadAll();
                          }}><img src="/adminImages/delete.png" alt="Delete" /> Delete</button>}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </>
            )}

            {/* 6. ORDERS */}
            {section === 'orders' && (
              <>
                <h1 className="cc-page-title">Customer Orders</h1>
                <div style={{ marginBottom: 8 }}>
                  <input className="cc-textbox" style={{ width: 280 }} placeholder="Search order # or customer..." value={orderSearch} onChange={(e) => setOrderSearch(e.target.value)} />
                </div>
                <table className="cc-main-table">
                  <thead>
                    <tr><th colSpan={6} className="cc-td-title">Orders ({filteredOrders.length})</th></tr>
                    <tr className="cc-sub-head"><th>Order #</th><th>Customer</th><th>Items</th><th>Total</th><th>Payment</th><th>Status</th></tr>
                  </thead>
                  <tbody>
                    {filteredOrders.length === 0 ? (
                      <tr><td colSpan={6} className="cc-td-odd" style={{ textAlign: 'center', color: '#666' }}>No orders found.</td></tr>
                    ) : filteredOrders.map((o, idx) => (
                      <tr key={o._id} className={idx % 2 === 0 ? 'cc-td-odd' : 'cc-td-even'}>
                        <td><strong>{o.orderNumber}</strong><div style={{ fontSize: 10 }}>{new Date(o.createdAt).toLocaleString()}</div></td>
                        <td>{o.customer?.firstName} {o.customer?.lastName}<div style={{ fontSize: 10 }}>{o.customer?.email} | {o.customer?.phone}</div></td>
                        <td>{o.items?.length || 0} item(s)</td>
                        <td><strong>£{Number(o.total || 0).toFixed(2)}</strong></td>
                        <td>
                          <div style={{ fontSize: 11 }}>{o.paymentMethod}</div>
                          {o.paymentStatus === 'Paid' ? (
                            <div><strong style={{ color: '#1b5e20' }}>Paid</strong><div style={{ fontSize: 10 }}>{o.paymentNote}</div></div>
                          ) : (
                            <div>
                              <strong style={{ color: '#b26a00' }}>Not paid</strong>
                              {can('orders', 'edit') && (
                                <button type="button" className="cc-btn-secondary" style={{ marginLeft: 6, fontSize: 10 }} onClick={async () => {
                                  const note = window.prompt('Only mark as paid after the money has actually been received.\nDescribe the payment (e.g. "Card in store 12/12, receipt 431"):');
                                  if (!note || note.trim().length < 3) return;
                                  try {
                                    await api.patch(`/admin/orders/${o._id}/payment`, { paymentStatus: 'Paid', paymentNote: note.trim() });
                                    showMsg('Payment recorded.');
                                    loadAll();
                                  } catch (err) {
                                    showMsg(err.response?.data?.message || 'Could not record payment.', true);
                                  }
                                }}>Record payment</button>
                              )}
                            </div>
                          )}
                        </td>
                        <td>
                          <select className="cc-textbox" disabled={!can('orders', 'edit')} value={o.status} onChange={async (e) => { await api.patch(`/admin/orders/${o._id}/status`, { status: e.target.value }); showMsg('Order status updated.'); loadAll(); }}>
                            <option>Pending</option><option>Processing</option><option>Ready for Collection</option><option>Shipped</option><option>Completed</option><option>Cancelled</option>
                          </select>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </>
            )}

            {/* 6b. NOTIFICATION EMAIL LOG */}
            {section === 'emails' && <EmailLogSection canRetry={can('orders', 'write')} showMsg={showMsg} />}
            {section === 'whatsapp' && <WhatsAppLogSection canRetry={can('orders', 'write')} canManage={can('settings', 'write')} showMsg={showMsg} />}

            {/* 7. CUSTOMERS */}
            {section === 'customers' && (
              <>
                <h1 className="cc-page-title">Customers</h1>
                <div style={{ marginBottom: 8 }}>
                  <input className="cc-textbox" style={{ width: 280 }} placeholder="Filter customers..." value={customerSearch} onChange={(e) => setCustomerSearch(e.target.value)} />
                </div>
                <table className="cc-main-table">
                  <thead>
                    <tr><th colSpan={5} className="cc-td-title">Registered Customers ({filteredCustomers.length})</th></tr>
                    <tr className="cc-sub-head"><th>Name</th><th>Email</th><th>Phone</th><th>Joined</th><th>Actions</th></tr>
                  </thead>
                  <tbody>
                    {filteredCustomers.length === 0 ? (
                      <tr><td colSpan={5} className="cc-td-odd" style={{ textAlign: 'center', color: '#666' }}>No registered customers yet.</td></tr>
                    ) : filteredCustomers.map((c, idx) => (
                      <tr key={c._id} className={idx % 2 === 0 ? 'cc-td-odd' : 'cc-td-even'}>
                        <td><strong>{c.firstName} {c.lastName}</strong></td>
                        <td>{c.email}</td>
                        <td>{c.phone || '-'}</td>
                        <td>{new Date(c.createdAt).toLocaleDateString()}</td>
                        <td>
                          {can('customers', 'delete') && <button className="cc-icon-btn" style={{ color: '#b71c1c' }} onClick={async () => {
                            if (!window.confirm(`Delete customer ${c.email}?`)) return;
                            await api.delete(`/admin/customers/${c._id}`);
                            loadAll();
                          }}><img src="/adminImages/delete.png" alt="Delete" /> Delete</button>}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </>
            )}

            {/* 8. SERVICE BOOKINGS */}
            {section === 'bookings' && (
              <>
                <h1 className="cc-page-title">Workshop Service Bookings</h1>
                <table className="cc-main-table">
                  <thead>
                    <tr><th colSpan={5} className="cc-td-title">Service Bookings ({bookings.length})</th></tr>
                    <tr className="cc-sub-head"><th>Customer</th><th>Service</th><th>Bike Model</th><th>Booked For</th><th>Status</th></tr>
                  </thead>
                  <tbody>
                    {bookings.length === 0 ? (
                      <tr><td colSpan={5} className="cc-td-odd" style={{ textAlign: 'center', color: '#666' }}>No service bookings yet.</td></tr>
                    ) : bookings.map((b, idx) => (
                      <tr key={b._id} className={idx % 2 === 0 ? 'cc-td-odd' : 'cc-td-even'}>
                        <td><strong>{b.name}</strong><div style={{ fontSize: 10 }}>{b.phone} | {b.email}</div></td>
                        <td><strong>{b.servicePackage}</strong></td>
                        <td>{b.bikeModel || 'N/A'}</td>
                        <td>{b.preferredDate || '-'}{b.notes && <div style={{ fontSize: 10, color: '#555', whiteSpace: 'pre-wrap' }}>{b.notes}</div>}</td>
                        <td>
                          <select className="cc-textbox" disabled={!can('bookings', 'edit')} value={b.status} onChange={async (e) => { try { await api.patch(`/admin/bookings/${b._id}/status`, { status: e.target.value }); showMsg('Booking status updated.'); } catch (err) { showMsg(err.response?.data?.message || 'Failed to update booking.', true); } loadAll(); }}>
                            <option>New</option><option>Confirmed</option><option>In Workshop</option><option>Completed</option><option>Cancelled</option>
                          </select>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </>
            )}

            {/* 9. PRODUCT REVIEWS */}
            {section === 'reviews' && (
              <>
                <h1 className="cc-page-title">Product Reviews Moderation</h1>
                <div style={{ display: 'flex', gap: 6, marginBottom: 10 }}>
                  {['all', 'pending', 'approved'].map((f) => (
                    <button key={f} className={reviewFilter === f ? 'cc-submit' : 'cc-btn-secondary'} onClick={() => setReviewFilter(f)}>
                      {f.toUpperCase()}
                    </button>
                  ))}
                </div>
                <table className="cc-main-table">
                  <thead>
                    <tr><th colSpan={4} className="cc-td-title">Reviews ({filteredReviews.length})</th></tr>
                    <tr className="cc-sub-head"><th>Rating &amp; Title</th><th>Product &amp; Author</th><th>Review Text</th><th>Actions</th></tr>
                  </thead>
                  <tbody>
                    {filteredReviews.length === 0 ? (
                      <tr><td colSpan={4} className="cc-td-odd" style={{ textAlign: 'center', color: '#666' }}>No reviews matching filter.</td></tr>
                    ) : filteredReviews.map((r, idx) => (
                      <tr key={r._id} className={idx % 2 === 0 ? 'cc-td-odd' : 'cc-td-even'}>
                        <td style={{ whiteSpace: 'nowrap' }}>
                          <span style={{ color: '#e6a800' }}>{'★'.repeat(r.rating)}{'☆'.repeat(5 - r.rating)}</span>
                          <div><strong>{r.title}</strong></div>
                        </td>
                        <td>
                          <div>{r.productId?.name || 'Product'}</div>
                          <div style={{ fontSize: 10, color: '#555' }}>by {r.name}</div>
                        </td>
                        <td style={{ maxWidth: 360 }}>{r.review}</td>
                        <td style={{ whiteSpace: 'nowrap' }}>
                          {can('reviews', 'edit') && <button className="cc-btn-secondary" style={{ marginRight: 6 }} onClick={async () => { await api.patch(`/admin/reviews/${r._id}`, { approved: !r.approved }); loadAll(); }}>
                            {r.approved ? 'Hide' : 'Approve'}
                          </button>}
                          {can('reviews', 'delete') && <button className="cc-icon-btn" style={{ color: '#b71c1c' }} onClick={async () => { await api.delete(`/admin/reviews/${r._id}`); loadAll(); }}>
                            <img src="/adminImages/delete.png" alt="Delete" /> Delete
                          </button>}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </>
            )}

            {/* 10. CONTACT ENQUIRIES */}
            {section === 'inquiries' && (
              <>
                <h1 className="cc-page-title">Customer Enquiries</h1>
                <table className="cc-main-table">
                  <thead>
                    <tr><th colSpan={5} className="cc-td-title">Messages ({inquiries.length})</th></tr>
                    <tr className="cc-sub-head"><th>From</th><th>Subject &amp; Message</th><th>Date</th><th>Status</th><th>Delete</th></tr>
                  </thead>
                  <tbody>
                    {inquiries.length === 0 ? (
                      <tr><td colSpan={5} className="cc-td-odd" style={{ textAlign: 'center', color: '#666' }}>No contact enquiries yet.</td></tr>
                    ) : inquiries.map((m, idx) => (
                      <tr key={m._id} className={idx % 2 === 0 ? 'cc-td-odd' : 'cc-td-even'}>
                        <td><strong>{m.name}</strong><div style={{ fontSize: 10 }}>{m.email}<br />{m.phone || ''}</div></td>
                        <td><strong>{m.subject || 'Enquiry'}</strong><div>{m.message}</div></td>
                        <td>{new Date(m.createdAt).toLocaleDateString()}</td>
                        <td>
                          <select className="cc-textbox" disabled={!can('inquiries', 'edit')} value={m.status} onChange={async (e) => { await api.patch(`/admin/inquiries/${m._id}/status`, { status: e.target.value }); loadAll(); }}>
                            <option>New</option><option>Replied</option>
                          </select>
                        </td>
                        <td>
                          {can('inquiries', 'delete') && <button className="cc-icon-btn" style={{ color: '#b71c1c' }} onClick={async () => { await api.delete(`/admin/inquiries/${m._id}`); loadAll(); }}>
                            <img src="/adminImages/delete.png" alt="Delete" />
                          </button>}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </>
            )}

            {/* 11. NEWSLETTER SUBSCRIBERS */}
            {section === 'subscribers' && (
              <>
                <h1 className="cc-page-title">Newsletter Subscribers</h1>
                <table className="cc-main-table">
                  <thead>
                    <tr><th colSpan={3} className="cc-td-title">Subscribers ({subscribers.length})</th></tr>
                    <tr className="cc-sub-head"><th>Email</th><th>Subscribed Date</th><th>Delete</th></tr>
                  </thead>
                  <tbody>
                    {subscribers.length === 0 ? (
                      <tr><td colSpan={3} className="cc-td-odd" style={{ textAlign: 'center', color: '#666' }}>No subscribers yet.</td></tr>
                    ) : subscribers.map((s, idx) => (
                      <tr key={s._id} className={idx % 2 === 0 ? 'cc-td-odd' : 'cc-td-even'}>
                        <td>{s.email}</td>
                        <td>{new Date(s.createdAt).toLocaleDateString()}</td>
                        <td>{can('newsletter', 'delete') && <button className="cc-icon-btn" onClick={async () => { await api.delete(`/admin/newsletter-subscribers/${s._id}`); loadAll(); }}><img src="/adminImages/delete.png" alt="Delete" /></button>}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </>
            )}

            {/* 12. SITE DOCUMENTS (CMS PAGES EDITOR) */}
            {section === 'pages' && (
              <>
                <h1 className="cc-page-title">Site Documents (CMS Pages)</h1>
                {(editingDocId ? can('pages', 'edit') : can('pages', 'write')) && <form onSubmit={saveDoc}>
                  <table className="cc-main-table">
                    <thead>
                      <tr><th colSpan={2} className="cc-td-title">{editingDocId ? `Edit Page: ${docForm.title}` : 'Create New Information Page'}</th></tr>
                    </thead>
                    <tbody>
                      <tr>
                        <td className="cc-td-odd" style={{ width: 170 }}><strong>Page Title *</strong></td>
                        <td className="cc-td-odd"><input required className="cc-textbox" style={{ width: '100%' }} value={docForm.title} onChange={(e) => setDocForm({ ...docForm, title: e.target.value })} /></td>
                      </tr>
                      <tr>
                        <td className="cc-td-even"><strong>Meta Title &amp; Order</strong></td>
                        <td className="cc-td-even" style={{ display: 'flex', gap: 8 }}>
                          <input className="cc-textbox" style={{ flex: 1 }} placeholder="SEO Meta Title" value={docForm.metaTitle} onChange={(e) => setDocForm({ ...docForm, metaTitle: e.target.value })} />
                          <label>Order: <input type="number" className="cc-textbox" style={{ width: 70 }} value={docForm.order} onChange={(e) => setDocForm({ ...docForm, order: e.target.value })} /></label>
                        </td>
                      </tr>
                      <tr>
                        <td className="cc-td-odd"><strong>Page HTML Content *</strong></td>
                        <td className="cc-td-odd"><textarea required rows={6} className="cc-textbox" style={{ width: '100%' }} value={docForm.content} onChange={(e) => setDocForm({ ...docForm, content: e.target.value })} /></td>
                      </tr>
                      <tr>
                        <td colSpan={2} className="cc-td-even" style={{ textAlign: 'right' }}>
                          {editingDocId && <button type="button" className="cc-btn-secondary" style={{ marginRight: 8 }} onClick={() => { setEditingDocId(null); setDocForm(emptyDoc); }}>Cancel</button>}
                          <button type="submit" className="cc-submit">{editingDocId ? 'Update Page' : 'Create Page'}</button>
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </form>}

                <table className="cc-main-table">
                  <thead>
                    <tr><th colSpan={4} className="cc-td-title">All Pages ({docs.length})</th></tr>
                    <tr className="cc-sub-head"><th>Title</th><th>URLs</th><th>Order</th><th>Actions</th></tr>
                  </thead>
                  <tbody>
                    {docs.map((d, idx) => (
                      <tr key={d._id} className={idx % 2 === 0 ? 'cc-td-odd' : 'cc-td-even'}>
                        <td><strong>{d.title}</strong></td>
                        <td><code>/page/{d.slug}</code> {d.legacyDocId ? <> / <code>/info_{d.legacyDocId}.html</code></> : null}</td>
                        <td>{d.order}</td>
                        <td style={{ whiteSpace: 'nowrap' }}>
                          {can('pages', 'edit') && <button className="cc-icon-btn" onClick={() => {
                            setEditingDocId(d._id);
                            setDocForm({ title: d.title || '', content: d.content || '', order: d.order || 0, metaTitle: d.metaTitle || '', metaDesc: d.metaDesc || '' });
                          }}><img src="/adminImages/edit.png" alt="Edit" /> Edit</button>}
                          {can('pages', 'delete') && <button className="cc-icon-btn" style={{ color: '#b71c1c' }} onClick={async () => {
                            if (!window.confirm(`Delete page "${d.title}"?`)) return;
                            await api.delete(`/admin/docs/${d._id}`);
                            loadAll();
                          }}><img src="/adminImages/delete.png" alt="Delete" /> Delete</button>}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </>
            )}

            {/* 13. GENERAL SETTINGS */}
            {section === 'settings' && settingsForm && (
              <>
                <h1 className="cc-page-title">General Store Settings</h1>
                <form onSubmit={saveSettings}>
                  <fieldset disabled={!can('settings', 'edit')} style={{ border: 0, margin: 0, padding: 0 }}>
                  <table className="cc-main-table">
                    <thead><tr><th colSpan={2} className="cc-td-title">Store Identity &amp; Contact Settings</th></tr></thead>
                    <tbody>
                      <tr><td className="cc-td-odd" style={{ width: 200 }}><strong>Store Name</strong></td><td className="cc-td-odd"><input className="cc-textbox" style={{ width: '100%' }} value={settingsForm.storeName || ''} onChange={(e) => setSettingsForm({ ...settingsForm, storeName: e.target.value })} /></td></tr>
                      <tr><td className="cc-td-even"><strong>Site Title</strong></td><td className="cc-td-even"><input className="cc-textbox" style={{ width: '100%' }} value={settingsForm.siteTitle || ''} onChange={(e) => setSettingsForm({ ...settingsForm, siteTitle: e.target.value })} /></td></tr>
                      <tr><td className="cc-td-odd"><strong>Store Email</strong></td><td className="cc-td-odd"><input className="cc-textbox" style={{ width: 260 }} value={settingsForm.email || ''} onChange={(e) => setSettingsForm({ ...settingsForm, email: e.target.value })} /></td></tr>
                      <tr><td className="cc-td-even"><strong>Phone &amp; WhatsApp</strong></td><td className="cc-td-even" style={{ display: 'flex', gap: 8 }}><input className="cc-textbox" value={settingsForm.phone || ''} onChange={(e) => setSettingsForm({ ...settingsForm, phone: e.target.value })} /><input className="cc-textbox" value={settingsForm.whatsapp || ''} onChange={(e) => setSettingsForm({ ...settingsForm, whatsapp: e.target.value })} /></td></tr>
                      <tr><td className="cc-td-odd"><strong>Shop Address</strong></td><td className="cc-td-odd"><input className="cc-textbox" style={{ width: '100%' }} value={settingsForm.address || ''} onChange={(e) => setSettingsForm({ ...settingsForm, address: e.target.value })} /></td></tr>
                      <tr><td className="cc-td-even"><strong>Mon–Sat / Sun Hours</strong></td><td className="cc-td-even" style={{ display: 'flex', gap: 8 }}><input className="cc-textbox" value={settingsForm.openingHoursMonSat || ''} onChange={(e) => setSettingsForm({ ...settingsForm, openingHoursMonSat: e.target.value })} /><input className="cc-textbox" value={settingsForm.openingHoursSunHol || ''} onChange={(e) => setSettingsForm({ ...settingsForm, openingHoursSunHol: e.target.value })} /></td></tr>
                      <tr><td className="cc-td-odd"><strong>Low Stock Warn Level</strong></td><td className="cc-td-odd"><input type="number" className="cc-textbox" style={{ width: 80 }} value={settingsForm.lowStockWarnLevel ?? 5} onChange={(e) => setSettingsForm({ ...settingsForm, lowStockWarnLevel: e.target.value })} /></td></tr>
                      <tr><td className="cc-td-even"><strong>SEO Meta Description</strong></td><td className="cc-td-even"><textarea rows={3} className="cc-textbox" style={{ width: '100%' }} value={settingsForm.metaDescription || ''} onChange={(e) => setSettingsForm({ ...settingsForm, metaDescription: e.target.value })} /></td></tr>
                      <tr>
                        <td className="cc-td-odd"><strong>Workshop Closed Days</strong><div style={{ fontSize: 10, color: '#666' }}>No online service bookings on these days</div></td>
                        <td className="cc-td-odd">
                          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 6 }}>
                            {(settingsForm.bookingBlockedDates || []).length === 0 && <span style={{ color: '#666' }}>None</span>}
                            {(settingsForm.bookingBlockedDates || []).map((d) => (
                              <span key={d} style={{ background: '#eef5f5', border: '1px solid #b9d4d4', borderRadius: 4, padding: '2px 6px' }}>
                                {new Date(`${d}T12:00:00Z`).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })}
                                {' '}<button type="button" aria-label={`Remove ${d}`} style={{ border: 'none', background: 'none', cursor: 'pointer', color: '#a12117' }} onClick={() => setSettingsForm({ ...settingsForm, bookingBlockedDates: settingsForm.bookingBlockedDates.filter((x) => x !== d) })}>✕</button>
                              </span>
                            ))}
                          </div>
                          <input type="date" className="cc-textbox" aria-label="Add a closed day" onChange={(e) => { const d = e.target.value; if (d) setSettingsForm({ ...settingsForm, bookingBlockedDates: [...new Set([...(settingsForm.bookingBlockedDates || []), d])].sort() }); e.target.value = ''; }} />
                          <span style={{ fontSize: 10, color: '#666', marginLeft: 6 }}>Pick a date to add it, then click Update Settings.</span>
                        </td>
                      </tr>
                      {can('settings', 'edit') && <tr><td colSpan={2} className="cc-td-odd" style={{ textAlign: 'right' }}><button type="submit" className="cc-submit">Update Settings</button></td></tr>}
                    </tbody>
                  </table>
                  </fieldset>
                </form>
              </>
            )}

            {/* 14. STATISTICS */}
            {section === 'stats' && (
              <>
                <h1 className="cc-page-title">Store Statistics &amp; Popular Products</h1>
                <table className="cc-main-table">
                  <thead>
                    <tr><th colSpan={4} className="cc-td-title">Top 10 Most Popular Products</th></tr>
                    <tr className="cc-sub-head"><th>Product Name</th><th>Code</th><th>Price</th><th>Views / Popularity</th></tr>
                  </thead>
                  <tbody>
                    {(dashboard?.topProducts || []).map((p, idx) => (
                      <tr key={p._id} className={idx % 2 === 0 ? 'cc-td-odd' : 'cc-td-even'}>
                        <td><Link to={prodHref(p)} target="_blank" style={{ color: '#050F72' }}>{p.name}</Link></td>
                        <td>{p.productCode || '-'}</td>
                        <td>£{Number(p.salePrice > 0 ? p.salePrice : p.price || 0).toFixed(2)}</td>
                        <td><strong>{p.popularity || 0}</strong></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </>
            )}

            {/* 15. ADMIN USERS */}
            {section === 'users' && (
              <>
                <h1 className="cc-page-title">Admin Users</h1>
                {can('administrators', 'write') && <form onSubmit={createAdminAccount}>
                  <table className="cc-main-table">
                    <thead><tr><th colSpan={2} className="cc-td-title">Add Administrator</th></tr></thead>
                    <tbody>
                      <tr><td className="cc-td-odd" style={{ width: 170 }}><strong>First &amp; Last Name *</strong></td><td className="cc-td-odd" style={{ display: 'flex', gap: 8 }}><input required className="cc-textbox" placeholder="First Name" value={newAdmin.firstName} onChange={(e) => setNewAdmin({ ...newAdmin, firstName: e.target.value })} /><input className="cc-textbox" placeholder="Last Name" value={newAdmin.lastName} onChange={(e) => setNewAdmin({ ...newAdmin, lastName: e.target.value })} /></td></tr>
                      <tr><td className="cc-td-even"><strong>Username &amp; Email *</strong></td><td className="cc-td-even" style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}><input required minLength={3} maxLength={32} className="cc-textbox" placeholder="Username" value={newAdmin.username} onChange={(e) => setNewAdmin({ ...newAdmin, username: e.target.value })} /><input required type="email" className="cc-textbox" placeholder="Email" value={newAdmin.email} onChange={(e) => setNewAdmin({ ...newAdmin, email: e.target.value })} /></td></tr>
                      <tr><td className="cc-td-odd"><strong>Password &amp; Notes</strong></td><td className="cc-td-odd" style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}><input required type="password" minLength={12} maxLength={72} className="cc-textbox" placeholder="Password (12+ characters)" value={newAdmin.password} onChange={(e) => setNewAdmin({ ...newAdmin, password: e.target.value })} /><input className="cc-textbox" placeholder="Notes" value={newAdmin.notes} onChange={(e) => setNewAdmin({ ...newAdmin, notes: e.target.value })} /></td></tr>
                      <tr>
                        <td className="cc-td-even"><strong>Module Permissions</strong></td>
                        <td className="cc-td-even">
                          <div className="cc-permission-grid">
                            {adminPermissionModules.map(([moduleName, label]) => (
                              <div className="cc-permission-row" key={moduleName}>
                                <strong>{label}</strong>
                                {adminPermissionActions.map((action) => (
                                  <label key={action}>
                                    <input
                                      type="checkbox"
                                      checked={newAdmin.permissions[moduleName][action]}
                                      disabled={!user.isSuperAdmin && !can(moduleName, action)}
                                      onChange={(event) => updateNewAdminPermission(moduleName, action, event.target.checked)}
                                    />
                                    {action}
                                  </label>
                                ))}
                              </div>
                            ))}
                          </div>
                        </td>
                      </tr>
                      {user.isSuperAdmin && (
                        <tr><td className="cc-td-odd"><strong>Super Administrator</strong></td><td className="cc-td-odd"><label><input type="checkbox" checked={newAdmin.isSuperAdmin || false} onChange={(event) => setNewAdmin({ ...newAdmin, isSuperAdmin: event.target.checked })} /> Grant full super-administrator access</label></td></tr>
                      )}
                      <tr><td colSpan={2} className="cc-td-odd" style={{ textAlign: 'right' }}><button type="submit" className="cc-submit">Create Admin</button></td></tr>
                    </tbody>
                  </table>
                </form>}

                <table className="cc-main-table">
                  <thead>
                    <tr><th colSpan={5} className="cc-td-title">Administrators ({adminUsers.length})</th></tr>
                    <tr className="cc-sub-head"><th>Name</th><th>Username</th><th>Email</th><th>Created</th><th>Action</th></tr>
                  </thead>
                  <tbody>
                    {adminUsers.map((u, idx) => {
                      const isSelf = String(u._id) === String(user.id || user._id);
                      return (
                        <React.Fragment key={u._id}>
                          <tr className={idx % 2 === 0 ? 'cc-td-odd' : 'cc-td-even'}>
                            <td><strong>{u.firstName} {u.lastName}</strong>{u.isSuperAdmin && <div>Super administrator</div>}</td>
                            <td>{u.username || '-'}</td>
                            <td>{u.email}</td>
                            <td>{new Date(u.createdAt).toLocaleDateString()}</td>
                            <td>
                              {!isSelf && can('administrators', 'edit') && <details>
                                <summary>Edit details and permissions</summary>
                                <form onSubmit={(event) => { event.preventDefault(); saveAdminAccount(u); }}>
                                  <div className="cc-admin-edit-fields">
                                    <input required className="cc-textbox" placeholder="First name" value={u.firstName || ''} onChange={(event) => updateAdminUser(u._id, 'firstName', event.target.value)} />
                                    <input className="cc-textbox" placeholder="Last name" value={u.lastName || ''} onChange={(event) => updateAdminUser(u._id, 'lastName', event.target.value)} />
                                    <input required type="email" className="cc-textbox" placeholder="Email" value={u.email || ''} onChange={(event) => updateAdminUser(u._id, 'email', event.target.value)} />
                                    <input required minLength={3} maxLength={32} className="cc-textbox" placeholder="Username" value={u.username || ''} onChange={(event) => updateAdminUser(u._id, 'username', event.target.value)} />
                                    <input className="cc-textbox" placeholder="Notes" value={u.notes || ''} onChange={(event) => updateAdminUser(u._id, 'notes', event.target.value)} />
                                  </div>
                                  {user.isSuperAdmin && <label><input type="checkbox" checked={u.isSuperAdmin === true} onChange={(event) => updateAdminUser(u._id, 'isSuperAdmin', event.target.checked)} /> Super administrator</label>}
                                  <div className="cc-permission-grid">
                                    {adminPermissionModules.map(([moduleName, label]) => (
                                      <div className="cc-permission-row" key={moduleName}>
                                        <strong>{label}</strong>
                                        {adminPermissionActions.map((action) => (
                                          <label key={action}>
                                            <input
                                              type="checkbox"
                                              checked={u.permissions?.[moduleName]?.[action] === true}
                                              disabled={!user.isSuperAdmin && !can(moduleName, action) && u.permissions?.[moduleName]?.[action] !== true}
                                              onChange={(event) => updateExistingAdminPermission(u._id, moduleName, action, event.target.checked)}
                                            />
                                            {action}
                                          </label>
                                        ))}
                                      </div>
                                    ))}
                                  </div>
                                  <button type="submit" className="cc-submit">Save administrator</button>
                                </form>
                              </details>}
                              {!isSelf && (!u.isSuperAdmin || user.isSuperAdmin) && can('administrators', 'delete') && (
                                <button className="cc-icon-btn" style={{ color: '#b71c1c' }} onClick={async () => {
                              if (!window.confirm(`Remove admin ${u.email}?`)) return;
                                  try {
                                    await api.delete(`/admin/users/${u._id}`);
                                    showMsg('Administrator removed.');
                                    await loadAll();
                                  } catch (err) {
                                    showMsg(err.response?.data?.message || 'Failed to remove administrator.', true);
                                  }
                                }}><img src="/adminImages/delete.png" alt="Delete" /> Delete</button>
                              )}
                            </td>
                          </tr>
                        </React.Fragment>
                      );
                    })}
                  </tbody>
                </table>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
