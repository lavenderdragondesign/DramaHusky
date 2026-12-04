// storefront/src/clients/animation.js — Animation Studio storefront client.
// Merge step 5 (animation-schema.js MERGE_INSTRUCTIONS):
//   a. injects animationCssForStorefront(c.animation) as one <style> tag
//      (id dh-anim-css);
//   b. adds .dh-anim-on to <html> AFTER init (visible fallback) — if init
//      throws, the class is never added and elements stay visible;
//   c. observes each [data-dh-anim] region with IntersectionObserver and
//      toggles .dh-anim-paused on the region while offscreen (only when
//      c.animation.global.pauseOffscreen);
//   d. listens for 'dh:replay-animations' and restarts the CSS animations
//      (remove .dh-anim-on, force reflow, re-add — the same convention the
//      preview bridge uses); the JS-driven sequences restart in their own
//      clients, which listen for the same event (banner.js: digit flip +
//      parallax reset; beans.js: idle timer restart);
//   e. adds .dh-anim-reduced to <html> when matchMedia
//      ('(prefers-reduced-motion: reduce)') matches;
//   f. tags elements with data-dh-anim="<surface>" (TAG_SELECTORS below).
//      Native-markup selectors marked TBD in ANIMATION_SURFACES
//      (collections grid, product gallery, cart drawer) have no confirmed
//      markup — they are NOT tagged here (open item, see the report);
//   g. NEVER tags #dh-view-cart / [data-dh-cart-slot] /
//      #ldd-purchase-access, and never adds an entrance/reveal animation
//      to them (the generated CSS also enforces animation:none for them).
//
// Boot order (client-entry.js): FIRST, before the other clients, so
// .dh-anim-on is present before they render their elements. Tagging
// re-runs on SPA navigation (popstate) and DOM mutation (debounced),
// because banners, popups and product cards can appear after boot.
// If the global master switch is off, the CSS is still injected (it is
// harmless — no surface resolves to enabled) but nothing is tagged and
// .dh-anim-on is not added.

import {
  normalizeAnimation, animationCssForStorefront, CART_EXCLUSION_SELECTORS,
} from '../../../admin/src/sections/animation-schema.js';

// Native elements to tag per surface. The [data-dh-anim="<id>"]
// self-selector is what the generated CSS targets; these are the native
// elements the client tags with it. TBD selectors from ANIMATION_SURFACES
// are deliberately absent (collections grid, product gallery, cart
// drawer) until confirmed against live markup. Beans dock lives in a
// shadow root, so the light-DOM host #ldd-v2 is tagged instead of
// `#ldd-v2 .dock` — animating the host animates the whole dock.
const TAG_SELECTORS = Object.freeze({
  homepage: null, // tagged separately: <main>, homepage path only
  extraPages: ['.dh-page', '.ldd-page'],
  banner: ['.dh-banner3d', '.ldd-banner-message'],
  productCards: ['a[href^="/products/"]', '.ldd-product-card'],
  navigation: ['header nav', 'nav.ldd-dark-header'],
  buttons: ['main button', 'main [role="button"]', 'a.ldd-button'],
  popups: ['.ldd-welcome', '.lddm-popup', '.dh-modal'],
  beans: ['#ldd-v2', '.dh-b-beans', '.ldd-beans-bubble'],
  cart: ['#dh-empty-cart', '[data-dh-cart-modal]'],
});

// Same protected-area rule as badges.js: never tag inside dialogs, the
// footer, or cart/checkout surfaces (the cart surface tags its own modal
// explicitly, so dialogs are excluded here).
const protectedArea = (n) => !!n.closest('dialog,[role="dialog"],[aria-modal="true"],footer,[class*="cart" i],[class*="checkout" i]');

const isHomepage = () => {
  const p = window.location.pathname;
  return p === '/' || p === '';
};

