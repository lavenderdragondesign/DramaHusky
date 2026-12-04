// tests/cart/harness/mock-origin/server.js
// Mock MyDesigns origin: serves approximated SSR storefront HTML for
// homepage, collection, product and extra pages, in the exact shapes found
// live on 2026-12-04:
//  - SSR header has nav links + Search buttons and NO cart control at all
//    (the native cart button is client-rendered by mock-native.js only
//    when store_cart is populated — same as live).
//  - pages include <script src="/assets/mock-native.js"> (the mock Vue app).
//  - ?delay=<ms> on any page delays the HTML response (slow-network tests).
//  - /__ldd/beans.png serves the real repo asset (assets/beans/beans.png).
// Usage: node server.js [port]   (default 18080)
const http = require('http');
const fs = require('fs');
const path = require('path');

const PORT = Number(process.argv[2] || 18080);
const BEANS = path.join(__dirname, '..', '..', '..', '..', 'assets', 'beans', 'beans.png');
const MOCK_NATIVE = fs.readFileSync(path.join(__dirname, 'mock-native.js'), 'utf8');

function page({ title, body, extra = '' }) {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8">`
    + `<meta name="viewport" content="width=device-width,initial-scale=1">`
    + `<title>${title} - DramaHusky</title></head>`
    + `<body class="bg-base-subtle"><div id="init-app">`
    + `<nav class="sticky top-0 z-40 border-b"><div class="relative flex items-stretch px-4 sm:px-6">`
    + `<a href="/" class="flex items-center px-4 text-sm font-medium">Home</a>`
    + `<a href="/products" class="flex items-center px-4 text-sm font-medium">Products</a>`
    + `<div class="ml-auto hidden items-center gap-1 sm:flex">`
    + `<a href="/about" class="px-4 text-sm">About</a>`
    + `<a href="/contact" class="px-4 text-sm">Contact</a>`
    + `<button type="button" aria-label="Search products">Search</button>`
    + `</div></div></nav>`
    + `<main class="grow">${body}</main>`
    + `<footer><p>&copy; DramaHusky. All rights reserved.</p></footer>`
    + `</div>${extra}<script src="/assets/mock-native.js"></script></body></html>`;
}

const PAGES = {
  '/': () => page({ title: 'DramaHusky', body: '<h1 class="sr-only">DramaHusky</h1><section><a href="/collections/all">Shop all</a></section><a href="/products/aroo-means-no-tee-5515365">Aroo Means No Tee</a>' }),
  '/collections/all': () => page({ title: 'Products', body: '<h1>All products</h1><a href="/products/aroo-means-no-tee-5515365">Aroo Means No Tee</a>' }),
  '/products/aroo-means-no-tee-5515365': () => page({
    title: 'Aroo Means No Tee',
    body: '<h1>Aroo Means No Tee</h1><button type="button" aria-label="S">S</button><button type="button" aria-label="M">M</button><button type="button" style="background-color:#2563eb;">Add to Cart</button>',
  }),
  '/about': () => page({ title: 'About', body: '<h1>About DramaHusky</h1><p>Funny husky tees for husky people.</p>' }),
  '/faq': () => page({ title: 'FAQ', body: '<h1>FAQ</h1><p>Frequently asked questions.</p>' }),
};

function send(res, code, type, body) {
  res.writeHead(code, { 'content-type': type });
  res.end(body);
}

const server = http.createServer((req, res) => {
  const u = new URL(req.url, 'http://localhost');
  const delay = Math.max(0, Math.min(10000, Number(u.searchParams.get('delay') || 0)));
  const respond = () => {
    if (u.pathname === '/assets/mock-native.js') return send(res, 200, 'text/javascript', MOCK_NATIVE);
    if (u.pathname === '/__ldd/beans.png') {
      try { return send(res, 200, 'image/png', fs.readFileSync(BEANS)); }
      catch { return send(res, 404, 'text/plain', 'beans.png not found in harness'); }
    }
    if (u.pathname === '/cart' || u.pathname === '/cart.js' || u.pathname === '/cart.json') {
      return send(res, 404, 'text/html', '<!doctype html><title>Not found</title><h1>Not found</h1>');
    }
    const fn = PAGES[u.pathname];
    if (fn) return send(res, 200, 'text/html; charset=utf-8', fn());
    return send(res, 404, 'text/html', '<!doctype html><title>Not found</title><h1>Not found</h1>');
  };
  if (delay) setTimeout(respond, delay); else respond();
});

server.listen(PORT, () => console.log(`mock-origin listening on http://127.0.0.1:${PORT}`));
module.exports = { server, PORT };
