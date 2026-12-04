// tests/animation/run-animation-tests.mjs — Animation Studio tests (R5).
// Run: node tests/animation/run-animation-tests.mjs
//
// What it proves (real results only — every check prints PASS/FAIL):
//   A. Schema: normalizeAnimation defaults, clamping, unknown-key drops.
//   B. Per-feature enable/disable: master switch, per-surface enable,
//      reduced-motion resolution (global off + per-surface fade override),
//      mobile intensity scaling.
//   C. Presets: built-ins, file validation, localStorage save/load/
//      duplicate/delete semantics (pure helpers).
//   D. Reset / restore-original / diff.
//   E. CSS generation: transform/opacity-only keyframes, .dh-anim-on
//      gating (visible fallback), reduced-motion media query + class,
//      mobile intensity media query, offscreen-pause rule, and the
//      View Cart button exclusion (no entrance rule ever targets it).
//   F. Store integration: animationToPairs, animationDirty,
//      validateAnimationObject.
//   G. Replay: the preview bridge convention — dh:replay-animations is
//      dispatched by the section's replay path (jsdom), and the generated
//      CSS restarts via the .dh-anim-on gate.
//   H. UI (jsdom): section renders, surface select, control edit ->
//      store draft + live preview, undo reverts, preset apply, replay
//      button, reduced-motion simulation, save round-trips animation
//      through the server normalize().
//
// No network. jsdom comes from tests/cart/node_modules.

import { strict as assert } from 'node:assert';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const jsdomPath = path.join(repoRoot, 'tests', 'cart', 'node_modules', 'jsdom');

import {
  ANIMATION_SURFACES, SURFACE_IDS, CONTROL_KEYS, GLOBAL_CONTROL_KEYS,
  CART_EXCLUSION_SELECTORS,
  normalizeAnimation, resolveSurface, resolveAllSurfaces, enabledSurfaces,
  animationCssForStorefront, animationDefaults, globalDefaults,
  BUILTIN_PRESETS, validateAnimationPreset, animationPresetFile,
  resetSurfaceTo, restoreOriginalAnimation, diffAnimation,
  getAnimation, animationToPairs, validateAnimationObject, animationDirty,
  loadSavedAnimationPresets, saveSavedAnimationPresets,
  ANIMATION_KEY, ANIMATION_PRESET_KIND, ANIMATION_PRESETS_KEY,
} from '../../admin/src/sections/animation-schema.js';
import { normalize as normalizeShared } from '../../shared/config-schema.js';

let passed = 0;
let failed = 0;
const failures = [];
async function check(name, fn) {
  try {
    await fn();
    passed++;
    console.log(`PASS ${name}`);
  } catch (e) {
    failed++;
    failures.push(name);
    console.log(`FAIL ${name}: ${e?.message || e}`);
  }
}

// ---------------------------------------------------------------- A. Schema
await check('A1 defaults: 11 surfaces, original look (cards slide, Beans pops, banner rises)', () => {
  const d = animationDefaults();
  assert.equal(SURFACE_IDS.length, 11);
  assert.equal(d.version, 1);
  assert.equal(d.global.enabled, true);
  assert.equal(d.global.respectReducedMotion, true);
  assert.equal(d.global.reducedMode, 'off');
  assert.equal(d.global.mobileIntensity, 60);
  assert.equal(d.global.pauseOffscreen, true);
  assert.equal(d.global.revealFallback, true);
  assert.equal(d.surfaces.productCards.enabled, true);
  assert.equal(d.surfaces.productCards.style, 'slide');
  assert.equal(d.surfaces.beans.enabled, true);
  assert.equal(d.surfaces.beans.style, 'pop');
  assert.equal(d.surfaces.banner.enabled, true);
  assert.equal(d.surfaces.banner.style, 'rise');
  assert.equal(d.surfaces.popups.exit, 'fade');
  assert.equal(d.surfaces.cart.direction, 'right');
  assert.equal(d.surfaces.buttons.hover, 'lift');
  assert.equal(d.surfaces.homepage.style, 'fade');
});

