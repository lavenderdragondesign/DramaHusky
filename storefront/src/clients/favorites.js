// storefront/src/clients/favorites.js — product favorites.
// Ported from the main client() shopping() (STOREFRONT_ORIGINAL.js
// lines 5856–5900). Heart overlay on product images; persisted in
// localStorage `ldd-shop-v2-favorites` (array of /products/* paths).
// Favorite add/remove is reported to POST /ldd-marketing/event
// (kinds favorite_add / favorite_remove) via a serialised queue, and
// dispatches `ldd-count-update` on success (marketing counters).
// Legacy wishlist page (/ldd-wishlist, localStorage `ldd-favorites`) is DEAD
// — see docs/PARITY.md; this module does NOT read `ldd-favorites`.

export const FAVORITES_KEY = 'ldd-shop-v2-favorites';

export function favoritesClient(c) {
  if (window.__dhFavorites) return;
  window.__dhFavorites = true;
  if (!c.shopFavorites) return;
  const pathOK = p => /^\/products\/[^/?#]+\/?$/.test(p);
  const store = (k, v) => {
    try {
      if (v !== undefined) localStorage.setItem('ldd-shop-v2-' + k, JSON.stringify(v));
      else return JSON.parse(localStorage.getItem('ldd-shop-v2-' + k) || 'null');
    } catch { /* ignore */ }
    return null;
  };
  const read = () => { const v = store('favorites'); return Array.isArray(v) ? v.filter(pathOK) : []; };
  const write = (v) => store('favorites', v);
  let favoriteEventQueue = Promise.resolve();
  function trackFavorite(path, added) {
    favoriteEventQueue = favoriteEventQueue.catch(() => {}).then(async () => {
      const product = new URL(path, location.origin).pathname.replace(/\/$/, '');
      const r = await fetch('/ldd-marketing/event', {
        method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ kind: added ? 'favorite_add' : 'favorite_remove', product, platform: 'other' }),
        keepalive: true,
      });
      if (!r.ok) throw new Error('Favorite analytics HTTP ' + r.status);
      window.dispatchEvent(new Event('ldd-count-update'));
    });
  }
  function toggle(path, btn) {
    const favs = read();
    const i = favs.indexOf(path);
    const added = i === -1;
    if (added) favs.push(path); else favs.splice(i, 1);
    write(favs);
    btn.setAttribute('aria-pressed', String(added));
    btn.classList.toggle('ldd-favorited', added);
    btn.textContent = added ? '♥' : '♡';
    trackFavorite(path, added);
  }
  function mark(root = document) {
    for (const im of root.querySelectorAll('a[href^="/products/"] img')) {
      const a = im.closest('a[href^="/products/"]');
      if (!a || a.querySelector('.ldd-favorite-btn')) continue;
      const path = new URL(a.href, location.origin).pathname;
      if (!pathOK(path)) continue;
      const host = im.parentElement?.tagName === 'PICTURE' ? im.parentElement.parentElement : im.parentElement;
      if (!host) continue;
      host.style.position = host.style.position || 'relative';
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'ldd-favorite-btn';
      btn.setAttribute('aria-label', 'Save to favorites');
      const isFav = read().includes(path);
      btn.setAttribute('aria-pressed', String(isFav));
      btn.classList.toggle('ldd-favorited', isFav);
      btn.textContent = isFav ? '♥' : '♡';
      btn.style.cssText = 'position:absolute;top:8px;right:8px;z-index:5;width:36px;height:36px;border-radius:50%;border:0;background:rgba(255,255,255,.9);font-size:18px;cursor:pointer';
      btn.onclick = (e) => { e.preventDefault(); e.stopPropagation(); toggle(path, btn); };
      host.append(btn);
    }
  }
  window.__dhFavoritesRead = read;
  window.__dhToggleFavorite = toggle;
  mark();
  new MutationObserver(() => mark()).observe(document.body, { childList: true, subtree: true });
}

export default favoritesClient;
