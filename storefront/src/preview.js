// storefront/src/preview.js — Live Design Studio preview (P1-B).
//
// A private, authenticated preview of the REAL storefront (same origin
// proxy + same HTMLRewriter enhancement pipeline as production) with
// DRAFT settings applied to the preview render only. The published config
// in KV `config` is never touched by any preview request.
//
// HOW IT WORKS
//  1. The admin (Bearer ADMIN_TOKEN) creates a preview session:
//       POST /ldd-preview/session  { draft?: <partial config>, mode?: 'draft'|'published'|'original' }
//     The worker merges the draft over the PUBLISHED config with the same
//     normalize() the settings endpoint uses (unknown keys dropped, values
//     clamped/validated), stores the resolved render config under
//     `preview:<id>` in the SETTINGS KV with a 15-minute TTL, and returns
//     a signed token as an HttpOnly, SameSite=Strict cookie scoped to
//     /ldd-preview. The token is an HMAC of a random id under ADMIN_TOKEN
//     (WebCrypto); nothing is stored in the token itself and no token or
//     secret ever appears in a URL.
//  2. The admin iframe navigates to /ldd-preview/<storefront-path>.
//     The worker verifies the cookie signature, loads the session, and
//     renders that path with the session config through enhanceResponse().
//     Draft state therefore persists across preview navigation: it lives
//     server-side in the session, not in the page.
//  3. DELETE /ldd-preview/session revokes the session immediately
//     (KV delete + cleared cookie). Sessions also expire after 15 minutes
//     (KV expirationTtl); the admin must re-create them (it does so on
//     every draft change anyway — see admin/live-preview/README.md).
//
// ISOLATION GUARANTEES (enforced here + in the preview bridge + client-entry)
//  - Preview responses: `cache-control: private, no-store`,
//    `x-robots-tag: noindex, nofollow`, a <meta name="robots"> tag, and
//    `content-security-policy: frame-ancestors 'self'` (same-origin admin
//    framing only). No public caching, no indexing.
//  - The real marketing client (/ldd-marketing/client.js) is NOT injected
//    in preview; a no-op stub defines window.__dhMarketing / __lddTrack
//    instead. The client bundle runs in preview mode (window.__DH_PREVIEW)
//    and blocks fetch/sendBeacon to /ldd-marketing/event, /subscribe and
//    /counts, and blocks checkout/cart/account navigation and real
//    Add-to-Cart (see preview-bridge.js + client-entry.js). Interaction
//    state (favorites, welcome, exit history, store_cart) is isolated to
//    an in-memory store by the bridge — the real localStorage is never
//    read or written in preview.
//  - Protected paths (/checkout, /payment, /account, /login, /register,
//    /api, ...) are 403 in preview — there is no preview checkout.
//  - Preview failures never affect production: preview reads the origin
//    and the published config read-only; the only KV writes are the
//    `preview:<id>` session keys (TTL'd), never `config` / `config:backup`.
//  - Frame protections are NOT weakened globally: production responses
//    are byte-identical to before (no new headers there). The CSP
//    frame-ancestors directive exists ONLY on preview responses.
//
// NATIVE FRAMING: supported — the admin shell and the preview are served
// by the same worker on the same origin, so a same-origin <iframe> renders
// the real storefront with no cross-origin framing problem. No isolated
// renderer fallback is needed; if the admin is ever served cross-origin,
// frame-ancestors must be revisited (documented in
// admin/live-preview/README.md) — do not silently widen it here.

import { loadConfig } from './config.js';
import { storefrontDefaults, normalize } from '../../shared/config-schema.js';
import { isAuthorized, parseJsonBody, jsonResponse, MAX_SETTINGS_BYTES } from '../../shared/security.js';
import { isProtected, isPassthroughExt, isEnhancePath, CUSTOM_PAGE_KEYS, CANONICAL_REDIRECTS } from './routes.js';
import { customPage } from './pages.js';
import { enhanceResponse } from './enhance.js';

export const PREVIEW_PREFIX = '/ldd-preview';
export const PREVIEW_SESSION_PREFIX = 'preview:';
export const PREVIEW_COOKIE = 'dh-preview';
// Short-lived preview authorization: 15 minutes (v1.3 requirement).
export const PREVIEW_SESSION_TTL_SECONDS = 900;
export const PREVIEW_MODES = ['draft', 'published', 'original'];

const te = new TextEncoder();

// --- Signed session tokens (HMAC-SHA256 under ADMIN_TOKEN) ----------------

