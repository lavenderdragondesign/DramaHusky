// admin/src/sections/campaign-schema.js — Campaign Studio data model.
//
// NEW campaign keys live here ONLY. Do NOT edit shared/config-schema.js
// for them — the coordinator merges this file into the shared schema, and
// the storefront banner client picks the keys up from there. The merge
// has landed: these keys live in the admin draft and in the shared
// config under the single top-level namespace `campaign`
// (see CAMPAIGN_KEY):
//   campaign.preset                         — last applied preset id
//   campaign.layout.desktop.{composition,height,padTop,padBottom}
//   campaign.layout.mobile.{composition,height,padTop,padBottom}
//   campaign.tile.{shape,depth,fontSize,fontWeight,rotate}
//   campaign.countdown.{labels.{days,hrs,min,sec},digitSize,animateDigits,showLabels}
//   campaign.mascot.{art,reaction,bubbleStyle,bubbleBg,bubbleText}
//   campaign.lighting.{intensity,angle}
//   campaign.accents.{intensity}
//   campaign.animation.{exit,exitOnExpiry}
//
// The 148 existing flat keys (campaignTitle, campaignSubtitle,
// campaignDiscount, campaignDiscountLabel, campaignTimerLabel,
// campaignBubbleText, deadline, countdown, campaignBg/..., banner3d.*)
// are NOT duplicated here — the Campaign Studio binds to them directly
// through the store (data-control / data-source / data-key), exactly as
// the shell's settings sections do. This file only adds what the flat
// schema does not have yet, plus the preset-apply + countdown logic.
//
// DISCOUNT LABEL DECISION (STATUS.md, P1-C open item 7): the discount
// tile read "50% OFF" because the saved label 'OFF' wins over the Merry
// & Bright preset. Applying the Merry & Bright preset now writes
// campaignDiscountLabel = 'OFF WHOLE STORE' (MERRY_BRIGHT_DISCOUNT_LABEL)
// into the draft, matching references/current-promo.webp exactly. The
// label stays an editable control — it is display text only and never
// changes product pricing or checkout.
//
// COUNTDOWN RULES (requirements v1.1 + v1.6): the deadline is an absolute
// timezone-aware timestamp (e.g. 2026-12-07T23:59:00-06:00). The remaining
// time is a pure function of (deadline, now) — nothing is stored per
// refresh, so there is no fake urgency and no reset on refresh. Expiry
// is automatic: countdownState() reports 'expired' and the storefront
// hides the countdown (banner.js already does this). Digit changes are
// reported by changedDigits() so the UI can animate only the digits that
// changed, without layout shift (tabular numerals, fixed-width tiles).
//
// This module is pure logic (no DOM, no imports except the shared
// preset table) so the node test suite can import it directly.

import { CAMPAIGN_PRESETS, PRESET_IDS, resolveBanner3d } from '../../../shared/banner-presets.js';

export const CAMPAIGN_KEY = 'campaign';
export const CAMPAIGN_PRESET_KIND = 'dramahusky-campaign-preset';
export const CAMPAIGN_PRESET_VERSION = 1;
export const CAMPAIGN_MIRROR_KEY = 'dh-campaign-mirror-v1';
export const CAMPAIGN_VERSION = 1;

// The Merry & Bright reference banner reads "50% OFF WHOLE STORE".
export const MERRY_BRIGHT_DISCOUNT_LABEL = 'OFF WHOLE STORE';

// ---- Enumerations -------------------------------------------------------

export const TILE_SHAPES = Object.freeze({
  square: { label: 'Square', radius: 0 },
  rounded: { label: 'Rounded', radius: 12 },
  pill: { label: 'Pill', radius: 999 },
});
export const TILE_SHAPE_IDS = Object.freeze(Object.keys(TILE_SHAPES));

