// shared/security.js — escaping, auth, origin checks, bounded parsing.
// Ported from the originals: esc() (storefront line 4), authorized()
// (storefront line 7), origin check + 50 KB cap (/ldd-control/settings),
// 1 MB cap + origin check (marketing /settings).

export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// Bearer auth helper. env must expose ADMIN_TOKEN (Cloudflare secret —
// never a literal in the repo). Returns false when no token is configured.
export function isAuthorized(request, env) {
  return !!env?.ADMIN_TOKEN && request.headers.get('authorization') === 'Bearer ' + env.ADMIN_TOKEN;
}
export const authorized = isAuthorized;

// Same-origin check used by settings PUT endpoints (original: header
// origin must equal request origin).
export function originMatches(request) {
  const u = new URL(request.url);
  return request.headers.get('origin') === u.origin;
}

export function jsonResponse(data, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });
}
export function htmlResponse(body, status = 200) {
  return new Response(body, { status, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' } });
}

// Bounded JSON parse: reads at most maxBytes of body text, then parses and
// requires a plain object. Returns { ok, value } / { ok:false, status, error }.
export async function parseJsonBody(request, maxBytes = 50000) {
  const raw = await request.text();
  if (raw.length > maxBytes) return { ok: false, status: 413, error: 'Too large' };
  let input;
  try {
    input = JSON.parse(raw);
    if (!input || typeof input !== 'object' || Array.isArray(input)) throw new Error();
  } catch {
    return { ok: false, status: 400, error: 'Invalid JSON' };
  }
  return { ok: true, value: input, raw };
}

// Bot UA filter (marketing /event — original regex, unchanged).
export const isBot = (request) =>
  /bot|crawler|spider|headless/i.test(request.headers.get('user-agent') || '');

// UTC day string (YYYY-MM-DD) used as the D1 engagement partition key.
export const utcDay = (now = new Date()) => now.toISOString().slice(0, 10);

export const MAX_SETTINGS_BYTES = 50000; // storefront /ldd-control/settings
export const MAX_MARKETING_SETTINGS_BYTES = 1000000; // marketing /settings
export const MAX_EVENT_BYTES = 1000; // marketing /event

// Escape `<` in JSON embedded in HTML (original ultraInject pattern).
export const escapeLt = s => String(s).replace(/</g, '\\u003c');
export const serializeForHtml = value => escapeLt(JSON.stringify(value));