await check('A2 normalize clamps: duration, speed, intensity, stagger, delay', () => {
  const n = normalizeAnimation({
    global: { mobileIntensity: 250, reducedMode: 'bogus' },
    surfaces: {
      homepage: { duration: 5000, speed: 9, intensity: -5, stagger: 999, delay: 9999, style: 'bogus', easing: 'bogus', direction: 'bogus', exit: 'bogus', hover: 'bogus', reduced: 'bogus' },
    },
  });
  assert.equal(n.surfaces.homepage.duration, 1200);
  assert.equal(n.surfaces.homepage.speed, 2);
  assert.equal(n.surfaces.homepage.intensity, 0);
  assert.equal(n.surfaces.homepage.stagger, 300);
  assert.equal(n.surfaces.homepage.delay, 1000);
  assert.equal(n.surfaces.homepage.style, 'fade'); // default kept on bad value
  assert.equal(n.surfaces.homepage.easing, 'ease-out');
  assert.equal(n.surfaces.homepage.direction, 'up');
  assert.equal(n.surfaces.homepage.exit, 'none');
  assert.equal(n.surfaces.homepage.hover, 'none');
  assert.equal(n.surfaces.homepage.reduced, 'inherit');
  assert.equal(n.global.mobileIntensity, 100);
  assert.equal(n.global.reducedMode, 'off');
});

await check('A3 normalize drops unknown surfaces, controls and keys; non-object -> defaults', () => {
  const n = normalizeAnimation({
    bogusTop: 1,
    global: { bogus: 1, enabled: false },
    surfaces: { homepage: { bogus: 1 }, notASurface: { enabled: true } },
  });
  assert.equal(n.global.enabled, false);
  assert.equal(n.global.bogus, undefined);
  assert.equal(n.bogusTop, undefined);
  assert.equal(n.surfaces.homepage.bogus, undefined);
  assert.equal(n.surfaces.notASurface, undefined);
  assert.deepEqual(normalizeAnimation(null), animationDefaults());
  assert.deepEqual(normalizeAnimation('nope'), animationDefaults());
  assert.deepEqual(normalizeAnimation([]), animationDefaults());
});

await check('A4 duration snaps to the 50 ms step; speed divides duration at resolve time', () => {
  const n = normalizeAnimation({ surfaces: { homepage: { duration: 527 } } });
  assert.equal(n.surfaces.homepage.duration, 550);
  const r = resolveSurface('homepage', { surfaces: { homepage: { duration: 600, speed: 2 } } });
  assert.equal(r.duration, 300);
});

// ------------------------------------------------- B. Enable/disable + env
await check('B1 master switch off disables every surface', () => {
  const state = animationDefaults();
  state.global.enabled = false;
  const resolved = resolveAllSurfaces(state);
  assert.ok(Object.values(resolved).every((r) => r.enabled === false));
  assert.deepEqual(enabledSurfaces(state), []);
});

await check('B2 per-surface enable/disable is independent', () => {
  const state = animationDefaults();
  state.surfaces.homepage.enabled = false;
  state.surfaces.beans.enabled = false;
  const enabled = enabledSurfaces(state);
  assert.ok(!enabled.includes('homepage'));
  assert.ok(!enabled.includes('beans'));
  assert.ok(enabled.includes('productCards'));
  assert.ok(enabled.includes('banner'));
  // Disabling one surface does not change another's resolved style.
  assert.equal(resolveSurface('productCards', state).style, 'slide');
});

await check('B3 reduced motion, global mode off: every surface disabled', () => {
  const state = animationDefaults(); // reducedMode 'off'
  const resolved = resolveAllSurfaces(state, { reducedMotion: true });
  assert.ok(Object.values(resolved).every((r) => r.enabled === false));
  assert.equal(resolveSurface('homepage', state, { reducedMotion: true }).reduced, 'off');
});

