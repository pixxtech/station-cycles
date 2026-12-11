import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import './styles/edgware.css';
import { initTracking } from './utils/tracking';

initTracking();

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);

// The shop is on screen: take the loading screen from index.html away at once.
const boot = document.getElementById('st-boot');
if (boot) {
  requestAnimationFrame(() => {
    boot.classList.add('gone');
    setTimeout(() => boot.remove(), 250);
  });
}
