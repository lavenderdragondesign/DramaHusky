// storefront/src/admin.js — /ldd-control shell (DramaHusky Studio branding).
// P0: shell + login screen + settings API compat only. P1 builds the full SPA.
//
// SECURITY NOTE (do not present this P0 shell as final): the original admin
// page is UNAUTHENTICATED — /ldd-control itself has no auth check; only the
// data endpoints (/ldd-control/settings GET/PUT) are Bearer-gated with
// ADMIN_TOKEN. This shell preserves that exact behaviour for parity. P1 MUST
// add authenticated admin sessions before the P0 shell is treated as the
// final admin (ARCHITECTURE.md, storefront/src/admin.js).
//
// Settings API compat (original line 2):
//   GET  /ldd-control/settings — Bearer ADMIN_TOKEN, 503 if no SETTINGS KV
//   PUT  /ldd-control/settings — Bearer, origin must match, 50 KB cap,
//        invalid JSON -> 400, otherwise normalize + save, returns config
//   other methods -> 405

import { loadConfig, saveConfig, isSafeMode } from './config.js';
import { isAuthorized, originMatches, parseJsonBody, jsonResponse, MAX_SETTINGS_BYTES } from '../../shared/security.js';
import { BEANS_PNG_URL } from './assets.js';

export const ADMIN_TABS = ['Overview', 'Appearance', 'Beans Studio', 'Marketing', 'Performance', 'Shopping Experience', 'Feeds', 'Pages', 'Settings'];

export function adminShell(safeMode) {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>DramaHusky Studio — Admin</title><style>*{box-sizing:border-box}body{margin:0;background:#101018;color:#eee;font:15px system-ui;color-scheme:dark}button{cursor:pointer;border:0;border-radius:9px;padding:12px;background:#a3e635;color:#152009;font-weight:700}button.secondary{background:#30263f;color:#e5d2ff}aside{background:#171622;padding:24px;min-height:100vh;width:235px;position:fixed}h1{font-size:20px;color:#c084fc}nav{display:grid;gap:6px;margin-top:32px}nav button{text-align:left;background:transparent;color:#aaa4b9}main{margin-left:235px;padding:32px;max-width:1450px}.panel{background:#1d1b29;border:1px solid #302b40;border-radius:16px;padding:22px;margin-bottom:18px}#login{width:calc(100% - 48px);max-width:1320px;min-height:420px;margin:12vh auto;padding:48px}#login input{min-height:64px}#login button{min-height:52px}.brand{display:flex;align-items:center;gap:10px}.brand img{width:40px;height:40px;object-fit:contain}@media(max-width:720px){aside{position:static;width:auto;min-height:0;padding:16px}main{margin:0;padding:16px}}</style></head><body><section id="login" class="panel"><div class="brand"><img src="${BEANS_PNG_URL}" alt="Beans, the DramaHusky mascot"><h1>DramaHusky Studio</h1></div><p>DramaHusky &bull; Private control center</p><form id="unlock"><label>Admin password<input id="token" type="password" required autocomplete="current-password"></label><button style="margin-top:16px">Unlock dashboard</button></form><p id="loginStatus" role="status"></p>${safeMode ? '<p><strong>Safe mode is ON</strong> — storefront enhancements are bypassed. Turn it off in Cloudflare (LDD_SAFE_MODE) or from Settings once unlocked.</p>' : ''}</section><div id="app" hidden><aside><div class="brand"><img src="${BEANS_PNG_URL}" alt="Beans"><div><h1>DramaHusky Studio</h1><small>STOREFRONT MANAGEMENT</small></div></div><nav id="nav">${ADMIN_TABS.map(t => `<button data-tab="${t}">${t}</button>`).join('')}</nav></aside><main><header><div><h2 id="heading">Overview</h2></div><div><a href="/" target="_blank" rel="noopener">Open store ↗</a> <button class="secondary" id="logout">Lock</button> <button id="save">Save changes</button></div></header><p id="status" role="status"></p><div id="content"><p>The full DramaHusky Studio admin (Live Design Studio, Appearance, Beans, Shopping, Marketing, Analytics, Assets, Performance, System) is built in P1. This P0 shell preserves the original /ldd-control login + settings API; the settings editor lives in the P1 SPA.</p></div></main></div><script>
const $=id=>document.getElementById(id);let config={},token='';
async function api(method,body){const r=await fetch('/ldd-control/settings',{method,headers:{'authorization':'Bearer '+token,'content-type':'application/json'},body:body?JSON.stringify(body):undefined});if(!r.ok)throw new Error('HTTP '+r.status);return r.json()}
$('unlock').onsubmit=async e=>{e.preventDefault();token=$('token').value;try{config=await api('GET');$('token').value='';$('login').hidden=true;$('app').hidden=false;$('status').textContent='Loaded '+Object.keys(config).length+' settings. Full editor ships in P1.'}catch(err){$('loginStatus').textContent=err.message;token=''}};
$('logout').onclick=()=>location.reload();
document.querySelectorAll('#nav button').forEach(b=>b.onclick=()=>{document.querySelectorAll('#nav button').forEach(x=>x.classList.remove('active'));b.classList.add('active');$('heading').textContent=b.dataset.tab;});
$('save').onclick=async()=>{try{config=await api('PUT',config);$('status').textContent='Saved.'}catch(err){$('status').textContent=err.message}};
</script></body></html>`;
}

export async function handleAdmin(request, env) {
  return new Response(adminShell(isSafeMode(env)), { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' } });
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
