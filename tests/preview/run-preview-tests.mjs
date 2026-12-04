// tests/preview/run-preview-tests.mjs — Live Design Studio preview tests (P1-B).
// Run from the repo root AFTER building the storefront worker:
//   cd storefront && npm run build && cd .. && node tests/preview/run-preview-tests.mjs
//
// What it proves (real results only — every check prints PASS/FAIL):
//  A. Worker/session: draft config changes the preview render WITHOUT
//     touching the published config; preview responses carry noindex +
//     no-store (+ robots tag + same-origin framing); auth is cookie-only
//     (a token in the URL does not authenticate); tampered/expired/
//     revoked sessions are rejected; protected paths are 403 in preview;
//     draft persists across preview navigation; original/published/draft
//     modes render their own config; bad draft values are normalized.
//  B. jsdom isolation: the built preview page (bridge + client bundle)
//     emits NO analytics/cart/subscribe network calls — including after a
//     favorite click and an Add-to-Cart click; the real localStorage
//     (store_cart, favorites) is never read or written; simulated cart
//     states work; click-to-edit selects the banner; View Cart opens the
//     empty-cart modal in preview with simulated state.
//  C. Pane unit tests: viewport switching changes the frame width,
//     fullscreen toggles, resize handle changes pane width, undo/redo
//     drive the unsaved badge, click-map + message-protocol validation.
//
// PREREQUISITES (test-only, not shipped):
//  - @miniflare/html-rewriter for the real HTMLRewriter engine in plain
//    node (the worker bundle calls the global at runtime). Resolved from
//    $HTML_REWRITER_DIR/node_modules (default /tmp/dh-preview-verify) or
//    the storefront's node_modules. Install once with:
//      mkdir -p /tmp/dh-preview-verify && cd /tmp/dh-preview-verify \
//        && npm init -y >/dev/null && npm install @miniflare/html-rewriter
//  - jsdom from tests/cart/node_modules (already installed).
// Exit code 0 only if every check passes.

import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const ORIGIN = 'https://dramahusky.com';
const ADMIN_TOKEN = process.env.DH_TEST_ADMIN_TOKEN ?? 'test-admin-token'; // local-test dummy only, never a real credential

// --- HTMLRewriter polyfill (real engine, same as scratch/verify-enhance) ---
let HTMLRewriter = null;
for (const base of [
  process.env.HTML_REWRITER_DIR ? path.join(process.env.HTML_REWRITER_DIR, 'package.json') : '/tmp/dh-preview-verify/package.json',
  path.join(REPO, 'storefront', 'package.json'),
]) {
  try {
    const req = createRequire(base);
    ({ HTMLRewriter } = req('@miniflare/html-rewriter'));
    break;
  } catch { /* try next */ }
}
if (!HTMLRewriter) {
  console.error('FAIL setup — @miniflare/html-rewriter not found. Install it per the header comment.');
  process.exit(2);
}
globalThis.HTMLRewriter = HTMLRewriter;

const cartRequire = createRequire(new URL('../cart/package.json', import.meta.url));
const { JSDOM } = cartRequire('jsdom');

const worker = (await import('../../storefront/dist/worker.js')).default;

