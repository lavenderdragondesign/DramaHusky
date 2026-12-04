// storefront/src/clients/search.js — smart search modal.
// Ported from the main client() shopping() (STOREFRONT_ORIGINAL.js
// lines 5856–5895). Fuzzy ranked search over /meta-feed.csv plus the 11
// hardcoded collections. Intercepts the native search trigger (capture
// phase) and opens the DramaHusky search modal instead. Storage: none
// (results are fetched live; feed cached 5 min in memory).

export const SEARCH_COLLECTIONS = [
  'thanksgiving-huskies', 'husky-moms-mamas', 'husky-dads', 'drama-attitude',
  'howling-talking-back', 'husky-life-chaos', 'treats-snacks-naps',
  'dark-humor-huskies', 'christmas-huskies', 'valentines-huskies', 'plant-lovers',
];

function words(s) { return (s || '').toLowerCase().replace(/[^a-z0-9\s]/g, ' ').split(/\s+/).filter(Boolean); }
function distance(a, b) {
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) next[j] = Math.min(next[j - 1] + 1, prev[j] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    prev = next;
  }
  return prev[b.length];
}
function csvRows(text) {
  const rows = []; let row = [], v = '', quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch === '"') { if (quoted && text[i + 1] === '"') { v += '"'; i++; } else quoted = !quoted; }
    else if (!quoted && ch === ',') { row.push(v); v = ''; }
    else if (!quoted && ch === '\n') { row.push(v); rows.push(row); row = []; v = ''; }
    else v += ch;
  }
  if (v || row.length) { row.push(v); rows.push(row); }
  return rows;
}

export function searchClient(c) {
  if (window.__dhSearch) return;
  window.__dhSearch = true;
  if (!c.shopSearch) return;
  let feedCatalog = [], feedOK = false, feedTime = 0, feedPending = null;
  const catalog = SEARCH_COLLECTIONS.map(slug => ({
    path: `/collections/${slug}`,
    title: slug.replace(/-/g, ' '),
    img: '',
  }));
  function loadFeed() {
    if (feedPending) return feedPending;
    if (feedOK && Date.now() - feedTime < 300000) return Promise.resolve();
    feedPending = (async () => {
      try {
        const r = await fetch('/meta-feed.csv', { credentials: 'same-origin' });
        if (!r.ok) return;
        const rows = csvRows(await r.text());
        const header = rows[0] || [];
        const ti = header.findIndex(h => /title/i.test(h)), li = header.findIndex(h => /link|url/i.test(h)), ii = header.findIndex(h => /image/i.test(h));
        feedCatalog = rows.slice(1).filter(r => r[li]).map(r => ({
          path: new URL(r[li], location.origin).pathname,
          title: r[ti] || '',
          img: r[ii] || '',
        }));
        feedOK = true; feedTime = Date.now();
      } catch { /* feed unavailable: search collections only */ }
    })();
    return feedPending;
  }
  function ranked(q) {
    const all = new Map(catalog.map(x => [x.path, x]));
    for (const x of feedCatalog) all.set(x.path, x);
    const tokens = words(q).slice(0, 12);
    if (!tokens.length) return [...all.values()].slice(0, 12);
    return [...all.values()].map(x => {
      const t = words(x.title);
      let score = 0;
      for (const tok of tokens) {
        if (t.includes(tok)) score += 3;
        else if (t.some(w => w.startsWith(tok))) score += 2;
        else if (t.some(w => distance(w, tok) <= 2)) score += 1;
      }
      return { x, score };
    }).filter(r => r.score > 0).sort((a, b) => b.score - a.score).map(r => r.x).slice(0, 12);
  }
  // Shared modal panel (also used by share.js via window.__dhShopPanel).
  let panel = window.__dhShopPanel;
  if (!panel) {
    panel = document.createElement('div');
    panel.id = 'ldd-shop-panel';
    panel.hidden = true;
    document.body.append(panel);
    window.__dhShopPanel = panel;
  }
  let searchTrigger = null;
  function closeSearch() {
    panel.hidden = true;
    panel.classList.remove('ldd-search-modal');
    document.documentElement.classList.remove('ldd-search-open');
    if (searchTrigger?.isConnected) searchTrigger.focus();
  }
  function show() {
    searchTrigger = document.activeElement;
    panel.hidden = false;
    panel.classList.add('ldd-search-modal');
    document.documentElement.classList.add('ldd-search-open');
    panel.replaceChildren();
    const input = document.createElement('input');
    input.type = 'search';
    input.placeholder = 'Search husky tees…';
    input.setAttribute('aria-label', 'Search products');
    const list = document.createElement('div');
    list.className = 'ldd-search-results';
    const render = async () => {
      await loadFeed();
      const items = ranked(input.value);
      list.replaceChildren(...items.map(x => {
        const a = document.createElement('a');
        a.href = x.path;
        if (x.img) { const im = document.createElement('img'); im.src = x.img; im.alt = ''; im.loading = 'lazy'; a.append(im); }
        const t = document.createElement('span');
        t.textContent = x.title || decodeURIComponent(x.path.split('/').filter(Boolean).pop()).replace(/-/g, ' ');
        a.append(t);
        return a;
      }));
      if (!items.length) list.textContent = 'No matches — try another word.';
    };
    input.addEventListener('input', render);
    const close = document.createElement('button');
    close.type = 'button'; close.textContent = '✕'; close.setAttribute('aria-label', 'Close search');
    close.onclick = closeSearch;
    panel.append(close, input, list);
    input.focus();
    render();
  }
  function interceptSearch(e) {
    if (!c.shopSearch) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    show();
  }
  // Intercept the native search trigger (capture phase, original behaviour).
  document.addEventListener('click', (e) => {
    const n = e.target.closest?.('button,a,[role="button"]');
    if (!n) return;
    const label = [n.getAttribute('aria-label'), n.getAttribute('title'), n.textContent].join(' ');
    if (/search/i.test(label) && !n.closest('#ldd-v2,.ldd-shop')) interceptSearch(e);
  }, true);
  window.__dhShowSearch = show;
  window.__dhCloseShopPanel = closeSearch;
}

export default searchClient;
