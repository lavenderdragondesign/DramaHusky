// admin/src/sections/typography-schema.js — Typography Studio schema.
//
// PURE LOGIC, no DOM, no network: every function here is unit-tested in
// repo/tests/typography/ and runs in plain node.
//
// WHAT THIS IS
//   The new typography keys for the storefront config, kept in ONE nested
//   object so the merge into shared/config-schema.js is mechanical:
//     storefront config gains  `typography: <TYPOGRAPHY_DEFAULTS>`
//     normalize() gains        `c.typography = normalizeTypography(input?.typography)`
//   (see MERGE_INSTRUCTIONS below). The merge has landed: the server's
//   normalize() keeps the `typography` key on save/preview, and the
//   temporary save wrapper + localStorage mirror are gone.
//
// MODEL
//   state = {
//     version: 1,
//     global:   { <all 13 controls> },            // storefront font
//     sections: { <sectionId>: { <partial> } },   // section overrides
//     elements: { <targetId>:  { <partial> } },   // element overrides
//   }
//   Every control value is a concrete value or null. null means INHERIT:
//   the level below supplies the value. Resolution order (v1.2 spec):
//     element > section > global > original
//   "Original" is the pre-Typography-Storefront look: the system font
//   stack plus the sizes the existing keys already control
//   (campaignFontSize, neonTitleSize, neonBodySize, neonLinkSize,
//   neonButtonSize, counterSize) — passed in as `baseSizes` so live
//   values win over the compiled defaults.
//
// CONTROLS (13 per level): family, weight, style, sizeDesktop,
// sizeMobile, lineHeight, tracking, align, transform, color, shadow,
// outline, gradient. Depth/shadow/outline/gradient are restrained
// presets only — no free-form WordArt-style values (v1.2: "modern
// premium streetwear typography; avoid dated bevels, WordArt, aggressive
// condensed headline defaults and excessive glow").

export const TYPOGRAPHY_VERSION = 1;

export const TYPOGRAPHY_KEY = 'typography';
export const TYPOGRAPHY_PRESET_KIND = 'dramahusky-typography-preset';
export const TYPOGRAPHY_MIRROR_KEY = 'dh-typography-mirror-v1';
export const TYPOGRAPHY_PRESETS_KEY = 'dh-typography-presets-v1';
export const TYPOGRAPHY_FAVORITES_KEY = 'dh-typography-favorites-v1';
export const TYPOGRAPHY_RECENT_KEY = 'dh-typography-recent-v1';

// ---- Controls -------------------------------------------------------------

export const CONTROL_DEFS = Object.freeze({
  family: { label: 'Font family', type: 'family', inherit: true },
  weight: { label: 'Weight', type: 'weight', min: 100, max: 900, step: 100, inherit: true },
  style: { label: 'Style', type: 'select', options: ['normal', 'italic'], inherit: true },
  sizeDesktop: { label: 'Size — desktop', type: 'px', min: 8, max: 200, step: 1, inherit: true },
  sizeMobile: { label: 'Size — mobile', type: 'px', min: 8, max: 120, step: 1, inherit: true },
  lineHeight: { label: 'Line height', type: 'number', min: 0.8, max: 3, step: 0.05, inherit: true },
  tracking: { label: 'Letter spacing', type: 'em', min: -0.1, max: 0.5, step: 0.01, inherit: true },
  align: { label: 'Alignment', type: 'select', options: ['left', 'center', 'right'], inherit: true },
  transform: { label: 'Capitalization', type: 'select', options: ['none', 'uppercase', 'lowercase', 'capitalize'], inherit: true },
  color: { label: 'Color', type: 'color', inherit: true },
  shadow: { label: 'Depth / shadow', type: 'select', options: ['none', 'soft', 'lift', 'glow'], inherit: true },
  outline: { label: 'Outline', type: 'select', options: ['none', 'thin', 'bold'], inherit: true },
  gradient: { label: 'Gradient text', type: 'select', options: ['none', 'lime', 'violet', 'sunset'], inherit: true },
});

export const CONTROL_KEYS = Object.keys(CONTROL_DEFS);

// Restrained effect presets (applied as text-shadow / -webkit-text-stroke /
// background-clip:text). Defaults are 'none' everywhere.
export const SHADOW_PRESETS = Object.freeze({
  none: '',
  soft: '0 1px 2px rgba(0,0,0,.35)',
  lift: '0 2px 0 rgba(0,0,0,.25), 0 6px 14px rgba(0,0,0,.28)',
  glow: '0 0 10px rgba(192,132,252,.45)',
});

export const OUTLINE_PRESETS = Object.freeze({
  none: '',
  thin: '0.5px',
  bold: '1px',
});

export const GRADIENT_PRESETS = Object.freeze({
  none: '',
  lime: 'linear-gradient(180deg, #d9f99d 0%, #a3e635 100%)',
  violet: 'linear-gradient(180deg, #e9d5ff 0%, #c084fc 100%)',
  sunset: 'linear-gradient(180deg, #fde68a 0%, #f97316 100%)',
});

