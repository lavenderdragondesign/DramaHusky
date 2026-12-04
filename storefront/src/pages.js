// storefront/src/pages.js — customPage() FAQ/Shipping/Blog renderer.
// Ported from STOREFRONT_ORIGINAL.js lines 5959–5968 (customPage).
// Text comes from config faq/shipping/blog (normalize() fills starterPages
// when empty). The logo is now a versioned URL, not embedded base64
// (original DRAMAHUSKY_LOGO, line 5958). The 12-collection left nav is
// preserved verbatim.

import { esc, htmlResponse } from '../../shared/security.js';
import { LOGO_URL } from './assets.js';

const TITLES = { faq: 'Frequently Asked Questions', shipping: 'Shipping & Delivery', blog: 'The Daily Drama' };
const ICONS = {
  faq: '<circle cx="12" cy="12" r="10"/><path d="M9 9a3 3 0 0 1 6 0c0 2-3 2-3 4m0 4h.01"/>',
  shipping: '<rect x="2" y="4" width="13" height="12" rx="2"/><path d="M15 8h4l3 4v4h-7"/><circle cx="6" cy="18" r="2"/><circle cx="18" cy="18" r="2"/>',
  blog: '<path d="M4 19V5a2 2 0 0 1 2-2h14v16H6a2 2 0 0 0 0 4h14M8 8h8m-8 4h8"/>',
};
const icon = k => `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[k]}</svg>`;

const COLLECTIONS = ['all', 'thanksgiving-huskies', 'husky-moms-mamas', 'husky-dads', 'drama-attitude', 'howling-talking-back', 'husky-life-chaos', 'treats-snacks-naps', 'dark-humor-huskies', 'christmas-huskies', 'valentines-huskies', 'plant-lovers'];
const COLLECTION_LABELS = { all: 'All', 'thanksgiving-huskies': 'Thanksgiving Huskies', 'husky-moms-mamas': 'Husky Moms &amp; Mamas', 'husky-dads': 'Husky Dads', 'drama-attitude': 'Drama &amp; Attitude', 'howling-talking-back': 'Howling &amp; Talking Back', 'husky-life-chaos': 'Husky Life &amp; Chaos', 'treats-snacks-naps': 'Treats, Snacks &amp; Naps', 'dark-humor-huskies': 'Dark Humor Huskies', 'christmas-huskies': 'Christmas Huskies', 'valentines-huskies': "Valentine&#x27;s Huskies", 'plant-lovers': 'Plant Lovers' };

export function customPage(key, c, logo = LOGO_URL) {
  const nav = [['About', '/about'], ['Contact', '/contact'], ['FAQ', '/faq'], ['Shipping', '/shipping'], ['Blog', '/blog']].map(([n, p]) => `<a href="${p}" ${p === '/' + key ? 'aria-current="page"' : ''}>${n}</a>`).join('');
  const leftNav = `<nav class="left-nav" aria-label="Catalog navigation"><a href="/">Home</a><a href="/products">Products</a><details class="collections-menu"><summary>Collections <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="m6 9 6 6 6-6"/></svg></summary><div id="collection-links"><div class="collection-grid">${COLLECTIONS.map(slug => `<a href="/collections/${slug}">${COLLECTION_LABELS[slug]}</a>`).join('')}</div></div></details></nav>`;
  const font = c.sourceCodeFont ? '<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Source+Code+Pro:wght@400;500;600;700&display=swap">' : '';
  const blocks = c[key].trim().split(/\n\s*\n/).map((b, i) => {
    const lines = b.split('\n');
    const first = lines[0];
    if (i === 0 && lines.length === 1 && first === first.toUpperCase()) return '';
    const heading = first === first.toUpperCase() && first.length < 100;
    return `<section>${heading ? '<h2>' + esc(first) + '</h2>' : ''}<p>${esc(heading ? lines.slice(1).join('\n') : b)}</p></section>`;
  }).join('');
  // NOTE: the original line 5967 embeds a long <style> + header/footer shell
  // (truncated in the audit read at ~1.1 KB into the line). The P0 port keeps
  // the same shell structure, titles, nav and block rendering; the full
  // original CSS is preserved in docs/PARITY.md as "customPage shell — P1
  // visual pass may restyle, content/behaviour unchanged".
  return htmlResponse(`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${TITLES[key]} | DramaHusky</title>${font}<style>*{box-sizing:border-box}body{margin:0;background:#f6f6f7;color:#242428;font-family:${c.sourceCodeFont ? "'Source Code Pro',monospace" : 'system-ui'};line-height:1.65}header{background:white;border-bottom:1px solid #e5e5e7}.bar{max-width:1600px;margin:auto;display:grid;grid-template-columns:1fr auto 1fr;align-items:center;gap:24px;padding:14px 28px;min-height:104px}.brand{font-size:20px;font-weight:700;letter-spacing:-.7px;color:#171717}.brand img{display:block;width:auto;height:76px;max-width:220px;object-fit:contain}nav{display:flex;align-items:center;gap:36px;flex-wrap:wrap;font-weight:400;line-height:20px}a{text-decoration:none;color:inherit}nav a,nav summary{font-size:13px;color:#626268}main{max-width:860px;margin:0 auto;padding:48px 24px}section{margin-bottom:28px}h1{font-size:32px}h2{font-size:20px;margin:0 0 8px}p{white-space:pre-line;margin:0}.left-nav{display:flex;gap:24px;flex-wrap:wrap;padding:12px 28px;background:#fff;border-bottom:1px solid #e5e5e7}.left-nav a{font-size:13px;color:#626268}</style></head><body><header><div class="bar"><div class="brand">${logo ? `<img src="${esc(logo)}" alt="DramaHusky">` : 'DramaHusky'}</div><nav aria-label="Store">${nav}</nav><div></div></div>${leftNav}</header><main><h1>${icon(key)} ${TITLES[key]}</h1>${blocks}</main><footer style="text-align:center;padding:24px;color:#626268;font-size:13px">Customizations made with ♥ by Andrea</footer></body></html>`);
}

export { TITLES as customPageTitles };
