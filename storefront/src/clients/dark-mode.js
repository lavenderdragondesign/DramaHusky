// storefront/src/clients/dark-mode.js — installDarkMode.
// Ported from STOREFRONT_ORIGINAL.js lines 5693–5729.
// Toggle button #ldd-theme-toggle, preference in localStorage
// `ldd-dark-preference`. Suspended (hidden) while a cart/checkout dialog is
// open. Single isSizeFinder helper here (the duplicate isSizeFinderLocal in
// neonClient was NOT ported — see docs/PARITY.md).

export function darkModeClient(enabled) {
  if (window.__dhDarkMode) return;
  window.__dhDarkMode = true;
  const STORAGE_KEY = 'ldd-dark-preference';
  const html = document.documentElement;
  let preferred = false;
  try { preferred = localStorage.getItem(STORAGE_KEY) === 'dark'; } catch { /* ignore */ }
  let hold = 0;
  const b = document.createElement('button');
  b.id = 'ldd-theme-toggle';
  b.type = 'button';
  const isSizeFinder = (n) => {
    if (!n || n.closest('[data-testid*="cart" i],[class*="cart-drawer" i],[class*="checkout" i]')) return false;
    const t = n.textContent || '';
    return /find your size/i.test(t) && /height/i.test(t);
  };
  const nativeOpen = () => [...document.querySelectorAll('dialog[open],[role="dialog"],[aria-modal="true"],[data-testid*="cart-drawer" i]')].some(n => n.getClientRects().length && getComputedStyle(n).visibility !== 'hidden');
  const safe = () => !!enabled && !isSizeFinder(document.body);
  // Icon is set ONLY here — on toggle and once at init. The original
  // (STOREFRONT_ORIGINAL.js installDarkMode) keeps icon() separate from
  // sync() for exactly this reason: sync() runs from a MutationObserver
  // callback, and assigning innerHTML on every sync replaces the button's
  // children -> childList mutation -> observer refires -> infinite
  // microtask loop (page freeze in a real browser, event-loop stall in
  // jsdom). Never set innerHTML inside sync().
  function icon() {
    b.setAttribute('aria-label', preferred ? 'Switch to light mode' : 'Switch to dark mode');
    b.title = b.getAttribute('aria-label');
    b.setAttribute('aria-pressed', String(preferred));
    b.innerHTML = preferred
      ? '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M4.9 4.9l1.4 1.4m11.4 11.4 1.4 1.4M2 12h2m16 0h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>'
      : '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M21 12.8A9 9 0 1 1 11.2 3 7 7 0 0 0 21 12.8Z"/></svg>';
  }
  function sync() {
    const stop = !safe() || Date.now() < hold || nativeOpen();
    html.classList.toggle('ldd-dark-safe', preferred && !stop);
    html.classList.toggle('ldd-dark', preferred && !stop);
    if (b.hidden !== stop) b.hidden = stop;
    if (stop) return;
  }
  // No hold is set on the toggle's own click. The original sets hold
  // only when a cart/checkout control is clicked (to suspend dark mode
  // while a dialog is open); a hold here would make sync() early-return,
  // so the theme classes would not flip until some unrelated DOM mutation
  // re-triggered the observer — and the port has no setInterval(sync, 200)
  // to recover. (Found while verifying the loop fix: with the hold, the
  // icon flipped but html.ldd-dark did not.)
  b.addEventListener('click', () => {
    preferred = !preferred;
    try { localStorage.setItem(STORAGE_KEY, preferred ? 'dark' : 'light'); } catch { /* ignore */ }
    icon();
    sync();
  });
  // Dock the toggle next to the header tools; fall back to body.
  const dock = () => {
    if (!b.isConnected) {
      const tools = document.querySelector('.ldd-header-tools, header nav, header');
      (tools || document.body).append(b);
    }
    sync();
  };
  const before = (e) => {
    const n = e.target.closest?.('button,a,[role="button"]');
    if (!n || n.closest('#ldd-v2,.ldd-shop')) return;
    // Native dialog buttons must not be shadowed by the toggle.
    if (n.closest('dialog,[role="dialog"]')) { b.hidden = true; }
  };
  document.addEventListener('click', before, true);
  // Coalesce observer bursts into one dock() per microtask checkpoint
  // (same queued/queueMicrotask guard as the original). Without this, a
  // burst of DOM mutations fans out into one dock() per mutation record.
  let queued = false;
  new MutationObserver(() => {
    if (queued) return;
    queued = true;
    queueMicrotask(() => { queued = false; dock(); });
  }).observe(document.body, { childList: true, subtree: true });
  addEventListener('popstate', dock);
  icon();
  dock();
  // Expose the shared helper for other modules (single definition).
  window.__dhIsSizeFinder = isSizeFinder;
}

export const installDarkMode = darkModeClient;
export default darkModeClient;