// Metric-compatible fallback stacks, per Google Fonts category. A selected
// family is always rendered as `'Family', <fallback>` so text never
// reflows badly while the webfont loads (font-display: swap).
export const FONT_STACKS = Object.freeze({
  'sans-serif': `system-ui, -apple-system, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif`,
  serif: `Georgia, 'Times New Roman', Times, serif`,
  display: `system-ui, -apple-system, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif`,
  handwriting: `'Segoe Script', 'Brush Script MT', cursive`,
  monospace: `ui-monospace, 'SF Mono', 'Cascadia Code', Menlo, Consolas, monospace`,
});

export const SYSTEM_STACK = FONT_STACKS['sans-serif'];

export function fontStackFor(family, category) {
  if (!family) return SYSTEM_STACK;
  const fallback = FONT_STACKS[category] || SYSTEM_STACK;
  return `'${family}', ${fallback}`;
}

// ---- Targets --------------------------------------------------------------
// section: which override level the target belongs to.
// baseKey: which existing size key supplies the "original" size (live
//   config value wins; DEFAULT_BASE_SIZES is the fallback).
// baseDesktop/baseMobile: original sizes when no base key applies.
// baseWeight/baseAlign/baseTransform: the original look's weight/alignment.
// selectors: storefront selectors the merge wiring uses to apply the
//   resolved typography (banner classes are verified in the repo;
//   native product-markup selectors are marked TBD — the storefront
//   client confirms them against live markup at merge time).

export const TYPOGRAPHY_SECTIONS = Object.freeze([
  { id: 'campaign', label: 'Campaign banner' },
  { id: 'product', label: 'Product listings' },
  { id: 'navigation', label: 'Navigation' },
  { id: 'buttons', label: 'Buttons' },
  { id: 'popups', label: 'Popups' },
  { id: 'footer', label: 'Footer' },
  { id: 'pages', label: 'Extra pages' },
  { id: 'admin', label: 'Admin UI' },
]);

export const TYPOGRAPHY_TARGETS = Object.freeze([
  { id: 'promo-headline', label: 'Promo headline', section: 'campaign', sample: 'MERRY & BRIGHT SALE', baseKey: 'campaign', baseDesktop: 48, baseMobile: 30, baseWeight: 800, baseAlign: 'center', selectors: ['.dh-b-headline', '.ldd-campaign-headline'] },
  { id: 'promo-subtitle', label: 'Promo subtitle', section: 'campaign', sample: 'Half the price. All the drama.', baseKey: 'body', baseDesktop: 20, baseMobile: 16, baseWeight: 400, baseAlign: 'center', selectors: ['.dh-b-subtitle', '.ldd-campaign-subtitle'] },
  { id: 'discount-tile', label: 'Discount tile', section: 'campaign', sample: '50% OFF', baseKey: null, baseDesktop: 28, baseMobile: 20, baseWeight: 800, baseAlign: 'center', selectors: ['.dh-b-tile', '.ldd-discount-tile'] },
  { id: 'countdown-digits', label: 'Countdown digits', section: 'campaign', sample: '03', baseKey: null, baseDesktop: 32, baseMobile: 24, baseWeight: 700, baseAlign: 'center', selectors: ['.dh-b-ctile', '.ldd-countdown-tile'] },
  { id: 'countdown-labels', label: 'Countdown labels', section: 'campaign', sample: 'DAYS', baseKey: null, baseDesktop: 11, baseMobile: 10, baseWeight: 600, baseAlign: 'center', baseTransform: 'uppercase', selectors: ['.dh-b-clabel', '.ldd-countdown-label'] },
  { id: 'product-title', label: 'Product titles', section: 'product', sample: 'Escape Artist Husky Tee', baseKey: 'title', baseDesktop: 22, baseMobile: 18, baseWeight: 600, baseAlign: 'center', selectors: ['[data-dh-product-title] /* TBD at merge: native title selector */'] },
  { id: 'product-description', label: 'Product descriptions', section: 'product', sample: 'For the husky who runs the house and knows it. Soft, dramatic, and impossible to ignore.', baseKey: 'body', baseDesktop: 16, baseMobile: 15, baseWeight: 400, baseAlign: 'left', selectors: ['[data-dh-product-desc] /* TBD at merge: native description selector */'] },
  { id: 'product-price', label: 'Prices', section: 'product', sample: '$24.99', baseKey: null, baseDesktop: 20, baseMobile: 18, baseWeight: 700, baseAlign: 'left', selectors: ['[data-dh-product-price] /* TBD at merge: native price selector */'] },
  { id: 'navigation', label: 'Navigation', section: 'navigation', sample: 'Shop · Collections · About · FAQ', baseKey: 'link', baseDesktop: 16, baseMobile: 15, baseWeight: 400, baseAlign: 'left', selectors: ['.dh-nav', '.ldd-nav'] },
  { id: 'buttons', label: 'Buttons', section: 'buttons', sample: 'ADD TO CART', baseKey: 'button', baseDesktop: 16, baseMobile: 15, baseWeight: 700, baseAlign: 'center', selectors: ['.dh-btn', '.ldd-btn', 'button'] },
  { id: 'badges', label: 'Badges', section: 'product', sample: 'SALE', baseKey: null, baseDesktop: 12, baseMobile: 11, baseWeight: 800, baseAlign: 'center', baseTransform: 'uppercase', selectors: ['.dh-badge', '.ldd-badge'] },
  { id: 'listing-stats', label: 'Listing stats', section: 'product', sample: '128 views · 14 favorites · 3 shares', baseKey: 'counter', baseDesktop: 16, baseMobile: 14, baseWeight: 400, baseAlign: 'left', selectors: ['.ldd-counter', '.dh-counter'] },
  { id: 'beans-bubble', label: 'Beans speech bubbles', section: 'campaign', sample: 'Fine. Buy two. I need more treats.', baseKey: null, baseDesktop: 15, baseMobile: 14, baseWeight: 400, baseAlign: 'left', selectors: ['.dh-b-bubble', '.ldd-campaign-bubble', '.ldd-beans-bubble'] },
  { id: 'popups', label: 'Popups', section: 'popups', sample: 'Something catch your eye?', baseKey: 'heading', baseDesktop: 20, baseMobile: 18, baseWeight: 700, baseAlign: 'center', selectors: ['.ldd-welcome', '.lddm-popup', '.dh-modal'] },
  { id: 'footer', label: 'Footer', section: 'footer', sample: '© 2026 DramaHusky — Funny husky tees for husky people.', baseKey: null, baseDesktop: 14, baseMobile: 13, baseWeight: 400, baseAlign: 'center', selectors: ['footer', '.dh-footer'] },
  { id: 'extra-pages', label: 'Extra pages', section: 'pages', sample: 'FREQUENTLY ASKED QUESTIONS', baseKey: 'heading', baseDesktop: 24, baseMobile: 20, baseWeight: 700, baseAlign: 'left', selectors: ['.dh-page', '.ldd-page'] },
  { id: 'admin-ui', label: 'Admin UI', section: 'admin', sample: 'DramaHusky Studio', baseKey: null, baseDesktop: 15, baseMobile: 15, baseWeight: 600, baseAlign: 'left', selectors: ['.dh-shell'] },
]);

