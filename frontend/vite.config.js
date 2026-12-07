import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

if (process.env.VERCEL) {
  let apiUrl;
  try {
    apiUrl = new URL(process.env.VITE_API_URL);
  } catch {
    throw new Error('Set VITE_API_URL to the HTTPS origin of the production API in Vercel settings.');
  }

  if (
    apiUrl.protocol !== 'https:' ||
    apiUrl.pathname !== '/' ||
    apiUrl.username ||
    apiUrl.password ||
    apiUrl.search ||
    apiUrl.hash
  ) {
    throw new Error('VITE_API_URL must be an HTTPS API origin without credentials, path, query, or fragment.');
  }
}

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5175,
    proxy: {
      '/api': 'http://localhost:5003',
      '/images/uploads': 'http://localhost:5003',
      '/uploads': 'http://localhost:5003'
    }
  }
});