export const MASCOT_ARTS = Object.freeze({
  gif: { label: 'Animated GIF', desc: 'Official animated Beans — the live mascot.' },
  png: { label: 'Static PNG', desc: 'Official static Beans — used for reduced motion and as the fallback.' },
  layers: { label: 'Layered SVG (spec-only)', desc: 'Layered mascot art — spec-only until generated (docs/banner-art-specs.md). Falls back to the GIF on the storefront.' },
});
export const MASCOT_ART_IDS = Object.freeze(Object.keys(MASCOT_ARTS));

export const MASCOT_REACTIONS = Object.freeze({
  'tilt-bounce': 'Tilt + bounce',
  tilt: 'Tilt only',
  bounce: 'Bounce only',
  none: 'None',
});
export const MASCOT_REACTION_IDS = Object.freeze(Object.keys(MASCOT_REACTIONS));

export const BUBBLE_STYLES = Object.freeze({
  rounded: 'Rounded bubble',
  cloud: 'Cloud bubble',
  none: 'No bubble',
});
export const BUBBLE_STYLE_IDS = Object.freeze(Object.keys(BUBBLE_STYLES));

export const EXIT_MODES = Object.freeze({
  fade: 'Fade out',
  slide: 'Slide down',
  none: 'Disappear instantly',
});
export const EXIT_MODE_IDS = Object.freeze(Object.keys(EXIT_MODES));

export const DESKTOP_COMPOSITIONS = Object.freeze({ grid: 'Grid (copy + tile side by side)', center: 'Centered' });
export const DESKTOP_COMPOSITION_IDS = Object.freeze(Object.keys(DESKTOP_COMPOSITIONS));
export const MOBILE_COMPOSITIONS = Object.freeze({ stack: 'Stacked', compact: 'Compact' });
export const MOBILE_COMPOSITION_IDS = Object.freeze(Object.keys(MOBILE_COMPOSITIONS));

export const FONT_WEIGHTS = Object.freeze([400, 600, 700, 800, 900]);

// ---- Field definitions (drives the section renderer) --------------------