await check('B4 reduced motion, global mode fade: fade-only, short, no stagger/hover', () => {
  const state = animationDefaults();
  state.global.reducedMode = 'fade';
  const r = resolveSurface('productCards', state, { reducedMotion: true });
  assert.equal(r.enabled, true);
  assert.equal(r.style, 'fade');
  assert.ok(r.duration <= 200);
  assert.equal(r.stagger, 0);
  assert.equal(r.delay, 0);
  assert.equal(r.hover, 'none');
  assert.ok(r.intensity <= 30);
  assert.equal(r.reduced, 'fade');
});

await check('B5 per-surface reduced override beats the global mode', () => {
  const state = animationDefaults(); // global mode 'off'
  state.surfaces.beans.reduced = 'fade';
  const beans = resolveSurface('beans', state, { reducedMotion: true });
  assert.equal(beans.enabled, true);
  assert.equal(beans.style, 'fade');
  assert.equal(beans.reduced, 'fade');
  // A surface set to 'off' stays off even when the global mode is 'fade'.
  state.global.reducedMode = 'fade';
  state.surfaces.banner.reduced = 'off';
  assert.equal(resolveSurface('banner', state, { reducedMotion: true }).enabled, false);
  assert.equal(resolveSurface('beans', state, { reducedMotion: true }).enabled, true);
});

await check('B6 reduced motion ignored when respectReducedMotion is false', () => {
  const state = animationDefaults();
  state.global.respectReducedMotion = false;
  const r = resolveSurface('homepage', state, { reducedMotion: true });
  assert.equal(r.enabled, true);
  assert.equal(r.style, 'fade');
  assert.equal(r.duration, 600);
});

await check('B7 mobile scales intensity by global.mobileIntensity', () => {
  const state = animationDefaults();
  state.global.mobileIntensity = 50;
  const desktop = resolveSurface('beans', state, { mobile: false });
  const mobile = resolveSurface('beans', state, { mobile: true });
  assert.equal(desktop.intensity, 80);
  assert.equal(mobile.intensity, 40);
  assert.equal(mobile.mobile, true);
});

await check('B8 unknown surface throws; every surface resolves without env', () => {
  assert.throws(() => resolveSurface('nope', animationDefaults()), /Unknown animation surface/);
  const all = resolveAllSurfaces(animationDefaults());
  assert.equal(Object.keys(all).length, 11);
  for (const id of SURFACE_IDS) assert.equal(all[id].surface, id);
});

// ---------------------------------------------------------------- C. Presets
await check('C1 built-ins: 5 presets, each normalizes cleanly and differs from original', () => {
  assert.equal(BUILTIN_PRESETS.length, 5);
  const ids = BUILTIN_PRESETS.map((p) => p.id);
  assert.deepEqual(ids, ['original', 'cinematic', 'snappy', 'playful', 'calm']);
  for (const p of BUILTIN_PRESETS) {
    const n = normalizeAnimation(p.animation);
    assert.equal(JSON.stringify(n), JSON.stringify(p.animation), `${p.id} is already normalized`);
  }
  const cinematic = BUILTIN_PRESETS.find((p) => p.id === 'cinematic');
  assert.equal(cinematic.animation.surfaces.homepage.duration, 900);
  assert.equal(cinematic.animation.surfaces.homepage.easing, 'spring');
  const snappy = BUILTIN_PRESETS.find((p) => p.id === 'snappy');
  assert.equal(snappy.animation.surfaces.homepage.duration, 250);
  assert.equal(snappy.animation.surfaces.homepage.stagger, 0);
  const calm = BUILTIN_PRESETS.find((p) => p.id === 'calm');
  assert.ok(Object.values(calm.animation.surfaces).every((s) => s.style === 'fade'));
  assert.equal(calm.animation.global.reducedMode, 'fade');
  const original = BUILTIN_PRESETS.find((p) => p.id === 'original');
  assert.deepEqual(original.animation, animationDefaults());
});