let pass = 0;
let fail = 0;
const failures = [];
function check(name, cond, extra = '') {
  if (cond) { pass += 1; console.log(`PASS ${name}`); }
  else { fail += 1; failures.push(name); console.log(`FAIL ${name}${extra ? ` — ${extra}` : ''}`); }
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// --- In-memory KV stub (SETTINGS) ------------------------------------------
const kv = new Map();
const env = {
  SETTINGS: {
    async get(key, type) {
      const v = kv.get(key);
      if (v === undefined) return null;
      return type === 'json' ? JSON.parse(v) : v;
    },
    async put(key, value) { kv.set(key, typeof value === 'string' ? value : JSON.stringify(value)); },
    async delete(key) { kv.delete(key); },
  },
  ADMIN_TOKEN,
  LDD_SAFE_MODE: '0',
};

// --- Stub origin (MyDesigns) -------------------------------------------------
const originPaths = [];
const FIXTURE = `<!doctype html><html><head><title>DramaHusky — Test Store</title></head><body>
<header><nav><div class="ml-auto hidden items-center gap-1 sm:flex"><a href="/about">About</a></div></nav></header>
<main><h1>Test Store</h1>
<a href="/products/escape-artist-husky-tee-5515361"><img src="/x.jpg" alt="Escape Artist Husky Tee"></a>
<button>Add to Cart</button>
<a href="/checkout">Checkout</a>
<a href="/collections">Collections</a>
</main></body></html>`;
const realFetch = globalThis.fetch;
globalThis.fetch = async (input) => {
  const u = new URL(typeof input === 'string' ? input : input.url);
  originPaths.push(u.pathname);
  return new Response(FIXTURE, { status: 200, headers: { 'content-type': 'text/html; charset=utf-8' } });
};

// --- Seed published config ----------------------------------------------------
const { storefrontDefaults } = await import('../../shared/config-schema.js');
const { normalizeCart } = await import('../../shared/cart-schema.js');
const published = {
  ...storefrontDefaults,
  enabled: true,
  banner: true,
  countdown: true,
  deadline: '2027-12-07T23:59:00-06:00',
  message: 'Published message',
  neonAccent: '#00FF00',
  bannerHeight: 150,
  shopFavorites: true,
  shopStickyPurchase: false, // keep the jsdom page quiet (no /products fetch)
  cart: normalizeCart({}), // full normalized cart so draft-state tests see modalCopy
};
await env.SETTINGS.put('config', JSON.stringify(published));

async function req(path, { method = 'GET', headers = {}, body = null } = {}) {
  return worker.fetch(new Request(ORIGIN + path, { method, headers, body }), env, {});
}
function cookieFrom(res) {
  const set = res.headers.get('set-cookie') || '';
  const m = set.match(/dh-preview=([^;]+)/);
  return m ? `dh-preview=${m[1]}` : '';
}

console.log('--- A. Worker / session ---');

// 1. No session -> 401.
let r = await req('/ldd-preview/');
check('A1 preview without session -> 401', r.status === 401, `got ${r.status}`);

// 2. Session create without Bearer -> 401.
r = await req('/ldd-preview/session', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ draft: {} }) });
check('A2 session create without Bearer -> 401', r.status === 401, `got ${r.status}`);

// 3. Create a draft session.
const DRAFT = { neonAccent: '#FF0000', message: 'Draft message', bannerHeight: 120 };
r = await req('/ldd-preview/session', {
  method: 'POST',
  headers: { authorization: `Bearer ${ADMIN_TOKEN}`, 'content-type': 'application/json' },
  body: JSON.stringify({ draft: DRAFT }),
});
check('A3 session create with Bearer -> 200', r.status === 200, `got ${r.status}`);
const sessionBody = await r.json().catch(() => ({}));
check('A3 session body has token + expiresAt', typeof sessionBody.token === 'string' && sessionBody.token.includes('.') && typeof sessionBody.expiresAt === 'number', JSON.stringify(sessionBody).slice(0, 120));
const setCookie = r.headers.get('set-cookie') || '';
check('A3 Set-Cookie is HttpOnly + SameSite=Strict + Path=/ldd-preview', /HttpOnly/.test(setCookie) && /SameSite=Strict/.test(setCookie) && /Path=\/ldd-preview/.test(setCookie), setCookie);
check('A3 no token in a URL (token is cookie/body only)', !setCookie.includes('?token='));
const draftCookie = cookieFrom({ headers: r.headers });
check('A3 cookie present', draftCookie.startsWith('dh-preview='), draftCookie.slice(0, 40));
const previewKeys = [...kv.keys()].filter((k) => k.startsWith('preview:'));
check('A3 session stored under preview: key (not config)', previewKeys.length === 1, previewKeys.join(','));
const storedSession = JSON.parse(kv.get(previewKeys[0]));
check('A3 stored session config has draft values', storedSession.config.neonAccent === '#FF0000' && storedSession.config.message === 'Draft message', JSON.stringify(storedSession.config).slice(0, 160));
check('A3 stored session mode is draft', storedSession.mode === 'draft');

// Published config untouched by the session create.
const publishedAfter = JSON.parse(kv.get('config'));
check('A4 published KV config untouched by preview session', publishedAfter.neonAccent === '#00FF00' && publishedAfter.message === 'Published message');

