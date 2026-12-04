// tests/unit/banner-presets.mjs — unit checks for the P1-C banner presets +
// 2.5D control schema (shared/banner-presets.js) and their normalize() wiring.
// Run: node tests/unit/banner-presets.mjs (from the repo root). Exit 0 = pass.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { CAMPAIGN_PRESETS, PRESET_IDS, BANNER3D_DEFAULTS, normalizeBanner3d, resolveBanner3d } from '../../shared/banner-presets.js';
import { normalize, storefrontDefaults } from '../../shared/config-schema.js';

let n = 0;
const ok = (name, fn) => { fn(); n++; console.log(`ok ${n} - ${name}`); };

// 1. Seven presets, all with live-text defaults and a valid layer selection.
ok('seven presets incl. custom', () => {
  assert.deepEqual([...PRESET_IDS].sort(), ['black-friday', 'custom', 'cyber-monday', 'halloween', 'merry-bright', 'new-year', 'valentines'].sort());
  for (const p of Object.values(CAMPAIGN_PRESETS)) {
    assert.equal(typeof p.label, 'string');
    assert.ok(p.label.length > 0);
    for (const k of ['scenery', 'decor', 'fg']) assert.ok(['snow', 'bats', 'confetti', 'fireworks', 'hearts', 'none', 'lights', 'pumpkins', 'tags', 'snowdrift'].includes(p[k]), `${p.id}.${k}=${p[k]}`);
    if (p.id !== 'custom') {
      assert.ok(p.headline.length > 0, `${p.id} headline`);
      assert.ok(p.discount.length > 0, `${p.id} discount`);
      assert.ok(p.theme && /^#[0-9a-f]{6}$/i.test(p.theme.bg), `${p.id} theme.bg`);
    }
  }
});

// 2. Merry & Bright recreates the reference copy (live text, not baked art).
ok('merry-bright preset matches the reference promo', () => {
  const p = CAMPAIGN_PRESETS['merry-bright'];
  assert.equal(p.headline, 'MERRY & BRIGHT SALE');
  assert.equal(p.subtitle, 'Half the price. All the drama.');
  assert.equal(p.discount, '50%');
  assert.equal(p.discountLabel, 'OFF WHOLE STORE');
  assert.equal(p.timerLabel, 'SALE ENDS IN');
  assert.equal(p.scenery, 'snow');
  assert.equal(p.decor, 'lights');
  assert.equal(p.fg, 'snowdrift');
});

// 3. normalizeBanner3d clamps + allowlists.
ok('normalizeBanner3d clamps and allowlists', () => {
  const c = { ...BANNER3D_DEFAULTS, banner3dDepth: 200, banner3dPerspective: 100, banner3dMascotScale: 9, banner3dMascotX: -99, banner3dSpeed: 0, banner3dEmergence: 'bogus', banner3dPreset: 'bogus', banner3dDesktopLayout: 'bogus', banner3dSpeechText: 'x'.repeat(500) };
  normalizeBanner3d(c);
  assert.equal(c.banner3dDepth, 100);
  assert.equal(c.banner3dPerspective, 400);
  assert.equal(c.banner3dMascotScale, 1.5);
  assert.equal(c.banner3dMascotX, -40);
  assert.equal(c.banner3dSpeed, 0.5);
  assert.equal(c.banner3dEmergence, 'climb');
  assert.equal(c.banner3dPreset, 'merry-bright');
  assert.equal(c.banner3dDesktopLayout, 'grid');
  assert.equal(c.banner3dSpeechText.length, 140);
});

// 4. Saved config values always win over the preset; empties fill from it.
ok('resolveBanner3d: saved wins, empty fills from preset', () => {
  const c = { ...storefrontDefaults, campaignTitle: 'MY SALE', campaignSubtitle: '', campaignDiscount: '', campaignDiscountLabel: 'OFF', campaignTimerLabel: '', banner3dPreset: 'merry-bright' };
  const m = resolveBanner3d(c);
  assert.equal(m.headline, 'MY SALE');
  assert.equal(m.subtitle, 'Half the price. All the drama.');
  assert.equal(m.discount, '50%');
  assert.equal(m.discountLabel, 'OFF'); // saved (schema default) wins over preset
  assert.equal(m.timerLabel, 'SALE ENDS IN');
  assert.equal(m.bubble, 'Fine. Buy two. I need more treats.');
  // custom preset fills nothing
  const m2 = resolveBanner3d({ ...storefrontDefaults, banner3dPreset: 'custom' });
  assert.equal(m2.headline, '');
  assert.equal(m2.discount, '');
});

// 5. Live KV config still normalizes with 0 drops / 0 changes (P0 invariant),
// now with the 20 banner3d keys + 4 studio keys present.
ok('normalize(live config): 0 dropped, 0 changed; 152 keys', () => {
  assert.equal(Object.keys(storefrontDefaults).length, 152);
  assert.equal(Object.keys(BANNER3D_DEFAULTS).length, 20);
  const wrap = JSON.parse(fs.readFileSync(new URL('../../..//scratch/cf-live-config.json', import.meta.url), 'utf8'));
  const live = JSON.parse(JSON.parse(wrap.content[0].text).settings_config);
  const out = normalize(live);
  assert.deepEqual(Object.keys(live).filter((k) => !(k in out)), []);
  assert.deepEqual(Object.keys(live).filter((k) => JSON.stringify(out[k]) !== JSON.stringify(live[k])), []);
  assert.equal(out.banner3dEnabled, true);
  assert.equal(out.banner3dPreset, 'merry-bright');
});

console.log(`\nAll ${n} banner-preset checks passed.`);