await check('C2 preset file validation: wrong kind, missing name, missing animation rejected', () => {
  assert.equal(validateAnimationPreset(null).ok, false);
  assert.equal(validateAnimationPreset({}).ok, false);
  assert.equal(validateAnimationPreset({ kind: 'dramahusky-typography-preset', name: 'x', animation: {} }).ok, false);
  assert.equal(validateAnimationPreset({ kind: ANIMATION_PRESET_KIND, animation: {} }).ok, false);
  assert.equal(validateAnimationPreset({ kind: ANIMATION_PRESET_KIND, name: 'x' }).ok, false);
  const good = validateAnimationPreset({ kind: ANIMATION_PRESET_KIND, name: '  My Preset  ', animation: { surfaces: { homepage: { duration: 9999 } } } });
  assert.equal(good.ok, true);
  assert.equal(good.name, 'My Preset');
  assert.equal(good.animation.surfaces.homepage.duration, 1200); // clamped on import
});

await check('C3 preset file round-trips through animationPresetFile', () => {
  const state = animationDefaults();
  state.surfaces.homepage.duration = 700;
  const text = animationPresetFile('Holiday', state);
  const parsed = JSON.parse(text);
  assert.equal(parsed.kind, ANIMATION_PRESET_KIND);
  assert.equal(parsed.name, 'Holiday');
  const back = validateAnimationPreset(parsed);
  assert.equal(back.ok, true);
  assert.equal(back.animation.surfaces.homepage.duration, 700);
});

await check('C4 saved presets: localStorage save/load filters junk', () => {
  const mem = new Map();
  const storage = {
    getItem: (k) => (mem.has(k) ? mem.get(k) : null),
    setItem: (k, v) => mem.set(k, v),
  };
  assert.deepEqual(loadSavedAnimationPresets(null), []);
  assert.deepEqual(loadSavedAnimationPresets(storage), []);
  storage.setItem(ANIMATION_PRESETS_KEY, JSON.stringify([
    { id: 'a', name: 'A', animation: animationDefaults() },
    { id: 'b', name: 42, animation: animationDefaults() },
    null,
    { id: 'c', name: 'C' },
  ]));
  const list = loadSavedAnimationPresets(storage);
  assert.equal(list.length, 1);
  assert.equal(list[0].name, 'A');
  assert.equal(saveSavedAnimationPresets(storage, [{ id: 'x', name: 'X', animation: animationDefaults() }]), true);
  assert.equal(loadSavedAnimationPresets(storage).length, 1);
  assert.equal(saveSavedAnimationPresets(null, []), false);
});

// ------------------------------------------------- D. Reset / restore / diff
await check('D1 resetSurfaceTo restores one surface (and global) from published', () => {
  const state = animationDefaults();
  const published = animationDefaults();
  state.surfaces.homepage.duration = 1000;
  state.surfaces.beans.style = 'zoom';
  state.global.mobileIntensity = 10;
  const next = resetSurfaceTo(state, published, 'homepage');
  assert.equal(next.surfaces.homepage.duration, 600);
  assert.equal(next.surfaces.beans.style, 'zoom'); // untouched
  assert.equal(next.global.mobileIntensity, 10);
  const nextG = resetSurfaceTo(state, published, 'global');
  assert.equal(nextG.global.mobileIntensity, 60);
  assert.equal(nextG.surfaces.homepage.duration, 1000);
});

await check('D2 restoreOriginalAnimation returns the defaults; diff is empty after restore', () => {
  const state = animationDefaults();
  state.surfaces.homepage.duration = 1000;
  state.surfaces.beans.enabled = false;
  const restored = restoreOriginalAnimation();
  assert.deepEqual(restored, animationDefaults());
  assert.equal(diffAnimation(animationDefaults(), restored).length, 0);
  assert.ok(diffAnimation(animationDefaults(), state).length > 0);
});

await check('D3 diffAnimation lists changed paths only', () => {
  const a = animationDefaults();
  const b = animationDefaults();
  b.surfaces.homepage.duration = 1000;
  b.global.mobileIntensity = 20;
  const diff = diffAnimation(a, b);
  assert.deepEqual(diff.map((d) => d.path).sort(), ['animation.global.mobileIntensity', 'animation.surfaces.homepage.duration']);
  assert.equal(diff.find((d) => d.path.endsWith('duration')).from, 600);
  assert.equal(diff.find((d) => d.path.endsWith('duration')).to, 1000);
});

