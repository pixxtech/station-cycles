import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import Layout from '../components/Layout';
import { api } from '../services/api';
import { useStore } from '../context/StoreContext';

export function LoginPage() {
  const { loginUser } = useStore();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [err, setErr] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErr('');
    try {
      const res = await api.post('/auth/login', { email, password });
      if (res.data?.token) {
        loginUser(res.data.token, res.data.user);
        navigate(res.data.user.role === 'admin' ? '/admin' : '/account');
      }
    } catch (error) {
      setErr(error.response?.data?.message || 'Login failed');
    }
  };

  return (
    <Layout showHero={false}>
      <div className="ec-section-heading" style={{ marginTop: 0 }}>
        <h1 className="st-h1">Customer Login</h1>
      </div>
      <form onSubmit={handleSubmit} style={{ maxWidth: 380, marginTop: 16, display: 'flex', flexDirection: 'column', gap: 10 }}>
        {err && <div style={{ color: '#c62828', fontWeight: 'bold' }}>{err}</div>}
        <input required type="email" placeholder="Email Address" value={email} onChange={(e) => setEmail(e.target.value)} style={{ padding: 9, border: '1px solid #ccc', borderRadius: 4 }} />
        <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
          <input required type={showPassword ? 'text' : 'password'} placeholder="Password" value={password} onChange={(e) => setPassword(e.target.value)} style={{ width: '100%', padding: '9px 38px 9px 9px', border: '1px solid #ccc', borderRadius: 4 }} />
          <button type="button" onClick={() => setShowPassword((v) => !v)} aria-label={showPassword ? 'Hide password' : 'Show password'} style={{ position: 'absolute', right: 8, background: 'none', border: 'none', cursor: 'pointer', fontSize: 16, padding: 2 }}>{showPassword ? '🙈' : '👁️'}</button>
        </div>
        <button type="submit" className="ec-btn-details" style={{ padding: 10, fontSize: 14 }}>Login</button>
        <Link to="/forgot-password" style={{ color: '#005f62', textDecoration: 'underline', fontSize: 12 }}>Forgot your password?</Link>
        <p style={{ fontSize: 12 }}>
          New customer? <Link to="/register" style={{ color: '#005f62', textDecoration: 'underline' }}>Register here</Link>
        </p>
        <p style={{ fontSize: 12 }}>
          Administrator? <Link to="/admin/login" style={{ color: '#005f62', textDecoration: 'underline' }}>Admin login</Link>
        </p>
      </form>
    </Layout>
  );
}

