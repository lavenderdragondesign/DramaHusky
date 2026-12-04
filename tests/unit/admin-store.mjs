// tests/unit/admin-store.mjs — unit tests for the admin SettingsStore.
// Run: node tests/unit/admin-store.mjs
// No DOM, no network: fetch is stubbed; fixtures come from the live schema.
import { strict as assert } from 'node:assert';
import { SettingsStore, clone } from '../../admin/src/store.js';
import { storefrontDefaults, marketingDefaults } from '../../shared/config-schema.js';
import { cartDefaults } from '../../shared/cart-schema.js';

let passed = 0;
let failed = 0;
function check(name, fn) {
  try {
    const r = fn();
    if (r && typeof r.then === 'function') return r.then(() => { passed++; console.log('PASS', name); }).catch((e) => { failed++; console.log('FAIL', name, '-', e.message); });
    passed++;
    console.log('PASS', name);
  } catch (e) {
    failed++;
    console.log('FAIL', name, '-', e.message);
  }
  return Promise.resolve();
}

function fixtureStorefront() {
  const c = { ...clone(storefrontDefaults), cart: clone(cartDefaults) };
  c.enabled = true;
  c.banner = true;
  c.countdown = true;
  c.deadline = '2027-01-01T00:00:00-06:00';
  c.campaignTitle = 'MERRY & BRIGHT SALE';
  return c;
}

// Stub fetch: GET returns fixtures; PUT echoes the normalized body.
function makeFetch({ sfStatus = 200, mkStatus = 200 } = {}) {
  const calls = [];
  const sf = fixtureStorefront();
  const mk = { ...clone(marketingDefaults), enabled: true, analytics: true };
  const fetch = async (url, opts = {}) => {
    calls.push({ url, method: opts.method || 'GET', body: opts.body });
    const isSf = url === '/ldd-control/settings';
    const status = isSf ? sfStatus : mkStatus;
    if (status !== 200) return { ok: false, status, json: async () => ({ error: status === 401 ? 'Unauthorized' : 'err' }) };
    if ((opts.method || 'GET') === 'PUT') return { ok: true, status: 200, json: async () => JSON.parse(opts.body) };
    return { ok: true, status: 200, json: async () => (isSf ? clone(sf) : clone(mk)) };
  };
  return { fetch, calls, sf, mk };
}

await check('load: both sources load, published == draft', async () => {
  const { fetch } = makeFetch();
  const s = new SettingsStore(fetch);
  const res = await s.load('tok');
  assert.equal(res.storefrontOk, true);
  assert.equal(res.marketingOk, true);
  assert.equal(s.loaded, true);
  assert.equal(s.value('storefront', 'campaignTitle'), 'MERRY & BRIGHT SALE');
  assert.equal(s.value('storefront', 'cart.colors.background'), '#702BA1');
  assert.equal(s.dirty, false);
});

await check('load: 401 on storefront marks it unloaded, draft falls back to defaults', async () => {
  const { fetch } = makeFetch({ sfStatus: 401 });
  const s = new SettingsStore(fetch);
  await s.load('bad');
  assert.equal(s.loadOk.storefront, false);
  assert.equal(s.loadOk.marketing, true);
  assert.match(s.loadErrors.storefront, /401/);
  assert.equal(s.value('storefront', 'enabled'), false); // default
});

await check('set/dirty/dirtySections: one edit marks its section dirty', async () => {
  const { fetch } = makeFetch();
  const s = new SettingsStore(fetch);
  await s.load('tok');
  s.set('storefront', 'neonButtons', false);
  assert.equal(s.dirty, true);
  assert.deepEqual(s.dirtySources(), ['storefront']);
  assert.ok(s.dirtySections().has('appearance'));
  assert.ok(!s.dirtySections().has('campaigns'));
  assert.equal(s.isDirty('storefront', 'neonButtons'), true);
  assert.equal(s.isDirty('storefront', 'banner'), false);
});

await check('undo/redo: restores the previous draft value', async () => {
  const { fetch } = makeFetch();
  const s = new SettingsStore(fetch);
  await s.load('tok');
  s.set('storefront', 'beansSize', 180);
  assert.equal(s.value('storefront', 'beansSize'), 180);
  assert.equal(s.canUndo, true);
  assert.equal(s.undo(), true);
  assert.equal(s.value('storefront', 'beansSize'), 145);
  assert.equal(s.canRedo, true);
  assert.equal(s.redo(), true);
  assert.equal(s.value('storefront', 'beansSize'), 180);
  assert.equal(s.undo(), true);
  assert.equal(s.undo(), false); // stack empty
});

await check('resetSection: restores saved values for one section only', async () => {
  const { fetch } = makeFetch();
  const s = new SettingsStore(fetch);
  await s.load('tok');
  s.set('storefront', 'neonButtons', false);
  s.set('storefront', 'campaignTitle', 'CHANGED');
  s.resetSection('appearance');
  assert.equal(s.value('storefront', 'neonButtons'), true);
  assert.equal(s.value('storefront', 'campaignTitle'), 'CHANGED'); // other section untouched
});

await check('restoreOriginal: section and all', async () => {
  const { fetch } = makeFetch();
  const s = new SettingsStore(fetch);
  await s.load('tok');
  s.set('storefront', 'beansSize', 200);
  s.restoreOriginal('beans');
  assert.equal(s.value('storefront', 'beansSize'), 145);
  s.set('marketing', 'exitMax', 9);
  s.restoreOriginal(null);
  assert.equal(s.value('marketing', 'exitMax'), 3);
  assert.equal(s.value('storefront', 'campaignTitle'), '');
});

