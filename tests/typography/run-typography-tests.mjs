// tests/typography/run-typography-tests.mjs — Typography Studio tests (R3).
// Run: node tests/typography/run-typography-tests.mjs
//
// What it proves (real results only — every check prints PASS/FAIL):
//   A. Schema: normalizeTypography defaults, clamping, unknown-key drops.
//   B. Inheritance: element > section > global > original, with live
//      base sizes winning over compiled defaults.
//   C. Presets: built-ins, file validation, localStorage save/load.
//   D. Apply-to-all / reset / restore-original.
//   E. Catalog: bundled snapshot integrity (1,961 families), decode,
//      search/filter (category, subset/language, variable/static,
//      favorites, recent) — including a family outside the initial
//      visible list.
//   F. Storefront delivery: only selected families + needed weights,
//      css2 URLs (static + variable + italic), font-display: swap,
//      fallback stacks, preview-only exclusion.
//   G. Font loader queue: bounded concurrency, FIFO, dedupe.
//   H. UI (jsdom): section renders, target select, control edit ->
//      store draft + live preview, undo reverts, preset apply,
//      picker search + font select, save round-trips typography
//      through the server normalize().
//
// No network: the catalog refresh is skipped in tests by seeding the
// localStorage cache with a fresh timestamp; the loader queue uses an
// instrumented stub. jsdom comes from tests/cart/node_modules.

import { strict as assert } from 'node:assert';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const jsdomPath = path.join(repoRoot, 'tests', 'cart', 'node_modules', 'jsdom');

import {
  TYPOGRAPHY_TARGETS, TYPOGRAPHY_SECTIONS, CONTROL_KEYS,
  normalizeTypography, resolveTypography, resolveAllTypography,
  collectSelectedFonts, buildFontCss2Url, css2UrlForFamily, fontStackFor,
  styleForResolved, typographyCssForStorefront, applyFamilyToAll,
  clearOverridesAt, resetLevelTo, restoreOriginalTypography,
  diffTypography, baseSizesFromConfig, BUILTIN_PRESETS,
  validateTypographyPreset, typographyPresetFile, getTypography,
  typographyToPairs, validateTypographyObject, typographyDirty,
  loadSavedTypographyPresets, saveSavedTypographyPresets,
  TYPOGRAPHY_KEY, TYPOGRAPHY_PRESET_KIND,
} from '../../admin/src/sections/typography-schema.js';
import {
  bundledCatalog, decodeCatalog, compactMetadata, searchFamilies,
  loadFontCatalog, createFontLoader, CATALOG_CACHE_KEY, CATALOG_CACHE_AT_KEY,
} from '../../admin/src/sections/font-catalog.js';
import { GOOGLE_FONTS_SNAPSHOT } from '../../admin/src/sections/google-fonts-catalog.js';
import { normalize as normalizeShared } from '../../shared/config-schema.js';

let passed = 0;
let failed = 0;
const failures = [];
async function check(name, fn) {
  try {
    await fn();
    passed++;
    console.log('PASS', name);
  } catch (e) {
    failed++;
    failures.push(name);
    console.log('FAIL', name, '-', e.message);
  }
}

// ---------------------------------------------------------------- A. Schema
await check('A1 defaults: global inherits, 17 targets, 8 sections', () => {
  const s = normalizeTypography(undefined);
  assert.equal(s.version, 1);
  assert.equal(s.global.family, null);
  assert.equal(s.global.lineHeight, 1.5);
  assert.equal(Object.keys(s.sections).length, TYPOGRAPHY_SECTIONS.length);
  assert.equal(Object.keys(s.elements).length, TYPOGRAPHY_TARGETS.length);
  assert.equal(TYPOGRAPHY_TARGETS.length, 17);
  for (const k of CONTROL_KEYS) assert.ok(k in s.global, `global missing ${k}`);
});

await check('A2 normalize clamps sizes/weight/tracking, drops unknowns', () => {
  const s = normalizeTypography({
    version: 99,
    global: { sizeDesktop: 500, sizeMobile: -5, weight: 450, tracking: 2, lineHeight: 9, color: 'not-a-color', family: '  Inter  ', bogus: 1 },
    sections: { campaign: { family: 'Anton' }, nope: { family: 'X' } },
    elements: { 'promo-headline': { sizeDesktop: 64 }, 'no-such-target': { family: 'X' } },
    extra: true,
  });
  assert.equal(s.version, 1);
  assert.equal(s.global.sizeDesktop, 200);
  assert.equal(s.global.sizeMobile, 8);
  assert.equal(s.global.weight, 500); // rounds to nearest 100
  assert.equal(s.global.tracking, 0.5);
  assert.equal(s.global.lineHeight, 3);
  assert.equal(s.global.color, null);
  assert.equal(s.global.family, 'Inter');
  assert.equal(s.global.bogus, undefined);
  assert.equal(s.sections.campaign.family, 'Anton');
  assert.equal(s.sections.nope, undefined);
  assert.equal(s.elements['promo-headline'].sizeDesktop, 64);
  assert.equal(s.elements['no-such-target'], undefined);
  assert.equal(s.extra, undefined);
});