async function hmacKey(env) {
  if (!env?.ADMIN_TOKEN) return null;
  return crypto.subtle.importKey('raw', te.encode(env.ADMIN_TOKEN), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']);
}

function hex(buf) {
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

function unhex(s) {
  if (typeof s !== 'string' || s.length % 2 !== 0 || /[^0-9a-f]/i.test(s)) return null;
  const out = new Uint8Array(s.length / 2);
  for (let i = 0; i < out.length; i++) out[i] = parseInt(s.slice(i * 2, i * 2 + 2), 16);
  return out;
}

// token = `<id>.<sig>` — id is 16 random bytes (hex), sig is the HMAC of
// `dh-preview:<id>` under ADMIN_TOKEN. The token carries no payload; the
// session lives in KV under `preview:<id>`.
export async function mintPreviewToken(env, id) {
  const key = await hmacKey(env);
  if (!key) return null;
  const sig = await crypto.subtle.sign('HMAC', key, te.encode(`dh-preview:${id}`));
  return `${id}.${hex(sig)}`;
}

export async function verifyPreviewToken(env, token) {
  if (typeof token !== 'string') return null;
  const [id, sigHex] = token.split('.');
  if (!id || !sigHex) return null;
  const sig = unhex(sigHex);
  if (!sig) return null;
  const key = await hmacKey(env);
  if (!key) return null;
  const ok = await crypto.subtle.verify('HMAC', key, sig, te.encode(`dh-preview:${id}`));
  return ok ? id : null;
}

export function randomSessionId() {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('');
}

// --- Preview headers ------------------------------------------------------

export function applyPreviewHeaders(headers) {
  headers.set('cache-control', 'private, no-store');
  headers.set('x-robots-tag', 'noindex, nofollow');
  // Same-origin admin framing only. Production responses are untouched
  // (this header is set here, on preview responses only).
  headers.set('content-security-policy', "frame-ancestors 'self'");
  headers.delete('etag');
  headers.delete('last-modified');
  return headers;
}

function previewJson(data, status = 200) {
  const r = jsonResponse(data, status);
  applyPreviewHeaders(r.headers);
  return r;
}

// --- Session store (SETTINGS KV, TTL'd keys — never `config`) -------------

export async function loadPreviewSession(env, id) {
  if (!env?.SETTINGS || !id) return null;
  try {
    const s = await env.SETTINGS.get(PREVIEW_SESSION_PREFIX + id, 'json');
    if (!s || typeof s !== 'object' || !s.config || typeof s.config !== 'object') return null;
    return s;
  } catch { return null; }
}

async function storePreviewSession(env, id, session) {
  await env.SETTINGS.put(
    PREVIEW_SESSION_PREFIX + id,
    JSON.stringify(session),
    { expirationTtl: PREVIEW_SESSION_TTL_SECONDS },
  );
}

async function deletePreviewSession(env, id) {
  try { await env.SETTINGS.delete(PREVIEW_SESSION_PREFIX + id); } catch { /* already gone */ }
}

// Resolve the render config for a session request:
//   original  -> storefront defaults (the "original" comparison view)
//   published -> the live published config, untouched
//   draft     -> published config with the draft partial merged over it,
//                validated by the same normalize() as the settings API.
// The preview always renders the ENHANCED view (enabled=true) even if the
// published config has enhancements off — preview shows what the design
// WOULD look like; it never changes the published enabled flag.
export async function resolvePreviewConfig(env, draft, mode) {
  const published = await loadConfig(env);
  if (mode === 'original') {
    return { ...storefrontDefaults, enabled: true };
  }
  if (mode === 'published') {
    return { ...published, enabled: true };
  }
  const merged = normalize({ ...published, ...(draft && typeof draft === 'object' ? draft : {}) });
  merged.enabled = true;
  return merged;
}

function readPreviewCookie(request) {
  const cookie = request.headers.get('cookie') || '';
  for (const part of cookie.split(';')) {
    const [k, ...rest] = part.trim().split('=');
    if (k === PREVIEW_COOKIE) return rest.join('=').trim();
  }
  return null;
}

function previewCookieHeader(request, token, maxAge) {
  const secure = new URL(request.url).protocol === 'https:' ? '; Secure' : '';
  return `${PREVIEW_COOKIE}=${token}; HttpOnly; SameSite=Strict; Path=${PREVIEW_PREFIX}; Max-Age=${maxAge}${secure}`;
}

// --- Session endpoints ----------------------------------------------------

// POST /ldd-preview/session — Bearer ADMIN_TOKEN. Body:
//   { draft?: <partial storefront config>, mode?: 'draft'|'published'|'original' }
// Creates (or replaces) the caller's preview session and sets the cookie.
// Returns { token, expiresAt, mode }. The token is ALSO returned in the
// JSON body for non-browser admin clients; browsers must use the cookie —
// the token must never be placed in a URL.
export async function handlePreviewSessionCreate(request, env) {
  if (!isAuthorized(request, env)) return previewJson({ error: 'Unauthorized' }, 401);
  if (!env?.SETTINGS) return previewJson({ error: 'KV binding missing' }, 503);
  const parsed = await parseJsonBody(request, MAX_SETTINGS_BYTES);
  if (!parsed.ok) return previewJson({ error: parsed.error }, parsed.status);
  const mode = PREVIEW_MODES.includes(parsed.value.mode) ? parsed.value.mode : 'draft';
  const draft = parsed.value.draft;
  if (draft !== undefined && (typeof draft !== 'object' || draft === null || Array.isArray(draft))) {
    return previewJson({ error: 'draft must be an object' }, 400);
  }
  let config;
  try {
    config = await resolvePreviewConfig(env, draft, mode);
  } catch (e) {
    return previewJson({ error: 'Could not resolve preview config' }, 500);
  }
  const id = randomSessionId();
  const token = await mintPreviewToken(env, id);
  if (!token) return previewJson({ error: 'Preview unavailable: ADMIN_TOKEN not configured' }, 503);
  const now = Date.now();
  const session = { config, mode, createdAt: now, expiresAt: now + PREVIEW_SESSION_TTL_SECONDS * 1000 };
  try {
    await storePreviewSession(env, id, session);
  } catch {
    return previewJson({ error: 'Could not store preview session' }, 500);
  }
  const res = previewJson({ token, mode, expiresAt: session.expiresAt });
  res.headers.set('set-cookie', previewCookieHeader(request, token, PREVIEW_SESSION_TTL_SECONDS));
  return res;
}

// DELETE /ldd-preview/session — Bearer ADMIN_TOKEN. Revokes the session
// named by the cookie (or by { id } in the body) and clears the cookie.
export async function handlePreviewSessionDelete(request, env) {
  if (!isAuthorized(request, env)) return previewJson({ error: 'Unauthorized' }, 401);
  let id = null;
  const token = readPreviewCookie(request);
  if (token) id = await verifyPreviewToken(env, token);
  if (!id) {
    try {
      const parsed = await parseJsonBody(request, MAX_SETTINGS_BYTES);
      if (parsed.ok && typeof parsed.value.id === 'string') id = parsed.value.id;
    } catch { /* no body — nothing to revoke */ }
  }
  if (id) await deletePreviewSession(env, id);
  const res = previewJson({ revoked: true });
  res.headers.set('set-cookie', previewCookieHeader(request, '', 0));
  return res;
}

// --- Preview render -------------------------------------------------------

function previewForbiddenPage(reason) {
  const body = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="robots" content="noindex,nofollow"><title>Not available in preview</title></head><body><h1>Not available in preview</h1><p>${reason}</p><p><a href="/ldd-preview/">Back to preview home</a></p></body></html>`;
  const headers = new Headers({ 'content-type': 'text/html; charset=utf-8' });
  applyPreviewHeaders(headers);
  return new Response(body, { status: 403, headers });
}

// GET /ldd-preview/* — cookie-authenticated preview render.
// The path after the prefix is the storefront path to render.
export async function handlePreviewRender(request, env) {
  if (request.method !== 'GET') return previewJson({ error: 'Method not allowed' }, 405);
  const token = readPreviewCookie(request);
  const id = await verifyPreviewToken(env, token);
  if (!id) return previewJson({ error: 'Preview session required — create one at POST /ldd-preview/session' }, 401);
  const session = await loadPreviewSession(env, id);
  if (!session) return previewJson({ error: 'Preview session expired or unknown — create a new one' }, 401);

  const url = new URL(request.url);
  let path = url.pathname.slice(PREVIEW_PREFIX.length) || '/';
  if (!path.startsWith('/')) path = '/' + path;

  // Protected surfaces are never previewed (no preview checkout/cart/account).
  if (isProtected(path)) return previewForbiddenPage('Checkout, payment, account and auth pages are disabled in preview.');
  // Feeds/data are passthrough in production and have no preview render.
  if (isPassthroughExt(path)) return previewJson({ error: 'Not previewable' }, 404);
  if (!isEnhancePath(path) && !CUSTOM_PAGE_KEYS[path] && !CANONICAL_REDIRECTS[path]) {
    return previewJson({ error: 'Not previewable' }, 404);
  }

  const config = session.config;

  // Canonical /ldd-* redirects stay inside the preview.
  if (CANONICAL_REDIRECTS[path]) {
    const headers = new Headers({ location: PREVIEW_PREFIX + CANONICAL_REDIRECTS[path] });
    applyPreviewHeaders(headers);
    return new Response(null, { status: 302, headers });
  }
  // Custom pages (FAQ/Shipping/Blog) render with the draft config.
  const key = CUSTOM_PAGE_KEYS[path];
  if (key && config[key]) {
    const res = customPage(key, config);
    applyPreviewHeaders(res.headers);
    return res;
  }

  // Real storefront page: same origin proxy + same enhancement pipeline
  // as production, with the draft config and preview isolation options.
  const originRequest = new Request(new URL(path + url.search, url.origin).href, request);
  const response = await fetch(originRequest);
  if (response.status !== 200 || !response.headers.get('content-type')?.includes('text/html')) {
    const headers = new Headers(response.headers);
    applyPreviewHeaders(headers);
    return new Response(response.body, { status: response.status, headers });
  }
  return enhanceResponse(response, config, { preview: true });
}

// --- Router entry point ---------------------------------------------------
// Called from storefront/src/index.js for any path under /ldd-preview.
export async function handlePreview(request, env) {
  const url = new URL(request.url);
  if (url.pathname === PREVIEW_PREFIX + '/session') {
    if (request.method === 'POST') return handlePreviewSessionCreate(request, env);
    if (request.method === 'DELETE') return handlePreviewSessionDelete(request, env);
    return previewJson({ error: 'Method not allowed' }, 405);
  }
  return handlePreviewRender(request, env);
}