export const TARGET_BY_ID = new Map(TYPOGRAPHY_TARGETS.map((t) => [t.id, t]));

// "Original" sizes (the existing keys' defaults) when no live value is passed.
export const DEFAULT_BASE_SIZES = Object.freeze({
  campaign: 48,
  heading: 24,
  title: 22,
  body: 16,
  link: 16,
  button: 16,
  counter: 16,
});

// Live config -> base sizes for resolution. Pass the storefront draft's
// size keys; missing keys fall back to DEFAULT_BASE_SIZES.
export function baseSizesFromConfig(config = {}) {
  return {
    campaign: Number.isFinite(config.campaignFontSize) ? config.campaignFontSize : DEFAULT_BASE_SIZES.campaign,
    heading: Number.isFinite(config.neonHeadingSize) ? config.neonHeadingSize : DEFAULT_BASE_SIZES.heading,
    title: Number.isFinite(config.neonTitleSize) ? config.neonTitleSize : DEFAULT_BASE_SIZES.title,
    body: Number.isFinite(config.neonBodySize) ? config.neonBodySize : DEFAULT_BASE_SIZES.body,
    link: Number.isFinite(config.neonLinkSize) ? config.neonLinkSize : DEFAULT_BASE_SIZES.link,
    button: Number.isFinite(config.neonButtonSize) ? config.neonButtonSize : DEFAULT_BASE_SIZES.button,
    counter: Number.isFinite(config.counterSize) ? config.counterSize : DEFAULT_BASE_SIZES.counter,
  };
}

// ---- Defaults ---------------------------------------------------------------

function emptyControls() {
  const out = {};
  for (const k of CONTROL_KEYS) out[k] = null;
  return out;
}

function globalDefaults() {
  return {
    family: null, // null = original (system stack)
    weight: null,
    style: 'normal',
    sizeDesktop: null,
    sizeMobile: null,
    lineHeight: 1.5,
    tracking: 0,
    align: null,
    transform: 'none',
    color: null,
    shadow: 'none',
    outline: 'none',
    gradient: 'none',
  };
}

export function typographyDefaults() {
  const sections = {};
  for (const s of TYPOGRAPHY_SECTIONS) sections[s.id] = emptyControls();
  const elements = {};
  for (const t of TYPOGRAPHY_TARGETS) elements[t.id] = emptyControls();
  return { version: TYPOGRAPHY_VERSION, global: globalDefaults(), sections, elements };
}

export const TYPOGRAPHY_DEFAULTS = typographyDefaults();

export function clone(v) {
  return v === undefined ? undefined : JSON.parse(JSON.stringify(v));
}

// ---- Validation / normalization ---------------------------------------------

const HEX6 = /^#[0-9a-f]{6}$/i;
const clampNum = (v, lo, hi, fallback) => {
  const n = typeof v === 'number' && Number.isFinite(v) ? v : fallback;
  return Math.max(lo, Math.min(hi, n));
};

