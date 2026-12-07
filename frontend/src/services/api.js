import axios from 'axios';

export const API_BASE = (import.meta.env.VITE_API_URL || 'http://localhost:5003').replace(/\/$/, '');

export const api = axios.create({
  baseURL: `${API_BASE}/api`
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('station_token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

export function assetUrl(path) {
  if (!path) return '/styleImages/catnophoto.gif';
  if (path.startsWith('http://') || path.startsWith('https://')) return path;
  if (path.startsWith('/styleImages')) return path;
  if (path.startsWith('/images') || path.startsWith('/uploads')) return `${API_BASE}${path}`;
  return `${API_BASE}/images/uploads/${path.replace(/^\/+/, '')}`;
}

export function stripHtml(html) {
  if (!html) return '';
  const txt = document.createElement('textarea');
  txt.innerHTML = String(html).replace(/<[^>]+>/g, ' ');
  return txt.value.replace(/\s+/g, ' ').trim();
}