await check('validateBeforeSave: past deadline refused, future accepted', async () => {
  const { fetch } = makeFetch();
  const s = new SettingsStore(fetch);
  await s.load('tok');
  s.set('storefront', 'deadline', '2020-01-01T00:00:00-06:00');
  assert.ok(s.validateBeforeSave().length > 0);
  s.set('storefront', 'deadline', '2027-06-01T00:00:00-06:00');
  assert.equal(s.validateBeforeSave().length, 0);
  s.set('storefront', 'countdown', false);
  s.set('storefront', 'deadline', '2020-01-01T00:00:00-06:00');
  assert.equal(s.validateBeforeSave().length, 0); // countdown off: deadline irrelevant
});

await check('save: PUTs only dirty sources, adopts the server reply', async () => {
  const { fetch, calls } = makeFetch();
  const s = new SettingsStore(fetch);
  await s.load('tok');
  s.set('storefront', 'beansSize', 180);
  const res = await s.save('tok');
  assert.equal(res.ok, true);
  const puts = calls.filter((c) => c.method === 'PUT');
  assert.equal(puts.length, 1);
  assert.equal(puts[0].url, '/ldd-control/settings');
  assert.equal(JSON.parse(puts[0].body).beansSize, 180);
  assert.equal(s.dirty, false);
  assert.equal(s.value('storefront', 'beansSize'), 180);
});

await check('save: refuses a source that never loaded', async () => {
  const { fetch } = makeFetch({ mkStatus: 503 });
  const s = new SettingsStore(fetch);
  await s.load('tok');
  s.set('marketing', 'exitMax', 9);
  const res = await s.save('tok');
  assert.equal(res.ok, false);
  assert.match(res.errors.join(' '), /never loaded/);
});

await check('save: past deadline blocks the PUT entirely', async () => {
  const { fetch, calls } = makeFetch();
  const s = new SettingsStore(fetch);
  await s.load('tok');
  s.set('storefront', 'deadline', '2020-01-01T00:00:00-06:00');
  const res = await s.save('tok');
  assert.equal(res.ok, false);
  assert.equal(calls.filter((c) => c.method === 'PUT').length, 0);
});

await check('preset round-trip: export -> validate -> apply', async () => {
  const { fetch } = makeFetch();
  const s = new SettingsStore(fetch);
  await s.load('tok');
  const text = s.exportPresetText();
  const v = SettingsStore.validateImport(text);
  assert.equal(v.ok, true, v.errors.join(' '));
  assert.equal(v.warnings.length, 0);
  s.set('storefront', 'beansSize', 200);
  s.applyImport(v);
  assert.equal(s.value('storefront', 'beansSize'), 145); // import restores fixture value
  assert.equal(s.dirty, false); // ...which matches published, so the draft is clean again
});

await check('validateImport: rejects bad JSON, wrong types, bad enums; warns on unknown keys', async () => {
  let v = SettingsStore.validateImport('{nope');
  assert.equal(v.ok, false);
  v = SettingsStore.validateImport(JSON.stringify({ kind: 'dramahusky-studio-preset', storefront: { beansSize: 'huge' } }));
  assert.equal(v.ok, false);
  assert.match(v.errors.join(' '), /beansSize/);
  v = SettingsStore.validateImport(JSON.stringify({ kind: 'dramahusky-studio-preset', storefront: { cart: { shape: 'triangle' } } }));
  assert.equal(v.ok, false);
  assert.match(v.errors.join(' '), /shape/);
  v = SettingsStore.validateImport(JSON.stringify({ kind: 'dramahusky-studio-preset', storefront: { madeUpKey: 1, beansSize: 150 } }));
  assert.equal(v.ok, true);
  assert.ok(v.warnings.some((w) => w.includes('madeUpKey')));
  assert.equal(v.storefront.beansSize, 150);
  v = SettingsStore.validateImport(JSON.stringify({ kind: 'not-a-studio-file', storefront: {} }));
  assert.equal(v.ok, false);
  v = SettingsStore.validateImport(JSON.stringify({ kind: 'dramahusky-studio-preset', storefront: { themeSnapshot: '{bad json' } }));
  assert.equal(v.ok, false);
  // Oversize storefront payload is rejected.
  v = SettingsStore.validateImport(JSON.stringify({ kind: 'dramahusky-studio-preset', storefront: { message: 'x'.repeat(60000) } }));
  assert.equal(v.ok, false);
});

await check('setMany: one undo snapshot for a preset application', async () => {
  const { fetch } = makeFetch();
  const s = new SettingsStore(fetch);
  await s.load('tok');
  s.setMany([['storefront', 'perfFonts', false], ['storefront', 'perfBeans', false], ['storefront', 'perfPrefetch', true]]);
  assert.equal(s.value('storefront', 'perfFonts'), false);
  assert.equal(s.undo(), true);
  assert.equal(s.value('storefront', 'perfFonts'), true);
  assert.equal(s.value('storefront', 'perfBeans'), true);
  assert.equal(s.value('storefront', 'perfPrefetch'), false);
});

console.log(`\nadmin-store: ${passed} PASS, ${failed} FAIL`);
process.exit(failed ? 1 : 0);