function normalizeControls(input, { allowNull = true } = {}) {
  const out = emptyControls();
  if (!input || typeof input !== 'object' || Array.isArray(input)) return out;
  for (const k of CONTROL_KEYS) {
    const def = CONTROL_DEFS[k];
    const v = input[k];
    if (v === null || v === undefined) {
      if (allowNull) out[k] = null;
      continue;
    }
    switch (k) {
      case 'family':
        out[k] = typeof v === 'string' && v.trim() ? v.trim().slice(0, 80) : null;
        break;
      case 'weight': {
        const n = Number(v);
        out[k] = Number.isFinite(n) ? Math.max(100, Math.min(900, Math.round(n / 100) * 100)) : null;
        break;
      }
      case 'style':
        out[k] = v === 'italic' ? 'italic' : 'normal';
        break;
      case 'sizeDesktop':
        out[k] = clampNum(v, def.min, def.max, null);
        break;
      case 'sizeMobile':
        out[k] = clampNum(v, def.min, def.max, null);
        break;
      case 'lineHeight':
        out[k] = clampNum(v, def.min, def.max, null);
        break;
      case 'tracking':
        out[k] = clampNum(v, def.min, def.max, null);
        break;
      case 'align':
        out[k] = ['left', 'center', 'right'].includes(v) ? v : null;
        break;
      case 'transform':
        out[k] = ['none', 'uppercase', 'lowercase', 'capitalize'].includes(v) ? v : null;
        break;
      case 'color':
        out[k] = typeof v === 'string' && HEX6.test(v) ? v.toUpperCase() : null;
        break;
      case 'shadow':
        out[k] = Object.prototype.hasOwnProperty.call(SHADOW_PRESETS, v) ? v : 'none';
        break;
      case 'outline':
        out[k] = Object.prototype.hasOwnProperty.call(OUTLINE_PRESETS, v) ? v : 'none';
        break;
      case 'gradient':
        out[k] = Object.prototype.hasOwnProperty.call(GRADIENT_PRESETS, v) ? v : 'none';
        break;
      default:
        break;
    }
  }
  return out;
}

// Normalize a typography state: unknown targets/sections/fields are
// dropped, values are clamped, missing levels are filled with defaults.
// Never throws; a non-object input becomes the defaults.
export function normalizeTypography(input) {
  const out = typographyDefaults();
  if (!input || typeof input !== 'object' || Array.isArray(input)) return out;
  out.version = TYPOGRAPHY_VERSION;
  if (input.global && typeof input.global === 'object') {
    const g = normalizeControls(input.global);
    // Global level keeps the concrete defaults for style/lineHeight/
    // tracking/transform/shadow/outline/gradient when the input leaves
    // them null — those are the Studio's global defaults, not "inherit".
    const d = globalDefaults();
    for (const k of CONTROL_KEYS) out.global[k] = g[k] === null && d[k] !== null ? d[k] : g[k];
  }
  if (input.sections && typeof input.sections === 'object') {
    for (const s of TYPOGRAPHY_SECTIONS) {
      if (input.sections[s.id] && typeof input.sections[s.id] === 'object') {
        out.sections[s.id] = normalizeControls(input.sections[s.id]);
      }
    }
  }
  if (input.elements && typeof input.elements === 'object') {
    for (const t of TYPOGRAPHY_TARGETS) {
      if (input.elements[t.id] && typeof input.elements[t.id] === 'object') {
        out.elements[t.id] = normalizeControls(input.elements[t.id]);
      }
    }
  }
  return out;
}

// ---- Inheritance resolution ---------------------------------------------------
// element > section > global > original. Returns a fully concrete object:
// every control resolved, plus `inheritedFrom` (which level supplied each
// value) and `family` (null = original system stack).

export function resolveTypography(targetId, state, baseSizes = DEFAULT_BASE_SIZES) {
  const target = TARGET_BY_ID.get(targetId);
  if (!target) throw new Error('Unknown typography target: ' + targetId);
  const s = normalizeTypography(state);
  const section = s.sections[target.section] || emptyControls();
  const element = s.elements[targetId] || emptyControls();
  const global = s.global;
  const resolved = {};
  const inheritedFrom = {};
  for (const k of CONTROL_KEYS) {
    if (element[k] !== null && element[k] !== undefined) {
      resolved[k] = element[k];
      inheritedFrom[k] = 'element';
    } else if (section[k] !== null && section[k] !== undefined) {
      resolved[k] = section[k];
      inheritedFrom[k] = 'section';
    } else if (global[k] !== null && global[k] !== undefined) {
      resolved[k] = global[k];
      inheritedFrom[k] = 'global';
    } else {
      inheritedFrom[k] = 'original';
      resolved[k] = originalValueFor(k, target, baseSizes);
    }
  }
  return { target: targetId, section: target.section, ...resolved, inheritedFrom };
}