export function AdminLoginPage() {
  const { loginUser } = useStore();
  const navigate = useNavigate();
  const [usernameOrEmail, setUsernameOrEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [err, setErr] = useState('');

  const handleSubmit = async (event) => {
    event.preventDefault();
    setErr('');
    try {
      const response = await api.post('/auth/admin-login', { usernameOrEmail, password });
      loginUser(response.data.token, response.data.user);
      navigate('/admin');
    } catch (error) {
      setErr(error.response?.data?.message || 'Admin login failed.');
    }
  };

  return (
    <Layout showHero={false}>
      <div className="ec-section-heading" style={{ marginTop: 0 }}><h1 className="st-h1">Administrator Login</h1></div>
      <form onSubmit={handleSubmit} style={{ maxWidth: 380, marginTop: 16, display: 'flex', flexDirection: 'column', gap: 10 }}>
        {err && <div role="alert" style={{ color: '#c62828', fontWeight: 'bold' }}>{err}</div>}
        <input required autoComplete="username" placeholder="Username or email" value={usernameOrEmail} onChange={(event) => setUsernameOrEmail(event.target.value)} style={{ padding: 9, border: '1px solid #ccc', borderRadius: 4 }} />
        <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
          <input required type={showPassword ? 'text' : 'password'} autoComplete="current-password" placeholder="Password" value={password} onChange={(event) => setPassword(event.target.value)} style={{ width: '100%', padding: '9px 38px 9px 9px', border: '1px solid #ccc', borderRadius: 4 }} />
          <button type="button" onClick={() => setShowPassword((v) => !v)} aria-label={showPassword ? 'Hide password' : 'Show password'} style={{ position: 'absolute', right: 8, background: 'none', border: 'none', cursor: 'pointer', fontSize: 16, padding: 2 }}>{showPassword ? '🙈' : '👁️'}</button>
        </div>
        <button type="submit" className="ec-btn-details" style={{ padding: 10, fontSize: 14 }}>Login</button>
        <Link to="/forgot-password" style={{ color: '#005f62', textDecoration: 'underline', fontSize: 12 }}>Forgot your password?</Link>
        <Link to="/login" style={{ color: '#005f62', textDecoration: 'underline', fontSize: 12 }}>Customer login</Link>
      </form>
    </Layout>
  );
}

export function RegisterPage() {
  const { loginUser } = useStore();
  const navigate = useNavigate();
  const [form, setForm] = useState({
    title: '',
    firstName: '',
    lastName: '',
    email: '',
    companyName: '',
    phone: '',
    mobile: '',
    address: { line1: '', line2: '', town: '', county: '', postcode: '', country: 'United Kingdom' },
    password: '',
    passwordConfirmation: '',
    emailOptIn: false,
    htmlEmail: true,
    termsAccepted: false
  });
  const [err, setErr] = useState('');
  const updateAddress = (field, value) => setForm((current) => ({
    ...current,
    address: { ...current.address, [field]: value }
  }));

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErr('');
    try {
      const res = await api.post('/auth/register', form);
      if (res.data?.token) {
        loginUser(res.data.token, res.data.user);
        navigate('/account');
      }
    } catch (error) {
      setErr(error.response?.data?.message || 'Registration failed');
    }
  };

  return (
    <Layout showHero={false}>
      <div className="ec-section-heading" style={{ marginTop: 0 }}>
        <h1 className="st-h1">Create An Account</h1>
      </div>
      <form onSubmit={handleSubmit} className="ec-account-form" style={{ maxWidth: 620, marginTop: 16 }}>
        {err && <div style={{ color: '#c62828', fontWeight: 'bold' }}>{err}</div>}
        <div className="ec-account-form-row">
          <select value={form.title} onChange={(event) => setForm({ ...form, title: event.target.value })}>
            <option value="">Title</option><option>Mr</option><option>Mrs</option><option>Ms</option><option>Miss</option><option>Dr</option>
          </select>
          <input required placeholder="First name *" autoComplete="given-name" value={form.firstName} onChange={(event) => setForm({ ...form, firstName: event.target.value })} />
          <input required placeholder="Last name *" autoComplete="family-name" value={form.lastName} onChange={(event) => setForm({ ...form, lastName: event.target.value })} />
        </div>
        <input required type="email" autoComplete="email" placeholder="Email address *" value={form.email} onChange={(event) => setForm({ ...form, email: event.target.value })} />
        <input placeholder="Company" autoComplete="organization" value={form.companyName} onChange={(event) => setForm({ ...form, companyName: event.target.value })} />
        <div className="ec-account-form-row">
          <input required type="tel" autoComplete="tel" placeholder="Telephone *" value={form.phone} onChange={(event) => setForm({ ...form, phone: event.target.value })} />
          <input type="tel" placeholder="Mobile" value={form.mobile} onChange={(event) => setForm({ ...form, mobile: event.target.value })} />
        </div>
        <input required autoComplete="address-line1" placeholder="Address line 1 *" value={form.address.line1} onChange={(event) => updateAddress('line1', event.target.value)} />
        <input autoComplete="address-line2" placeholder="Address line 2" value={form.address.line2} onChange={(event) => updateAddress('line2', event.target.value)} />
        <div className="ec-account-form-row">
          <input required autoComplete="address-level2" placeholder="Town / city *" value={form.address.town} onChange={(event) => updateAddress('town', event.target.value)} />
          <input required autoComplete="address-level1" placeholder="County *" value={form.address.county} onChange={(event) => updateAddress('county', event.target.value)} />
          <input required autoComplete="postal-code" placeholder="Postcode *" value={form.address.postcode} onChange={(event) => updateAddress('postcode', event.target.value)} />
        </div>
        <input required autoComplete="country-name" placeholder="Country *" value={form.address.country} onChange={(event) => updateAddress('country', event.target.value)} />
        <input required type="password" minLength={12} maxLength={72} autoComplete="new-password" placeholder="Password (12+ characters) *" value={form.password} onChange={(event) => setForm({ ...form, password: event.target.value })} />
        <input required type="password" minLength={12} maxLength={72} autoComplete="new-password" placeholder="Confirm password *" value={form.passwordConfirmation} onChange={(event) => setForm({ ...form, passwordConfirmation: event.target.value })} />
        <label><input type="checkbox" checked={form.emailOptIn} onChange={(event) => setForm({ ...form, emailOptIn: event.target.checked })} /> I would like to receive email offers and updates.</label>
        <label><input type="checkbox" checked={form.htmlEmail} onChange={(event) => setForm({ ...form, htmlEmail: event.target.checked })} /> Send emails in HTML format.</label>
        <label><input required type="checkbox" checked={form.termsAccepted} onChange={(event) => setForm({ ...form, termsAccepted: event.target.checked })} /> I accept the terms and conditions. *</label>
        <button type="submit" className="ec-btn-details" style={{ padding: 10, fontSize: 14 }}>Register</button>
      </form>
    </Layout>
  );
}