export const FIELD_DEFS = Object.freeze({
  'layout.desktop.composition': { label: 'Desktop composition', kind: 'select', opts: [['grid', 'Grid'], ['center', 'Centered']] },
  'layout.desktop.height': { label: 'Desktop banner height', kind: 'slider', min: 120, max: 480, step: 10, unit: 'px', hint: '0 means natural height — the banner grows with its content.' },
  'layout.desktop.padTop': { label: 'Desktop top spacing', kind: 'slider', min: 0, max: 64, step: 2, unit: 'px' },
  'layout.desktop.padBottom': { label: 'Desktop bottom spacing', kind: 'slider', min: 0, max: 64, step: 2, unit: 'px' },
  'layout.mobile.composition': { label: 'Mobile composition', kind: 'select', opts: [['stack', 'Stacked'], ['compact', 'Compact']] },
  'layout.mobile.height': { label: 'Mobile banner height', kind: 'slider', min: 0, max: 480, step: 10, unit: 'px', hint: '0 means natural height — recommended on small screens so nothing clips.' },
  'layout.mobile.padTop': { label: 'Mobile top spacing', kind: 'slider', min: 0, max: 64, step: 2, unit: 'px' },
  'layout.mobile.padBottom': { label: 'Mobile bottom spacing', kind: 'slider', min: 0, max: 64, step: 2, unit: 'px' },
  'tile.shape': { label: 'Discount tile shape', kind: 'shape' },
  'tile.depth': { label: 'Discount tile depth', kind: 'slider', min: 0, max: 100, step: 1, unit: '%', hint: 'How strong the 3D depth reads. 0 is flat.' },
  'tile.fontSize': { label: 'Discount tile font size', kind: 'slider', min: 16, max: 96, step: 1, unit: 'px' },
  'tile.fontWeight': { label: 'Discount tile font weight', kind: 'select', opts: FONT_WEIGHTS.map((w) => [w, String(w)]) },
  'tile.rotate': { label: 'Discount tile tilt', kind: 'slider', min: -8, max: 8, step: 1, unit: '°' },
  'countdown.labels.days': { label: 'Days label', kind: 'text', maxLength: 12 },
  'countdown.labels.hrs': { label: 'Hours label', kind: 'text', maxLength: 12 },
  'countdown.labels.min': { label: 'Minutes label', kind: 'text', maxLength: 12 },
  'countdown.labels.sec': { label: 'Seconds label', kind: 'text', maxLength: 12 },
  'countdown.digitSize': { label: 'Countdown digit size', kind: 'slider', min: 16, max: 64, step: 1, unit: 'px' },
  'countdown.animateDigits': { label: 'Animate digit changes', kind: 'toggle', hint: 'Digits flip/slide when they change. Off means the number just updates — no motion at all.' },
  'countdown.showLabels': { label: 'Show unit labels', kind: 'toggle', hint: 'Show DAYS / HRS / MIN / SEC under each digit tile.' },
  'mascot.art': { label: 'Mascot artwork', kind: 'art' },
  'mascot.reaction': { label: 'Mascot reaction', kind: 'select', opts: Object.entries(MASCOT_REACTIONS) },
  'mascot.bubbleStyle': { label: 'Speech bubble style', kind: 'select', opts: Object.entries(BUBBLE_STYLES) },
  'mascot.bubbleBg': { label: 'Speech bubble background', kind: 'color' },
  'mascot.bubbleText': { label: 'Speech bubble text', kind: 'color' },
  'lighting.intensity': { label: 'Lighting intensity', kind: 'slider', min: 0, max: 100, step: 1, unit: '%' },
  'lighting.angle': { label: 'Lighting angle', kind: 'slider', min: 0, max: 360, step: 5, unit: '°' },
  'accents.intensity': { label: 'Seasonal accent intensity', kind: 'slider', min: 0, max: 100, step: 1, unit: '%', hint: 'How strongly the seasonal scenery and foreground accents show.' },
  'animation.exit': { label: 'Exit animation', kind: 'select', opts: Object.entries(EXIT_MODES), hint: 'How the banner leaves when the campaign ends or is turned off.' },
  'animation.exitOnExpiry': { label: 'Hide banner when the countdown expires', kind: 'toggle', hint: 'When on, the whole banner exits (above) once the deadline passes. When off, only the countdown hides and the banner stays.' },
});

// ---- Defaults ------------------------------------------------------------

export function defaultCampaign() {
  return {
    version: CAMPAIGN_VERSION,
    preset: 'merry-bright',
    layout: {
      desktop: { composition: 'grid', height: 0, padTop: 16, padBottom: 16 },
      mobile: { composition: 'stack', height: 0, padTop: 12, padBottom: 12 },
    },
    tile: { shape: 'rounded', depth: 40, fontSize: 40, fontWeight: 800, rotate: 0 },
    countdown: {
      labels: { days: 'DAYS', hrs: 'HRS', min: 'MIN', sec: 'SEC' },
      digitSize: 28, animateDigits: true, showLabels: true,
    },
    mascot: { art: 'gif', reaction: 'tilt-bounce', bubbleStyle: 'rounded', bubbleBg: '#FFFFFF', bubbleText: '#14210A' },
    lighting: { intensity: 50, angle: 135 },
    accents: { intensity: 60 },
    animation: { exit: 'fade', exitOnExpiry: true },
  };
}

export const CAMPAIGN_DEFAULTS = defaultCampaign();

export function clone(v) {
  return v === undefined ? undefined : JSON.parse(JSON.stringify(v));
}

export function isHexColor(v) {
  return typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v);
}

export function clampNumber(v, min, max, fallback) {
  if (typeof v !== 'number' || !Number.isFinite(v)) return fallback;
  return Math.max(min, Math.min(max, v));
}

// The stored campaign object merged over defaults. Unknown keys are
// dropped; missing sub-objects are filled from defaults.
export function getCampaign(storefrontDraft) {
  const d = defaultCampaign();
  const stored = storefrontDraft?.[CAMPAIGN_KEY];
  if (!stored || typeof stored !== 'object' || Array.isArray(stored)) return d;
  const checked = validateCampaignObject(stored);
  return checked.checked;
}

