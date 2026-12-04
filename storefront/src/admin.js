// storefront/src/admin.js — /ldd-control shell (DramaHusky Studio, P1).
//
// The unified admin SPA lives in admin/src/ (bundled by
// admin/scripts/build-admin-bundle.mjs into the committed
// admin-bundle-text.js + admin-styles-text.js, inlined here). The SPA
// talks to the two existing settings contracts and nothing else:
//   GET/PUT /ldd-control/settings   (this worker, Bearer ADMIN_TOKEN,
//                                    origin check on PUT, 50 KB cap)
//   GET/PUT /ldd-marketing/settings (marketing worker, Bearer, 1 MB cap)
//
// SECURITY NOTE (unchanged from P0/original): the admin PAGE itself is
// unauthenticated — /ldd-control has no auth check; only the data
// endpoints are Bearer-gated. The login form keeps the token in a JS
// variable only (never in storage). Authenticated admin sessions are a
// separate P1 item (ARCHITECTURE.md); do not present this page as the
// final hardened admin.
//
// Settings API compat (original line 2):
//   GET  /ldd-control/settings — Bearer ADMIN_TOKEN, 503 if no SETTINGS KV
//   PUT  /ldd-control/settings — Bearer, origin must match, 50 KB cap,
//        invalid JSON -> 400, otherwise normalize + save, returns config
//   other methods -> 405

import { loadConfig, saveConfig, isSafeMode } from './config.js';
import { isAuthorized, originMatches, parseJsonBody, jsonResponse, MAX_SETTINGS_BYTES, escapeLt } from '../../shared/security.js';
import { CONFIG_VERSION } from '../../shared/config-schema.js';
import { STUDIO_VERSION, SECTION_IDS } from '../../admin/src/index.js';
import { BEANS_PNG_URL } from './assets.js';
import { ADMIN_BUNDLE_TEXT, ADMIN_BUILD_STAMP } from './admin-bundle-text.js';
import { ADMIN_STYLES_TEXT } from './admin-styles-text.js';

// P0 tab list, kept for compatibility; the P1 nav model is admin/src/nav.js.
export const ADMIN_TABS = SECTION_IDS.map((id) => id);

const WORKER_NAME = 'dramahusky-newest-sort2';

export function adminShell(safeMode, opts = {}) {
  const meta = {
    workerName: WORKER_NAME,
    studioVersion: STUDIO_VERSION,
    configVersion: CONFIG_VERSION,
    safeMode: !!safeMode,
    kvBound: !!opts.kvBound,
    buildStamp: ADMIN_BUILD_STAMP,
  };
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>DramaHusky Studio — Admin</title><link rel="icon" href="${BEANS_PNG_URL}"><style>${ADMIN_STYLES_TEXT}</style></head><body>
<section id="dh-login" class="dh-login-wrap"><div class="dh-login">
<div class="dh-brand"><img src="${BEANS_PNG_URL}" alt="Beans, the DramaHusky mascot"><div class="dh-brand-text"><h1>DramaHusky Studio</h1><small>Private control center</small></div></div>
<p>Sign in with the admin password to manage the store.</p>
<form id="dh-login-form"><label for="dh-token">Admin password</label><input id="dh-token" type="password" required autocomplete="current-password"><button class="dh-btn" type="submit">Unlock dashboard</button></form>
<p id="dh-login-status" class="dh-login-status" role="status"></p>
${safeMode ? '<p class="dh-safe-note"><strong>Safe mode is ON</strong> — storefront enhancements are bypassed. Turn it off in Cloudflare (LDD_SAFE_MODE) once unlocked.</p>' : ''}
</div></section>
<div id="dh-studio" hidden></div>
<script>window.__DH_ADMIN_META=${escapeLt(JSON.stringify(meta))};</script>
<script>${ADMIN_BUNDLE_TEXT}</script>
<script>window.DramaHuskyStudio.boot();</script>
</body></html>`;
}

export async function handleAdmin(request, env) {
  return new Response(adminShell(isSafeMode(env), { kvBound: !!env?.SETTINGS }), { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' } });
}

export async function handleSettings(request, env) {
  if (!isAuthorized(request, env)) return jsonResponse({ error: 'Unauthorized' }, 401);
  if (!env?.SETTINGS) return jsonResponse({ error: 'KV binding missing' }, 503);
  if (request.method === 'GET') return jsonResponse(await loadConfig(env));
  if (request.method === 'PUT') {
    if (!originMatches(request)) return jsonResponse({ error: 'Origin mismatch' }, 403);
    const parsed = await parseJsonBody(request, MAX_SETTINGS_BYTES);
    if (!parsed.ok) return jsonResponse({ error: parsed.error }, parsed.status);
    return jsonResponse(await saveConfig(env, parsed.value));
  }
  return jsonResponse({}, 405);
}
