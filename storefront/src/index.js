// storefront/src/index.js — fetch router.
// Order (original line 2, exact):
//   1. Google verification /google054e566d33b5b149.html (GET/HEAD)
//   2. /__ldd/beans.gif | /__ldd/beans.png (GET/HEAD, compat aliases)
//   3. /ldd-control + /ldd-control/settings (admin shell + settings API)
//   4. Policy pages (light-mode style injection)
//   5. Custom pages (/faq, /shipping, /blog; /ldd-* -> canonical 302s)
//   6. Passthrough gate (safe mode, non-GET, non-allowlisted, protected,
//      .xml/.csv/.json) -> origin fetch, no enhancement
//   7. HTMLRewriter enhancement (allowlisted HTML 200s only)
//
// Safe mode (LDD_SAFE_MODE === '1') bypasses enhancement everywhere and
// serves the admin shell in emergency mode. It never blocks shopping.

import {
  GOOGLE_VERIFICATION_PATH, GOOGLE_VERIFICATION_BODY, BEANS_PATHS,
  CUSTOM_PAGE_KEYS, CANONICAL_REDIRECTS, isEnhancePath, isProtected,
  isPassthroughExt, isPolicyPage,
} from './routes.js';
import { loadConfig, isSafeMode } from './config.js';
import { beansAliasResponse } from './assets.js';
import { handleAdmin, handleSettings } from './admin.js';
import { customPage } from './pages.js';
import { enhanceResponse, enhancePolicyPage } from './enhance.js';

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const pathname = url.pathname;

    // 1. Google verification.
    if (pathname === GOOGLE_VERIFICATION_PATH && (request.method === 'GET' || request.method === 'HEAD')) {
      return new Response(request.method === 'HEAD' ? null : GOOGLE_VERIFICATION_BODY, { status: 200, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' } });
    }

    // 2. Beans compat aliases.
    if ((request.method === 'GET' || request.method === 'HEAD') && BEANS_PATHS.includes(pathname)) {
      return beansAliasResponse(request);
    }

    // 3. Admin.
    if (pathname === '/ldd-control' || pathname === '/ldd-control/') return handleAdmin(request, env);
    if (pathname === '/ldd-control/settings') return handleSettings(request, env);

    // 4. Policy pages (safe mode still skips even this light injection).
    if (isSafeMode(env) !== true && request.method === 'GET' && isPolicyPage(pathname)) {
      const response = await fetch(request);
      let cfg;
      try { cfg = await loadConfig(env); } catch { cfg = null; }
      if (!cfg?.enabled || !response.headers.get('content-type')?.includes('text/html')) return response;
      return enhancePolicyPage(response);
    }

    // 5–6. Passthrough gate (original line 2 condition, verbatim logic).
    if (isSafeMode(env) || request.method !== 'GET' || !isEnhancePath(pathname) || isProtected(pathname) || isPassthroughExt(pathname)) {
      return fetch(request);
    }

    // 5b. Custom pages + canonical redirects (only when enhancements enabled).
    let c;
    try { c = env?.SETTINGS ? await loadConfig(env) : { enabled: false }; } catch { c = { enabled: false }; }
    if (c.enabled && request.method === 'GET') {
      if (CANONICAL_REDIRECTS[pathname]) {
        return Response.redirect(new URL(CANONICAL_REDIRECTS[pathname], url.origin).href, 302);
      }
      const key = CUSTOM_PAGE_KEYS[pathname];
      if (key && c[key]) return customPage(key, c);
      // /ldd-wishlist: DEAD in the original (unreachable) — NOT ported.
      // See routes.js REMOVED_ROUTES + docs/PARITY.md.
    }

    // 7. Enhancement.
    const response = await fetch(request);
    if (!c.enabled || request.method !== 'GET' || response.status !== 200 || !response.headers.get('content-type')?.includes('text/html') || isProtected(pathname)) {
      return response;
    }
    return enhanceResponse(response, c);
  },
};