// ---- Validation -----------------------------------------------------------

function validateLayout(obj, fallback, allowed) {
  const out = { ...fallback };
  if (!obj || typeof obj !== 'object') return out;
  if (typeof obj.composition === 'string' && allowed.includes(obj.composition)) {
    out.composition = obj.composition;
  }
  out.height = clampNumber(obj.height, 0, 480, fallback.height);
  out.padTop = clampNumber(obj.padTop, 0, 64, fallback.padTop);
  out.padBottom = clampNumber(obj.padBottom, 0, 64, fallback.padBottom);
  return out;
}

export function validateCampaignObject(obj) {
  const errors = [];
  const warnings = [];
  const d = defaultCampaign();
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) {
    return { ok: false, errors: ['campaign settings must be an object.'], warnings, checked: d };
  }
  const checked = clone(d);
  const knownTop = new Set(['version', 'preset', 'layout', 'tile', 'countdown', 'mascot', 'lighting', 'accents', 'animation']);
  for (const k of Object.keys(obj)) {
    if (!knownTop.has(k)) warnings.push(`Unknown campaign key “${k}” was skipped.`);
  }
  if (typeof obj.preset === 'string' && PRESET_IDS.includes(obj.preset)) checked.preset = obj.preset;
  else if (obj.preset !== undefined) warnings.push(`Unknown preset “${obj.preset}” — kept the previous one.`);

  if (obj.layout && typeof obj.layout === 'object') {
    checked.layout.desktop = validateLayout(obj.layout.desktop, d.layout.desktop, DESKTOP_COMPOSITION_IDS);
    checked.layout.mobile = validateLayout(obj.layout.mobile, d.layout.mobile, MOBILE_COMPOSITION_IDS);
  }
  if (obj.tile && typeof obj.tile === 'object') {
    const t = obj.tile;
    if (typeof t.shape === 'string' && TILE_SHAPE_IDS.includes(t.shape)) checked.tile.shape = t.shape;
    checked.tile.depth = clampNumber(t.depth, 0, 100, d.tile.depth);
    checked.tile.fontSize = clampNumber(t.fontSize, 16, 96, d.tile.fontSize);
    checked.tile.fontWeight = FONT_WEIGHTS.includes(t.fontWeight) ? t.fontWeight : d.tile.fontWeight;
    checked.tile.rotate = clampNumber(t.rotate, -8, 8, d.tile.rotate);
  }
  if (obj.countdown && typeof obj.countdown === 'object') {
    const cd = obj.countdown;
    if (cd.labels && typeof cd.labels === 'object') {
      for (const unit of ['days', 'hrs', 'min', 'sec']) {
        if (typeof cd.labels[unit] === 'string' && cd.labels[unit].trim() !== '') {
          checked.countdown.labels[unit] = cd.labels[unit].slice(0, 12);
        }
      }
    }
    checked.countdown.digitSize = clampNumber(cd.digitSize, 16, 64, d.countdown.digitSize);
    if (typeof cd.animateDigits === 'boolean') checked.countdown.animateDigits = cd.animateDigits;
    if (typeof cd.showLabels === 'boolean') checked.countdown.showLabels = cd.showLabels;
  }
  if (obj.mascot && typeof obj.mascot === 'object') {
    const m = obj.mascot;
    if (typeof m.art === 'string' && MASCOT_ART_IDS.includes(m.art)) checked.mascot.art = m.art;
    if (typeof m.reaction === 'string' && MASCOT_REACTION_IDS.includes(m.reaction)) checked.mascot.reaction = m.reaction;
    if (typeof m.bubbleStyle === 'string' && BUBBLE_STYLE_IDS.includes(m.bubbleStyle)) checked.mascot.bubbleStyle = m.bubbleStyle;
    if (isHexColor(m.bubbleBg)) checked.mascot.bubbleBg = m.bubbleBg;
    if (isHexColor(m.bubbleText)) checked.mascot.bubbleText = m.bubbleText;
  }
  if (obj.lighting && typeof obj.lighting === 'object') {
    checked.lighting.intensity = clampNumber(obj.lighting.intensity, 0, 100, d.lighting.intensity);
    checked.lighting.angle = clampNumber(obj.lighting.angle, 0, 360, d.lighting.angle);
  }
  if (obj.accents && typeof obj.accents === 'object') {
    checked.accents.intensity = clampNumber(obj.accents.intensity, 0, 100, d.accents.intensity);
  }
  if (obj.animation && typeof obj.animation === 'object') {
    const a = obj.animation;
    if (typeof a.exit === 'string' && EXIT_MODE_IDS.includes(a.exit)) checked.animation.exit = a.exit;
    if (typeof a.exitOnExpiry === 'boolean') checked.animation.exitOnExpiry = a.exitOnExpiry;
  }
  return { ok: errors.length === 0, errors, warnings, checked };
}

