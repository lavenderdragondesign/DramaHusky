// storefront/src/client-entry.js — browser entry point for the storefront
// client bundle (P0 integration, Option 1 — bundle, do not serialize).
//
// WHY A BUNDLE: inject.js serialized each client via fn.toString(), but
// esbuild does NOT inline module-level bindings, so the serialized source
// referenced names that do not exist in browser scope (SEARCH_COLLECTIONS,
// SHARE_URLS, SIZE_CHART_ASSETS, GRID_KEY, and 15 module-level names in
// cart.js) — ReferenceError at runtime. This entry imports the clients
// as real modules; esbuild resolves every binding at build time and the
// bundle is inlined into the HTML by enhance.js (same inlining model as
// the original ultraInject: no extra request, no cache-busting question).
//
// BOOT CONTRACT: enhance.js sets window.__DH_CONFIG to the normalized
// config and inlines this bundle right after it, at the end of <body>.
// Each client runs in the original ultraInject order with the same gating
// and arguments inject.js used. Every call is guarded so one failing
// client cannot take down the rest (the original got that isolation free
// by emitting one <script> per client; here a try/catch per client
// preserves it).

import { clientRegistry } from './clients/index.js';
import { storefrontDefaults } from '../../shared/config-schema.js';

// ---------------------------------------------------------------------------
// PREVIEW MODE (Live Design Studio, v1.3) — network guard.
// ---------------------------------------------------------------------------
// When window.__DH_PREVIEW is true (set by the preview bridge, which runs
// before this bundle in /ldd-preview/* pages), NO network call may leave
// the preview that could write analytics, subscribe anyone, or mutate a
// real cart:
//   * fetch / navigator.sendBeacon to any /ldd-marketing/* URL (event,
//     subscribe, counts) is swallowed and answered with a fake success,
//     so the favorites/share clients' promise chains resolve without ever
//     reaching the marketing worker.
//   * The bridge (preview-bridge.js) additionally blocks checkout/cart/
//     account navigation and intercepts Add-to-Cart clicks, and isolates
//     localStorage/sessionStorage (ldd-*, lddm-*, store_cart) to memory.
// Blocked attempts are recorded on window.__dhPreview.blocked (the bridge
// owns that array when present) so tests and the admin pane can assert
// that nothing escaped. This guard is defense-in-depth: the preview
// render also omits the real marketing client entirely (enhance.js
// injects a no-op stub instead).
const MARKETING_URL_RE = /^\/ldd-marketing\//;

function installPreviewGuard() {
  if (window.__dhPreviewGuardInstalled) return;
  window.__dhPreviewGuardInstalled = true;
  const log = (kind, url) => {
    try {
      const arr = (window.__dhPreview && window.__dhPreview.blocked) || (window.__dhPreviewBlocked = []);
      arr.push({ kind, url: String(url), at: Date.now() });
    } catch { /* logging must never break the page */ }
  };
  const isBlocked = (url) => {
    try {
      return MARKETING_URL_RE.test(new URL(String(url), window.location.origin).pathname);
    } catch { return false; }
  };
  const origFetch = window.fetch.bind(window);
  // Fake a successful empty JSON response for swallowed calls. Built
  // defensively: some environments (jsdom) do not expose the Response
  // constructor on the window, and the callers only ever check r.ok.
  const fakeOk = () => {
    try {
      if (typeof window.Response === 'function') {
        return new window.Response(JSON.stringify({}), { status: 200, headers: { 'content-type': 'application/json' } });
      }
    } catch { /* fall through to the plain-object stand-in */ }
    return { ok: true, status: 200, json: async () => ({}), text: async () => '{}' };
  };
  window.fetch = function (input, init) {
    const url = typeof input === 'string' ? input : input && input.url ? input.url : '';
    if (isBlocked(url)) {
      log('fetch', url);
      return Promise.resolve(fakeOk());
    }
    return origFetch(input, init);
  };
  try {
    const origBeacon = navigator.sendBeacon && navigator.sendBeacon.bind(navigator);
    if (origBeacon) {
      navigator.sendBeacon = function (url, data) {
        if (isBlocked(url)) { log('sendBeacon', url); return true; }
        return origBeacon(url, data);
      };
    }
  } catch { /* sendBeacon may be read-only in some environments */ }
}

