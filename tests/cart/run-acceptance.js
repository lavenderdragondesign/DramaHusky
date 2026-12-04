// tests/cart/run-acceptance.js
// View Cart acceptance runner (v1.5 matrix) — jsdom edition.
// Starts the mock origin + harness worker on ephemeral ports, then drives
// each matrix cell in a fresh jsdom window per case.
//
// HONEST LIMITATIONS (jsdom, recorded here and in docs/cart-acceptance.md):
//  - jsdom does NOT execute <script type="module">. The harness worker
//    serves the real ESM cart.js + module init (as a real browser would
//    receive it), but the runner loads the SAME served cart.js source and
//    evaluates it in-window with its `export` keywords stripped (a
//    test-only transform, documented below) and calls initCartSlot()
//    exactly as inject.js will. The module file itself is untouched.
//  - jsdom implements HTMLDialogElement but NOT showModal()/close().
//    cart.js falls back to setAttribute('open','') when showModal throws,
//    so the fallback path is what jsdom exercises. Escape is tested by
//    dispatching the 'cancel' event browsers fire on Escape, and close()
//    is simulated by removing the dialog (what the 'close' handler does).
//    Real-browser Escape/focus-trap verification still needs the manual
//    checklist in docs/cart-acceptance.md.
//  - jsdom has no layout engine: mobile viewport, visual jump/CLS and
//    reduced-motion rendering cannot be measured here — those cells are
//    NOT TESTED in this runner (marked as such) and need a real browser.
//  - Keyboard activation: jsdom does not synthesize a click from an
//    Enter/Space keydown on a <button>. The runner verifies the button IS
//    a native <button type="button"> (so browser semantics apply) and
//    that a keyboard-generated click event (detail: 0) opens the modal.
//    A real-browser key press is still on the manual checklist.
//
// Usage (from repo root):
//   node tests/cart/run-acceptance.js [--worker-port 18787] [--origin-port 18080]
// Exit code 0 only if every runnable cell passes.
const http = require('http');
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');
const { JSDOM } = require('jsdom');

const HERE = __dirname;
const CART_JS_PATH = path.join(HERE, '..', '..', 'storefront', 'src', 'clients', 'cart.js');
const CART_SRC = fs.readFileSync(CART_JS_PATH, 'utf8');
// cart.js imports the shared cart schema; jsdom cannot run modules, so the
// runner evals the schema source first (same export-stripping transform)
// and substitutes the import with a destructure (see loadPage).
const CART_SCHEMA_PATH = path.join(HERE, '..', '..', 'shared', 'cart-schema.js');
const CART_SCHEMA_SRC = fs.readFileSync(CART_SCHEMA_PATH, 'utf8');

const args = Object.fromEntries(process.argv.slice(2).map((a) => {
  const m = a.match(/^--([^=]+)=(.+)$/);
  return m ? [m[1], m[2]] : [a.replace(/^--/, ''), true];
}));
const ORIGIN_PORT = Number(args['origin-port'] || 18091);
const WORKER_PORT = Number(args['worker-port'] || 18092);
const BASE = `http://127.0.0.1:${WORKER_PORT}`;

