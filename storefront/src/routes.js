// storefront/src/routes.js — route table + passthrough/enhancement gates.
// Ported from STOREFRONT_ORIGINAL.js line 2 (fetch handler).

export const GOOGLE_VERIFICATION_PATH = '/google054e566d33b5b149.html';
export const GOOGLE_VERIFICATION_BODY = 'google-site-verification: google054e566d33b5b149.html';

export const BEANS_PATHS = ['/__ldd/beans.gif', '/__ldd/beans.png'];

// Size-chart assets: same-origin route /assets/size-chart/* (see assets.js
// sizeChartAliasResponse). Only the two allowlisted filenames are served;
// anything else under the prefix is a 404, never a redirect.
export const SIZE_CHART_PREFIX = '/assets/size-chart/';
export function isSizeChartPath(pathname) { return pathname.startsWith(SIZE_CHART_PREFIX); }

// 11-path enhancement allowlist (original line 2, verbatim set).
export const ENHANCE_PATHS = ['/', '/products', '/collections', '/about', '/contact', '/faq', '/shipping', '/blog', '/ldd-faq', '/ldd-shipping', '/ldd-blog'];
export const ENHANCE_RE = /^\/(?:$|products(?:\/[^/]+)?\/?$|collections(?:\/[^/]+)?\/?$|(?:about|contact)\/?$)/i;
export const ENHANCE_EXACT = ['/faq', '/shipping', '/blog', '/ldd-faq', '/ldd-shipping', '/ldd-blog'];

export function isEnhancePath(pathname) {
  return ENHANCE_RE.test(pathname) || ENHANCE_EXACT.includes(pathname);
}

// Protected surfaces: never enhanced, never intercepted (original regex).
export const PROTECTED_RE = /^\/(checkout|payment|payments|order|orders|account|auth|api|login|register)(\/|$)/i;
export const PASSTHROUGH_EXT_RE = /\.(xml|csv|json)$/i;

// Policy pages get the light-mode style injection only (original line 2).
export const POLICY_RE = /^\/(?:policies\/[^/]+|shipping-policy|privacy-policy|refund-policy|terms-of-service)\/?$/i;

export const CUSTOM_PAGE_KEYS = { '/faq': 'faq', '/shipping': 'shipping', '/blog': 'blog' };
export const CANONICAL_REDIRECTS = { '/ldd-faq': '/faq', '/ldd-shipping': '/shipping', '/ldd-blog': '/blog' };

// NOTE: /ldd-wishlist is DEAD in the original — the branch exists in line 2
// but the path is not in the enhancement allowlist, so the passthrough gate
// (`return fetch(r)`) fires before the branch is ever evaluated. It is NOT
// ported. See docs/PARITY.md. Favorites live in localStorage
// `ldd-shop-v2-favorites` (see clients/favorites.js).
export const REMOVED_ROUTES = ['/ldd-wishlist'];

export function isProtected(pathname) { return PROTECTED_RE.test(pathname); }
export function isPassthroughExt(pathname) { return PASSTHROUGH_EXT_RE.test(pathname); }
export function isPolicyPage(pathname) { return POLICY_RE.test(pathname); }