function originalValueFor(key, target, baseSizes) {
  switch (key) {
    case 'family': return null; // original = system stack
    case 'weight': return target.baseWeight;
    case 'style': return 'normal';
    case 'sizeDesktop': {
      const base = target.baseKey && baseSizes[target.baseKey] != null ? baseSizes[target.baseKey] : target.baseDesktop;
      return base;
    }
    case 'sizeMobile': {
      const base = target.baseKey && baseSizes[target.baseKey] != null
        ? Math.round(baseSizes[target.baseKey] * 0.8)
        : target.baseMobile;
      return base;
    }
    case 'lineHeight': return 1.5;
    case 'tracking': return 0;
    case 'align': return target.baseAlign;
    case 'transform': return target.baseTransform || 'none';
    case 'color': return null;
    case 'shadow': return 'none';
    case 'outline': return 'none';
    case 'gradient': return 'none';
    default: return null;
  }
}

// Resolve every target at once (the preview + the delivery set).
export function resolveAllTypography(state, baseSizes = DEFAULT_BASE_SIZES) {
  const out = {};
  for (const t of TYPOGRAPHY_TARGETS) out[t.id] = resolveTypography(t.id, state, baseSizes);
  return out;
}

// Which levels actually override a target (for the "Overrides" badges).
export function overrideSummary(targetId, state) {
  const s = normalizeTypography(state);
  const target = TARGET_BY_ID.get(targetId);
  if (!target) return { section: [], element: [] };
  const section = s.sections[target.section] || {};
  const element = s.elements[targetId] || {};
  const has = (obj) => CONTROL_KEYS.filter((k) => obj[k] !== null && obj[k] !== undefined);
  return { section: has(section), element: has(element) };
}

// ---- Storefront delivery ------------------------------------------------------
// Only families actually used by a resolved target are delivered, with
// only the weights that target needs. Preview-only families (loaded in
// the picker for display) are never in this set.

// families: [{ family, category, weights: [400,700], italics: bool,
//              axes: [{tag,min,max,default}] | null }]
export function collectSelectedFonts(state, baseSizes = DEFAULT_BASE_SIZES, catalog = null) {
  const resolved = resolveAllTypography(state, baseSizes);
  const byFamily = new Map();
  for (const t of TYPOGRAPHY_TARGETS) {
    const r = resolved[t.id];
    if (!r.family) continue;
    const entry = byFamily.get(r.family) || {
      family: r.family,
      category: catalog?.byName?.get(r.family)?.category || 'sans-serif',
      weights: new Set(),
      italics: false,
      axes: catalog?.byName?.get(r.family)?.axes || null,
    };
    entry.weights.add(r.weight || 400);
    if (r.style === 'italic') entry.italics = true;
    byFamily.set(r.family, entry);
  }
  return [...byFamily.values()]
    .map((e) => ({ ...e, weights: [...e.weights].sort((a, b) => a - b) }))
    .sort((a, b) => (a.family < b.family ? -1 : 1));
}

// Google Fonts css2 URL for a set of families. WOFF2 (what css2 serves
// to modern browsers), font-display: swap, latin subset by default
// (css2 serves unicode-range subsets automatically). Variable fonts use
// the range syntax (wght@100..900); static fonts list exact weights.
export function buildFontCss2Url(families) {
  const list = (families || []).filter((f) => f && f.family);
  if (!list.length) return null;
  const parts = list.map((f) => {
    const name = String(f.family).trim().replace(/\s+/g, '+');
    const weights = [...(f.weights || [400])].sort((a, b) => a - b);
    const variableWght = f.axes?.some((a) => a.tag === 'wght');
    if (variableWght) {
      const wght = f.axes.find((a) => a.tag === 'wght');
      const range = `${Math.round(wght.min)}..${Math.round(wght.max)}`;
      // css2 requires axes in alphabetical order; wght is always last
      // among the common axes, ital (when present) always first.
      const otherAxes = (f.axes || [])
        .filter((a) => a.tag !== 'wght')
        .map((a) => `${a.tag}@${Math.round(a.min)}..${Math.round(a.max)}`)
        .sort();
      const axisSpec = otherAxes.length ? `${otherAxes.join(',')},wght@${range}` : `wght@${range}`;
      return f.italics
        ? `family=${name}:ital,wght@0,${range};1,${range}`
        : `family=${name}:${axisSpec}`;
    }
    if (f.italics) {
      // css2 tuples are ital-major: all upright weights, then italics.
      const pairs = [];
      for (const ital of [0, 1]) for (const w of weights) pairs.push(`${ital},${w}`);
      return `family=${name}:ital,wght@${pairs.join(';')}`;
    }
    return `family=${name}:wght@${weights.join(';')}`;
  });
  return `https://fonts.googleapis.com/css2?${parts.join('&')}&display=swap`;
}

// Single-family css2 URL (picker rows, preview samples).
export function css2UrlForFamily(family, { weights = [400], italics = false, axes = null } = {}) {
  return buildFontCss2Url([{ family, weights, italics, axes }]);
}

// ---- CSS generation -----------------------------------------------------------