const results = [];
function record(id, name, status, evidence) {
  results.push({ id, name, status, evidence });
  console.log(`[${status}] ${id} ${name} — ${evidence}`);
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function start(cmd, cargs) {
  const p = spawn(cmd, cargs, { stdio: 'ignore' });
  return p;
}
async function waitUp(port, tries = 40) {
  for (let i = 0; i < tries; i++) {
    try {
      await new Promise((resolve, reject) => {
        http.get({ host: '127.0.0.1', port, path: '/' }, (r) => { r.resume(); r.on('end', resolve); }).on('error', reject);
      });
      return true;
    } catch { await sleep(250); }
  }
  return false;
}

// Load a harness-worker page in jsdom, seed localStorage first, eval the
// served cart.js (exports stripped — see header), init the slot.
async function loadPage(pathname, { seedCart = null, query = '' } = {}) {
  const url = `${BASE}${pathname}${query}`;
  const dom = await JSDOM.fromURL(url, {
    resources: 'usable',
    runScripts: 'dangerously',
    pretendToBeVisual: true,
    beforeParse(window) {
      window.__dhTestSeed = seedCart;
      if (seedCart !== null) {
        try { window.localStorage.setItem('store_cart', seedCart); } catch { /* ignore */ }
      }
    },
  });
  const { window } = dom;
  await sleep(600); // let mock-native.js mount + resources settle
  // Test-only transform: cart.js is ESM; jsdom cannot run module scripts.
  // Strip export statements and expose initCartSlot on the window.
  // cart.js imports shared/cart-schema.js — eval the schema first with the
  // same transform, then substitute the import with a destructure.
  const schemaShim = CART_SCHEMA_SRC
    .replace(/^export const /gm, 'const ')
    .replace(/^export function /gm, 'function ')
    .replace(/^export default .*$/m, '')
    .concat('\n;window.__dhCartSchema = { cartDefaults, normalizeCart };');
  window.eval(schemaShim);
  const shim = CART_SRC
    .replace(/^import \{[^}]*\} from '[^']*cart-schema\.js';.*$/m, 'const { cartDefaults, normalizeCart } = window.__dhCartSchema;')
    .replace(/^export const /gm, 'const ')
    .replace(/^export function /gm, 'function ')
    .replace(/^export default initCartSlot;.*$/m, '')
    .concat('\n;window.initCartSlot = initCartSlot; window.__dhCartNS = { resolveCartState, readNativeCartItems, normalizeCartConfig, DEFAULT_CART_CONFIG };');
  window.eval(shim);
  return dom;
}

