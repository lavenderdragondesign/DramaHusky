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

function boot() {
  const c = window.__DH_CONFIG || {};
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
}

// The bundle is inlined at the end of <body>, so the DOM is parsed and
// boot runs immediately; the DOMContentLoaded fallback covers any case
// where the bundle executes while the document is still loading.
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', boot, { once: true });
} else {
  boot();
}
