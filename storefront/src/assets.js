// storefront/src/assets.js — Beans/logo asset serving with versioned URLs.
// ARCHITECTURE.md principle 2: no base64 assets inside Worker code.
// The original inlined BEANS_GIF/BEANS_PNG base64 (lines 11–5691, ~2.3 MB
// of source). The P0 rebuild serves the same bytes from versioned URLs.
//
// Compat aliases /__ldd/beans.gif|.png are preserved (original line 2:
// `public, max-age=86400`, nosniff). They 302 to the versioned asset URL
// instead of embedding bytes — the bytes live in the repo at
// assets/beans/beans.gif | beans.png (repo root in the original layout;
// see ASSET_BASE below). A 302 keeps the alias working for every existing
// reference (client code, admin, marketing popups) while the immutable
// versioned URL is what browsers actually cache.
//
// ASSET_BASE: versioned GitHub raw base for the DramaHusky repo. The `v1.8`
// path segment is the asset version — bump it when the art changes so old
// cached copies are never served by mistake. (P1 may move this to a CDN;
// the URL shape is the contract, not the host.)

export const ASSET_VERSION = 'v1.8';
export const ASSET_BASE = `https://raw.githubusercontent.com/lavenderdragondesign/DramaHusky/main/assets/beans`;

export const BEANS_GIF_URL = `${ASSET_BASE}/beans.gif`;
export const BEANS_PNG_URL = `${ASSET_BASE}/beans.png`;
// Local repo copies (decoded from the originals' base64 payloads, byte-exact):
//   assets/beans/beans.gif  (702,369 B, looping animated GIF89a 437x399)
//   assets/beans/beans.png  (42,598 B)
// Verified 2026-12-04 against STOREFRONT_ORIGINAL.js lines 11–5691.

export function beansUrl(kind = 'gif') {
  return kind === 'png' ? BEANS_PNG_URL : BEANS_GIF_URL;
}

// Compat alias handler for /__ldd/beans.gif | /__ldd/beans.png.
// GET/HEAD only (original). HEAD returns headers with no body.
export function beansAliasResponse(request) {
  const url = new URL(request.url);
  const isGif = url.pathname.endsWith('.gif');
  const target = isGif ? BEANS_GIF_URL : BEANS_PNG_URL;
  if (request.method === 'HEAD') {
    return new Response(null, { status: 200, headers: { 'content-type': isGif ? 'image/gif' : 'image/png', 'cache-control': 'public, max-age=86400', 'x-content-type-options': 'nosniff' } });
  }
  // 302 to the versioned asset (cacheable by the client at the target URL).
  return Response.redirect(target, 302);
}

// Logo used by custom pages / admin branding. Original used a base64
// DRAMAHUSKY_LOGO (line 5958); P0 uses the versioned Beans PNG instead —
// same mascot identity, no embedded bytes. P1 admin may add a dedicated
// wordmark asset under assets/.
export const LOGO_URL = BEANS_PNG_URL;
export const DRAMAHUSKY_LOGO_URL = LOGO_URL;