export function validateCampaignImport(text) {
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    return { ok: false, errors: ['File is not valid JSON.'], warnings: [], name: null, campaign: null };
  }
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    return { ok: false, errors: ['Preset must be a JSON object.'], warnings: [], name: null, campaign: null };
  }
  if (data.kind !== CAMPAIGN_PRESET_KIND) {
    return { ok: false, errors: ['Not a DramaHusky campaign preset file (missing kind).'], warnings: [], name: null, campaign: null };
  }
  const result = validateCampaignObject(data.campaign);
  if (!result.ok) return { ok: false, errors: result.errors, warnings: result.warnings, name: data.name || null, campaign: null };
  return { ok: true, errors: [], warnings: result.warnings, name: data.name || 'Imported campaign', campaign: result.checked };
}

export function campaignPresetText(name, campaign) {
  return JSON.stringify({
    kind: CAMPAIGN_PRESET_KIND,
    version: CAMPAIGN_PRESET_VERSION,
    name,
    exportedAt: new Date().toISOString(),
    campaign: validateCampaignObject(campaign).checked,
  }, null, 2);
}

// Flatten a campaign object into [source, keyPath, value] store pairs.
export function campaignToPairs(campaign) {
  const c = validateCampaignObject(campaign).checked;
  const pairs = [];
  const walk = (obj, prefix) => {
    for (const [k, v] of Object.entries(obj)) {
      const path = prefix ? `${prefix}.${k}` : k;
      if (v && typeof v === 'object' && !Array.isArray(v)) { walk(v, path); continue; }
      pairs.push(['storefront', `${CAMPAIGN_KEY}.${path}`, clone(v)]);
    }
  };
  walk(c, '');
  return pairs;
}

// True when the campaign object in the draft differs from published.
export function campaignDirty(store) {
  if (!store?.draft?.storefront || !store?.published?.storefront) return false;
  return JSON.stringify(getCampaign(store.draft.storefront))
    !== JSON.stringify(getCampaign(store.published.storefront));
}