export function animationClient(c) {
  if (window.__dhAnimation) return;
  window.__dhAnimation = true;
  const state = normalizeAnimation(c?.animation);
  const reducedMotion = typeof matchMedia === 'function'
    && matchMedia('(prefers-reduced-motion: reduce)').matches;
  const mobile = typeof matchMedia === 'function'
    && matchMedia('(max-width:640px)').matches;

  // (a) One <style> tag. The generator resolves surfaces for this runtime
  // environment (reduced motion + mobile intensity scaling).
  const css = animationCssForStorefront(state, { env: { reducedMotion, mobile } });
  const style = document.createElement('style');
  style.id = 'dh-anim-css';
  style.textContent = css;
  (document.head || document.documentElement).appendChild(style);

  if (!state.global.enabled) return;

  // (e) Reduced-motion class trigger (mirrors the media-query rule in
  // the generated CSS, which also fires on its own).
  if (reducedMotion && state.global.respectReducedMotion) {
    document.documentElement.classList.add('dh-anim-reduced');
  }

  // (c) Offscreen pause observer (only when enabled).
  let observer = null;
  if (state.global.pauseOffscreen && typeof IntersectionObserver === 'function') {
    observer = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        // Real entries always carry a target; the guard keeps a
        // stubbed/malformed entry from breaking the boot.
        if (!entry.target) continue;
        entry.target.classList.toggle('dh-anim-paused', !entry.isIntersecting);
      }
    }, { threshold: 0 });
  }

  // (f) Tagging. Each element is tagged at most once; the first surface
  // wins. data-dh-anim-index counts tagged elements per surface in
  // document order (the CSS uses it for stagger delays).
  const indexBySurface = new Map();
  function tag(surface, el) {
    if (!el || el.hasAttribute('data-dh-anim')) return;
    if (CART_EXCLUSION_SELECTORS.some((sel) => el.matches(sel) || el.closest(sel))) return;
    el.setAttribute('data-dh-anim', surface);
    const i = indexBySurface.get(surface) || 0;
    el.setAttribute('data-dh-anim-index', String(i));
    indexBySurface.set(surface, i + 1);
    if (observer) observer.observe(el);
  }
  function scan() {
    try {
      if (isHomepage()) {
        const main = document.querySelector('main');
        if (main) tag('homepage', main);
      }
      for (const [surface, selectors] of Object.entries(TAG_SELECTORS)) {
        if (!selectors) continue;
        for (const sel of selectors) {
          for (const el of document.querySelectorAll(sel)) {
            if (surface === 'buttons' && protectedArea(el)) continue;
            if (surface === 'cart' && el.id === 'dh-empty-cart') { tag(surface, el); continue; }
            if (surface === 'popups' && protectedArea(el)) continue;
            tag(surface, el);
          }
        }
      }
    } catch { /* tagging must never break the page */ }
  }

  scan();
  let queued = false;
  function schedule() {
    if (!queued) {
      queued = true;
      requestAnimationFrame(() => { queued = false; scan(); });
    }
  }
  if (typeof MutationObserver === 'function') {
    new MutationObserver(schedule).observe(document.body, { childList: true, subtree: true });
  }
  addEventListener('popstate', schedule);

  // (d) Replay: restart CSS animations (freeze/reflow convention) and
  // re-tag, so a replay replays entrances as well as the JS sequences
  // the banner/beans clients restart on the same event.
  document.addEventListener('dh:replay-animations', () => {
    try {
      const root = document.documentElement;
      root.classList.remove('dh-anim-on');
      void document.body.offsetHeight; // force reflow while ungated
      scan();
      root.classList.add('dh-anim-on');
    } catch { /* replay must never break the page */ }
  });

  // (b) Gate LAST: only after CSS + tagging succeed do elements animate.
  // If anything above threw, the class is never added and everything
  // stays visible (the visible fallback).
  document.documentElement.classList.add('dh-anim-on');
}

export default animationClient;