function boot() {
  const c = window.__DH_CONFIG || {};
  // Preview mode: install the network guard BEFORE any client runs.
  if (window.__DH_PREVIEW === true) installPreviewGuard();
  // cleanShopping override (original ultraInject line 5827): forces these
  // off before any client reads them.
  if (c.cleanShopping) {
    c.neonButtonGlow = false;
    c.imageGlow = false;
    c.holographic = false;
    c.aurora = false;
  }
  const R = clientRegistry;
  const run = (name, fn) => {
    try {
      fn();
    } catch (e) {
      console.warn('[DramaHusky] client failed:', name, e);
    }
  };

  // 0. Animation FIRST (Animation Studio, v1.8): injects the animation
  // CSS and adds .dh-anim-on before the other clients render their
  // elements. Its init is gated internally — a failure leaves elements
  // visible (no .dh-anim-on) and never blocks the rest of the boot.
  run('animation', () => R.animation(c));

  // 1. Cart first (View Cart fix, v1.5). initCartSlot is idempotent and
  // handles cart.enabled=false itself (kill switch — no button, native
  // control untouched).
  run('cart', () => R.cart(c));

  // 2. recommendations (shopRecommendationStyle)
  if (c.shopRecommendationStyle) run('recommendations', () => R.recommendations());

  // 3. sticky purchase + spotlight (shopStickyPurchase)
  if (c.shopStickyPurchase) {
    run('sticky', () => R.sticky(c.shopNewSpotlight, c.spotlightHeading, c.spotlightHeadingSize));
  }

  // 4. neon theming
  if (c.neonHarmony || c.centerProductOptions || c.centerProductTitles || c.neonButtons) {
    const neonCfg = Object.fromEntries(
      Object.keys(storefrontDefaults)
        .filter((k) => k.startsWith('neon') || k === 'centerProductOptions')
        .map((k) => [k, c[k]]),
    );
    run('neon', () => R.neon(neonCfg));
  }

  // 5. shockwave / badges
  if (c.shockwave || c.centerProductTitles) {
    run('badges', () =>
      R.badges({
        clean: c.cleanShopping,
        headline: c.shockwaveHeadline,
        from: c.shockwaveFrom,
        slogan: c.shockwaveSlogan,
        enabled: c.shockwave,
        center: c.centerProductTitles,
        titleMax: c.neonTitleSize,
        discountColor: c.shockwaveDiscountColor,
        glowColor: c.shockwaveGlowColor,
        glowLevel: c.shockwaveGlowLevel,
        glowDuration: c.shockwaveGlowDuration,
      }),
    );
  }

  // 6. dark mode (always; takes darkModeToggle)
  run('darkMode', () => R.darkMode(c.darkModeToggle));

  // 7. main bundle clients (always, full config) — original client()
  // feature order: beans/dock, banner, welcome, back-top, shop tools, perf.
  for (const name of ['beans', 'banner', 'welcome', 'backTop', 'search', 'favorites', 'share', 'grid', 'perf']) {
    run(name, () => R[name](c));
  }

  // 8. size chart (shopSizeChart)
  if (c.shopSizeChart) run('sizeChart', () => R.sizeChart());

  // 9. Typography + Appearance LAST: their <style> tags land after every
  // other client's styles, so Studio values win equal-specificity ties
  // (typography vs the banner's own <style> — the merge instruction's
  // "typography wins because it sets the same properties last"). Both
  // clients self-gate: with untouched defaults they inject nothing.
  run('typography', () => R.typography(c));
  run('appearance', () => R.appearance(c));
}

// The bundle is inlined at the end of <body>, so the DOM is parsed and
// boot runs immediately; the DOMContentLoaded fallback covers any case
// where the bundle executes while the document is still loading.
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', boot, { once: true });
} else {
  boot();
}