// Inline style object for one resolved target (used by the Studio preview
// and, at merge time, by the storefront typography client).
export function styleForResolved(resolved, { viewport = 'desktop', category = 'sans-serif' } = {}) {
  const size = viewport === 'mobile' ? resolved.sizeMobile : resolved.sizeDesktop;
  const style = {
    fontFamily: fontStackFor(resolved.family, category),
    fontWeight: String(resolved.weight),
    fontStyle: resolved.style,
    fontSize: `${size}px`,
    lineHeight: String(resolved.lineHeight),
    letterSpacing: `${resolved.tracking}em`,
    textAlign: resolved.align,
    textTransform: resolved.transform,
  };
  if (resolved.color) style.color = resolved.color;
  const shadow = SHADOW_PRESETS[resolved.shadow] || '';
  if (shadow) style.textShadow = shadow;
  if (resolved.outline && resolved.outline !== 'none') {
    style.WebkitTextStroke = `${OUTLINE_PRESETS[resolved.outline]} currentColor`;
    style.paintOrder = 'stroke fill';
  }
  if (resolved.gradient && resolved.gradient !== 'none') {
    style.backgroundImage = GRADIENT_PRESETS[resolved.gradient];
    style.WebkitBackgroundClip = 'text';
    style.backgroundClip = 'text';
    style.color = 'transparent';
    style.WebkitTextFillColor = 'transparent';
  }
  return style;
}

// Full storefront CSS for the resolved typography set. The merge wiring
// calls this from the storefront typography client and injects the result
// (one <style> tag, CSS variables + per-target rules). Preview-only
// families are not in the set, so they never reach shoppers.
export function typographyCssForStorefront(state, baseSizes = DEFAULT_BASE_SIZES, catalog = null) {
  const resolved = resolveAllTypography(state, baseSizes);
  const lines = [':root{'];
  for (const t of TYPOGRAPHY_TARGETS) {
    const r = resolved[t.id];
    const cat = catalog?.byName?.get(r.family)?.category || 'sans-serif';
    lines.push(`--dh-typo-${t.id}-family:${fontStackFor(r.family, cat)};`);
    lines.push(`--dh-typo-${t.id}-weight:${r.weight};`);
    lines.push(`--dh-typo-${t.id}-size:${r.sizeDesktop}px;`);
    lines.push(`--dh-typo-${t.id}-size-mobile:${r.sizeMobile}px;`);
    lines.push(`--dh-typo-${t.id}-line-height:${r.lineHeight};`);
    lines.push(`--dh-typo-${t.id}-tracking:${r.tracking}em;`);
  }
  lines.push('}');
  for (const t of TYPOGRAPHY_TARGETS) {
    const r = resolved[t.id];
    const sel = t.selectors.filter((s) => !s.includes('TBD')).join(', ');
    if (!sel) continue;
    const decls = [
      `font-family:var(--dh-typo-${t.id}-family)`,
      `font-weight:var(--dh-typo-${t.id}-weight)`,
      `font-size:var(--dh-typo-${t.id}-size)`,
      `line-height:var(--dh-typo-${t.id}-line-height)`,
      `letter-spacing:var(--dh-typo-${t.id}-tracking)`,
      `text-align:${r.align}`,
      `text-transform:${r.transform}`,
    ];
    if (r.color) decls.push(`color:${r.color}`);
    const shadow = SHADOW_PRESETS[r.shadow] || '';
    if (shadow) decls.push(`text-shadow:${shadow}`);
    if (r.gradient && r.gradient !== 'none') {
      decls.push(`background-image:${GRADIENT_PRESETS[r.gradient]}`);
      decls.push('-webkit-background-clip:text');
      decls.push('background-clip:text');
      decls.push('color:transparent');
      decls.push('-webkit-text-fill-color:transparent');
    }
    lines.push(`${sel}{${decls.join(';')}}`);
    lines.push(`@media (max-width:640px){${sel}{font-size:var(--dh-typo-${t.id}-size-mobile)}}`);
  }
  return lines.join('\n');
}

// ---- Apply-to-all / reset / restore -------------------------------------------

// Apply one target's family (and optionally its weight/style) to every
// level: sets the global family and CLEARS the family override on every
// section and element, so the result is uniform by construction.
// Returns a new state (does not mutate the input).
export function applyFamilyToAll(state, family, { weight = null, style = null } = {}) {
  const s = normalizeTypography(state);
  s.global.family = typeof family === 'string' && family.trim() ? family.trim() : null;
  if (weight !== null) s.global.weight = weight;
  if (style !== null) s.global.style = style;
  for (const sec of Object.values(s.sections)) sec.family = null;
  for (const el of Object.values(s.elements)) el.family = null;
  return s;
}

// Clear every override at one level (section or element), keeping the
// global font. Returns a new state.
export function clearOverridesAt(state, level, id) {
  const s = normalizeTypography(state);
  if (level === 'section' && s.sections[id]) s.sections[id] = emptyControls();
  if (level === 'element' && s.elements[id]) s.elements[id] = emptyControls();
  if (level === 'all') {
    for (const sec of Object.values(s.sections)) Object.assign(sec, emptyControls());
    for (const el of Object.values(s.elements)) Object.assign(el, emptyControls());
  }
  return s;
}