// 4. Render the preview with the draft.
r = await req('/ldd-preview/', { headers: { cookie: draftCookie } });
check('A5 preview render -> 200', r.status === 200, `got ${r.status}`);
check('A5 cache-control is private, no-store', (r.headers.get('cache-control') || '').includes('no-store') && (r.headers.get('cache-control') || '').includes('private'), r.headers.get('cache-control'));
check('A5 x-robots-tag noindex, nofollow', r.headers.get('x-robots-tag') === 'noindex, nofollow', r.headers.get('x-robots-tag'));
check('A5 CSP frame-ancestors self (same-origin framing only)', r.headers.get('content-security-policy') === "frame-ancestors 'self'", r.headers.get('content-security-policy'));
const previewHtml = await r.text();
check('A5 draft neonAccent in preview HTML', previewHtml.includes('#FF0000'), 'draft value missing');
check('A5 draft message in preview HTML', previewHtml.includes('Draft message'), 'draft message missing');
check('A5 real marketing client.js NOT injected in preview', !previewHtml.includes('/ldd-marketing/client.js'), 'real client present');
check('A5 marketing stub injected instead', previewHtml.includes('__dhMarketing') && previewHtml.includes('1.8.0-preview'), 'stub missing');
check('A5 preview bridge injected (__DH_PREVIEW)', previewHtml.includes('__DH_PREVIEW'), 'bridge missing');
check('A5 meta robots noindex present', previewHtml.includes('<meta name="robots" content="noindex,nofollow">'), 'meta missing');
check('A5 cart slot reserved in preview', previewHtml.includes('data-dh-cart-slot'), 'slot missing');

// 5. Published settings endpoint still returns published values.
r = await req('/ldd-control/settings', { headers: { authorization: `Bearer ${ADMIN_TOKEN}` } });
const settingsBack = await r.json().catch(() => ({}));
check('A6 /ldd-control/settings still returns published config', settingsBack.neonAccent === '#00FF00' && settingsBack.message === 'Published message', `neonAccent=${settingsBack.neonAccent}`);

// 6. Draft persists across preview navigation.
r = await req('/ldd-preview/collections/test-tee', { headers: { cookie: draftCookie } });
check('A7 second preview page -> 200', r.status === 200, `got ${r.status}`);
check('A7 origin fetched for the navigated path', originPaths.includes('/collections/test-tee'), originPaths.join(','));
const navHtml = await r.text();
check('A7 draft still applied after navigation', navHtml.includes('#FF0000') && navHtml.includes('Draft message'), 'draft lost on navigate');

// 7. Protected paths are 403 in preview.
r = await req('/ldd-preview/checkout', { headers: { cookie: draftCookie } });
check('A8 /ldd-preview/checkout -> 403', r.status === 403, `got ${r.status}`);
r = await req('/ldd-preview/cart', { headers: { cookie: draftCookie } });
check('A8 /ldd-preview/cart -> 404 (native /cart is a 404; never rendered)', r.status === 404, `got ${r.status}`);

// 8. Passthrough extensions are not previewable.
r = await req('/ldd-preview/meta-feed.csv', { headers: { cookie: draftCookie } });
check('A9 /ldd-preview/meta-feed.csv -> 404', r.status === 404, `got ${r.status}`);

// 9. A token in the URL does NOT authenticate (no secrets in client URLs).
r = await req(`/ldd-preview/?token=${encodeURIComponent(sessionBody.token)}`);
check('A10 token in query string does not authenticate -> 401', r.status === 401, `got ${r.status}`);

// 10. Tampered cookie -> 401.
r = await req('/ldd-preview/', { headers: { cookie: 'dh-preview=deadbeef.00' } });
check('A11 tampered cookie -> 401', r.status === 401, `got ${r.status}`);

// 11. Modes: original renders defaults, published renders published.
r = await req('/ldd-preview/session', {
  method: 'POST',
  headers: { authorization: `Bearer ${ADMIN_TOKEN}`, 'content-type': 'application/json' },
  body: JSON.stringify({ mode: 'original' }),
});
const origCookie = cookieFrom({ headers: r.headers });
r = await req('/ldd-preview/', { headers: { cookie: origCookie } });
const origHtml = await r.text();
check('A12 original mode renders default neonAccent', origHtml.includes('#C6FF00') && !origHtml.includes('#FF0000') && !origHtml.includes('#00FF00'), 'original mode wrong');
r = await req('/ldd-preview/session', {
  method: 'POST',
  headers: { authorization: `Bearer ${ADMIN_TOKEN}`, 'content-type': 'application/json' },
  body: JSON.stringify({ mode: 'published' }),
});
const pubCookie = cookieFrom({ headers: r.headers });
r = await req('/ldd-preview/', { headers: { cookie: pubCookie } });
const pubHtml = await r.text();
check('A12 published mode renders published neonAccent', pubHtml.includes('#00FF00') && !pubHtml.includes('#FF0000'), 'published mode wrong');