await check('A3 normalize is non-throwing and idempotent', () => {
  for (const bad of [null, undefined, 42, 'x', [], { global: 'x' }]) {
    const s = normalizeTypography(bad);
    assert.equal(s.global.family, null);
  }
  const s = normalizeTypography({ global: { family: 'Inter', weight: 700 } });
  assert.deepEqual(normalizeTypography(s), s);
});

// ---------------------------------------------------------------- B. Inheritance
function stateWith(patch) {
  const s = normalizeTypography(undefined);
  const set = (obj, path, value) => {
    const parts = path.split('.');
    let cur = obj;
    for (let i = 0; i < parts.length - 1; i++) cur = cur[parts[i]];
    cur[parts[parts.length - 1]] = value;
  };
  for (const [p, v] of Object.entries(patch)) set(s, p, v);
  return s;
}

await check('B1 element > section > global > original', () => {
  const s = stateWith({
    'global.family': 'Inter',
    'sections.campaign.family': 'Archivo',
    'elements.promo-headline.family': 'Anton',
  });
  assert.equal(resolveTypography('promo-headline', s).family, 'Anton');
  assert.equal(resolveTypography('promo-subtitle', s).family, 'Archivo');
  assert.equal(resolveTypography('product-title', s).family, 'Inter');
  assert.equal(resolveTypography('navigation', stateWith({})).family, null); // original
  assert.equal(resolveTypography('promo-headline', s).inheritedFrom.family, 'element');
  assert.equal(resolveTypography('promo-subtitle', s).inheritedFrom.family, 'section');
  assert.equal(resolveTypography('product-title', s).inheritedFrom.family, 'global');
  assert.equal(resolveTypography('navigation', stateWith({})).inheritedFrom.family, 'original');
});

await check('B2 per-control inheritance mixes levels', () => {
  const s = stateWith({
    'global.weight': 600,
    'global.lineHeight': 1.8,
    'sections.product.weight': 700,
    'elements.product-title.sizeDesktop': 30,
  });
  const r = resolveTypography('product-title', s);
  assert.equal(r.weight, 700); // section wins over global
  assert.equal(r.lineHeight, 1.8); // global
  assert.equal(r.sizeDesktop, 30); // element
  assert.equal(r.sizeMobile, 18); // original (title base 22 * 0.8 -> 18)
  assert.equal(r.align, 'center'); // original per-target base
});

await check('B3 live base sizes win over compiled defaults', () => {
  const base = baseSizesFromConfig({ campaignFontSize: 60, neonTitleSize: 26 });
  assert.equal(resolveTypography('promo-headline', normalizeTypography(undefined), base).sizeDesktop, 60);
  assert.equal(resolveTypography('product-title', normalizeTypography(undefined), base).sizeDesktop, 26);
  assert.equal(resolveTypography('product-title', normalizeTypography(undefined), base).sizeMobile, 21); // 26 * 0.8
  const d = baseSizesFromConfig({});
  assert.equal(d.campaign, 48);
  assert.equal(d.title, 22);
});

await check('B4 resolveAll covers every target', () => {
  const all = resolveAllTypography(normalizeTypography(undefined));
  assert.equal(Object.keys(all).length, 17);
  for (const t of TYPOGRAPHY_TARGETS) {
    assert.equal(all[t.id].target, t.id);
    assert.ok(Number.isFinite(all[t.id].sizeDesktop));
    assert.ok(Number.isFinite(all[t.id].sizeMobile));
  }
});

// ---------------------------------------------------------------- C. Presets
await check('C1 built-in presets resolve as documented', () => {
  assert.equal(BUILTIN_PRESETS.length, 3);
  const street = BUILTIN_PRESETS.find((p) => p.id === 'streetwear-bold');
  const r = resolveTypography('promo-headline', street.typography);
  assert.equal(r.family, 'Anton');
  assert.equal(r.sizeDesktop, 64);
  assert.equal(resolveTypography('product-title', street.typography).family, 'Archivo');
  const orig = BUILTIN_PRESETS.find((p) => p.id === 'original');
  assert.equal(resolveTypography('promo-headline', orig.typography).family, null);
});