// Reset one level to the published value (used by "Reset section").
export function resetLevelTo(state, publishedState, level, id) {
  const s = normalizeTypography(state);
  const p = normalizeTypography(publishedState);
  if (level === 'global') s.global = clone(p.global);
  if (level === 'section' && s.sections[id]) s.sections[id] = clone(p.sections[id]);
  if (level === 'element' && s.elements[id]) s.elements[id] = clone(p.elements[id]);
  return s;
}

// Restore original: the defaults (everything inherits -> original look).
export function restoreOriginalTypography() {
  return typographyDefaults();
}

// Flat diff of two typography states: [{ path, from, to }] — used by the
// unsaved badge and the preset "what changed" line.
export function diffTypography(a, b, prefix = 'typography') {
  const out = [];
  const walk = (x, y, path) => {
    const keys = new Set([...Object.keys(x || {}), ...Object.keys(y || {})]);
    for (const k of keys) {
      const p = path ? `${path}.${k}` : k;
      const xv = x ? x[k] : undefined;
      const yv = y ? y[k] : undefined;
      const bothObj = xv && yv && typeof xv === 'object' && typeof yv === 'object'
        && !Array.isArray(xv) && !Array.isArray(yv);
      if (bothObj) walk(xv, yv, p);
      else if (JSON.stringify(xv) !== JSON.stringify(yv)) out.push({ path: p, from: xv, to: yv });
    }
  };
  walk(normalizeTypography(a), normalizeTypography(b), prefix);
  return out;
}

// ---- Presets ------------------------------------------------------------------

export const BUILTIN_PRESETS = Object.freeze([
  {
    id: 'original',
    name: 'Original (store default)',
    desc: 'Everything inherits — the store keeps its original fonts and sizes.',
    typography: typographyDefaults(),
  },
  {
    id: 'streetwear-bold',
    name: 'Streetwear Bold',
    desc: 'Heavy display headline, tight tracking, uppercase buttons — the DramaHusky house look.',
    typography: (() => {
      const s = typographyDefaults();
      s.global.family = 'Anton';
      s.global.weight = 400;
      s.global.tracking = 0.01;
      s.elements['promo-headline'].family = 'Anton';
      s.elements['promo-headline'].sizeDesktop = 64;
      s.elements['promo-headline'].sizeMobile = 38;
      s.elements['promo-headline'].tracking = 0.02;
      s.elements['discount-tile'].family = 'Anton';
      s.elements['buttons'].transform = 'uppercase';
      s.elements['buttons'].weight = 700;
      s.elements['product-title'].family = 'Archivo';
      s.elements['product-title'].weight = 700;
      return s;
    })(),
  },
  {
    id: 'clean-editorial',
    name: 'Clean Editorial',
    desc: 'A calm serif headline with a readable sans body — restrained, premium, no glow.',
    typography: (() => {
      const s = typographyDefaults();
      s.global.family = 'Inter';
      s.global.weight = 400;
      s.global.lineHeight = 1.6;
      s.elements['promo-headline'].family = 'Playfair Display';
      s.elements['promo-headline'].weight = 700;
      s.elements['product-title'].family = 'Playfair Display';
      s.elements['product-title'].weight = 700;
      s.elements['buttons'].weight = 600;
      return s;
    })(),
  },
]);

// Validate an imported typography preset file. Returns
// { ok, errors, name, typography } — typography is null when invalid.
// A preset file is ONLY typography (kind 'dramahusky-typography-preset'),
// never a whole-store preset.
export function validateTypographyPreset(data) {
  const errors = [];
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    return { ok: false, errors: ['Preset must be a JSON object.'], name: null, typography: null };
  }
  if (data.kind !== TYPOGRAPHY_PRESET_KIND) {
    errors.push('Not a DramaHusky typography preset file (missing kind).');
  }
  if (typeof data.name !== 'string' || !data.name.trim()) {
    errors.push('Preset needs a name.');
  }
  if (!data.typography || typeof data.typography !== 'object') {
    errors.push('Preset has no typography settings.');
  }
  if (errors.length) return { ok: false, errors, name: null, typography: null };
  return {
    ok: true,
    errors: [],
    name: data.name.trim().slice(0, 80),
    typography: normalizeTypography(data.typography),
  };
}

export function typographyPresetFile(name, typography) {
  return JSON.stringify({
    kind: TYPOGRAPHY_PRESET_KIND,
    app: 'DramaHusky Studio',
    version: 1,
    exportedAt: new Date().toISOString(),
    name,
    typography: normalizeTypography(typography),
  }, null, 2);
}

// ---- Store integration helpers (mirror the Appearance Studio pattern) --------

// Normalized typography state for a storefront config object (draft or
// published). Missing key -> defaults (the original look).
export function getTypography(storefrontConfig) {
  return normalizeTypography(storefrontConfig?.[TYPOGRAPHY_KEY]);
}