export function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const handleSubmit = async (event) => {
    event.preventDefault();
    setMessage('');
    setError('');
    try {
      const response = await api.post('/auth/forgot-password', { email });
      setMessage(response.data?.message || 'If an account exists for that email, password reset instructions will be sent.');
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Password reset could not be requested.');
    }
  };

  return (
    <Layout showHero={false}>
      <div className="ec-section-heading" style={{ marginTop: 0 }}><h1 className="st-h1">Forgot Password</h1></div>
      <form onSubmit={handleSubmit} style={{ maxWidth: 420, marginTop: 16, display: 'flex', flexDirection: 'column', gap: 10 }}>
        <p>Enter your account email address and we will send a secure reset link if it matches an account.</p>
        {error && <p role="alert" style={{ color: '#b71c1c' }}>{error}</p>}
        {message && <p role="status">{message}</p>}
        <input required type="email" autoComplete="email" placeholder="Email address" value={email} onChange={(event) => setEmail(event.target.value)} style={{ padding: 9, border: '1px solid #ccc', borderRadius: 4 }} />
        <button type="submit" className="ec-btn-details">Send reset link</button>
        <Link to="/login" style={{ color: '#005f62', textDecoration: 'underline' }}>Return to login</Link>
      </form>
    </Layout>
  );
}

export function ResetPasswordPage() {
  const [searchParams] = useSearchParams();
  const token = searchParams.get('token') || '';
  const [password, setPassword] = useState('');
  const [passwordConfirmation, setPasswordConfirmation] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [completed, setCompleted] = useState(false);

  const handleSubmit = async (event) => {
    event.preventDefault();
    setMessage('');
    setError('');
    try {
      const response = await api.post('/auth/reset-password', {
        token,
        newPassword: password,
        passwordConfirmation
      });
      setMessage(response.data?.message || 'Password reset successfully.');
      setCompleted(true);
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Password could not be reset.');
    }
  };

  return (
    <Layout showHero={false}>
      <div className="ec-section-heading" style={{ marginTop: 0 }}><h1 className="st-h1">Reset Password</h1></div>
      <form onSubmit={handleSubmit} style={{ maxWidth: 420, marginTop: 16, display: 'flex', flexDirection: 'column', gap: 10 }}>
        {!token && <p role="alert" style={{ color: '#b71c1c' }}>This reset link is incomplete.</p>}
        {error && <p role="alert" style={{ color: '#b71c1c' }}>{error}</p>}
        {message && <p role="status">{message}</p>}
        {!completed && token && <>
          <input required type="password" minLength={12} maxLength={72} autoComplete="new-password" placeholder="New password (12+ characters)" value={password} onChange={(event) => setPassword(event.target.value)} style={{ padding: 9, border: '1px solid #ccc', borderRadius: 4 }} />
          <input required type="password" minLength={12} maxLength={72} autoComplete="new-password" placeholder="Confirm new password" value={passwordConfirmation} onChange={(event) => setPasswordConfirmation(event.target.value)} style={{ padding: 9, border: '1px solid #ccc', borderRadius: 4 }} />
          <button type="submit" className="ec-btn-details">Set new password</button>
        </>}
        {completed && <Link to="/login" style={{ color: '#005f62', textDecoration: 'underline' }}>Continue to login</Link>}
      </form>
    </Layout>
  );
}