await check('C2 preset file validate + round-trip', () => {
  const s = stateWith({ 'global.family': 'Inter', 'elements.promo-headline.family': 'Anton' });
  const text = typographyPresetFile('My look', s);
  const parsed = JSON.parse(text);
  assert.equal(parsed.kind, TYPOGRAPHY_PRESET_KIND);
  const res = validateTypographyPreset(parsed);
  assert.equal(res.ok, true);
  assert.equal(res.name, 'My look');
  assert.equal(res.typography.global.family, 'Inter');
  assert.equal(res.typography.elements['promo-headline'].family, 'Anton');
  assert.equal(validateTypographyPreset({ kind: 'nope', name: 'x', typography: {} }).ok, false);
  assert.equal(validateTypographyPreset({ kind: TYPOGRAPHY_PRESET_KIND, typography: {} }).ok, false);
  assert.equal(validateTypographyPreset('junk').ok, false);
});

await check('C3 saved presets via storage stub', () => {
  const mem = new Map();
  const storage = { getItem: (k) => (mem.has(k) ? mem.get(k) : null), setItem: (k, v) => mem.set(k, v) };
  assert.deepEqual(loadSavedTypographyPresets(storage), []);
  const list = [{ id: 'p1', name: 'Test', createdAt: '2026-12-04', typography: normalizeTypography(undefined) }];
  assert.equal(saveSavedTypographyPresets(storage, list), true);
  assert.equal(loadSavedTypographyPresets(storage).length, 1);
  assert.equal(loadSavedTypographyPresets(null).length, 0);
  assert.equal(loadSavedTypographyPresets({ getItem: () => '{bad json' }).length, 0);
});

// ---------------------------------------------------------------- D. Apply / reset / restore
await check('D1 apply-to-all sets global, clears overrides, keeps sizes', () => {
  const s = stateWith({
    'global.family': 'Inter',
    'sections.campaign.family': 'Archivo',
    'elements.promo-headline.family': 'Anton',
    'elements.promo-headline.sizeDesktop': 64,
    'elements.product-title.family': 'Roboto',
  });
  const next = applyFamilyToAll(s, 'Anton');
  assert.equal(next.global.family, 'Anton');
  assert.equal(next.sections.campaign.family, null);
  assert.equal(next.elements['promo-headline'].family, null);
  assert.equal(next.elements['product-title'].family, null);
  assert.equal(next.elements['promo-headline'].sizeDesktop, 64); // sizes untouched
  assert.equal(resolveTypography('product-title', next).family, 'Anton');
  assert.equal(resolveTypography('promo-headline', next).inheritedFrom.family, 'global');
  // input not mutated
  assert.equal(s.elements['promo-headline'].family, 'Anton');
});

await check('D2 clearOverridesAt: element, section, all', () => {
  const s = stateWith({
    'sections.campaign.family': 'Archivo',
    'elements.promo-headline.family': 'Anton',
    'elements.product-title.weight': 800,
  });
  const byEl = clearOverridesAt(s, 'element', 'promo-headline');
  assert.equal(byEl.elements['promo-headline'].family, null);
  assert.equal(byEl.sections.campaign.family, 'Archivo');
  const bySec = clearOverridesAt(s, 'section', 'campaign');
  assert.equal(bySec.sections.campaign.family, null);
  assert.equal(bySec.elements['promo-headline'].family, 'Anton');
  const all = clearOverridesAt(s, 'all');
  assert.equal(all.sections.campaign.family, null);
  assert.equal(all.elements['promo-headline'].family, null);
  assert.equal(all.elements['product-title'].weight, null);
  assert.equal(all.global.family, null);
});

await check('D3 resetLevelTo restores the published level only', () => {
  const draft = stateWith({ 'global.family': 'Inter', 'elements.promo-headline.family': 'Anton' });
  const published = stateWith({ 'global.family': 'Roboto', 'elements.promo-headline.family': 'Archivo' });
  const next = resetLevelTo(draft, published, 'element', 'promo-headline');
  assert.equal(next.elements['promo-headline'].family, 'Archivo');
  assert.equal(next.global.family, 'Inter'); // untouched
});

await check('D4 restore-original + diffTypography', () => {
  const s = stateWith({ 'global.family': 'Inter' });
  const orig = restoreOriginalTypography();
  assert.equal(resolveTypography('promo-headline', orig).family, null);
  assert.equal(diffTypography(orig, s).length, 1);
  assert.equal(diffTypography(orig, orig).length, 0);
  assert.equal(diffTypography(s, orig)[0].path, 'typography.global.family');
});