// ------------------------------------------------------------ E. CSS output
const css = animationCssForStorefront(animationDefaults());

await check('E1 CSS uses transform/opacity only — no layout properties animated', () => {
  // Keyframes and rules must never animate width/height/margin/top/left.
  const keyframeBlock = css.slice(0, css.indexOf('@media'));
  for (const prop of ['width:', 'height:', 'margin:', 'top:', 'left:', 'right:', 'bottom:']) {
    assert.ok(!new RegExp(`\\b${prop}`).test(keyframeBlock), `no ${prop} in keyframes`);
  }
  assert.ok(css.includes('@keyframes dh-a-fade'));
  assert.ok(css.includes('@keyframes dh-a-rise'));
  assert.ok(css.includes('@keyframes dh-a-pop'));
  assert.ok(css.includes('@keyframes dh-a-slide-right'));
  assert.ok(css.includes('@keyframes dh-a-exit-fade'));
});

await check('E2 entrance rules are gated on .dh-anim-on (visible fallback)', () => {
  // Every entrance animation declaration sits under .dh-anim-on.
  const animDecls = css.match(/animation:[^;]+;/g) || [];
  assert.ok(animDecls.length >= 11, `expected >=11 animation decls, got ${animDecls.length}`);
  for (const line of css.split('\n')) {
    if (line.includes('animation:') && line.includes('[data-dh-anim=')) {
      assert.ok(line.includes('.dh-anim-on'), `gated: ${line}`);
    }
  }
  // Fill mode is `both` so the end state is the resting state (no snap-back).
  assert.ok(css.includes('both'));
});

await check('E3 reduced-motion: media query + .dh-anim-reduced class both emitted', () => {
  assert.ok(css.includes('@media (prefers-reduced-motion: reduce)'));
  assert.ok(css.includes('.dh-anim-reduced.dh-anim-on [data-dh-anim]'));
  // Default reduced mode 'off' kills animations entirely.
  assert.ok(css.includes('animation:none!important'));
  const fadeCss = animationCssForStorefront({ global: { reducedMode: 'fade' } });
  assert.ok(fadeCss.includes('animation-name:dh-a-fade!important'));
  assert.ok(fadeCss.includes('animation-duration:200ms!important'));
  const noRespect = animationCssForStorefront({ global: { respectReducedMotion: false } });
  assert.ok(!noRespect.includes('prefers-reduced-motion'));
  assert.ok(!noRespect.includes('.dh-anim-reduced'));
});

await check('E4 mobile intensity media query scales every surface', () => {
  assert.ok(css.includes('@media (max-width:640px)'));
  for (const id of SURFACE_IDS) {
    assert.ok(css.includes(`--dh-anim-${id}-i:calc(`), `mobile calc for ${id}`);
  }
  // Desktop vars present too.
  assert.ok(css.includes('--dh-anim-beans-i:0.80'));
});

await check('E5 offscreen pause rule emitted when enabled, absent when off', () => {
  assert.ok(css.includes('.dh-anim-paused [data-dh-anim]'));
  assert.ok(css.includes('animation-play-state:paused!important'));
  const off = animationCssForStorefront({ global: { pauseOffscreen: false } });
  assert.ok(!off.includes('dh-anim-paused'));
});

await check('E6 View Cart button exclusion: hard rule present, no entrance rule targets it', () => {
  for (const sel of CART_EXCLUSION_SELECTORS) {
    assert.ok(css.includes(sel), `exclusion mentions ${sel}`);
  }
  const exclusionLine = css.split('\n').find((l) => l.includes('#dh-view-cart'));
  assert.ok(exclusionLine.includes('animation:none!important'), 'exclusion kills animation');
  // No [data-dh-anim] entrance selector mentions the cart button.
  for (const line of css.split('\n')) {
    if (line.includes('animation:') && line.includes('[data-dh-anim=')) {
      assert.ok(!line.includes('#dh-view-cart') && !line.includes('data-dh-cart-slot'), `no cart target: ${line}`);
    }
  }
  // Disabled surface emits no entrance rule at all.
  const disabled = animationCssForStorefront({ surfaces: { homepage: { enabled: false } } });
  assert.ok(!disabled.includes('[data-dh-anim="homepage"]{--dh-anim-i'), 'disabled surface has no entrance rule');
});

