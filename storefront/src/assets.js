// storefront/src/assets.js — Beans/logo asset serving with versioned URLs.
// ARCHITECTURE.md principle 2: no base64 assets inside Worker code.
// The original inlined BEANS_GIF/BEANS_PNG base64 (lines 11–5691, ~2.3 MB
// of source). The P0 rebuild serves the same bytes from versioned URLs.
//
// Compat aliases /__ldd/beans.gif|.png are preserved (original line 2:
// `public, max-age=86400`, nosniff). They 302 to the versioned asset URL
// instead of embedding bytes — the canonical bytes live at the repo ROOT on
// main (beans.gif | beans.png; requirements §3 preserves the root
// references). Local working-tree copies also exist under assets/beans/
// (decoded from the originals), but the served URL must point at root,
// where the files actually exist — assets/beans/ on the remote holds only
// a .gitkeep, and raw.githubusercontent.com/.../main/assets/beans/beans.gif
// 404s (verified 2026-12-04). A 302 keeps the alias working for every
// existing reference (client code, admin, marketing popups) while the
// immutable versioned URL is what browsers actually cache.
//
// ASSET_BASE: versioned GitHub raw base for the DramaHusky repo. The `v1.8`
// path segment is the asset version — bump it when the art changes so old
// cached copies are never served by mistake. (P1 may move this to a CDN;
// the URL shape is the contract, not the host.)

export const ASSET_VERSION = 'v1.8';
export const ASSET_BASE = `https://raw.githubusercontent.com/lavenderdragondesign/DramaHusky/main`;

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

// ---------------------------------------------------------------------------
// Size-chart assets (Gildan 5000, S–3XL). Same serving pattern as Beans:
// the storefront worker answers same-origin /assets/size-chart/* with a 302
// to the versioned GitHub-raw URL (see sizeChartAliasResponse); the bytes
// live in the repo at assets/size-chart/gildan-5000-{in,cm}.webp (extracted
// 2026-12-04 from the original's line-5976 data:image/webp blobs).
//
// BRANCH NOTE: the raw base points at `studio-v1.8-dev`, NOT `main`, because
// the webps are not on `main` yet — flip SIZE_CHART_BRANCH to 'main' when the
// v1.8 merge lands them at main/assets/size-chart/. (Beans' ASSET_BASE
// already points at main because beans.gif/png live at the repo root there;
// verified 2026-12-04: main/assets/beans/beans.gif is a 404, main/beans.gif
// is a 200 — do NOT copy the Beans path shape blindly, the size-chart files
// live under assets/ in this repo and the URL below matches that layout.)
// Until the two webps are pushed to the dev branch at that path, the 302
// target itself 404s upstream — the route code is correct, the data is not
// there yet. The binary push cannot be done from this sandbox (GitHub
// push-files is UTF-8 text only; no git credentials exist here); push via
// the GitHub web upload to studio-v1.8-dev, or a local git push.
export const SIZE_CHART_BRANCH = 'studio-v1.8-dev'; // flip to 'main' at merge
export const SIZE_CHART_BASE = `https://raw.githubusercontent.com/lavenderdragondesign/DramaHusky/${SIZE_CHART_BRANCH}/assets/size-chart`;
export const SIZE_CHART_FILES = { in: 'gildan-5000-in.webp', cm: 'gildan-5000-cm.webp' };
export const SIZE_CHART_URLS = {
  in: `${SIZE_CHART_BASE}/${SIZE_CHART_FILES.in}`,
  cm: `${SIZE_CHART_BASE}/${SIZE_CHART_FILES.cm}`,
};
// Local repo copies (extracted from the originals, byte-exact):
//   assets/size-chart/gildan-5000-in.webp  (272,332 B, WebP 1536x1024,
//     sha256 09cddf06…3a033122)
//   assets/size-chart/gildan-5000-cm.webp  (276,950 B, WebP 1536x1024,
//     sha256 eab52979…53e3c8be)

export function sizeChartUrl(unit = 'in') {
  return unit === 'cm' ? SIZE_CHART_URLS.cm : SIZE_CHART_URLS.in;
}

// Allowlisted filename for a /assets/size-chart/* pathname, else null.
// The prefix match alone must never become an open redirect to arbitrary
// GitHub-raw paths.
export function sizeChartFile(pathname) {
  const name = pathname.slice('/assets/size-chart/'.length);
  return name === SIZE_CHART_FILES.in ? 'in' : name === SIZE_CHART_FILES.cm ? 'cm' : null;
}

// Size-chart alias handler for /assets/size-chart/gildan-5000-{in,cm}.webp.
// Mirrors beansAliasResponse: GET/HEAD only, HEAD returns headers with no
// body, GET 302s to the versioned asset (cacheable by the client at the
// target URL). Unknown filenames under the prefix get a plain 404.
// Safe mode: served unconditionally, exactly like the Beans aliases — this
// is a static asset, not an enhancement, and when safe mode is on the size
// chart dialog is never injected so nothing requests these URLs.
export function sizeChartAliasResponse(request) {
  const url = new URL(request.url);
  const unit = sizeChartFile(url.pathname);
  if (!unit) return new Response('Not Found', { status: 404, headers: { 'content-type': 'text/plain; charset=utf-8' } });
  const target = sizeChartUrl(unit);
  const headers = { 'content-type': 'image/webp', 'cache-control': 'public, max-age=86400', 'x-content-type-options': 'nosniff' };
  if (request.method === 'HEAD') {
    return new Response(null, { status: 200, headers });
  }
  return Response.redirect(target, 302);
}

export const LOGO_URL = BEANS_PNG_URL;
export const DRAMAHUSKY_LOGO_URL = LOGO_URL;