// [source, keyPath, value] pairs for store.setMany() — one pair per
// control, so a preset/apply/restore is a single undo snapshot.
export function typographyToPairs(state) {
  const s = normalizeTypography(state);
  const pairs = [];
  const pushLevel = (prefix, obj) => {
    for (const k of CONTROL_KEYS) pairs.push(['storefront', `${TYPOGRAPHY_KEY}.${prefix}.${k}`, clone(obj[k])]);
  };
  pushLevel('global', s.global);
  for (const sec of TYPOGRAPHY_SECTIONS) pushLevel(`sections.${sec.id}`, s.sections[sec.id]);
  for (const t of TYPOGRAPHY_TARGETS) pushLevel(`elements.${t.id}`, s.elements[t.id]);
  return pairs;
}

// Validate a typography object for whole-store preset import
// (store.js validateSourceConfig branch). Errors reject; warnings note
// dropped unknowns. `checked` is the cleaned state.
export function validateTypographyObject(obj) {
  const errors = [];
  const warnings = [];
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) {
    return { ok: false, errors: ['Typography settings must be an object.'], warnings, checked: null };
  }
  for (const k of Object.keys(obj)) {
    if (!['version', 'global', 'sections', 'elements'].includes(k)) {
      warnings.push(`Unknown typography key “${k}” was skipped.`);
    }
  }
  if (obj.sections && typeof obj.sections === 'object') {
    for (const id of Object.keys(obj.sections)) {
      if (!TYPOGRAPHY_SECTIONS.some((s) => s.id === id)) warnings.push(`Unknown typography section “${id}” was skipped.`);
    }
  }
  if (obj.elements && typeof obj.elements === 'object') {
    for (const id of Object.keys(obj.elements)) {
      if (!TARGET_BY_ID.has(id)) warnings.push(`Unknown typography target “${id}” was skipped.`);
    }
  }
  for (const level of [obj.global, ...(obj.sections ? Object.values(obj.sections) : []), ...(obj.elements ? Object.values(obj.elements) : [])]) {
    if (!level || typeof level !== 'object') continue;
    for (const k of Object.keys(level)) {
      if (!CONTROL_KEYS.includes(k)) warnings.push(`Unknown typography control “${k}” was skipped.`);
    }
  }
  return { ok: true, errors, warnings, checked: normalizeTypography(obj) };
}

// True when the draft typography differs from the published typography
// (store.dirtySections only knows FIELD_META — same gap the Appearance
// Studio's appearanceDirty() fills).
export function typographyDirty(store) {
  if (!store || !store.draft || !store.published) return false;
  const a = store.draft.storefront?.[TYPOGRAPHY_KEY];
  const b = store.published.storefront?.[TYPOGRAPHY_KEY];
  if (a === undefined && b === undefined) return false;
  return JSON.stringify(getTypography(store.draft.storefront)) !== JSON.stringify(getTypography(store.published.storefront));
}

// Saved presets in localStorage. `storage` is a localStorage-shaped
// object (or null -> empty list); the Studio passes window.localStorage.
export function loadSavedTypographyPresets(storage) {
  if (!storage) return [];
  try {
    const list = JSON.parse(storage.getItem(TYPOGRAPHY_PRESETS_KEY) || '[]');
    return Array.isArray(list) ? list.filter((p) => p && typeof p.name === 'string' && p.typography) : [];
  } catch { return []; }
}

export function saveSavedTypographyPresets(storage, list) {
  if (!storage) return false;
  try {
    storage.setItem(TYPOGRAPHY_PRESETS_KEY, JSON.stringify(list || []));
    return true;
  } catch { return false; }
}

// ---- Merge instructions (for the coordinator) ---------------------------------

export const MERGE_INSTRUCTIONS = `
Typography Studio merge into shared/config-schema.js (mechanical):
  1. import { TYPOGRAPHY_DEFAULTS, normalizeTypography } from
     '../admin/src/sections/typography-schema.js';
  2. In storefrontDefaults, add:  typography: clone(TYPOGRAPHY_DEFAULTS)
     (use a deep clone — the defaults object must never be mutated).
  3. In normalize(), after the banner3d block, add:
       c.typography = normalizeTypography(input?.typography);
  4. Regenerate config/storefront.defaults.json (node config/generate-defaults.js).
  5. Storefront application: add a typography client (storefront/src/clients/)
     that loads buildFontCss2Url(collectSelectedFonts(c.typography)) — only
     the selected families/weights — and injects
     typographyCssForStorefront(c.typography) as one <style> tag.
     Wire it into client-entry.js after neonClient (typography wins over
     the neon sizes because it sets the same properties last). The
     typography client must never touch checkout/payment/account surfaces.
  6. Preview: no change needed — preview.js already merges the draft
     through normalize(), so typography keys flow to the preview render
     once step 3 lands.
  7. click-map.js: add the typography.* keys to the matching components
     (countdown -> typography.elements.countdown-digits.*, discount tile,
     campaign headline, product card, buttons, popups) so click-to-edit
     opens the Typography Studio for them.
  8. Remove the temporary save wrapper + localStorage mirror in
     admin/src/sections/typography.js (marked TEMPORARY-TYPO-MERGE) and
     the validateSourceConfig branch in admin/src/store.js stays — it is
     the real import validation for the key.
  9. Re-run: node --check, admin bundle build, tests/typography,
     tests/preview (110/110), marketing parity, cart acceptance.
`.trim();
