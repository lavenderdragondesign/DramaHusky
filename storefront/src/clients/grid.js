// storefront/src/clients/grid.js — grid switcher + SALE/NEW badge helpers.
// Ported from the main client() shopping() (STOREFRONT_ORIGINAL.js
// lines 5900–5921). Grid toggle: compact / large layouts, persisted in
// localStorage `ldd-shop-v2-grid`. SALE/NEW badge rendering for product
// cards lives here alongside the shockwave badges in badges.js — this
// module owns the card-level badges (price/date verified only), badges.js
// owns the shockwave/glow treatment.

export const GRID_KEY = 'ldd-shop-v2-grid';

export function gridClient(c) {
  if (window.__dhGrid) return;
  window.__dhGrid = true;
  if (!c.shopGrid && !c.shopBadges) return;
  const store = (v) => {
    try {
      if (v !== undefined) localStorage.setItem(GRID_KEY, JSON.stringify(v));
      else return JSON.parse(localStorage.getItem(GRID_KEY) || 'null');
    } catch { /* ignore */ }
    return null;
  };
  let mode = store() || 'large';
  function apply() {
    document.documentElement.classList.toggle('ldd-grid-compact', mode === 'compact');
    document.documentElement.classList.toggle('ldd-grid-large', mode === 'large');
    for (const b of document.querySelectorAll('.ldd-grid-toggle')) b.setAttribute('aria-pressed', String(b.dataset.mode === mode));
  }
  function toggle(next) {
    mode = next;
    store(mode);
    apply();
  }
  function placeTools() {
    if (!c.shopGrid) return;
    if (document.querySelector('.ldd-grid-toggle')) return;
    const anchor = document.querySelector('main h1, [role="main"] h1') || document.querySelector('main');
    if (!anchor) return;
    const row = document.createElement('div');
    row.className = 'ldd-grid-tools';
    for (const [m, label] of [['compact', 'Compact grid'], ['large', 'Large grid']]) {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'ldd-grid-toggle'; b.dataset.mode = m;
      b.textContent = label; b.setAttribute('aria-label', label);
      b.onclick = () => toggle(m);
      row.append(b);
    }
    anchor.after(row);
    apply();
  }
  // SALE / NEW badges (verified price + date only — no invented discounts).
  function markBadges(root = document) {
    if (!c.shopBadges) return;
    for (const a of root.querySelectorAll('a[href^="/products/"]')) {
      if (a.querySelector('.ldd-card-badge') || a.closest('#ldd-v2')) continue;
      const text = a.textContent || '';
      const prices = [...text.matchAll(/\$(\d+(?:\.\d{2})?)/g)].map(m => Number(m[1]));
      let label = '';
      if (prices.length >= 2 && prices[0] < prices[1]) label = 'SALE';
      if (!label) continue;
      const badge = document.createElement('span');
      badge.className = 'ldd-card-badge';
      badge.textContent = label;
      badge.style.cssText = 'position:absolute;top:8px;left:8px;z-index:5;padding:3px 8px;border-radius:999px;font-size:11px;font-weight:800;background:#C6FF00;color:#111';
      a.style.position = a.style.position || 'relative';
      a.append(badge);
    }
  }
  window.__dhGridToggle = toggle;
  placeTools();
  markBadges();
  new MutationObserver(() => { placeTools(); markBadges(); }).observe(document.body, { childList: true, subtree: true });
  addEventListener('popstate', () => { placeTools(); markBadges(); });
}

export default gridClient;
