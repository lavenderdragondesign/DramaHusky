// tests/cart/harness/worker/worker.js
// HARNESS-ONLY stand-in for the real storefront Worker (workstream A owns
// storefront/src/*). It proxies the mock MyDesigns origin and performs the
// two server-side jobs the View Cart fix depends on, so the acceptance
// runner can test the real cart.js against a realistic page:
//   1. Reserves the header slot BEFORE first paint: inserts
//      <li data-dh-cart-slot> (with reserved min-width/min-height) into the
//      SSR nav tools area (the `ml-auto ... sm:flex` div that holds
//      About/Contact/Search — the only server-rendered header tools area;
//      live SSR has no cart control there at all).
//   2. Injects the cart client bundle + config before </body>.
// It is NOT a copy of the production worker: no KV, no routes, no admin.
// Usage: node worker.js [port] [mockOriginPort]  (defaults 18787 18080)
//   or via wrangler dev: see wrangler.toml in this folder.
const http = require('http');
const fs = require('fs');
const path = require('path');

const PORT = Number(process.argv[2] || 18787);
const ORIGIN = Number(process.argv[3] || 18080);
const CART_JS = fs.readFileSync(
  path.join(__dirname, '..', '..', '..', '..', 'storefront', 'src', 'clients', 'cart.js'), 'utf8');
// cart.js imports the shared schema; the relative import from /__dh/cart.js
// resolves to /shared/cart-schema.js, so serve the real file there.
const CART_SCHEMA_JS = fs.readFileSync(
  path.join(__dirname, '..', '..', '..', '..', 'shared', 'cart-schema.js'), 'utf8');

const SLOT_HTML = '<li data-dh-cart-slot style="display:inline-flex;align-items:center;min-width:132px;min-height:44px;list-style:none"></li>';

function inject(html, reqUrl) {
  let out = html;
  // 1. Reserve the slot in the SSR nav tools area (before first paint).
  const toolsRe = /(<div class="ml-auto hidden items-center gap-1 sm:flex">)/;
  if (toolsRe.test(out)) out = out.replace(toolsRe, `$1${SLOT_HTML}`);
  // 2. Inject the cart module + init call. Config comes from the seeded
  // settings (see seed-settings.json); ?cartDisabled=1 exercises the kill
  // switch, ?noSlot=1 exercises the no-slot fallback.
  const u = new URL(reqUrl, 'http://localhost');
  const cartCfg = u.searchParams.get('cartDisabled') === '1'
    ? '{ enabled: false }' : '{}';
  const init = `<script type="module">import { initCartSlot } from '/__dh/cart.js';`
    + `window.__dhCart = initCartSlot(${cartCfg});</script>`;
  out = out.replace('</body>', `${init}</body>`);
  if (u.searchParams.get('noSlot') === '1') out = out.replace(SLOT_HTML, '');
  return out;
}

const server = http.createServer((req, res) => {
  if (req.url.startsWith('/__dh/cart.js')) {
    res.writeHead(200, { 'content-type': 'text/javascript' });
    return res.end(CART_JS);
  }
  if (req.url.startsWith('/shared/cart-schema.js')) {
    res.writeHead(200, { 'content-type': 'text/javascript' });
    return res.end(CART_SCHEMA_JS);
  }
  const target = `http://127.0.0.1:${ORIGIN}${req.url}`;
  http.get(target, (up) => {
    const chunks = [];
    up.on('data', (c) => chunks.push(c));
    up.on('end', () => {
      const body = Buffer.concat(chunks).toString('utf8');
      const ct = up.headers['content-type'] || '';
      if (ct.includes('text/html')) {
        res.writeHead(up.statusCode, { 'content-type': ct, 'cache-control': 'private, no-store' });
        res.end(inject(body, req.url));
      } else {
        res.writeHead(up.statusCode, { 'content-type': ct });
        res.end(Buffer.concat(chunks));
      }
    });
  }).on('error', (e) => { res.writeHead(502, { 'content-type': 'text/plain' }); res.end('mock origin unreachable: ' + e.message); });
});

server.listen(PORT, () => console.log(`harness worker listening on http://127.0.0.1:${PORT} -> mock origin :${ORIGIN}`));
module.exports = { server, PORT };