export function AccountPage() {
  const { user, updateUser, loginUser } = useStore();
  const [orders, setOrders] = useState([]);
  const [profile, setProfile] = useState({
    title: user?.title || '',
    firstName: user?.firstName || '',
    lastName: user?.lastName || '',
    email: user?.email || '',
    companyName: user?.companyName || '',
    phone: user?.phone || '',
    mobile: user?.mobile || '',
    emailOptIn: user?.emailOptIn || false,
    htmlEmail: user?.htmlEmail !== false,
    address: {
      line1: user?.address?.line1 || '',
      line2: user?.address?.line2 || '',
      town: user?.address?.town || '',
      county: user?.address?.county || '',
      postcode: user?.address?.postcode || '',
      country: user?.address?.country || 'United Kingdom'
    }
  });
  const [profileMessage, setProfileMessage] = useState('');
  const [profileError, setProfileError] = useState('');
  const [ordersError, setOrdersError] = useState('');
  const [passwords, setPasswords] = useState({ currentPassword: '', newPassword: '' });
  const [passwordMessage, setPasswordMessage] = useState('');
  const [passwordError, setPasswordError] = useState('');

  const handlePasswordChange = async (event) => {
    event.preventDefault();
    setPasswordMessage('');
    setPasswordError('');
    try {
      const response = await api.post('/auth/change-password', passwords);
      setPasswordMessage(response.data?.message || 'Password updated.');
      if (response.data?.token) loginUser(response.data.token, user);
      setPasswords({ currentPassword: '', newPassword: '' });
    } catch (error) {
      setPasswordError(error.response?.data?.message || 'Password could not be updated.');
    }
  };

  const handleProfileSave = async (event) => {
    event.preventDefault();
    setProfileMessage('');
    setProfileError('');
    try {
      const response = await api.patch('/auth/profile', profile);
      updateUser(response.data.user);
      setProfileMessage('Your profile has been updated.');
    } catch (error) {
      setProfileError(error.response?.data?.message || 'Your profile could not be updated.');
    }
  };

  useEffect(() => {
    if (user) {
      setProfile({
        title: user.title || '',
        firstName: user.firstName || '',
        lastName: user.lastName || '',
        email: user.email || '',
        companyName: user.companyName || '',
        phone: user.phone || '',
        mobile: user.mobile || '',
        emailOptIn: user.emailOptIn || false,
        htmlEmail: user.htmlEmail !== false,
        address: {
          line1: user.address?.line1 || '',
          line2: user.address?.line2 || '',
          town: user.address?.town || '',
          county: user.address?.county || '',
          postcode: user.address?.postcode || '',
          country: user.address?.country || 'United Kingdom'
        }
      });
      api.get('/orders/my')
        .then((res) => setOrders(res.data?.orders || []))
        .catch((error) => setOrdersError(error.response?.data?.message || 'Order history could not be loaded.'));
    }
  }, [user?._id, user?.id]);

  if (!user) {
    return (
      <Layout showHero={false}>
        <p style={{ padding: 16 }}>Please <Link to="/login" style={{ color: '#005f62', textDecoration: 'underline' }}>login</Link> to view your account.</p>
      </Layout>
    );
  }

  return (
    <Layout showHero={false}>
      <div className="ec-section-heading" style={{ marginTop: 0 }}>
        <h1 className="st-h1">My Account — {user.firstName} {user.lastName}</h1>
      </div>
      <div style={{ padding: '10px 0', fontSize: 13 }}>
        <p><strong>Email:</strong> {user.email}</p>
        {user.role === 'admin' && (
          <p style={{ marginTop: 8 }}>
            <Link to="/admin" className="ec-btn-details">Open Admin Control Panel</Link>
          </p>
        )}
      </div>

      <div className="ec-section-heading">
        <span>Profile Details</span>
      </div>
      <form onSubmit={handleProfileSave} className="ec-account-form">
        {profileError && <p role="alert" style={{ color: '#b71c1c' }}>{profileError}</p>}
        {profileMessage && <p role="status" style={{ color: '#1b5e20' }}>{profileMessage}</p>}
        <div className="ec-account-form-row">
          <input placeholder="Title" value={profile.title} onChange={(event) => setProfile({ ...profile, title: event.target.value })} />
          <input required placeholder="First name" value={profile.firstName} onChange={(event) => setProfile({ ...profile, firstName: event.target.value })} />
          <input placeholder="Last name" value={profile.lastName} onChange={(event) => setProfile({ ...profile, lastName: event.target.value })} />
          <input type="email" required placeholder="Email" value={profile.email} onChange={(event) => setProfile({ ...profile, email: event.target.value })} />
        </div>
        <div className="ec-account-form-row">
          <input placeholder="Company" value={profile.companyName} onChange={(event) => setProfile({ ...profile, companyName: event.target.value })} />
          <input placeholder="Telephone" value={profile.phone} onChange={(event) => setProfile({ ...profile, phone: event.target.value })} />
          <input placeholder="Mobile" value={profile.mobile} onChange={(event) => setProfile({ ...profile, mobile: event.target.value })} />
        </div>
        <input placeholder="Address line 1" value={profile.address.line1} onChange={(event) => setProfile({ ...profile, address: { ...profile.address, line1: event.target.value } })} />
        <input placeholder="Address line 2" value={profile.address.line2} onChange={(event) => setProfile({ ...profile, address: { ...profile.address, line2: event.target.value } })} />
        <div className="ec-account-form-row">
          <input placeholder="Town / City" value={profile.address.town} onChange={(event) => setProfile({ ...profile, address: { ...profile.address, town: event.target.value } })} />
          <input placeholder="County" value={profile.address.county} onChange={(event) => setProfile({ ...profile, address: { ...profile.address, county: event.target.value } })} />
          <input placeholder="Postcode" value={profile.address.postcode} onChange={(event) => setProfile({ ...profile, address: { ...profile.address, postcode: event.target.value } })} />
        </div>
        <div className="ec-account-form-row">
          <input placeholder="Country" value={profile.address.country} onChange={(event) => setProfile({ ...profile, address: { ...profile.address, country: event.target.value } })} />
        </div>
        <label><input type="checkbox" checked={profile.emailOptIn} onChange={(event) => setProfile({ ...profile, emailOptIn: event.target.checked })} /> Receive email offers and updates</label>
        <label><input type="checkbox" checked={profile.htmlEmail} onChange={(event) => setProfile({ ...profile, htmlEmail: event.target.checked })} /> Send emails in HTML format</label>
        <button type="submit" className="ec-btn-details">Save profile</button>
      </form>

      <div className="ec-section-heading">
        <span>Change Password</span>
      </div>
      <form onSubmit={handlePasswordChange} style={{ maxWidth: 380, marginTop: 10, display: 'flex', flexDirection: 'column', gap: 8 }}>
        {passwordError && <p role="alert" style={{ color: '#c62828' }}>{passwordError}</p>}
        {passwordMessage && <p role="status" style={{ color: '#27632a' }}>{passwordMessage}</p>}
        <input
          required
          type="password"
          autoComplete="current-password"
          placeholder="Current password"
          value={passwords.currentPassword}
          onChange={(event) => setPasswords({ ...passwords, currentPassword: event.target.value })}
          style={{ padding: 9, border: '1px solid #ccc', borderRadius: 4 }}
        />
        <input
          required
          type="password"
          minLength={12}
          maxLength={72}
          autoComplete="new-password"
          placeholder="New password (12+ characters)"
          value={passwords.newPassword}
          onChange={(event) => setPasswords({ ...passwords, newPassword: event.target.value })}
          style={{ padding: 9, border: '1px solid #ccc', borderRadius: 4 }}
        />
        <button type="submit" className="ec-btn-details" style={{ alignSelf: 'flex-start', padding: '8px 12px' }}>
          Update Password
        </button>
      </form>

      <div className="ec-section-heading">
        <span>My Orders ({orders.length})</span>
      </div>
      <div style={{ marginTop: 10 }}>
        {ordersError && <p role="alert" style={{ color: '#b71c1c' }}>{ordersError}</p>}
        {orders.length === 0 ? <p>No orders placed yet.</p> : orders.map((o) => (
          <div key={o._id} style={{ border: '1px solid #bce8e9', padding: 10, borderRadius: 6, marginBottom: 8 }}>
            <div><strong>{o.orderNumber}</strong> — Status: <strong>{o.status}</strong> — Total: <strong>£{Number(o.total).toFixed(2)}</strong></div>
            <div style={{ fontSize: 12, color: '#666' }}>{o.items?.length} item(s) | {o.deliveryMethod}</div>
          </div>
        ))}
      </div>
    </Layout>
  );
}
