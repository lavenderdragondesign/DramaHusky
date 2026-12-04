// storefront/src/clients/index.js — client registry.
// Deterministic order matches the original ultraInject order (see
// client-entry.js, which boots the registry in that order). Each entry is
// a browser-side function; gating and arguments live in client-entry.js.
//
// NOTE: the clients are bundled by esbuild (client-entry.js), NOT
// serialized via .toString() — see client-entry.js for why.

import { beansClient } from './beans.js';
import { bannerClient } from './banner.js';
import { darkModeClient } from './dark-mode.js';
import { neonClient } from './neon.js';
import { stickyPurchaseClient } from './sticky.js';
import { recommendationsClient } from './recommendations.js';
import { searchClient } from './search.js';
import { favoritesClient } from './favorites.js';
import { shareClient } from './share.js';
import { gridClient } from './grid.js';
import { badgesClient } from './badges.js';
import { sizeChartClient } from './size-chart.js';
import { welcomeClient } from './welcome.js';
import { perfClient } from './perf.js';
import { backTopClient } from './back-top.js';
import { initCartSlot } from './cart.js';
import { typographyClient } from './typography.js';
import { appearanceClient } from './appearance.js';
import { animationClient } from './animation.js';

// Registry keyed by name. `animation` is FIRST (Animation Studio, v1.8 —
// .dh-anim-on must be present before the other clients render their
// elements). `cart` is second (View Cart fix, v1.5 — the slot is reserved
// server-side in enhance.js before first paint, and the cart client must
// mount before the other clients touch the header). `typography` +
// `appearance` are LAST: their <style> tags must be the last stylesheets
// in the document so Studio values win equal-specificity ties (typography
// vs the banner's own <style>; appearance uses !important either way).
export const clientRegistry = {
  animation: animationClient,
  cart: initCartSlot,
  recommendations: recommendationsClient,
  sticky: stickyPurchaseClient,
  neon: neonClient,
  badges: badgesClient,
  darkMode: darkModeClient,
  beans: beansClient,
  banner: bannerClient,
  welcome: welcomeClient,
  backTop: backTopClient,
  search: searchClient,
  favorites: favoritesClient,
  share: shareClient,
  grid: gridClient,
  perf: perfClient,
  sizeChart: sizeChartClient,
  typography: typographyClient,
  appearance: appearanceClient,
};

export const CLIENT_ORDER = ['animation', 'cart', 'recommendations', 'sticky', 'neon', 'badges', 'darkMode', 'beans', 'banner', 'welcome', 'backTop', 'search', 'favorites', 'share', 'grid', 'perf', 'sizeChart', 'typography', 'appearance'];

export default clientRegistry;