await check('D5 typographyToPairs covers every control once', () => {
  const pairs = typographyToPairs(normalizeTypography(undefined));
  assert.equal(pairs.length, 13 * (1 + TYPOGRAPHY_SECTIONS.length + TYPOGRAPHY_TARGETS.length));
  const keys = pairs.map(([, k]) => k);
  assert.equal(new Set(keys).size, keys.length);
  assert.ok(keys.includes('storefront') === false);
  assert.ok(keys.every((k) => k.startsWith('typography.')));
});

await check('D6 validateTypographyObject + typographyDirty', () => {
  const res = validateTypographyObject({ global: { family: 'Inter', bogus: 1 }, sections: { nope: {} }, version: 1 });
  assert.equal(res.ok, true);
  assert.equal(res.checked.global.family, 'Inter');
  assert.ok(res.warnings.length >= 2);
  assert.equal(validateTypographyObject('junk').ok, false);
  assert.equal(validateTypographyObject(null).ok, false);
  const fakeStore = (draft, published) => ({ draft: { storefront: { [TYPOGRAPHY_KEY]: draft } }, published: { storefront: { [TYPOGRAPHY_KEY]: published } } });
  assert.equal(typographyDirty(fakeStore(undefined, undefined)), false);
  assert.equal(typographyDirty(fakeStore(normalizeTypography(undefined), normalizeTypography(undefined))), false);
  assert.equal(typographyDirty(fakeStore(stateWith({ 'global.family': 'Inter' }), normalizeTypography(undefined))), true);
});

// ---------------------------------------------------------------- E. Catalog
await check('E1 bundled snapshot: 1,961 families, 567 variable, 5 categories', () => {
  assert.equal(GOOGLE_FONTS_SNAPSHOT.families, 1961);
  assert.equal(GOOGLE_FONTS_SNAPSHOT.items.length, 1961);
  assert.equal(GOOGLE_FONTS_SNAPSHOT.variableFamilies, 567);
  assert.deepEqual(GOOGLE_FONTS_SNAPSHOT.categories, ['sans-serif', 'serif', 'display', 'handwriting', 'monospace']);
  assert.ok(GOOGLE_FONTS_SNAPSHOT.subsets.includes('latin'));
  assert.ok(GOOGLE_FONTS_SNAPSHOT.subsets.includes('cyrillic'));
});

await check('E2 decode: Roboto weights/italics/axes/subsets', () => {
  const cat = bundledCatalog();
  assert.equal(cat.families.length, 1961);
  const roboto = cat.byName.get('Roboto');
  assert.equal(roboto.category, 'sans-serif');
  assert.deepEqual(roboto.weights, [100, 200, 300, 400, 500, 600, 700, 800, 900]);
  assert.deepEqual(roboto.italics, [100, 200, 300, 400, 500, 600, 700, 800, 900]);
  assert.equal(roboto.variable, true);
  assert.deepEqual(roboto.axes.find((a) => a.tag === 'wght'), { tag: 'wght', min: 100, max: 900, default: 400 });
  assert.ok(roboto.subsets.includes('latin'));
  assert.ok(roboto.subsets.includes('cyrillic'));
  const zilla = cat.byName.get('Zilla Slab');
  assert.equal(zilla.variable, false);
  assert.equal(zilla.category, 'serif');
  assert.deepEqual(zilla.weights, [300, 400, 500, 600, 700]);
});

await check('E3 search: family outside the initial list is findable', () => {
  const cat = bundledCatalog();
  const hits = searchFamilies(cat, { query: 'zilla' });
  assert.equal(hits[0].family, 'Zilla Slab');
  assert.ok(hits.some((f) => f.family === 'Zilla Slab Highlight'));
  const yeseva = searchFamilies(cat, { query: 'yeseva' });
  assert.equal(yeseva[0].family, 'Yeseva One');
  assert.equal(searchFamilies(cat, { query: 'zzz-no-such-font' }).length, 0);
});

await check('E4 filters: category, subset, variable/static, favorites, recent', () => {
  const cat = bundledCatalog();
  assert.equal(searchFamilies(cat, { variable: true }).length, 567);
  assert.ok(searchFamilies(cat, { variable: false }).length > 1300);
  const cyr = searchFamilies(cat, { subset: 'cyrillic' });
  assert.equal(cyr.length, 296);
  assert.ok(cyr.some((f) => f.family === 'Roboto'));
  const disp = searchFamilies(cat, { category: 'display' });
  assert.ok(disp.length > 400);
  assert.ok(disp.every((f) => f.category === 'display'));
  const both = searchFamilies(cat, { category: 'monospace', variable: true });
  assert.ok(both.length > 0 && both.every((f) => f.category === 'monospace' && f.variable));
  const favs = searchFamilies(cat, { favorites: new Set(['Inter', 'Roboto']), favoritesOnly: true });
  assert.deepEqual(favs.map((f) => f.family).sort(), ['Inter', 'Roboto']);
  const recent = searchFamilies(cat, { recent: ['Zilla Slab', 'Inter'], recentOnly: true });
  assert.deepEqual(recent.map((f) => f.family), ['Zilla Slab', 'Inter']); // recent order kept
  // No query -> popularity order (Roboto near the top).
  const top = searchFamilies(cat, {});
  assert.ok(top[0].popularity <= top[10].popularity);
});

