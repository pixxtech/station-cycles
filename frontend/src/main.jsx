import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import './styles/edgware.css';
import './styles/modern.css';
import { initTracking } from './utils/tracking';

initTracking();

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);

// The shop is on screen: fade out the loading screen from index.html.
const boot = document.getElementById('st-boot');
if (boot) {
  requestAnimationFrame(() => requestAnimationFrame(() => {
    boot.classList.add('gone');
    setTimeout(() => boot.remove(), 400);
  }));
}
