// storefront/src/clients/share.js — product share panel.
// Ported from the main client() shopping() (STOREFRONT_ORIGINAL.js
// lines 5897–5899). Share targets (original, verbatim):
//   Facebook  https://www.facebook.com/sharer/sharer.php?u=<url>
//   Pinterest https://pinterest.com/pin/create/button/?url=<url>&media=<img>&description=<title>
//   X         https://twitter.com/intent/tweet?text=<title>&url=<url>
//   Instagram — no direct web posting; offers copy-link (original behaviour)
//   Copy link — navigator.clipboard, with confirmation
//   Native share — navigator.share when available.
// Share intent is tracked as an event (POST /ldd-marketing/event kind
// `share`); opening the dialog is NOT a completed post (see ARCHITECTURE.md
// §8 — share clicks ≠ confirmed posts).

export const SHARE_URLS = {
  facebook: (url) => `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(url)}`,
  pinterest: (url, media, title) => `https://pinterest.com/pin/create/button/?url=${encodeURIComponent(url)}&media=${encodeURIComponent(media || '')}&description=${encodeURIComponent(title || '')}`,
  x: (url, title) => `https://twitter.com/intent/tweet?text=${encodeURIComponent(title || '')}&url=${encodeURIComponent(url)}`,
  instagram: () => 'https://www.instagram.com/',
};

export function shareClient(c) {
  if (window.__dhShare) return;
  window.__dhShare = true;
  if (!c.shopShare) return;
  function trackShare(path, platform) {
    fetch('/ldd-marketing/event', {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ kind: 'share', product: new URL(path, location.origin).pathname.replace(/\/$/, ''), platform }),
      keepalive: true,
    }).then(r => { if (r.ok) window.dispatchEvent(new Event('ldd-count-update')); }).catch(() => {});
  }
  function share(x) {
    const panel = window.__dhShopPanel || document.body.appendChild(Object.assign(document.createElement('div'), { id: 'ldd-shop-panel' }));
    panel.hidden = false;
    panel.classList.add('ldd-search-modal');
    document.documentElement.classList.add('ldd-search-open');
    panel.replaceChildren();
    const url = new URL(x.path, location.origin).href;
    const title = x.title || '';
    const close = document.createElement('button');
    close.type = 'button'; close.textContent = '✕'; close.setAttribute('aria-label', 'Close share panel');
    close.onclick = () => { panel.hidden = true; panel.classList.remove('ldd-search-modal'); document.documentElement.classList.remove('ldd-search-open'); };
    const h = document.createElement('h2');
    h.textContent = 'Share this drama';
    const row = document.createElement('div');
    row.className = 'ldd-share-row';
    const link = (label, href, platform) => {
      const a = document.createElement('a');
      a.href = href; a.textContent = label; a.target = '_blank'; a.rel = 'noopener';
      a.onclick = () => trackShare(x.path, platform);
      return a;
    };
    row.append(
      link('Facebook', SHARE_URLS.facebook(url), 'facebook'),
      link('Pinterest', SHARE_URLS.pinterest(url, x.img, title), 'pinterest'),
      link('X', SHARE_URLS.x(url, title), 'x'),
      link('Instagram', SHARE_URLS.instagram(), 'instagram'),
    );
    const copy = document.createElement('button');
    copy.type = 'button'; copy.textContent = 'Copy link';
    copy.onclick = async () => {
      try { await navigator.clipboard.writeText(url); copy.textContent = 'Copied!'; }
      catch { copy.textContent = url; }
      trackShare(x.path, 'link');
    };
    panel.append(close, h, row, copy);
    if (navigator.share) {
      const native = document.createElement('button');
      native.type = 'button'; native.textContent = 'Share…';
      native.onclick = () => navigator.share({ title, url }).catch(() => {});
      panel.append(native);
    }
    close.focus();
  }
  // Share buttons on product images (same host logic as favorites).
  function mark(root = document) {
    for (const im of root.querySelectorAll('a[href^="/products/"] img')) {
      const a = im.closest('a[href^="/products/"]');
      if (!a || a.querySelector('.ldd-share-btn')) continue;
      const path = new URL(a.href, location.origin).pathname;
      const host = im.parentElement?.tagName === 'PICTURE' ? im.parentElement.parentElement : im.parentElement;
      if (!host) continue;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'ldd-share-btn';
      btn.setAttribute('aria-label', 'Share this product');
      btn.textContent = '↗';
      btn.style.cssText = 'position:absolute;bottom:8px;right:8px;z-index:5;width:36px;height:36px;border-radius:50%;border:0;background:rgba(255,255,255,.9);font-size:16px;cursor:pointer';
      btn.onclick = (e) => { e.preventDefault(); e.stopPropagation(); share({ path, title: im.alt || a.textContent.trim(), img: im.src }); };
      host.append(btn);
    }
  }
  window.__dhShareProduct = share;
  mark();
  new MutationObserver(() => mark()).observe(document.body, { childList: true, subtree: true });
}

export default shareClient;