await check('E5 compactMetadata round-trips a synthetic payload', () => {
  const snap = compactMetadata({
    familyMetadataList: [
      { family: 'Test Sans', category: 'Sans Serif', subsets: ['latin'], fonts: { 400: {}, '700i': {} }, axes: [{ tag: 'wght', min: 100, max: 900, defaultValue: 400 }], popularity: 5 },
      { family: 'Test Serif', category: 'Serif', subsets: ['latin', 'cyrillic'], fonts: { 400: {} }, axes: [], popularity: 9 },
    ],
  });
  assert.equal(snap.families, 2);
  const cat = decodeCatalog(snap);
  assert.equal(cat.byName.get('Test Sans').variable, true);
  assert.deepEqual(cat.byName.get('Test Sans').weights, [400]);
  assert.deepEqual(cat.byName.get('Test Sans').italics, [700]);
  assert.deepEqual(cat.byName.get('Test Serif').subsets, ['latin', 'cyrillic']); // input order preserved
  assert.throws(() => compactMetadata({ familyMetadataList: [] }), /looks wrong/);
});

await check('E6 loadFontCatalog: seeded cache skips refresh, no network', async () => {
  const mem = new Map();
  const storage = { getItem: (k) => (mem.has(k) ? mem.get(k) : null), setItem: (k, v) => mem.set(k, v) };
  storage.setItem(CATALOG_CACHE_KEY, JSON.stringify(GOOGLE_FONTS_SNAPSHOT));
  storage.setItem(CATALOG_CACHE_AT_KEY, String(Date.now()));
  let fetchCalled = false;
  const res = await loadFontCatalog({ storage, fetchImpl: async () => { fetchCalled = true; throw new Error('must not fetch'); } });
  assert.equal(fetchCalled, false);
  assert.equal(res.origin, 'cache');
  assert.equal(res.families.length, 1961);
  assert.equal(res.refreshError, null);
});

await check('E7 loadFontCatalog: refresh failure keeps last-good + reports it', async () => {
  const res = await loadFontCatalog({
    storage: null,
    now: Date.now() + 48 * 3600 * 1000, // force the 24h refresh window open
    fetchImpl: async () => { throw new Error('network down'); },
  });
  assert.equal(res.origin, 'bundled');
  assert.equal(res.families.length, 1961);
  assert.ok(res.refreshError && res.refreshError.includes('network down'));
});

// ---------------------------------------------------------------- F. Delivery
await check('F1 collectSelectedFonts: only used families + needed weights', () => {
  const s = stateWith({
    'global.family': 'Inter',
    'global.weight': 400,
    'elements.promo-headline.family': 'Anton',
    'elements.promo-headline.weight': 400,
    'elements.product-title.family': 'Inter',
    'elements.product-title.weight': 700,
    'elements.buttons.style': 'italic',
  });
  const used = collectSelectedFonts(s, undefined, bundledCatalog());
  assert.deepEqual(used.map((f) => f.family), ['Anton', 'Inter']);
  assert.deepEqual(used.find((f) => f.family === 'Inter').weights, [400, 700]);
  assert.equal(used.find((f) => f.family === 'Inter').italics, true); // buttons italic
  assert.equal(used.find((f) => f.family === 'Anton').axes, null); // Anton is static
  assert.equal(collectSelectedFonts(normalizeTypography(undefined)).length, 0);
});