// ---- Presets ---------------------------------------------------------------
//
// Applying a preset writes the preset's copy + theme + banner3d preset id
// into the draft as ordinary store pairs (one undo snapshot via setMany).
// Saved values are replaced on purpose here — "apply" means "use this
// campaign now". The custom preset applies nothing: the saved config
// stays exactly as it is (resolveBanner3d's custom branch).
export function applyPresetPairs(presetId) {
  const preset = CAMPAIGN_PRESETS[presetId];
  if (!preset) return null;
  if (presetId === 'custom') {
    return [['storefront', 'banner3dPreset', 'custom'], ['storefront', `${CAMPAIGN_KEY}.preset`, 'custom']];
  }
  const t = preset.theme || {};
  const pairs = [
    ['storefront', 'banner3dPreset', preset.id],
    ['storefront', `${CAMPAIGN_KEY}.preset`, preset.id],
    ['storefront', 'campaignTitle', preset.headline],
    ['storefront', 'campaignSubtitle', preset.subtitle],
    ['storefront', 'campaignDiscount', preset.discount],
    ['storefront', 'campaignDiscountLabel', preset.discountLabel],
    ['storefront', 'campaignTimerLabel', preset.timerLabel],
    ['storefront', 'campaignBubbleText', preset.bubble],
    // Clear the speech override so the preset bubble actually shows
    // (resolveBanner3d prefers banner3dSpeechText over the bubble).
    ['storefront', 'banner3dSpeechText', ''],
    ['storefront', 'campaignBubble', true],
  ];
  if (t.bg) pairs.push(['storefront', 'campaignBg', t.bg]);
  if (t.bg2) pairs.push(['storefront', 'campaignBg2', t.bg2]);
  if (t.text) pairs.push(['storefront', 'campaignText', t.text]);
  if (t.glow) pairs.push(['storefront', 'campaignGlow', t.glow]);
  if (t.tile) pairs.push(['storefront', 'campaignTile', t.tile]);
  if (t.tileText) pairs.push(['storefront', 'campaignTileText', t.tileText]);
  if (t.clock) pairs.push(['storefront', 'campaignClock', t.clock]);
  if (t.clockText) pairs.push(['storefront', 'campaignClockText', t.clockText]);
  return pairs;
}

