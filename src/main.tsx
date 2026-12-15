import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import { ErrorBoundary } from './components/ErrorBoundary';
import './index.css';

// ============================================================================
// VIJAY VISUALS — BLANK SCREEN DIAGNOSTICS
// Visible initialization markers so a blank screen always reports *where*
// execution stopped, even when console access is unavailable.
// ============================================================================

function ensureDiagnosticBox(): HTMLDivElement | null {
  if (typeof document === 'undefined') return null;
  let box: HTMLDivElement | null = document.getElementById('vv-diag-box') as HTMLDivElement | null;
  if (!box) {
    box = document.createElement('div');
    box.id = 'vv-diag-box';
    box.style.cssText =
      'position:fixed;top:0;left:0;right:0;z-index:2147483647;background:#000;border-bottom:2px solid #D4AF37;padding:8px 12px;font-family:monospace;font-size:10px;color:#fff;max-height:60vh;overflow-y:auto;box-sizing:border-box;';
    const host = document.body ?? (document.documentElement as HTMLDivElement);
    if (host) host.insertBefore(box, host.firstChild);
    else return null;
  }
  return box;
}

function isVisualBootDebugEnabled(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return new URLSearchParams(window.location.search).get('vv_debug') === '1';
  } catch {
    return false;
  }
}

function showDiagnostic(msg: string, type: 'info' | 'error' = 'info'): void {
  if (type === 'info' && !isVisualBootDebugEnabled()) return;
  const box = ensureDiagnosticBox();
  if (!box) return;
  const line = document.createElement('div');
  line.style.marginBottom = '4px';
  line.style.padding = '3px 6px';
  line.style.background = type === 'error' ? '#7f1d1d' : '#064e3b';
  line.style.borderRadius = '3px';
  line.textContent = `[${new Date().toISOString().substr(11, 8)}] ${msg}`;
  box.appendChild(line);
  box.scrollTop = box.scrollHeight;
}

function hideDiagnostic(): void {
  if (typeof document === 'undefined') return;
  const box = document.getElementById('vv-diag-box');
  if (box) box.remove();
}

if (typeof window !== 'undefined') {
  try {
    showDiagnostic('1. main.tsx module evaluating', 'info');
  } catch {}

  // --- Window error handler: catches errors before/during React mount ---
  window.addEventListener('error', (event) => {
    const msg = event?.message || '';
    try {
      showDiagnostic(
        `WINDOW ERROR: ${msg} at ${event?.filename ?? '?'}:${event?.lineno ?? 0}:${event?.colno ?? 0}`,
        'error'
      );
    } catch {}

    // Chunk-loading recovery
    if (
      msg.includes('Failed to fetch dynamically imported module') ||
      msg.includes('error loading dynamically imported module') ||
      msg.includes('Loading chunk') ||
      msg.includes('Loading CSS chunk')
    ) {
      const reloadKey = 'vv_chunk_reload_lock';
      const lastReload = Number(sessionStorage.getItem(reloadKey) || '0');
      const now = Date.now();
      if (now - lastReload > 30000) {
        sessionStorage.setItem(reloadKey, String(now));
        window.location.reload();
      }
    }
  });

  // --- Unhandled promise rejection handler ---
  window.addEventListener('unhandledrejection', (event) => {
    const reason = event.reason;
    const msg = reason instanceof Error ? reason.message : String(reason || '');
    try {
      showDiagnostic(`UNHANDLED REJECTION: ${msg}`, 'error');
    } catch {}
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

// Google Maps Platform Case A Tier 1 Quota Defense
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

// ============================================================================
// React mount with visible diagnostics
// ============================================================================

// Mount timeout: if React hasn't reported mounted within 10s, show a visible
// error with retry so the page never appears stuck on a blank screen.
let mountReported = false;

try {
  showDiagnostic('2. createRoot()', 'info');
  const root = document.getElementById('root');
  if (!root) {
    showDiagnostic('ERROR: #root element not found in DOM', 'error');
  } else {
    showDiagnostic('3. #root found — calling createRoot().render()', 'info');
    createRoot(root).render(
      <ErrorBoundary fallbackTitle="This site is temporarily unavailable">
        <App />
      </ErrorBoundary>
    );
    showDiagnostic('4. createRoot().render() completed — React mounted', 'info');
    mountReported = true;
    setTimeout(hideDiagnostic, 4000);
  }
} catch (err) {
  showDiagnostic(
    `RENDER THREW: ${err instanceof Error ? err.message : String(err)}`,
    'error'
  );
}

setTimeout(() => {
  if (!mountReported && typeof document !== 'undefined') {
    try {
      const box = ensureDiagnosticBox();
      if (box) {
        const line = document.createElement('div');
        line.style.marginBottom = '4px';
        line.style.padding = '3px 6px';
        line.style.background = '#7f1d1d';
        line.style.borderRadius = '3px';
        line.textContent = `[${new Date().toISOString().substr(11, 8)}] React mount timeout — click to reload`;
        line.style.cursor = 'pointer';
        line.onclick = () => window.location.reload();
        box.appendChild(line);
        box.scrollTop = box.scrollHeight;
      }
    } catch {}
  }
}, 10000);