await check('F2 css2 URLs: static, variable, italic, display=swap', () => {
  const staticUrl = buildFontCss2Url([{ family: 'Inter', weights: [400, 700], italics: false, axes: null }]);
  assert.equal(staticUrl, 'https://fonts.googleapis.com/css2?family=Inter:wght@400;700&display=swap');
  const varUrl = buildFontCss2Url([{ family: 'Inter', weights: [400], italics: false, axes: [{ tag: 'opsz', min: 14, max: 32, default: 14 }, { tag: 'wght', min: 100, max: 900, default: 400 }] }]);
  assert.equal(varUrl, 'https://fonts.googleapis.com/css2?family=Inter:opsz@14..32,wght@100..900&display=swap');
  const italUrl = buildFontCss2Url([{ family: 'Roboto', weights: [400, 700], italics: true, axes: null }]);
  assert.equal(italUrl, 'https://fonts.googleapis.com/css2?family=Roboto:ital,wght@0,400;0,700;1,400;1,700&display=swap');
  const varItal = buildFontCss2Url([{ family: 'Inter', weights: [400], italics: true, axes: [{ tag: 'wght', min: 100, max: 900, default: 400 }] }]);
  assert.equal(varItal, 'https://fonts.googleapis.com/css2?family=Inter:ital,wght@0,100..900;1,100..900&display=swap');
  assert.equal(buildFontCss2Url([]), null);
  assert.equal(buildFontCss2Url(null), null);
  assert.equal(css2UrlForFamily('Zilla Slab', { weights: [400] }), 'https://fonts.googleapis.com/css2?family=Zilla+Slab:wght@400&display=swap');
});

await check('F3 fallback stacks per category', () => {
  assert.ok(fontStackFor('Inter', 'sans-serif').startsWith("'Inter', system-ui"));
  assert.ok(fontStackFor('Playfair Display', 'serif').includes('Georgia'));
  assert.ok(fontStackFor('JetBrains Mono', 'monospace').includes('ui-monospace'));
  assert.ok(fontStackFor('Caveat', 'handwriting').includes('cursive'));
  assert.equal(fontStackFor(null, 'sans-serif'), fontStackFor(undefined, 'sans-serif'));
});

await check('F4 styleForResolved: sizes, gradient, shadow, outline', () => {
  const r = resolveTypography('promo-headline', stateWith({
    'elements.promo-headline.family': 'Anton',
    'elements.promo-headline.gradient': 'lime',
    'elements.promo-headline.shadow': 'soft',
  }));
  const st = styleForResolved(r, { viewport: 'desktop', category: 'display' });
  assert.equal(st.fontFamily, "'Anton', system-ui, -apple-system, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif");
  assert.equal(st.fontSize, '48px');
  assert.equal(st.backgroundClip, 'text');
  assert.equal(st.color, 'transparent');
  assert.ok(st.textShadow.length > 0);
  const mobile = styleForResolved(r, { viewport: 'mobile' });
  assert.equal(mobile.fontSize, '38px'); // live campaign base 48 * 0.8
  const outlined = styleForResolved(resolveTypography('badges', stateWith({ 'elements.badges.outline': 'bold' })));
  assert.equal(outlined.WebkitTextStroke, '1px currentColor');
});

await check('F5 storefront CSS: vars for all targets, no TBD selectors, mobile query', () => {
  const css = typographyCssForStorefront(stateWith({ 'global.family': 'Inter' }));
  for (const t of TYPOGRAPHY_TARGETS) {
    assert.ok(css.includes(`--dh-typo-${t.id}-family:`), `missing var ${t.id}`);
  }
  assert.ok(!css.includes('TBD'));
  assert.ok(css.includes('@media (max-width:640px)'));
  assert.ok(css.includes('.dh-b-headline'));
  assert.ok(css.includes("font-family:var(--dh-typo-promo-headline-family)"));
});

// ---------------------------------------------------------------- G. Loader queue
await check('G1 bounded queue: max 3 concurrent, FIFO, dedupe', async () => {
  let active = 0;
  let maxActive = 0;
  const started = [];
  const loadOne = (family) => new Promise((resolve) => {
    active += 1;
    maxActive = Math.max(maxActive, active);
    started.push(family);
    setTimeout(() => { active -= 1; resolve('loaded'); }, 10);
  });
  const loader = createFontLoader({ maxConcurrent: 3, loadOne });
  const families = ['A', 'B', 'C', 'D', 'E', 'F', 'G'];
  const results = await Promise.all(families.map((f) => loader.load(f)));
  assert.deepEqual(results, Array(7).fill('loaded'));
  assert.ok(maxActive <= 3, `max concurrent was ${maxActive}`);
  assert.deepEqual(started, families); // FIFO
  // The last .finally (active -= 1) can land a microtask after the
  // Promise.all continuation — let it settle before asserting counts.
  await new Promise((r) => setTimeout(r, 0));
  assert.equal(loader.loadedCount, 7);
  assert.equal(loader.pendingCount, 0);
  // Dedupe: a second load of an already-loaded family does not re-request.
  let secondCalls = 0;
  const loader2 = createFontLoader({ maxConcurrent: 3, loadOne: async () => { secondCalls += 1; return 'loaded'; } });
  await loader2.load('Inter');
  await loader2.load('Inter');
  await Promise.all([loader2.load('Roboto'), loader2.load('Roboto')]);
  assert.equal(secondCalls, 2);
});

