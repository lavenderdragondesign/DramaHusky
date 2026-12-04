// marketing/src/feeds.js
// /feed.xml (RSS) + /discover (HTML gallery) from config products[].
//
// Same contract as the original: both routes require config.organic (the
// router checks that before calling these); items come only from the
// admin-imported catalog, never from live store data.

import { esc, html } from './util.js';

// Shared page CSS — the original `css` const, unchanged. Also used by the
// marketing admin page (imported from here so there is one copy).
export const FEED_CSS = `body{background:#14101c;color:#eee;font:16px system-ui;margin:0}main{max-width:1100px;margin:auto;padding:25px}h1,h2,a{color:#c084fc}section,article{background:#231a30;border-radius:12px;padding:20px;margin:15px 0}input,textarea,select,button{font:inherit;padding:10px;border-radius:8px;border:1px solid #76509d;background:#17121e;color:white}button{background:#c6ff00;color:#171717;font-weight:bold;cursor:pointer}label{display:block;margin:12px 0}textarea{width:95%;min-height:100px}img{max-width:100%}.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:12px}small{color:#bcb0ce}`;

export function handleFeed(config, url) {
  const items = config.products
    .map(
      (a) =>
        `<item><title>${esc(a.title)}</title><link>${esc(url.origin + a.url)}</link>` +
        `<guid isPermaLink="true">${esc(url.origin + a.url)}</guid>` +
        `<description>${esc(a.description || a.title)}</description>` +
        `<media:content url="${esc(a.image)}" medium="image"/></item>`,
    )
    .join('');
  return new Response(
    `<?xml version="1.0"?><rss version="2.0" xmlns:media="http://search.yahoo.com/mrss/">` +
      `<channel><title>DramaHusky</title><link>${url.origin}</link>` +
      `<description>Funny husky shirts</description>${items}</channel></rss>`,
    { headers: { 'content-type': 'application/rss+xml;charset=utf-8' } },
  );
}

export function handleDiscover(config) {
  const cards = config.products
    .map(
      (a) =>
        `<article><a href="${esc(a.url)}"><img loading="lazy" src="${esc(a.image)}" alt="${esc(a.title)}"><h2>${esc(a.title)}</h2></a></article>`,
    )
    .join('');
  return html(
    '<meta name="viewport" content="width=device-width">' +
      '<title>Discover DramaHusky shirts</title>' +
      '<style>' + FEED_CSS + '</style>' +
      '<main><h1>Fresh from the pack</h1><a href="/">Home</a>' +
      '<section class="grid">' + cards + '</section></main>',
  );
}
