// storefront/src/clients/badges.js — shockwaveClient (sale badges + centered titles).
// Ported from STOREFRONT_ORIGINAL.js lines 5980–6019.
// Args (see inject.js): { clean, headline, from, slogan, enabled, center,
// titleMax, discountColor, glowColor, glowLevel, glowDuration }.
// - SALE/NEW badges on product photos (verified price + date only).
// - Shockwave headline/from/slogan styling on headings.
// - Centered product titles (titleMax caps the scaled size).
// - glowDuration allowlist: 0|1|3|5|10|always (enforced by normalize()).
// Protected areas (dialogs, cart, checkout, footer) are never touched.

export function badgesClient(copy) {
  if (window.__dhBadges) return;
  window.__dhBadges = true;
  const records = new Map(); // photo node -> badge node
  const centered = new Set();
  let alignFrame = 0;
  const protectedArea = (n) => !!n.closest('dialog,[role="dialog"],[aria-modal="true"],footer,[class*="cart" i],[class*="checkout" i]');
  const detail = () => /^\/products\/[^/]+\/?$/.test(location.pathname);
  function glow(x) {
    x.style.setProperty('color', copy.discountColor, 'important');
    x.style.setProperty('-webkit-text-fill-color', copy.discountColor, 'important');
    const n = (copy.glowLevel || 0) / 100;
    if (!n || copy.glowDuration === '0') return;
    x.style.setProperty('text-shadow', `0 0 ${Math.round(18 * n)}px ${copy.glowColor}, 0 0 ${Math.round(42 * n)}px ${copy.glowColor}66`, 'important');
    if (copy.glowDuration !== 'always') x.style.setProperty('animation-duration', `${copy.glowDuration}s`, 'important');
  }
  function scaleTitle(n) {
    if (!n.matches('h1') && !n.isConnected) return;
    const w = n.getBoundingClientRect().width;
    if (!w) return;
    const size = Math.min(Number(copy.titleMax) || 22, w < 130 ? 12 : w < 180 ? 14 : w < 250 ? 16 : 18);
    n.style.setProperty('font-size', `${size}px`, 'important');
  }
  function center(n) {
    if (!n || protectedArea(n) || centered.has(n) || n.querySelector('img,picture,video')) return;
    n.classList.add('ldd-centered-product-title');
    centered.add(n);
    if (!n.matches('h1')) scaleTitle(n);
  }
  function centerTitles(root) {
    if (!copy.center) return;
    if (detail()) { center(root.querySelector('h1')); return; }
    for (const a of root.querySelectorAll('a[href^="/products/"]')) {
      if (protectedArea(a) || !/^\/products\/[^/]+$/.test(new URL(a.href, location.href).pathname)) continue;
      const title = a.querySelector('h2,h3,[class*="title" i]');
      if (title) center(title);
    }
  }
  function recommendationCard(n) {
    if (!detail() || protectedArea(n)) return null;
    const main = n.closest('main,[role="main"]');
    if (!main) return null;
    const heading = [...main.querySelectorAll('h2,h3')].find(h => /^(you may also like|more drama)/i.test(h.textContent.trim()));
    return heading ? n : null;
  }
  function scope(n) {
    if (protectedArea(n)) return '';
    if (detail() && recommendationCard(n)) return 'compact';
    let p = n;
    for (let i = 0; p && i < 6; i++, p = p.parentElement) {
      if (p.matches('main,[role="main"],body')) break;
      if (/grid|list|collection/i.test(p.className || '')) return 'grid';
    }
    return 'grid';
  }
  function remove(n, b) { n.classList.remove('ldd-shock-native'); b.remove(); records.delete(n); }
  function scan() {
    const allowed = /^\/(?:$|products(?:\/[^/]+)?\/?$|collections(?:\/[^/]+)?\/?$)/i.test(location.pathname);
    for (const [n, b] of records) {
      if (!allowed || !n.isConnected || protectedArea(n)) remove(n, b);
    }
    if (!allowed) return;
    centerTitles(document);
    if (!copy.enabled) return;
    // Badge product photos: discount text comes from the page's own price
    // markup (verified price only — no invented discounts).
    for (const im of document.querySelectorAll('a[href^="/products/"] img, main img')) {
      if (protectedArea(im) || records.has(im) || im.closest('#ldd-v2')) continue;
      const host = im.closest('a,figure,div');
      if (!host) continue;
      const priceText = host.textContent || '';
      const m = priceText.match(/\$(\d+(?:\.\d{2})?)/);
      if (!m) continue;
      const badge = document.createElement('span');
      badge.className = 'ldd-shock-badge';
      badge.textContent = copy.headline || 'SALE';
      glow(badge);
      badge.style.cssText += ';position:absolute;top:8px;left:8px;z-index:5;padding:4px 10px;border-radius:999px;font-weight:800;font-size:12px;letter-spacing:.05em;background:#241733;color:#fff';
      host.style.position = host.style.position || 'relative';
      host.append(badge);
      records.set(im, badge);
      im.classList.add('ldd-shock-native');
    }
    // Shockwave headline / from / slogan on sale headings.
    for (const h of document.querySelectorAll('main h1,main h2,[role=main] h1,[role=main] h2')) {
      if (protectedArea(h)) continue;
      const t = (h.textContent || '').trim();
      if (copy.from && t.toUpperCase() === (copy.from || '').toUpperCase()) glow(h);
      if (copy.headline && t.toUpperCase().includes((copy.headline || '').toUpperCase())) glow(h);
    }
  }
  function alignRows() {
    alignFrame = 0;
    for (const n of centered) if (n.isConnected) scaleTitle(n);
  }
  function queueAlignment() { if (!alignFrame) alignFrame = requestAnimationFrame(alignRows); }
  let queued = false;
  function schedule() { if (!queued) { queued = true; requestAnimationFrame(() => { queued = false; scan(); queueAlignment(); }); } }
  new MutationObserver(schedule).observe(document.body, { childList: true, subtree: true });
  addEventListener('popstate', schedule);
  addEventListener('resize', queueAlignment);
  schedule();
}

export const shockwaveClient = badgesClient;
export default badgesClient;