// ---------------------------------------------------------------- H. UI (jsdom)
const { JSDOM } = require(jsdomPath);

async function makeApp() {
  const dom = new JSDOM('<!doctype html><html><head></head><body><div id="dh-content"></div><div id="dh-toasts"></div></body></html>', { url: 'https://dramahusky.com/ldd-control' });
  global.window = dom.window;
  global.document = dom.window.document;
  global.localStorage = dom.window.localStorage;
  global.CSS = dom.window.CSS;
  // Seed the catalog cache so no network refresh is attempted.
  dom.window.localStorage.setItem(CATALOG_CACHE_KEY, JSON.stringify(GOOGLE_FONTS_SNAPSHOT));
  dom.window.localStorage.setItem(CATALOG_CACHE_AT_KEY, String(Date.now()));

  const { SettingsStore } = await import('../../admin/src/store.js');
  const { storefrontDefaults, marketingDefaults } = await import('../../shared/config-schema.js');
  const { cartDefaults } = await import('../../shared/cart-schema.js');
  const sf = { ...JSON.parse(JSON.stringify(storefrontDefaults)), cart: JSON.parse(JSON.stringify(cartDefaults)), enabled: true };
  const mk = { ...JSON.parse(JSON.stringify(marketingDefaults)), enabled: true };
  const fetchStub = async (url, opts = {}) => {
    if ((opts.method || 'GET') === 'PUT') return { ok: true, status: 200, json: async () => JSON.parse(opts.body) };
    const isSf = url === '/ldd-control/settings';
    return { ok: true, status: 200, json: async () => JSON.parse(JSON.stringify(isSf ? sf : mk)) };
  };
  const store = new SettingsStore(fetchStub);
  await store.load('test-token');
  const content = dom.window.document.getElementById('dh-content');
  const { renderTypography, mountTypography } = await import('../../admin/src/sections/typography.js');
  content.innerHTML = renderTypography({ store });
  const ctl = mountTypography({ store }, content);
  // Let the async catalog load settle.
  await new Promise((r) => setTimeout(r, 50));
  return { dom, store, content, ctl, renderTypography };
}

function fire(el, type, opts = {}) {
  const win = el.ownerDocument.defaultView;
  const ev = new win.Event(type, { bubbles: true, cancelable: true, ...opts });
  el.dispatchEvent(ev);
}

await check('H1 section renders: 17 targets, global editor, preview samples', async () => {
  const { content, ctl } = await makeApp();
  try {
    assert.equal(content.querySelectorAll('[data-typo-target]').length, 17);
    assert.ok(content.querySelector('[data-typo-editor="global"]'));
    assert.ok(content.querySelector('#dh-typo-scope-block'));
    assert.ok(content.querySelector('#dh-typo-preview'));
    assert.ok(content.querySelectorAll('[data-sample]').length >= 10);
    assert.ok(ctl.catalog && ctl.catalog.families.length === 1961);
    assert.ok(content.querySelector('#dh-typo-catalog-status').textContent.includes('1,961'));
  } finally { ctl.destroy(); }
});

await check('H2 control edit updates draft + live preview, undo reverts', async () => {
  const { store, content, ctl } = await makeApp();
  try {
    // Pick the promo-headline target, set its desktop size to 72.
    content.querySelector('[data-typo-target="promo-headline"]').click();
    const sizeInput = content.querySelector('[data-typo-editor="current"] input[type="number"][data-typo-control="sizeDesktop"]');
    assert.ok(sizeInput, 'size input present');
    sizeInput.value = '72';
    fire(sizeInput, 'input');
    assert.equal(store.value('storefront', 'typography.elements.promo-headline.sizeDesktop'), 72);
    const sample = content.querySelector('[data-sample="promo-headline"] .dh-typo-sample-text');
    assert.ok(sample.style.fontSize === '72px', `preview size is ${sample.style.fontSize}`);
    assert.ok(store.dirty);
    // Undo via the store reverts both draft and preview.
    assert.equal(store.undo(), true);
    assert.ok(store.value('storefront', 'typography.elements.promo-headline.sizeDesktop') == null);
    const sample2 = content.querySelector('[data-sample="promo-headline"] .dh-typo-sample-text');
    assert.ok(sample2.style.fontSize === '48px', `preview reverted to ${sample2.style.fontSize}`);
  } finally { ctl.destroy(); }
});

