// storefront/src/clients/sticky.js — stickyPurchaseClient.
// Ported from STOREFRONT_ORIGINAL.js lines 5746–5778.
// Sticky purchase bar + "new spotlight" rotator. Loads the 5 newest products
// from /products?sort=newest (same-origin), rotates every 12 s. Dismissed
// per-path; hidden on cart/checkout dialogs and outside product pages
// (bar shows after scrolling past native purchase controls).

export function stickyPurchaseClient(spotlight, heading, headingSize) {
  if (window.__dhSticky) return;
  window.__dhSticky = true;
  let loading = false, attempted = false, featured = null, rotation = 0;
  let dismissed = false, lastPath = location.pathname, queued = false;
  const bar = document.createElement('div');
  bar.id = 'ldd-sticky-purchase';
  bar.hidden = true;
  bar.setAttribute('aria-label', 'Purchase shortcut');
  document.body.append(bar);
  function show(visible) { bar.hidden = !visible; }
  async function load() {
    if (loading || attempted) return;
    loading = true; attempted = true;
    try {
      const r = await fetch('/products?sort=newest', { credentials: 'same-origin' });
      if (!r.ok) return;
      const doc = new DOMParser().parseFromString(await r.text(), 'text/html');
      const links = [...doc.querySelectorAll('a[href^="/products/"]')].slice(0, 5)
        .map(a => ({ path: a.getAttribute('href'), title: (a.textContent || '').trim() }));
      featured = links.length ? links : null;
    } catch { /* keep native controls only */ }
  }
  function update() {
    queued = false;
    if (lastPath !== location.pathname) { lastPath = location.pathname; dismissed = false; rotation = 0; featured = null; attempted = false; }
    if (dismissed) { show(false); return; }
    if (!/^\/products\/[^/]+/.test(location.pathname)) { show(false); return; }
    if (spotlight && !featured) { load().then(() => update()); show(false); return; }
    const pastNative = window.scrollY > 600;
    if (!pastNative) { show(false); return; }
    if (spotlight && featured?.length) {
      const item = featured[rotation % featured.length];
      bar.innerHTML = '';
      const h = document.createElement('strong');
      h.textContent = heading || 'FRESH FROM THE PACK';
      h.style.fontSize = `${headingSize || 24}px`;
      const a = document.createElement('a');
      a.href = item.path; a.textContent = item.title;
      const x = document.createElement('button');
      x.type = 'button'; x.textContent = '✕'; x.setAttribute('aria-label', 'Dismiss');
      x.onclick = () => { dismissed = true; show(false); };
      bar.append(h, a, x);
    } else {
      bar.innerHTML = '';
      const a = document.createElement('a');
      a.href = '#add-to-cart'; a.textContent = 'Add to cart';
      a.onclick = (e) => { e.preventDefault(); document.querySelector('[data-testid*="add" i], button')?.scrollIntoView?.({ behavior: 'smooth', block: 'center' }); };
      bar.append(a);
    }
    show(true);
  }
  function schedule() { if (!queued) { queued = true; requestAnimationFrame(update); } }
  if (spotlight) setInterval(() => { rotation += 1; update(); }, 12000);
  addEventListener('scroll', schedule, { passive: true });
  addEventListener('popstate', schedule);
  new MutationObserver(schedule).observe(document.body, { childList: true, subtree: true });
  schedule();
}

export default stickyPurchaseClient;
