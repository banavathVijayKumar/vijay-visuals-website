import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import { ErrorBoundary } from './components/ErrorBoundary';
import './index.css';

// Recoverable Chunk-Loading & Dynamic Import Failure Handler (Prevents blank screens on redeployments)
if (typeof window !== 'undefined') {
  window.addEventListener('error', (event) => {
    const msg = event?.message || '';
    if (
      msg.includes('Failed to fetch dynamically imported module') ||
      msg.includes('error loading dynamically imported module') ||
      msg.includes('Loading chunk') ||
      msg.includes('Loading CSS chunk')
    ) {
      const reloadKey = 'vv_chunk_reload_lock';
      const lastReload = Number(sessionStorage.getItem(reloadKey) || '0');
      const now = Date.now();
      // Controlled recovery: allow 1 reload attempt within a 30s window to prevent infinite reload loops
      if (now - lastReload > 30000) {
        sessionStorage.setItem(reloadKey, String(now));
        window.location.reload();
      }
    } else {
      // Any other JavaScript error: render visible error message instead of blank screen
      const root = document.getElementById('root');
      if (root && !root.querySelector('[data-vv-js-error]')) {
        root.innerHTML = `
          <div data-vv-js-error style="min-height:100vh;display:flex;align-items:center;justify-content:center;background:#08080A;color:#E8E8ED;font-family:system-ui,-apple-system,sans-serif;padding:24px;text-align:center;">
            <div style="max-width:520px;background:#12121A;border:1px solid #D4AF37/40;border-radius:14px;padding:28px;">
              <div style="margin-bottom:12px;color:#F59E0B;">⚠ JavaScript Error</div>
              <div style="margin-bottom:16px;font-size:14px;color:#A1A1AA;word-break:break-word;">${event?.message || 'Unknown error'}</div>
              <div style="margin-bottom:12px;font-size:11px;color:#8E8EA2;word-break:break-all;">${event?.filename || ''}:${event?.lineno || 0}:${event?.colno || 0}</div>
              <button onclick="location.reload()" style="background:#D4AF37;color:#08080A;border:none;padding:10px 20px;border-radius:6px;font-weight:600;cursor:pointer;">Reload Page</button>
            </div>
          </div>`;
      }
    }
  });

  window.addEventListener('unhandledrejection', (event) => {
    const reason = event.reason;
    const msg = reason instanceof Error ? reason.message : String(reason || '');
    if (msg.includes('Failed to fetch dynamically imported module')) {
      const reloadKey = 'vv_chunk_reload_lock';
      const lastReload = Number(sessionStorage.getItem(reloadKey) || '0');
      const now = Date.now();
      if (now - lastReload > 30000) {
        sessionStorage.setItem(reloadKey, String(now));
        window.location.reload();
      }
    }
  });
}

// Google Maps Platform Case A Tier 1 Quota Defense (Maps JS SDK auth & quota failure listener)
const dispatchMapsQuotaExceeded = () => {
  window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
};

(window as unknown as { gm_authFailure?: () => void }).gm_authFailure = () => {
  dispatchMapsQuotaExceeded();
};

const origConsoleError = console.error.bind(console);
console.error = (...args: unknown[]) => {
  origConsoleError(...args);
  const text = args.map((a) => (typeof a === 'string' ? a : String(a ?? ''))).join(' ');
  if (text.includes('OverQuotaMapError') || text.includes('QuotaExceededError')) {
    dispatchMapsQuotaExceeded();
  }
};

createRoot(document.getElementById('root')!).render(
  <ErrorBoundary fallbackTitle="This site is temporarily unavailable">
    <App />
  </ErrorBoundary>
);