// Saved custom campaigns (this browser only, like the other studios).
const CUSTOM_PRESETS_KEY = 'dh-campaign-custom-presets-v1';
export function loadCustomPresets(storage) {
  try {
    const raw = storage?.getItem(CUSTOM_PRESETS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((p) => p && typeof p === 'object' && typeof p.name === 'string');
  } catch { return []; }
}
export function saveCustomPresets(storage, list) {
  try {
    storage?.setItem(CUSTOM_PRESETS_KEY, JSON.stringify(list));
    return true;
  } catch { return false; }
}

// ---- Countdown (pure, timezone-aware, no stored state) ---------------------

export function countdownParts(remainingMs) {
  const ms = Math.max(0, remainingMs);
  const d = Math.floor(ms / 86400000);
  const h = Math.floor((ms - d * 86400000) / 3600000);
  const m = Math.floor((ms - d * 86400000 - h * 3600000) / 60000);
  const s = Math.floor((ms - d * 86400000 - h * 3600000 - m * 60000) / 1000);
  return { days: d, hrs: h, min: m, sec: s };
}

// status: 'off' (no deadline set) | 'invalid' (unparseable) |
// 'running' | 'expired'. The deadline string carries its own timezone
// (e.g. -06:00); Date.parse honours it, so the same deadline means the
// same instant in every timezone. Nothing here depends on page load time
// or on refresh — the same (deadline, now) always gives the same result.
export function countdownState(deadline, nowMs = Date.now()) {
  if (deadline === undefined || deadline === null || String(deadline).trim() === '') {
    return { status: 'off', endMs: null, remainingMs: null, parts: null };
  }
  const endMs = Date.parse(String(deadline));
  if (!Number.isFinite(endMs)) {
    return { status: 'invalid', endMs: null, remainingMs: null, parts: null };
  }
  const remainingMs = endMs - nowMs;
  if (remainingMs <= 0) {
    return { status: 'expired', endMs, remainingMs: 0, parts: { days: 0, hrs: 0, min: 0, sec: 0 } };
  }
  return { status: 'running', endMs, remainingMs, parts: countdownParts(remainingMs) };
}

// Which digit units changed between two countdown parts — the UI animates
// only these, so unchanged digits never move (no layout shift).
export function changedDigits(prev, next) {
  if (!prev || !next) return ['days', 'hrs', 'min', 'sec'];
  return ['days', 'hrs', 'min', 'sec'].filter((u) => prev[u] !== next[u]);
}

export function formatCountdown(parts) {
  if (!parts) return '—';
  const pad = (n) => String(n).padStart(2, '0');
  return `${pad(parts.days)}:${pad(parts.hrs)}:${pad(parts.min)}:${pad(parts.sec)}`;
}

// Human-readable time until the deadline ("in 3 days, 11 hours").
export function describeRemaining(remainingMs) {
  if (remainingMs == null || remainingMs <= 0) return 'ended';
  const p = countdownParts(remainingMs);
  const bits = [];
  if (p.days) bits.push(`${p.days} day${p.days === 1 ? '' : 's'}`);
  if (p.hrs) bits.push(`${p.hrs} hour${p.hrs === 1 ? '' : 's'}`);
  if (p.min && !p.days) bits.push(`${p.min} minute${p.min === 1 ? '' : 's'}`);
  if (!bits.length) bits.push(`${p.sec} second${p.sec === 1 ? '' : 's'}`);
  return 'in ' + bits.join(', ');
}

// ---- Resolved view model (for the section's mini preview) ------------------

// Effective campaign as the storefront renders it: preset-filled copy +
// theme (saved values win, per resolveBanner3d) + the new campaign.*
// controls + independent desktop/mobile composition.
export function resolveCampaignView(draft, nowMs = Date.now()) {
  const model = resolveBanner3d(draft || {});
  const campaign = getCampaign(draft || {});
  const countdown = countdownState(draft?.deadline, nowMs);
  return {
    preset: model.preset,
    headline: model.headline,
    subtitle: model.subtitle,
    discount: model.discount,
    discountLabel: model.discountLabel,
    timerLabel: model.timerLabel,
    bubble: model.bubble,
    theme: model.theme,
    fontSize: model.fontSize,
    scenery: model.scenery,
    decor: model.decor,
    fg: model.fg,
    campaign,
    desktop: campaign.layout.desktop,
    mobile: campaign.layout.mobile,
    countdown,
    bannerEnabled: draft?.banner !== false,
    countdownEnabled: !!draft?.countdown,
    speechEnabled: draft?.banner3dSpeech !== false && draft?.campaignBubble !== false,
    hoverEnabled: draft?.banner3dHover !== false,
  };
}

// ---- Merge instructions (for the integration workstream) -------------------

export const MERGE_INSTRUCTIONS = `
Campaign Studio merge into shared/config-schema.js (mechanical):
  1. import { CAMPAIGN_DEFAULTS, validateCampaignObject } from
     '../admin/src/sections/campaign-schema.js';
  2. In storefrontDefaults, add:  campaign: clone(CAMPAIGN_DEFAULTS)
     (use a deep clone — the defaults object must never be mutated).
  3. In normalize(), after the banner3d block, add:
       c.campaign = validateCampaignObject(input?.campaign).checked;
  4. Regenerate config/storefront.defaults.json (node config/generate-defaults.js).
  5. Storefront application (storefront/src/clients/banner.js, render3d):
     consume the new campaign.* keys — tile shape/depth/fontSize/
     fontWeight/rotate (discount tile), countdown.labels + digitSize +
     animateDigits + showLabels (countdown tiles), mascot.art (gif/png/
     layers — 'layers' falls back to the GIF until the art exists) +
     mascot.reaction + bubbleStyle/bubbleBg/bubbleText, lighting.intensity
     + angle (banner glow/overlay), accents.intensity (seasonal scenery /
     foreground opacity), layout.desktop/mobile height + padding (stage
     sizing), animation.exit + exitOnExpiry (banner exit on expiry).
     Until then the Campaign Studio mini preview + live preview of the
     existing 148 keys are the rendering surface; campaign.* keys are
     draft-only and survive saves via the temporary save wrapper +
     localStorage mirror in campaign.js (same pattern as Appearance /
     Typography — removed by the merge).
  6. Discount label: the Merry & Bright preset already carries
     discountLabel 'OFF WHOLE STORE' (shared/banner-presets.js); the
     saved live value 'OFF' is only replaced when the preset is applied
     in the Studio (applyPresetPairs) — never silently on load.
`;