// 12. Draft validation: unknown keys dropped, bad colors/clamps normalized.
r = await req('/ldd-preview/session', {
  method: 'POST',
  headers: { authorization: `Bearer ${ADMIN_TOKEN}`, 'content-type': 'application/json' },
  body: JSON.stringify({ draft: { neonAccent: 'not-a-color', bannerHeight: 999, unknownKey: 'x' } }),
});
const badCookie = cookieFrom({ headers: r.headers });
r = await req('/ldd-preview/', { headers: { cookie: badCookie } });
const badHtml = await r.text();
const cfgMatch = badHtml.match(/window\.__DH_CONFIG=(\{.*?\});<\/script>/s);
let badCfg = null;
try { badCfg = cfgMatch ? JSON.parse(cfgMatch[1]) : null; } catch { badCfg = null; }
check('A13 bad draft color falls back to default', badCfg && badCfg.neonAccent === '#C6FF00', `neonAccent=${badCfg && badCfg.neonAccent}`);
check('A13 bannerHeight clamped to 160', badCfg && badCfg.bannerHeight === 160, `bannerHeight=${badCfg && badCfg.bannerHeight}`);
check('A13 unknown draft key dropped', badCfg && !('unknownKey' in badCfg), 'unknownKey present');

// 13. Revoke: DELETE session -> subsequent render 401.
r = await req('/ldd-preview/session', { method: 'DELETE', headers: { authorization: `Bearer ${ADMIN_TOKEN}`, cookie: badCookie } });
check('A14 session DELETE -> 200', r.status === 200, `got ${r.status}`);
r = await req('/ldd-preview/', { headers: { cookie: badCookie } });
check('A14 revoked session -> 401', r.status === 401, `got ${r.status}`);

// 14. Production route unaffected by preview (no leaked headers/tags).
r = await req('/');
const prodHtml = await r.text();
check('A15 production / still serves marketing client.js', prodHtml.includes('/ldd-marketing/client.js'), 'production client tag missing');
check('A15 production / has no x-robots-tag', r.headers.get('x-robots-tag') === null, r.headers.get('x-robots-tag'));
check('A15 production / has no preview CSP', r.headers.get('content-security-policy') === null, r.headers.get('content-security-policy'));

console.log('--- B. jsdom isolation (built preview page) ---');

// Fresh draft session for the jsdom page (A14 revoked the last one).
r = await req('/ldd-preview/session', {
  method: 'POST',
  headers: { authorization: `Bearer ${ADMIN_TOKEN}`, 'content-type': 'application/json' },
  body: JSON.stringify({ draft: DRAFT }),
});
const jsdomCookie = cookieFrom({ headers: r.headers });
r = await req('/ldd-preview/', { headers: { cookie: jsdomCookie } });
const jsdomHtml = await r.text();
check('B0 jsdom preview page fetched (200)', r.status === 200, `got ${r.status}`);

const networkCalls = [];
const dom = new JSDOM(jsdomHtml, {
  url: ORIGIN + '/ldd-preview/',
  runScripts: 'dangerously',
  pretendToBeVisual: true,
  beforeParse(window) {
    // Capture the REAL storage methods before the bridge patches them.
    const proto = Object.getPrototypeOf(window.localStorage);
    window.__origGet = proto.getItem.bind(window.localStorage);
    window.__origSet = proto.setItem.bind(window.localStorage);
    // Seed a REAL populated cart before the bridge loads: the preview must
    // never read or mutate this value.
    window.__origSet('store_cart', JSON.stringify([{ publicationId: 1, itemId: null, quantity: 1, price: 1000 }]));
    window.__origSet('ldd-shop-v2-favorites', JSON.stringify(['/products/seeded-tee']));
    // matchMedia (jsdom gap — the bundle's beans/backTop clients need it).
    window.matchMedia = (q) => ({
      matches: false, media: q,
      addEventListener() {}, removeEventListener() {},
      addListener() {}, removeListener() {},
    });
    // Network spies: every fetch/sendBeacon is recorded.
    window.fetch = async (input, init = {}) => {
      const url = typeof input === 'string' ? input : input.url;
      networkCalls.push({ kind: 'fetch', url: String(url), method: (init.method || 'GET').toUpperCase() });
      return new window.Response('{}', { status: 200, headers: { 'content-type': 'application/json' } });
    };
    try {
      window.navigator.sendBeacon = (url) => {
        networkCalls.push({ kind: 'sendBeacon', url: String(url) });
        return true;
      };
    } catch { /* sendBeacon may be read-only; the fetch spy covers the suite */ }
  },
});
const { window } = dom;
const marketingCalls = () => networkCalls.filter((c) => String(c.url).includes('/ldd-marketing/'));