await check('E7 stagger uses --dh-anim-index; exit + hover rules emitted for configured surfaces', () => {
  assert.ok(css.includes('data-dh-anim-index'));
  assert.ok(css.includes('calc(0ms + var(--dh-anim-index,0)*60ms)') || css.includes('var(--dh-anim-index,0)*60ms'));
  assert.ok(css.includes('.dh-anim-exiting'));
  assert.ok(css.includes(':hover{transform:translateY(-4px)}'), 'lift hover');
});

await check('E8 scoped CSS prefixes every selector (admin preview isolation)', () => {
  const scoped = animationCssForStorefront(animationDefaults(), { scope: '#dh-anim-preview' });
  for (const line of scoped.split('\n')) {
    if (line.includes('[data-dh-anim="homepage"]') && line.includes('animation:')) {
      assert.ok(line.startsWith('#dh-anim-preview '), `scoped: ${line}`);
    }
  }
  assert.ok(scoped.includes('#dh-anim-preview.dh-anim-reduced.dh-anim-on [data-dh-anim]'));
});

// ------------------------------------------------------- F. Store integration
await check('F1 animationToPairs covers every control (one pair per control, single undo snapshot)', () => {
  const pairs = animationToPairs(animationDefaults());
  // 6 global + 11 surfaces x 12 controls (11 + reduced)
  assert.equal(pairs.length, 6 + 11 * 12);
  assert.ok(pairs.every(([src, path]) => src === 'storefront' && path.startsWith('animation.')));
  assert.ok(pairs.some(([, p]) => p === 'animation.surfaces.beans.style'));
  assert.ok(pairs.some(([, p]) => p === 'animation.global.mobileIntensity'));
});

await check('F2 animationDirty compares draft vs published', () => {
  const fakeStore = (draft, published) => ({ draft: { storefront: { [ANIMATION_KEY]: draft } }, published: { storefront: { [ANIMATION_KEY]: published } } });
  assert.equal(animationDirty(fakeStore(undefined, undefined)), false);
  assert.equal(animationDirty(fakeStore(normalizeAnimation(undefined), normalizeAnimation(undefined))), false);
  const changed = animationDefaults();
  changed.surfaces.homepage.duration = 1000;
  assert.equal(animationDirty(fakeStore(changed, normalizeAnimation(undefined))), true);
});

await check('F3 validateAnimationObject: bad shape rejected, unknowns warned + dropped', () => {
  assert.equal(validateAnimationObject(null).ok, false);
  assert.equal(validateAnimationObject([]).ok, false);
  const r = validateAnimationObject({
    bogus: 1,
    global: { enabled: false, bogus: 1 },
    surfaces: { homepage: { duration: 5000, bogus: 1 }, nope: { enabled: true } },
  });
  assert.equal(r.ok, true);
  assert.equal(r.checked.global.enabled, false);
  assert.equal(r.checked.surfaces.homepage.duration, 1200);
  assert.equal(r.checked.surfaces.nope, undefined);
  assert.ok(r.warnings.length >= 3, `warnings: ${r.warnings.join(' | ')}`);
});

await check('F4 getAnimation returns defaults when the key is missing', () => {
  assert.deepEqual(getAnimation({}), animationDefaults());
  assert.deepEqual(getAnimation(undefined), animationDefaults());
  const cfg = { animation: { surfaces: { homepage: { duration: 700 } } } };
  assert.equal(getAnimation(cfg).surfaces.homepage.duration, 700);
});

// ---------------------------------------------------------------- H. UI (jsdom)
const { JSDOM } = require(jsdomPath);