async function main() {
  const origin = start('node', [path.join(HERE, 'harness', 'mock-origin', 'server.js'), String(ORIGIN_PORT)]);
  const worker = start('node', [path.join(HERE, 'harness', 'worker', 'worker.js'), String(WORKER_PORT), String(ORIGIN_PORT)]);
  try {
    if (!(await waitUp(WORKER_PORT))) throw new Error('harness worker did not come up');

    // --- C1 hard refresh, empty cart, homepage -------------------------
    {
      const dom = await loadPage('/');
      const d = dom.window.document;
      const handle = dom.window.initCartSlot({});
      const btn = d.getElementById('dh-view-cart');
      const slot = d.querySelector('[data-dh-cart-slot]');
      const ok = handle.status === 'mounted' && !!btn && btn.tagName === 'BUTTON'
        && d.querySelectorAll('#dh-view-cart').length === 1
        && slot.hasAttribute('data-dh-cart-init') && btn.hasAttribute('data-dh-no-anim');
      record('C1', 'hard refresh (empty, home): one button in slot, init marker, no-anim marker',
        ok ? 'PASS' : 'FAIL', `status=${handle.status} buttons=${d.querySelectorAll('#dh-view-cart').length}`);
      dom.window.close();
    }

    // --- C2 empty click -> modal, NO navigation ------------------------
    {
      const dom = await loadPage('/');
      const d = dom.window.document;
      dom.window.initCartSlot({});
      const before = dom.window.location.href;
      d.getElementById('dh-view-cart').click();
      await sleep(100);
      const modal = d.getElementById('dh-empty-cart');
      const img = modal && modal.querySelector('img');
      const ok = !!modal && modal.getAttribute('open') !== null
        && modal.textContent.includes('Whoa! You gotta add a shirt to pay for my treats!')
        && img && img.getAttribute('src') === '/__ldd/beans.png'
        && dom.window.location.href === before
        && !dom.window.__nativeCartOpened;
      record('C2', 'empty click -> modal (NOT /cart navigation)', ok ? 'PASS' : 'FAIL',
        `modal=${!!modal} url=${dom.window.location.href} nativeOpened=${!!dom.window.__nativeCartOpened}`);
      dom.window.close();
    }

    // --- C3 populated click -> native drawer, no modal -----------------
    {
      const seed = JSON.stringify([{ publicationId: 5515365, itemId: null, quantity: 2, price: 1999 }]);
      const dom = await loadPage('/', { seedCart: seed });
      const d = dom.window.document;
      dom.window.initCartSlot({});
      await sleep(300);
      const badge = d.querySelector('#dh-view-cart .dh-cart-badge');
      d.getElementById('dh-view-cart').click();
      await sleep(100);
      const ok = dom.window.__nativeCartOpened === true
        && !!d.getElementById('native-cart-drawer')
        && !d.getElementById('dh-empty-cart')
        && badge && !badge.hidden && badge.textContent === '2';
      record('C3', 'populated click -> native drawer, badge=2, no modal', ok ? 'PASS' : 'FAIL',
        `nativeOpened=${!!dom.window.__nativeCartOpened} drawer=${!!d.getElementById('native-cart-drawer')} badge=${badge && badge.textContent}`);
      dom.window.close();
    }

    // --- C4 add item -> badge sync; remove -> badge hides --------------
    {
      const dom = await loadPage('/products/aroo-means-no-tee-5515365');
      const d = dom.window.document;
      const handle = dom.window.initCartSlot({});
      const addBtn = [...d.querySelectorAll('button')].find((b) => /^\s*add to cart\s*$/i.test(b.textContent || ''));
      addBtn.click();
      await sleep(300);
      handle.refresh();
      const badge = d.querySelector('#dh-view-cart .dh-cart-badge');
      const afterAdd = badge && !badge.hidden && badge.textContent === '1';
      // open drawer, remove the item
      d.getElementById('dh-view-cart').click();
      await sleep(100);
      const removeBtn = d.querySelector('[data-remove-index]');
      removeBtn.click();
      await sleep(300);
      handle.refresh();
      const badge2 = d.querySelector('#dh-view-cart .dh-cart-badge');
      const afterRemove = badge2 && badge2.hidden;
      record('C4', 'add -> badge 1; remove -> badge hidden', afterAdd && afterRemove ? 'PASS' : 'FAIL',
        `afterAdd=${afterAdd} (badge=${badge && badge.textContent}) afterRemove=${afterRemove}`);
      dom.window.close();
    }

    // --- C5 pages: collection / product / extra mount ------------------
    for (const [p, label] of [['/collections/all', 'collection'], ['/products/aroo-means-no-tee-5515365', 'product'], ['/about', 'extra']]) {
      const dom = await loadPage(p);
      const d = dom.window.document;
      const handle = dom.window.initCartSlot({});
      record('C5-' + label, `button mounts on ${label} page`, handle.status === 'mounted' && !!d.getElementById('dh-view-cart') ? 'PASS' : 'FAIL', `status=${handle.status}`);
      dom.window.close();
    }

    // --- C6 slow network: delayed HTML, slot reserved before paint -----
    {
      const dom = await loadPage('/?delay=1200');
      const d = dom.window.document;
      // The slot is in the served HTML itself (server-side reservation):
      // verify it exists in the raw served markup, not only after JS.
      const raw = await new Promise((resolve) => http.get(`${BASE}/?delay=0`, (r) => { let s = ''; r.on('data', (c) => { s += c; }); r.on('end', () => resolve(s)); }));
      const slotInRawHtml = raw.includes('data-dh-cart-slot');
      const handle = dom.window.initCartSlot({});
      record('C6', 'slow network: slot present in raw served HTML, button mounts after load',
        slotInRawHtml && handle.status === 'mounted' ? 'PASS' : 'FAIL', `slotInRawHtml=${slotInRawHtml} status=${handle.status}`);
      dom.window.close();
    }

    // --- C7 client navigation: popstate refreshes badge ----------------
    {
      const seed = JSON.stringify([{ publicationId: 5515365, itemId: null, quantity: 3, price: 1999 }]);
      const dom = await loadPage('/', { seedCart: seed });
      const d = dom.window.document;
      const handle = dom.window.initCartSlot({});
      dom.window.dispatchEvent(new dom.window.PopStateEvent('popstate'));
      await sleep(100);
      const badge = d.querySelector('#dh-view-cart .dh-cart-badge');
      record('C7', 'client navigation (popstate) -> badge stays 3', badge && badge.textContent === '3' ? 'PASS' : 'FAIL', `badge=${badge && badge.textContent}`);
      dom.window.close();
    }

    // --- C8 keyboard: native button + keyboard-generated click ---------
    {
      const dom = await loadPage('/');
      const d = dom.window.document;
      dom.window.initCartSlot({});
      const btn = d.getElementById('dh-view-cart');
      const isNativeButton = btn.tagName === 'BUTTON' && btn.getAttribute('type') === 'button';
      // Keyboard-generated clicks arrive as click events with detail 0.
      btn.dispatchEvent(new dom.window.MouseEvent('click', { bubbles: true, cancelable: true }));
      await sleep(100);
      const ok = isNativeButton && !!d.getElementById('dh-empty-cart');
      record('C8', 'keyboard: native <button> + keyboard-style click -> modal (see limitations: jsdom cannot synthesize Enter/Space key activation)',
        ok ? 'PASS' : 'FAIL', `nativeButton=${isNativeButton} modal=${!!d.getElementById('dh-empty-cart')}`);
      dom.window.close();
    }

    // --- C9 Escape (cancel event) closes modal + focus returns ---------
    {
      const dom = await loadPage('/');
      const d = dom.window.document;
      dom.window.initCartSlot({});
      const btn = d.getElementById('dh-view-cart');
      btn.click();
      await sleep(100);
      const modal = d.getElementById('dh-empty-cart');
      const closeBtn = modal && modal.querySelector('.dh-modal-close-x');
      const focusOnOpen = d.activeElement === closeBtn;
      // Browsers fire 'cancel' on Escape for <dialog>; jsdom does not, so
      // dispatch it (see header limitations). cart.js relies on the native
      // cancel/close flow, not a custom keydown handler.
      modal.dispatchEvent(new dom.window.Event('cancel', { bubbles: false, cancelable: true }));
      modal.removeAttribute('open'); // jsdom fallback: no native close()
      modal.dispatchEvent(new dom.window.Event('close'));
      await sleep(50);
      const closed = !d.getElementById('dh-empty-cart');
      const focusReturned = d.activeElement === btn;
      record('C9', 'Escape (cancel) closes modal, focus returns to View Cart',
        closed && focusOnOpen && focusReturned ? 'PASS' : 'FAIL',
        `closed=${closed} focusOnOpen=${focusOnOpen} focusReturned=${focusReturned}`);
      dom.window.close();
    }

    // --- C10 focus trap: Tab wraps inside modal -------------------------
    {
      const dom = await loadPage('/');
      const d = dom.window.document;
      dom.window.initCartSlot({});
      d.getElementById('dh-view-cart').click();
      await sleep(100);
      const modal = d.getElementById('dh-empty-cart');
      const shop = modal.querySelector('.dh-modal-shop');
      const closeBtn = modal.querySelector('.dh-modal-close-x');
      shop.focus();
      modal.dispatchEvent(new dom.window.KeyboardEvent('keydown', { key: 'Tab', bubbles: true }));
      const wrapped = d.activeElement === closeBtn;
      record('C10', 'focus trap: Tab from last focusable wraps to first', wrapped ? 'PASS' : 'FAIL', `activeElement=${d.activeElement && d.activeElement.className}`);
      dom.window.close();
    }

    // --- C11 unknown state: corrupt store_cart -> no modal, no nav -----
    {
      const dom = await loadPage('/', { seedCart: '{not json' });
      const d = dom.window.document;
      const handle = dom.window.initCartSlot({});
      const state = handle.getState();
      d.getElementById('dh-view-cart').click();
      await sleep(100);
      const ok = state.state === 'unknown' && !d.getElementById('dh-empty-cart')
        && dom.window.location.href === `${BASE}/`;
      record('C11', 'unknown (corrupt store_cart) -> no modal, no navigation, native preserved',
        ok ? 'PASS' : 'FAIL', `state=${state.state} reason=${state.reason}`);
      dom.window.close();
    }

    // --- C12 kill switch -------------------------------------------------
    {
      const dom = await loadPage('/', { query: '?cartDisabled=1' });
      const d = dom.window.document;
      const handle = dom.window.initCartSlot({ enabled: false });
      record('C12', 'kill switch cart.enabled=false -> no button, native untouched',
        handle.status === 'disabled' && !d.getElementById('dh-view-cart') ? 'PASS' : 'FAIL', `status=${handle.status}`);
      dom.window.close();
    }

    // --- C13 no slot -> native untouched ---------------------------------
    {
      const dom = await loadPage('/', { query: '?noSlot=1' });
      const d = dom.window.document;
      const handle = dom.window.initCartSlot({});
      record('C13', 'no slot -> module does nothing, native untouched',
        handle.status === 'no-slot' && !d.getElementById('dh-view-cart') ? 'PASS' : 'FAIL', `status=${handle.status}`);
      dom.window.close();
    }

    // --- C14 idempotent init ---------------------------------------------
    {
      const dom = await loadPage('/');
      const d = dom.window.document;
      const h1 = dom.window.initCartSlot({});
      const h2 = dom.window.initCartSlot({});
      record('C14', 'double init -> still one button',
        h1.status === 'mounted' && h2.status === 'already-initialized' && d.querySelectorAll('#dh-view-cart').length === 1 ? 'PASS' : 'FAIL',
        `first=${h1.status} second=${h2.status} buttons=${d.querySelectorAll('#dh-view-cart').length}`);
      dom.window.close();
    }

    // --- C15 static guards: no polling / body observer / /cart nav -------
    {
      const hasInterval = /setInterval\s*\(/.test(CART_SRC);
      const hasBodyObserver = /observe\s*\(\s*document\.body/.test(CART_SRC);
      const hasCartNav = /location\s*(?:\.href)?\s*=\s*['"`]\/cart/.test(CART_SRC) || /href\s*=\s*['"`]\/cart/.test(CART_SRC);
      const hasLocalStorageGuess = /ldd-shop|localStorage\.getItem\('ldd/.test(CART_SRC);
      const ok = !hasInterval && !hasBodyObserver && !hasCartNav && !hasLocalStorageGuess;
      record('C15', 'static guards: no setInterval, no body observer, no /cart navigation, no legacy localStorage keys',
        ok ? 'PASS' : 'FAIL', `setInterval=${hasInterval} bodyObserver=${hasBodyObserver} cartNav=${hasCartNav}`);
    }

    // --- NOT TESTED in jsdom (need a real browser) -----------------------
    record('C16', 'mobile viewport (390px): modal fits, button reachable', 'NOT TESTED', 'jsdom has no layout engine; needs Playwright/manual checklist');
    record('C17', 'reduced-motion: no modal/button animation', 'NOT TESTED', 'jsdom cannot render; CSS rule present in cart.js (prefers-reduced-motion block) — visual check needed');
    record('C18', 'real Enter/Space key press opens modal; real Escape closes it', 'NOT TESTED', 'jsdom cannot synthesize native key activation or dialog cancel; see C8/C9 simulations + manual checklist');
    record('C19', 'animations on/off modes: button excluded from entrance animations in all modes', 'NOT TESTED', 'data-dh-no-anim + CSS verified statically (C1/C15); visual check needs a real browser with animations enabled');
    record('C20', 'zero CLS / no jump on hard refresh + slow network (visual)', 'NOT TESTED', 'slot reservation is server-side in raw HTML (C6) but layout shift needs a real browser paint measurement');
  } finally {
    origin.kill();
    worker.kill();
  }

  const pass = results.filter((r) => r.status === 'PASS').length;
  const fail = results.filter((r) => r.status === 'FAIL').length;
  const nt = results.filter((r) => r.status === 'NOT TESTED').length;
  console.log(`\n== ${pass} PASS, ${fail} FAIL, ${nt} NOT TESTED ==`);
  process.exit(fail ? 1 : 0);
}

main().catch((e) => { console.error('RUNNER ERROR:', e); process.exit(2); });