const watchdog = setTimeout(() => {
  console.log('FAIL B watchdog — jsdom page did not settle in 20s (bundle hang?)');
  process.exit(1);
}, 20000);

await sleep(600); // let the bundle boot (banner, cart, favorites, dark mode)
clearTimeout(watchdog);

check('B1 preview flag set by bridge', window.__DH_PREVIEW === true);
check('B2 preview handle present', !!window.__dhPreview);
check('B3 no marketing network calls on load', marketingCalls().length === 0, JSON.stringify(marketingCalls()));
check('B4 banner rendered from draft config', !!window.document.querySelector('#ldd-banner'), 'no #ldd-banner');
check('B4 banner shows draft message', (window.document.querySelector('#ldd-banner') || {}).textContent.includes('Draft message'), (window.document.querySelector('#ldd-banner') || {}).textContent);
check('B5 cart slot + View Cart button mounted', !!window.document.querySelector('#dh-view-cart'), 'no #dh-view-cart');
check('B5 real store_cart untouched by boot', window.__origGet('store_cart') === JSON.stringify([{ publicationId: 1, itemId: null, quantity: 1, price: 1000 }]), window.__origGet('store_cart'));
check('B5 isolated store_cart is the simulated empty cart', window.localStorage.getItem('store_cart') === '[]', window.localStorage.getItem('store_cart'));

// Favorite click: no analytics POST, isolated favorites only.
const heart = window.document.querySelector('.ldd-favorite-btn');
check('B6 favorite heart button mounted', !!heart, 'no .ldd-favorite-btn');
if (heart) {
  heart.dispatchEvent(new window.MouseEvent('click', { bubbles: true, cancelable: true }));
  await sleep(300);
  check('B6 favorite click emits NO /ldd-marketing/event call', marketingCalls().length === 0, JSON.stringify(marketingCalls()));
  const blockedFetch = (window.__dhPreview.blocked || []).find((b) => b.url && b.url.includes('/ldd-marketing/event'));
  check('B6 favorite analytics POST was intercepted + logged', !!blockedFetch, JSON.stringify(window.__dhPreview.blocked));
  check('B6 isolated favorites updated in preview storage', (window.localStorage.getItem('ldd-shop-v2-favorites') || '').includes('escape-artist-husky-tee'), window.localStorage.getItem('ldd-shop-v2-favorites'));
  check('B6 real favorites untouched', window.__origGet('ldd-shop-v2-favorites') === JSON.stringify(['/products/seeded-tee']), window.__origGet('ldd-shop-v2-favorites'));
}

// Add to Cart click: simulated, no navigation, no real cart write.
const addBtn = [...window.document.querySelectorAll('button')].find((b) => /^add to cart$/i.test((b.textContent || '').trim()));
check('B7 Add to Cart button present', !!addBtn, 'no Add to Cart button');
if (addBtn) {
  const beforeHref = window.location.href;
  addBtn.dispatchEvent(new window.MouseEvent('click', { bubbles: true, cancelable: true }));
  await sleep(200);
  check('B7 Add to Cart did not navigate', window.location.href === beforeHref, window.location.href);
  check('B7 Add to Cart made no /cart or marketing calls', !networkCalls.some((c) => String(c.url).includes('/cart') || String(c.url).includes('/ldd-marketing/')), JSON.stringify(networkCalls));
  check('B7 simulated cart is now populated', (() => { try { return JSON.parse(window.localStorage.getItem('store_cart') || '[]').length === 1; } catch { return false; } })(), window.localStorage.getItem('store_cart'));
  check('B7 real store_cart still the seeded value', window.__origGet('store_cart') === JSON.stringify([{ publicationId: 1, itemId: null, quantity: 1, price: 1000 }]), window.__origGet('store_cart'));
  check('B7 cart-add block logged', (window.__dhPreview.blocked || []).some((b) => b.kind === 'cart-add'), JSON.stringify(window.__dhPreview.blocked));
}