async function makeApp() {
  const dom = new JSDOM('<!doctype html><html><head></head><body><div id="dh-content"></div><div id="dh-toasts"></div></body></html>', { url: 'https://dramahusky.com/ldd-control' });
  global.window = dom.window;
  global.document = dom.window.document;
  global.localStorage = dom.window.localStorage;
  global.CSS = dom.window.CSS;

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
  const { renderAnimation, mountAnimation } = await import('../../admin/src/sections/animation.js');
  content.innerHTML = renderAnimation({ store });
  const ctl = mountAnimation({ store }, content);
  await new Promise((r) => setTimeout(r, 50));
  return { dom, store, content, ctl };
}

function fire(el, type, opts = {}) {
  const win = el.ownerDocument.defaultView;
  const ev = new win.Event(type, { bubbles: true, cancelable: true, ...opts });
  el.dispatchEvent(ev);
}

await check('H1 section renders: 11 surface buttons, global editor, preview samples, presets', async () => {
  const { content, ctl } = await makeApp();
  try {
    assert.equal(content.querySelectorAll('[data-anim-surface]').length, 11);
    assert.ok(content.querySelector('#dh-anim-global'));
    assert.ok(content.querySelector('#dh-anim-surface-block'));
    assert.ok(content.querySelector('#dh-anim-preview'));
    assert.ok(content.querySelector('#dh-anim-preview-css'), 'preview carries generated CSS');
    assert.ok(content.querySelectorAll('[data-dh-anim]').length >= 8, 'preview samples tagged per surface');
    assert.ok(content.querySelector('#dh-view-cart'), 'cart button sample present');
    assert.equal(content.querySelector('#dh-view-cart').getAttribute('data-dh-anim'), null, 'cart button has NO data-dh-anim');
    assert.ok(content.querySelectorAll('[data-anim-preset-apply]').length >= 5, 'built-in presets rendered');
    assert.ok(content.querySelector('[data-anim-action="replay"]'));
  } finally { ctl.destroy(); }
});

await check('H2 control edit updates draft + live preview, undo reverts', async () => {
  const { store, content, ctl } = await makeApp();
  try {
    // Select the homepage surface, set its duration to 1000.
    content.querySelector('[data-anim-surface="homepage"]').click();
    const dur = content.querySelector('#dh-anim-surface-block input[type="number"][data-anim-control="duration"]');
    assert.ok(dur, 'duration input present');
    dur.value = '1000';
    fire(dur, 'input');
    assert.equal(store.value('storefront', 'animation.surfaces.homepage.duration'), 1000);
    assert.ok(store.dirty);
    const cssText = content.querySelector('#dh-anim-preview-css').textContent;
    assert.ok(cssText.includes('1000ms'), 'preview CSS uses the new duration');
    // Undo via the store reverts both draft and preview. Post-merge the
    // draft carries the merged `animation` defaults, so undo restores
    // the 600 ms default (pre-merge the draft had no `animation` key at
    // all, so undo restored "no key" and the preview resolved that back
    // to 600 ms via normalize — same visible result, different draft).
    assert.equal(store.undo(), true);
    await new Promise((r) => setTimeout(r, 10));
    assert.equal(store.value('storefront', 'animation.surfaces.homepage.duration'), 600);
    const cssText2 = content.querySelector('#dh-anim-preview-css').textContent;
    assert.ok(cssText2.includes('600ms'), 'preview CSS reverted');
  } finally { ctl.destroy(); }
});

await check('H3 per-surface enable/disable toggle flips the draft and the surface badge', async () => {
  const { store, content, ctl } = await makeApp();
  try {
    content.querySelector('[data-anim-surface="navigation"]').click();
    const toggle = content.querySelector('#dh-anim-surface-block .dh-switch[data-anim-control="enabled"]');
    assert.ok(toggle, 'enabled switch present');
    assert.equal(toggle.getAttribute('aria-checked'), 'true');
    toggle.click();
    assert.equal(store.value('storefront', 'animation.surfaces.navigation.enabled'), false);
    const btn = content.querySelector('[data-anim-surface="navigation"]');
    assert.ok(btn.textContent.includes('Off'), 'surface badge now says Off');
  } finally { ctl.destroy(); }
});

