// tests/unit/admin-shell.mjs — jsdom test of the built admin shell.
// Exercises the real /ldd-control HTML (storefront/src/admin.js) with the
// real bundled admin SPA and stubbed fetch: login, navigation, settings
// editing, dirty/undo/redo, search jump, save, dashboard + placeholders.
// Run: node tests/unit/admin-shell.mjs
// Prereq: `npm run build` in storefront/ (generates admin-bundle-text.js).
import { strict as assert } from 'node:assert';
import { createRequire } from 'node:module';
import { JSDOM } from '../cart/node_modules/jsdom/lib/api.js';
import { adminShell } from '../../storefront/src/admin.js';
import { clone } from '../../admin/src/store.js';
import { storefrontDefaults, marketingDefaults } from '../../shared/config-schema.js';
import { cartDefaults } from '../../shared/cart-schema.js';

const require = createRequire(import.meta.url);

let passed = 0;
let failed = 0;
async function check(name, fn) {
  try { await fn(); passed++; console.log('PASS', name); }
  catch (e) { failed++; console.log('FAIL', name, '-', e.message); }
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function fixtureStorefront() {
  const c = { ...clone(storefrontDefaults), cart: clone(cartDefaults) };
  c.enabled = true;
  c.banner = true;
  c.countdown = true;
  c.deadline = '2027-01-01T00:00:00-06:00';
  c.campaignTitle = 'MERRY & BRIGHT SALE';
  c.message = 'Welcome to DramaHusky!';
  return c;
}

const calls = [];
const sfFixture = fixtureStorefront();
const mkFixture = { ...clone(marketingDefaults), enabled: true, analytics: true };

async function stubFetch(url, opts = {}) {
  const method = opts.method || 'GET';
  calls.push({ url, method, body: opts.body });
  const ok = (data) => ({ ok: true, status: 200, json: async () => clone(data) });
  if (url === '/ldd-control/settings') {
    if (method === 'PUT') return ok(JSON.parse(opts.body));
    return ok(sfFixture);
  }
  if (url === '/ldd-marketing/settings') {
    if (method === 'PUT') return ok(JSON.parse(opts.body));
    return ok(mkFixture);
  }
  if (url.startsWith('/ldd-marketing/stats')) {
    return ok({ totals: [{ kind: 'view', count: 82 }, { kind: 'favorite_add', count: 14 }, { kind: 'share', count: 1 }], products: [{ product: '/products/escape-artist-husky-tee-5515361', kind: 'view', platform: 'all', count: 31 }] });
  }
  if (url === '/ldd-marketing/subscribe') {
    return ok({ configured: false, listConfigured: false, revision: '2026-03-01', lastSuccessAt: null, lastError: null });
  }
  return { ok: false, status: 404, json: async () => ({ error: 'Not found' }) };
}

const html = adminShell(false, { kvBound: true });
const dom = new JSDOM(html, {
  url: 'https://dramahusky.com/ldd-control',
  runScripts: 'dangerously',
  pretendToBeVisual: true,
  beforeParse(window) {
    window.fetch = stubFetch;
  },
});
const { window } = dom;
const { document } = window;

function q(sel) { return document.querySelector(sel); }
function qa(sel) { return [...document.querySelectorAll(sel)]; }
function click(el) {
  el.dispatchEvent(new window.MouseEvent('click', { bubbles: true, cancelable: true }));
}

await check('shell: login visible, studio hidden, bundle booted', async () => {
  assert.ok(q('#dh-login'), 'login section exists');
  assert.equal(q('#dh-studio').hidden, true);
  assert.ok(window.DramaHuskyStudio, 'DramaHuskyStudio global set');
  assert.ok(q('#dh-login-form'), 'login form exists');
  assert.ok(html.includes('rel="icon"'), 'favicon link present');
});

await check('login: unlock loads configs and renders the shell', async () => {
  q('#dh-token').value = 'test-token';
  q('#dh-login-form').dispatchEvent(new window.Event('submit', { bubbles: true, cancelable: true }));
  await sleep(150);
  assert.equal(q('#dh-login').hidden, true);
  assert.equal(q('#dh-studio').hidden, false);
  assert.equal(qa('#dh-nav .dh-nav-item').length, 16, '16 nav sections');
  assert.ok(q('#dh-content h2')?.textContent.includes('Dashboard'));
  assert.ok(q('#dh-content').textContent.includes('MERRY & BRIGHT SALE'), 'dashboard shows the live campaign headline');
  assert.ok(q('#dh-content').textContent.includes('dramahusky-newest-sort2'), 'dashboard shows the worker name');
  assert.ok(q('#dh-content').textContent.includes('Views'), 'dashboard shows real engagement totals');
});

await check('nav: all 16 sections render (settings, placeholder, system)', async () => {
  const labels = qa('#dh-nav .dh-nav-item span').map((el) => el.textContent);
  for (const name of ['Dashboard', 'Live Design Studio', 'Appearance', 'Typography', 'Animations', 'Campaigns', 'Beans', 'Shopping Experience', 'Favorites and Sharing', 'Marketing', 'Klaviyo', 'SEO Studio', 'Analytics', 'Assets', 'Performance', 'System and Backups']) {
    assert.ok(labels.includes(name), 'nav has ' + name);
  }
  click(q('[data-nav="live-design"]'));
  await sleep(20);
  assert.ok(q('#dh-content').textContent.includes('Coming soon'), 'live design is a placeholder');
  click(q('[data-nav="seo"]'));
  await sleep(20);
  assert.ok(q('#dh-content').textContent.includes('P1.5'), 'seo placeholder names P1.5');
  click(q('[data-nav="assets"]'));
  await sleep(20);
  assert.ok(q('#dh-content').textContent.includes('beans.png'), 'assets lists the Beans PNG');
  click(q('[data-nav="klaviyo"]'));
  await sleep(50);
  assert.ok(q('#dh-content').textContent.includes('Missing'), 'klaviyo shows the real missing-key status');
});

await check('settings: Appearance Studio renders real controls; toggle edits the draft', async () => {
  click(q('[data-nav="appearance"]'));
  await sleep(20);
  assert.ok(q('#dh-content h2')?.textContent.includes('Appearance'), 'Appearance Studio heading present');
  assert.ok(q('#dh-content').textContent.includes('Global tokens'), 'global tokens section present');
  assert.ok(q('#dh-content').textContent.includes('Buttons'), 'buttons component card present');
  const sw = q('[data-appearance-toggle="buttons"]');
  assert.ok(sw, 'buttons override switch found');
  assert.equal(sw.getAttribute('aria-checked'), 'false', 'buttons override off by default');
  click(sw);
  await sleep(20);
  assert.equal(sw.getAttribute('aria-checked'), 'true', 'override on after toggle');
  assert.ok(q('#dh-dirty-badge').classList.contains('dh-show'), 'dirty badge shows');
  assert.ok(q('#dh-savebar').classList.contains('dh-show'), 'save bar shows');
  assert.ok(q('[data-nav="appearance"]').classList.contains('dh-dirty'), 'nav section shows a dirty dot');
});

await check('undo/redo: toggle flips back and forward', async () => {
  click(q('#dh-undo'));
  await sleep(20);
  assert.equal(q('[data-appearance-toggle="buttons"]').getAttribute('aria-checked'), 'false');
  assert.ok(!q('#dh-dirty-badge').classList.contains('dh-show'), 'clean after undo');
  click(q('#dh-redo'));
  await sleep(20);
  assert.equal(q('[data-appearance-toggle="buttons"]').getAttribute('aria-checked'), 'true');
  assert.ok(q('#dh-dirty-badge').classList.contains('dh-show'), 'dirty again after redo');
});

await check('search: finds a setting and jumps to its section + field', async () => {
  click(q('[data-action="open-search"]'));
  await sleep(20);
  const input = q('#dh-palette-input');
  assert.ok(input, 'palette input present');
  input.value = 'countdown';
  input.dispatchEvent(new window.Event('input', { bubbles: true }));
  await sleep(20);
  const items = qa('.dh-palette-item');
  assert.ok(items.length > 0, 'search returns results');
  assert.ok(items.some((el) => el.textContent.includes('Countdown timer')), 'countdown timer in results');
  click(items.find((el) => el.textContent.includes('Countdown timer')));
  await sleep(30);
  assert.ok(q('#dh-content h2')?.textContent.includes('Campaigns'), 'jumped to Campaigns');
  assert.ok(q('[data-field][data-key="countdown"]'), 'countdown field present');
  assert.ok(q('[data-field][data-key="countdown"]').classList.contains('dh-flash'), 'field highlighted');
});

await check('save: PUTs the changed storefront config, clears dirty state', async () => {
  const before = calls.filter((c) => c.method === 'PUT').length;
  click(q('#dh-save'));
  await sleep(150);
  const puts = calls.filter((c) => c.method === 'PUT');
  assert.equal(puts.length, before + 1, 'one PUT issued');
  assert.equal(puts[puts.length - 1].url, '/ldd-control/settings');
  const body = JSON.parse(puts[puts.length - 1].body);
  assert.equal(body.appearance.components.buttons.enabled, true, 'PUT carries the edited appearance override');
  assert.equal(body.campaignTitle, 'MERRY & BRIGHT SALE', 'PUT preserves untouched values');
  assert.ok(body.cart, 'PUT preserves the cart namespace');
  assert.ok(body.typography && typeof body.typography === 'object', 'PUT keeps the merged typography key');
  assert.ok(body.campaign && typeof body.campaign === 'object', 'PUT keeps the merged campaign key');
  assert.ok(body.animation && typeof body.animation === 'object', 'PUT keeps the merged animation key');
  assert.ok(!q('#dh-dirty-badge').classList.contains('dh-show'), 'clean after save');
  assert.ok(q('#dh-toasts').textContent.includes('Saved'), 'saved toast shown');
});

await check('section reset: restores saved values for one section', async () => {
  click(q('[data-nav="beans"]'));
  await sleep(20);
  const slider = q('[data-field][data-key="beansSize"] input[type="range"]');
  assert.ok(slider, 'beans size slider found');
  slider.value = '200';
  slider.dispatchEvent(new window.Event('input', { bubbles: true }));
  await sleep(20);
  assert.ok(q('#dh-dirty-badge').classList.contains('dh-show'), 'dirty after slider edit');
  click(q('[data-action="reset-section"]'));
  await sleep(20);
  assert.equal(q('[data-field][data-key="beansSize"] input[type="range"]').value, '145');
  assert.ok(!q('#dh-dirty-badge').classList.contains('dh-show'), 'clean after section reset');
});

await check('sidebar: collapse toggles the collapsed class', async () => {
  click(q('[data-action="toggle-collapse"]'));
  await sleep(10);
  assert.ok(q('#dh-shell').classList.contains('dh-collapsed'), 'collapsed');
  click(q('[data-action="toggle-collapse"]'));
  await sleep(10);
  assert.ok(!q('#dh-shell').classList.contains('dh-collapsed'), 'expanded again');
});

console.log(`\nadmin-shell: ${passed} PASS, ${failed} FAIL`);
process.exit(failed ? 1 : 0);