// Checkout link click: blocked, no navigation.
const checkoutLink = window.document.querySelector('a[href="/checkout"]');
check('B8 checkout link present', !!checkoutLink);
if (checkoutLink) {
  const beforeHref = window.location.href;
  checkoutLink.dispatchEvent(new window.MouseEvent('click', { bubbles: true, cancelable: true }));
  await sleep(100);
  check('B8 checkout click did not navigate', window.location.href === beforeHref, window.location.href);
  check('B8 protected-nav block logged', (window.__dhPreview.blocked || []).some((b) => b.kind === 'protected-nav'), JSON.stringify(window.__dhPreview.blocked));
}

// Simulated cart states via the bridge handle.
window.__dhPreview.setCartState('empty');
check('B9 setCartState(empty) -> isolated store_cart []', window.localStorage.getItem('store_cart') === '[]');
window.__dhPreview.setCartState('populated');
check('B9 setCartState(populated) -> isolated store_cart has 1 item', (() => { try { return JSON.parse(window.localStorage.getItem('store_cart')).length === 1; } catch { return false; } })());
let threwUnknown = false;
window.__dhPreview.setCartState('unknown');
try { window.localStorage.getItem('store_cart'); } catch { threwUnknown = true; }
check('B9 setCartState(unknown) -> store_cart read throws (unknown state)', threwUnknown);
window.__dhPreview.setCartState('empty');

// Click-to-edit: clicking the banner selects it.
const bannerEl = window.document.querySelector('#ldd-banner');
if (bannerEl) {
  bannerEl.dispatchEvent(new window.MouseEvent('click', { bubbles: true, cancelable: true }));
  await sleep(100);
  check('B10 click-to-edit selects the banner', bannerEl.classList.contains('dh-preview-selected'), bannerEl.className);
}

// View Cart with simulated empty cart (edit mode off first).
window.dispatchEvent(new window.MessageEvent('message', {
  origin: ORIGIN,
  data: { type: 'dh-preview:edit-mode', enabled: false },
}));
await sleep(100);
const viewCartBtn = window.document.querySelector('#dh-view-cart');
if (viewCartBtn) {
  viewCartBtn.dispatchEvent(new window.MouseEvent('click', { bubbles: true, cancelable: true }));
  await sleep(200);
  const modal = window.document.querySelector('#dh-empty-cart');
  check('B11 View Cart (simulated empty) opens empty-cart modal in preview', !!modal, 'no modal');
  if (modal) {
    check('B11 modal has the Beans copy', modal.textContent.includes('Whoa! You gotta add a shirt to pay for my treats!'), modal.textContent.slice(0, 120));
  }
}
check('B11 no marketing calls after all interactions', marketingCalls().length === 0, JSON.stringify(marketingCalls()));

// Animation replay via postMessage (validated origin + schema).
let replayThrew = false;
try {
  window.dispatchEvent(new window.MessageEvent('message', { origin: ORIGIN, data: { type: 'dh-preview:replay' } }));
} catch { replayThrew = true; }
check('B12 dh-preview:replay message handled without error', !replayThrew);
check('B12 replay freeze class released after replay', !window.document.documentElement.classList.contains('dh-preview-freeze'));

// Malformed / cross-origin messages are dropped.
let badMsgThrew = false;
try {
  window.dispatchEvent(new window.MessageEvent('message', { origin: 'https://evil.example', data: { type: 'dh-preview:cart-state', state: 'populated' } }));
  window.dispatchEvent(new window.MessageEvent('message', { origin: ORIGIN, data: { type: 'dh-preview:cart-state', state: 'hacked' } }));
} catch { badMsgThrew = true; }
check('B13 bad messages dropped without error', !badMsgThrew);
check('B13 cross-origin cart-state did not change simulated cart', window.localStorage.getItem('store_cart') === '[]', window.localStorage.getItem('store_cart'));