await check('H4 preset apply + restore original', async () => {
  const { store, content, ctl } = await makeApp();
  try {
    content.querySelector('[data-anim-preset-apply="cinematic"]').click();
    assert.equal(store.value('storefront', 'animation.surfaces.homepage.duration'), 900);
    assert.equal(store.value('storefront', 'animation.surfaces.homepage.easing'), 'spring');
    // Restore original (confirm modal).
    content.querySelector('[data-anim-action="restore-original"]').click();
    await new Promise((r) => setTimeout(r, 10));
    document.querySelector('.dh-modal [data-ok]').click();
    await new Promise((r) => setTimeout(r, 10));
    assert.equal(store.value('storefront', 'animation.surfaces.homepage.duration'), 600);
    assert.equal(store.value('storefront', 'animation.surfaces.homepage.easing'), 'ease-out');
  } finally { ctl.destroy(); }
});

await check('H5 replay button re-gates the preview and dispatches dh:replay-animations', async () => {
  const { content, ctl } = await makeApp();
  try {
    const preview = content.querySelector('#dh-anim-preview');
    let replayed = 0;
    preview.addEventListener('dh:replay-animations', () => { replayed += 1; });
    // The gate is added on the next animation frame after render.
    await new Promise((r) => setTimeout(r, 50));
    assert.ok(preview.classList.contains('dh-anim-on'), 'gate on after render');
    content.querySelector('[data-anim-action="replay"]').click();
    assert.equal(replayed, 1, 'replay dispatched dh:replay-animations');
    assert.ok(preview.classList.contains('dh-anim-on'), 'gate re-added after replay');
  } finally { ctl.destroy(); }
});

await check('H6 reduced-motion simulation switches the preview to the reduced mode', async () => {
  const { content, ctl } = await makeApp();
  try {
    content.querySelector('[data-anim-action="toggle-reduced"]').click();
    const preview = content.querySelector('#dh-anim-preview');
    assert.ok(preview.classList.contains('dh-anim-reduced'), 'preview carries the reduced class');
    const cssText = content.querySelector('#dh-anim-preview-css').textContent;
    // With reduced mode 'off', the resolved surfaces are all disabled:
    // no entrance rule for the homepage remains.
    assert.ok(!cssText.includes('[data-dh-anim="homepage"]{--dh-anim-i'), 'reduced mode kills entrance rules');
    content.querySelector('[data-anim-action="toggle-reduced"]').click();
    assert.ok(!preview.classList.contains('dh-anim-reduced'), 'simulation off again');
  } finally { ctl.destroy(); }
});

await check('H7 save round-trips animation through the server normalize()', async () => {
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
    store.set('storefront', 'animation.surfaces.homepage.duration', 1000);
    assert.equal(store.dirty, true);
    const res = await store.save('test-token');
    assert.equal(res.ok, true);
    // The studio key survives the server round-trip in draft + published.
    assert.equal(store.value('storefront', 'animation.surfaces.homepage.duration'), 1000);
    assert.equal(store.publishedValue('storefront', 'animation.surfaces.homepage.duration'), 1000);
    assert.equal(store.dirty, false);
    // No localStorage mirror is written anymore (merge removed it).
    assert.equal(window.localStorage.getItem('dh-animation-mirror-v1'), null);
  } finally { ctl.destroy(); }
});

await check('H8 mobile viewport switch narrows the preview and scales intensity in CSS', async () => {
  const { content, ctl } = await makeApp();
  try {
    content.querySelector('[data-anim-viewport="mobile"]').click();
    const preview = content.querySelector('#dh-anim-preview');
    assert.equal(preview.style.maxWidth, '390px');
    const cssText = content.querySelector('#dh-anim-preview-css').textContent;
    assert.ok(cssText.includes('@media (max-width:640px)'), 'mobile media query in preview CSS');
  } finally { ctl.destroy(); }
});

console.log(`\nanimation: ${passed} PASS, ${failed} FAIL${failures.length ? ` — failed: ${failures.join('; ')}` : ''}`);
process.exit(failed ? 1 : 0);
