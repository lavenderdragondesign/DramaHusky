// storefront/src/clients/back-top.js — back-to-top paw button.
// Ported from the main client() (STOREFRONT_ORIGINAL.js lines 5830–5957).
// Config: backTop. Shows after 500 px of scrolling (original threshold),
// smooth-scrolls to top, respects reduced motion. Never shown over native
// dialogs / the cart drawer.

export function backTopClient(c) {
  if (window.__dhBackTop) return;
  window.__dhBackTop = true;
  if (!c.backTop) return;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const btn = document.createElement('button');
  btn.id = 'ldd-back-top';
  btn.type = 'button';
  btn.setAttribute('aria-label', 'Back to top');
  btn.textContent = '🐾';
  btn.style.cssText = 'position:fixed;right:16px;bottom:16px;z-index:800;width:48px;height:48px;border-radius:50%;border:0;background:#7029A4;color:#fff;font-size:22px;cursor:pointer;box-shadow:0 4px 16px rgba(0,0,0,.3)';
  btn.hidden = true;
  document.body.append(btn);
  btn.onclick = () => window.scrollTo({ top: 0, behavior: reduced ? 'auto' : 'smooth' });
  function sync() {
    const blocked = [...document.querySelectorAll('dialog[open],[role="dialog"],[aria-modal="true"]')].some(n => n.getClientRects().length);
    btn.hidden = blocked || window.scrollY <= 500;
  }
  addEventListener('scroll', sync, { passive: true });
  addEventListener('popstate', sync);
  sync();
}

export default backTopClient;