dom.window.close();

console.log('--- C. Pane + protocol unit tests ---');

// C1. Message protocol validation.
const { validatePreviewMessage } = await import('../../shared/preview-protocol.js');
check('C1 valid apply passes', !!validatePreviewMessage({ type: 'dh-preview:apply', draftVersion: 3 }));
check('C1 valid navigate passes', !!validatePreviewMessage({ type: 'dh-preview:navigate', path: '/collections/x' }));
check('C1 navigate to /checkout rejected', validatePreviewMessage({ type: 'dh-preview:navigate', path: '/checkout' }) === null);
check('C1 bad theme rejected', validatePreviewMessage({ type: 'dh-preview:theme', theme: 'neon' }) === null);
check('C1 unknown type rejected', validatePreviewMessage({ type: 'dh-preview:explode' }) === null);
check('C1 non-object rejected', validatePreviewMessage('dh-preview:ping') === null);
check('C1 valid selected passes', !!validatePreviewMessage({ type: 'dh-preview:selected', component: 'banner', label: 'Banner', keys: ['banner'] }));

// C2. Click map.
const { matchClickTarget } = await import('../../shared/click-map.js');
const mapDom = new JSDOM(`<!doctype html><body>
<div id="ldd-banner"><div class="ldd-banner-message">Hi</div><div class="ldd-countdown"><span class="ldd-countdown-tile">01</span></div></div>
<div id="ldd-v2"><div class="dock"><button class="beans">Beans</button></div></div>
<a href="/products/x"><img src="/x.jpg"></a>
<button id="dh-view-cart">View Cart</button>
<nav><a href="/">Home</a></nav>
</body>`);
const mdoc = mapDom.window.document;
check('C2 countdown tile maps to countdown', matchClickTarget(mdoc.querySelector('.ldd-countdown-tile'))?.component === 'countdown');
check('C2 banner message maps to banner', matchClickTarget(mdoc.querySelector('.ldd-banner-message'))?.component === 'banner');
check('C2 Beans maps to beans', matchClickTarget(mdoc.querySelector('.beans'))?.component === 'beans');
check('C2 product link maps to product-card', matchClickTarget(mdoc.querySelector('a[href^="/products/"] img'))?.component === 'product-card');
check('C2 View Cart maps to cart (not generic button)', matchClickTarget(mdoc.querySelector('#dh-view-cart'))?.component === 'cart');
check('C2 nav link maps to nav', matchClickTarget(mdoc.querySelector('nav a'))?.component === 'nav');
check('C2 unmapped element returns null', matchClickTarget(mdoc.querySelector('body')) === null);
mapDom.window.close();

// C3. Draft state: undo/redo/reset/dirty.
const { createDraftState } = await import('../../admin/live-preview/draft-state.js');
const ds = createDraftState({ original: storefrontDefaults, published });
check('C3 draft starts clean', ds.dirty === false && ds.changedCount === 0);
ds.set('neonAccent', '#123456');
check('C3 set() marks dirty with 1 change', ds.dirty === true && ds.changedCount === 1);
ds.set('cart.modalCopy', 'New copy');
check('C3 dotted cart path works', ds.get('cart.modalCopy') === 'New copy' && ds.changedCount === 2);
check('C3 undo reverts one step', ds.undo() === true && ds.get('cart.modalCopy') === 'Whoa! You gotta add a shirt to pay for my treats!');
check('C3 redo reapplies', ds.redo() === true && ds.get('cart.modalCopy') === 'New copy');
check('C3 undo twice returns to clean', ds.undo() === true && ds.undo() === true && ds.dirty === false);
check('C3 undo at bottom returns false', ds.undo() === false);
ds.set('bannerHeight', 111);
check('C3 resetToPublished clears dirty', ds.resetToPublished() === true && ds.dirty === false);
ds.set('bannerHeight', 111);
check('C3 resetToOriginal changes draft to defaults', ds.resetToOriginal() === true && ds.get('bannerHeight') === 150 && ds.get('neonAccent') === '#C6FF00');

