// storefront/src/clients/neon.js — neonClient.
// Ported from STOREFRONT_ORIGINAL.js lines 5730–5745.
// Applies neon theme/typography/buttons + centered size/color option layouts
// via CSS variables and classes. Receives only the neon*/centerProductOptions
// subset of config (see inject.js). Uses the single shared isSizeFinder
// (window.__dhIsSizeFinder, defined by dark-mode.js); falls back to a local
// check if dark mode has not run — the duplicate isSizeFinderLocal from the
// original was NOT ported (docs/PARITY.md).

export function neonClient(c) {
  if (window.__dhNeon) return;
  window.__dhNeon = true;
  const root = document.documentElement;
  const isSizeFinder = window.__dhIsSizeFinder || ((n) => {
    if (!n) return false;
    const t = n.textContent || '';
    return /find your size/i.test(t) && /height/i.test(t);
  });
  const blocked = (n) => !!n.closest('dialog,[role="dialog"],[aria-modal="true"],main footer,footer');
  function apply() {
    root.style.setProperty('--ldd-neon-primary', c.neonPrimary || '#C084FC');
    root.style.setProperty('--ldd-neon-accent', c.neonAccent || '#C6FF00');
    root.style.setProperty('--ldd-neon-body', c.neonBody || '#E9D5FF');
    root.style.setProperty('--ldd-neon-heading-size', `${c.neonHeadingSize || 24}px`);
    root.style.setProperty('--ldd-neon-title-size', `${c.neonTitleSize || 22}px`);
    root.style.setProperty('--ldd-neon-body-size', `${c.neonBodySize || 16}px`);
    root.style.setProperty('--ldd-neon-link-size', `${c.neonLinkSize || 16}px`);
    root.classList.toggle('ldd-neon-buttons', !!c.neonButtons);
    root.classList.toggle('ldd-neon-glow', !!c.neonButtonGlow);
    root.classList.toggle('ldd-neon-harmony', !!c.neonHarmony);
    root.classList.toggle('ldd-center-product-options', !!c.centerProductOptions);
    root.classList.toggle('ldd-center-product-titles', !!c.centerProductTitles);
  }
  function scan() {
    if (!c.centerProductOptions) return;
    // Center size/color option rows on product pages (not in dialogs,
    // not the size-finder trigger itself).
    for (const n of document.querySelectorAll('[data-testid="size-option"], [data-testid*="color" i], [data-testid*="swatch" i]')) {
      if (blocked(n) || isSizeFinder(n)) continue;
      n.closest('div,fieldset,section')?.classList.add('ldd-centered-options');
    }
  }
  let queued = false;
  function schedule() { if (!queued) { queued = true; requestAnimationFrame(() => { queued = false; apply(); scan(); }); } }
  apply(); scan();
  new MutationObserver(schedule).observe(document.body, { childList: true, subtree: true });
  addEventListener('popstate', schedule);
}

export default neonClient;
