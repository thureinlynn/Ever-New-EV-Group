import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';

createRoot(document.getElementById('root')!).render(<App />);

// Defer PWA service worker registration until the page is idle after load
// so it never competes with first paint or early interactions.
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener(
    'load',
    () => {
      const register = () => {
        void import('virtual:pwa-register').then(({ registerSW }) => {
          registerSW({ immediate: false });
        });
      };
      if ('requestIdleCallback' in window) {
        (window as Window & { requestIdleCallback: (cb: () => void) => void }).requestIdleCallback(
          register
        );
      } else {
        setTimeout(register, 1200);
      }
    },
    { once: true }
  );
}