// C4. Pane: viewport switching, fullscreen, resize, undo badge.
const paneDom = new JSDOM('<!doctype html><body><div id="host"></div></body>', { url: ORIGIN + '/ldd-control' });
globalThis.window = paneDom.window;
globalThis.document = paneDom.window.document;
globalThis.HTMLElement = paneDom.window.HTMLElement;
const { mountLivePreview } = await import('../../admin/live-preview/preview-pane.js');
const ds2 = createDraftState({ original: storefrontDefaults, published });
let sessionCalls = 0;
const pane = mountLivePreview(paneDom.window.document.getElementById('host'), {
  draftState: ds2,
  createSession: async () => { sessionCalls += 1; return { expiresAt: Date.now() + 900000 }; },
  onPublish: async (draft) => draft,
});
const host = paneDom.window.document.getElementById('host');
const frame = host.querySelector('.dh-lp-frame');
check('C4 pane mounted with iframe', !!host.querySelector('iframe'));
check('C4 pane starts desktop (full-width frame)', pane.getState().viewport === 'desktop' && frame.style.width === '');
const tabletBtn = [...host.querySelectorAll('button')].find((b) => b.textContent === 'Tablet');
tabletBtn.dispatchEvent(new paneDom.window.MouseEvent('click', { bubbles: true }));
check('C4 tablet preset sets frame width 768px', pane.getState().viewport === 'tablet' && frame.style.width === '768px', frame.style.width);
const mobileBtn = [...host.querySelectorAll('button')].find((b) => b.textContent === 'Mobile');
mobileBtn.dispatchEvent(new paneDom.window.MouseEvent('click', { bubbles: true }));
check('C4 mobile preset sets frame width 390px', pane.getState().viewport === 'mobile' && frame.style.width === '390px', frame.style.width);
const desktopBtn = [...host.querySelectorAll('button')].find((b) => b.textContent === 'Desktop');
desktopBtn.dispatchEvent(new paneDom.window.MouseEvent('click', { bubbles: true }));
check('C4 desktop preset clears frame width', pane.getState().viewport === 'desktop' && frame.style.width === '');
const fsBtn = [...host.querySelectorAll('button')].find((b) => b.textContent === 'Fullscreen');
fsBtn.dispatchEvent(new paneDom.window.MouseEvent('click', { bubbles: true }));
check('C4 fullscreen toggles class + state', pane.getState().fullscreen === true && pane.el.classList.contains('dh-lp-fullscreen'));
fsBtn.dispatchEvent(new paneDom.window.MouseEvent('click', { bubbles: true }));
check('C4 fullscreen toggles off', pane.getState().fullscreen === false && !pane.el.classList.contains('dh-lp-fullscreen'));
// Resize handle drag.
pane.el.getBoundingClientRect = () => ({ left: 500, width: 600, right: 1100, top: 0, bottom: 600, height: 600, x: 500, y: 0 });
const handle = host.querySelector('.dh-lp-resize-handle');
handle.dispatchEvent(new paneDom.window.MouseEvent('pointerdown', { bubbles: true, clientX: 500 }));
handle.dispatchEvent(new paneDom.window.MouseEvent('pointermove', { bubbles: true, clientX: 400 }));
check('C4 resize handle widens pane (600 -> 700px)', pane.el.style.width === '700px', pane.el.style.width);
handle.dispatchEvent(new paneDom.window.MouseEvent('pointerup', { bubbles: true }));
// Undo/redo badge.
ds2.set('neonAccent', '#111111');
check('C4 dirty badge shows 1 unsaved setting', host.querySelector('.dh-lp-dirty').textContent.includes('Unsaved changes (1 setting)'), host.querySelector('.dh-lp-dirty').textContent);
const undoBtn = [...host.querySelectorAll('button')].find((b) => b.textContent === 'Undo');
undoBtn.dispatchEvent(new paneDom.window.MouseEvent('click', { bubbles: true }));
check('C4 undo clears the badge', host.querySelector('.dh-lp-dirty').textContent.includes('All changes saved'), host.querySelector('.dh-lp-dirty').textContent);
check('C4 session created on mount', sessionCalls >= 1, `calls=${sessionCalls}`);
pane.destroy();
check('C4 destroy removes pane', !paneDom.window.document.getElementById('host').querySelector('.dh-live-preview'));
paneDom.window.close();

globalThis.fetch = realFetch;

console.log(`\n${pass} PASS, ${fail} FAIL${failures.length ? ` — failed: ${failures.join(', ')}` : ''}`);
process.exit(fail ? 1 : 0);