await check('H3 picker: search finds a font outside the visible list, select applies it', async () => {
  const { store, content, ctl } = await makeApp();
  try {
    content.querySelector('[data-typo-action="pick-font"][data-scope="global"]').click();
    const picker = content.querySelector('#dh-typo-picker');
    assert.equal(picker.hidden, false);
    const search = picker.querySelector('[data-typo-picker-search]');
    search.value = 'zilla';
    fire(search, 'input');
    const rows = picker.querySelectorAll('[data-typo-font-row]');
    assert.ok(rows.length > 0, 'rows rendered');
    assert.ok([...rows].some((r) => r.getAttribute('data-family') === 'Zilla Slab'), 'Zilla Slab in results');
    const useBtn = picker.querySelector('[data-typo-select-font="Zilla Slab"]');
    assert.ok(useBtn, 'use button present');
    useBtn.click();
    assert.equal(store.value('storefront', 'typography.global.family'), 'Zilla Slab');
    assert.equal(picker.hidden, true);
  } finally { ctl.destroy(); }
});

await check('H4 preset apply + apply-to-all + restore original', async () => {
  const { store, content, ctl } = await makeApp();
  try {
    content.querySelector('[data-typo-preset-apply="streetwear-bold"]').click();
    assert.equal(store.value('storefront', 'typography.elements.promo-headline.family'), 'Anton');
    assert.equal(store.value('storefront', 'typography.elements.promo-headline.sizeDesktop'), 64);
    // Apply-to-all from the promo headline (needs the confirm modal: click OK).
    const applySel = content.querySelector('[data-typo-apply-source]');
    applySel.value = 'promo-headline';
    content.querySelector('[data-typo-action="apply-to-all"]').click();
    await new Promise((r) => setTimeout(r, 10));
    document.querySelector('.dh-modal [data-ok]').click();
    await new Promise((r) => setTimeout(r, 10));
    assert.equal(store.value('storefront', 'typography.global.family'), 'Anton');
    assert.equal(store.value('storefront', 'typography.elements.promo-headline.family'), null);
    assert.equal(store.value('storefront', 'typography.elements.promo-headline.sizeDesktop'), 64);
    // Restore original (confirm modal).
    content.querySelector('[data-typo-action="restore-original"]').click();
    await new Promise((r) => setTimeout(r, 10));
    document.querySelector('.dh-modal [data-ok]').click();
    await new Promise((r) => setTimeout(r, 10));
    assert.equal(store.value('storefront', 'typography.global.family'), null);
    assert.equal(resolveTypography('promo-headline', getTypography(store.draft.storefront)).family, null);
  } finally { ctl.destroy(); }
});

await check('H5 save round-trips typography through the server normalize()', async () => {
  const { store, content, ctl } = await makeApp();
  try {
    // The merged server: PUT runs the body through the real shared
    // normalize() and echoes it (no key is dropped anymore).
    const roundTripFetch = async (url, opts = {}) => {
      if ((opts.method || 'GET') === 'PUT') {
        const body = normalizeShared(JSON.parse(opts.body));
        return { ok: true, status: 200, json: async () => body };
      }
      return { ok: true, status: 200, json: async () => ({}) };
    };
    store.fetch = roundTripFetch;
    store.set('storefront', 'typography.global.family', 'Inter');
    assert.equal(store.dirty, true);
    const res = await store.save('test-token');
    assert.equal(res.ok, true);
    // The studio key survives the server round-trip in draft + published.
    assert.equal(store.value('storefront', 'typography.global.family'), 'Inter');
    assert.equal(store.publishedValue('storefront', 'typography.global.family'), 'Inter');
    assert.equal(store.dirty, false);
    // No localStorage mirror is written anymore (merge removed it).
    assert.equal(window.localStorage.getItem('dh-typography-mirror-v1'), null);
  } finally { ctl.destroy(); }
});

await check('H6 viewport switch + sample text + dark preview', async () => {
  const { content, ctl } = await makeApp();
  try {
    content.querySelector('[data-typo-viewport="mobile"]').click();
    const preview = content.querySelector('#dh-typo-preview');
    assert.equal(preview.style.maxWidth, '390px');
    const sampleInput = content.querySelector('[data-typo-sample-text]');
    sampleInput.value = 'HELLO DRAMA';
    fire(sampleInput, 'input');
    assert.ok(content.querySelector('[data-sample="promo-headline"] .dh-typo-sample-text').textContent.includes('HELLO DRAMA'));
    content.querySelector('[data-typo-action="toggle-preview-theme"]').click();
    assert.equal(preview.dataset.theme, 'dark');
  } finally { ctl.destroy(); }
});

console.log(`\ntypography: ${passed} PASS, ${failed} FAIL${failures.length ? ` — failed: ${failures.join('; ')}` : ''}`);
process.exit(failed ? 1 : 0);
