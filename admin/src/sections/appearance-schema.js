// admin/src/sections/appearance-schema.js — Appearance Studio data model.
//
// NEW appearance keys are defined here and merged into the shared schema
// (shared/config-schema.js: `appearance: <APPEARANCE_DEFAULTS>`, normalized
// by normalizeAppearance) — the storefront clients pick the keys up from
// there. The admin draft holds them under the single top-level namespace
// `appearance` (see APPEARANCE_KEY):
//   appearance.global.<field>                 — global design tokens
//   appearance.components.<id>.enabled        — per-component override on/off
//   appearance.components.<id>.<field>        — per-component override value
// A null override/global value means "inherit from the next level down".
//
// PRECEDENCE (highest wins), per field:
//   component override (when enabled and non-null)
//     > global token (when non-null)
//     > legacy storefront key (only where one exists: buttons, product
//       images, countdown tiles, banners, badges — see legacyValueFor)
//     > built-in fallback (FALLBACKS — the DramaHusky identity: dark
//       purple surfaces, lime accent, warm ivory text)
// Global color tokens default to null on purpose: the storefront keeps
// its existing look until a token is set explicitly. Nothing in this
// file changes what shoppers see on its own — the storefront applies
// appearance.* keys through appearanceCssForStorefront (below), and only
// for fields the Studio actually set.
//
// This module is pure logic (no DOM, no imports) so the node test suite
// can import it directly.

export const APPEARANCE_KEY = 'appearance';
export const APPEARANCE_PRESET_KIND = 'dramahusky-appearance-preset';
export const APPEARANCE_PRESET_VERSION = 1;
export const APPEARANCE_MIRROR_KEY = 'dh-appearance-mirror-v1';
export const CONTRAST_MIN_AA = 4.5;

// ---- Enumerations -------------------------------------------------------

export const SHAPES = Object.freeze({
  square: { label: 'Square', radius: 0 },
  'rounded-square': { label: 'Rounded square', radius: 12 },
  'rounded-rect': { label: 'Rounded rectangle', radius: 18 },
  pill: { label: 'Pill', radius: 999 },
  circle: { label: 'Circle', radius: '50%' },
  custom: { label: 'Custom radius', radius: null },
});
export const SHAPE_IDS = Object.freeze(Object.keys(SHAPES));

export const SURFACES = Object.freeze({
  flat: { label: 'Flat', desc: 'Clean and flat — no shadow, no depth.' },
  'subtle-3d': { label: 'Subtle 3D', desc: 'A soft shadow and a faint top highlight.' },
  layered: { label: 'Layered', desc: 'Stacked shadows — the most dimensional.' },
  glass: { label: 'Glass', desc: 'Translucent with a blur — light and modern.' },
  custom: { label: 'Custom', desc: 'Your own shadow + depth settings.' },
});
export const SURFACE_IDS = Object.freeze(Object.keys(SURFACES));

export const GRADIENTS = Object.freeze({
  none: 'None (solid)',
  linear: 'Linear',
  radial: 'Radial',
});
export const GRADIENT_IDS = Object.freeze(Object.keys(GRADIENTS));

export const SHADOWS = Object.freeze({
  none: 'None',
  soft: 'Soft',
  medium: 'Medium',
  strong: 'Strong',
});
export const SHADOW_IDS = Object.freeze(Object.keys(SHADOWS));

export const HOVERS = Object.freeze({
  none: 'None',
  lift: 'Lift',
  glow: 'Glow',
  scale: 'Scale',
  deepen: 'Deepen',
});
export const HOVER_IDS = Object.freeze(Object.keys(HOVERS));

export const ALIGNS = Object.freeze({ left: 'Left', center: 'Center', right: 'Right' });
export const ALIGN_IDS = Object.freeze(Object.keys(ALIGNS));

export const MOBILE_LAYOUTS = Object.freeze({
  inherit: 'Same as desktop',
  stack: 'Stacked',
  compact: 'Compact',
  full: 'Full width',
});
export const MOBILE_LAYOUT_IDS = Object.freeze(Object.keys(MOBILE_LAYOUTS));

// ---- Field definitions (drives the generic control renderer) ------------

export const FIELD_DEFS = Object.freeze({
  shape: { label: 'Shape', kind: 'shape' },
  radius: { label: 'Corner radius', kind: 'slider', min: 0, max: 64, step: 1, unit: 'px', hint: 'Used when the shape is Custom.' },
  surface: { label: 'Surface', kind: 'surface' },
  depth: { label: 'Dimensional depth', kind: 'slider', min: 0, max: 100, step: 1, unit: '%', hint: 'How strong the 3D depth reads. 0 is flat.' },
  bg: { label: 'Background', kind: 'color', nullable: true, hint: 'Empty means follow the original setting.' },
  bg2: { label: 'Gradient end', kind: 'color', nullable: true, hint: 'Second color for gradients.' },
  gradient: { label: 'Gradient', kind: 'select', opts: [['none', 'None (solid)'], ['linear', 'Linear'], ['radial', 'Radial']] },
  gradientAngle: { label: 'Gradient angle', kind: 'slider', min: 0, max: 360, step: 5, unit: '°' },
  text: { label: 'Text color', kind: 'color', nullable: true, hint: 'Empty means follow the original setting.' },
  border: { label: 'Border color', kind: 'color', nullable: true, hint: 'Empty means follow the original setting.' },
  borderWidth: { label: 'Border width', kind: 'slider', min: 0, max: 8, step: 1, unit: 'px' },
  shadow: { label: 'Shadow', kind: 'select', opts: [['none', 'None'], ['soft', 'Soft'], ['medium', 'Medium'], ['strong', 'Strong']] },
  hover: { label: 'Hover effect', kind: 'select', opts: [['none', 'None'], ['lift', 'Lift'], ['glow', 'Glow'], ['scale', 'Scale'], ['deepen', 'Deepen']] },
  padding: { label: 'Padding', kind: 'slider', min: 0, max: 48, step: 1, unit: 'px' },
  gap: { label: 'Gap', kind: 'slider', min: 0, max: 32, step: 1, unit: 'px' },
  align: { label: 'Alignment', kind: 'select', opts: [['left', 'Left'], ['center', 'Center'], ['right', 'Right']] },
  width: { label: 'Width', kind: 'slider', min: 120, max: 1200, step: 10, unit: 'px' },
  height: { label: 'Height', kind: 'slider', min: 40, max: 800, step: 10, unit: 'px' },
  mobileRadius: { label: 'Corner radius on mobile', kind: 'slider', min: 0, max: 64, step: 1, unit: 'px', hint: 'Empty means use the desktop radius.' },
  mobileLayout: { label: 'Mobile layout', kind: 'select', opts: [['inherit', 'Same as desktop'], ['stack', 'Stacked'], ['compact', 'Compact'], ['full', 'Full width']] },
});

export const GLOBAL_FIELDS = Object.freeze([
  'shape', 'radius', 'surface', 'depth',
  'bg', 'bg2', 'gradient', 'gradientAngle',
  'text', 'border', 'borderWidth', 'shadow', 'hover',
  'padding', 'gap', 'align',
]);

// ---- Components ---------------------------------------------------------

export const APPEARANCE_COMPONENTS = Object.freeze([
  { id: 'product-images', label: 'Product images', icon: 'image', desc: 'The product photo on cards and listings.', fields: ['shape', 'radius', 'surface', 'depth', 'shadow', 'border', 'borderWidth', 'hover', 'mobileRadius'] },
  { id: 'product-cards', label: 'Product cards', icon: 'layers', desc: 'The whole card: image, title, price and button.', fields: ['shape', 'radius', 'surface', 'depth', 'bg', 'bg2', 'gradient', 'gradientAngle', 'text', 'border', 'borderWidth', 'shadow', 'hover', 'padding', 'gap', 'align', 'width', 'mobileRadius', 'mobileLayout'] },
  { id: 'buttons', label: 'Buttons', icon: 'zap', desc: 'Shop buttons — add to cart, view cart, and calls to action.', fields: ['shape', 'radius', 'surface', 'depth', 'bg', 'bg2', 'gradient', 'gradientAngle', 'text', 'border', 'borderWidth', 'shadow', 'hover', 'padding', 'gap', 'mobileRadius'] },
  { id: 'badges', label: 'Badges', icon: 'circleCheck', desc: 'SALE, NEW and discount badges on cards.', fields: ['shape', 'radius', 'surface', 'depth', 'bg', 'text', 'border', 'borderWidth', 'shadow', 'hover', 'padding', 'mobileRadius'] },
  { id: 'color-swatches', label: 'Color swatches', icon: 'copy', desc: 'The color dots shoppers tap to pick a shirt color.', fields: ['shape', 'radius', 'surface', 'depth', 'border', 'borderWidth', 'shadow', 'hover', 'gap', 'mobileRadius'] },
  { id: 'size-selectors', label: 'Size selectors', icon: 'sliders', desc: 'The S / M / L / XL size pills on product pages.', fields: ['shape', 'radius', 'surface', 'depth', 'bg', 'text', 'border', 'borderWidth', 'shadow', 'hover', 'gap', 'padding', 'mobileRadius'] },
  { id: 'countdown-tiles', label: 'Countdown tiles', icon: 'clock', desc: 'The DAYS / HRS / MIN / SEC digit tiles on the campaign banner.', fields: ['shape', 'radius', 'surface', 'depth', 'bg', 'bg2', 'gradient', 'text', 'border', 'borderWidth', 'shadow', 'hover', 'gap', 'width', 'height', 'mobileRadius', 'mobileLayout'] },
  { id: 'banners', label: 'Banners', icon: 'megaphone', desc: 'The announcement and campaign banner strips.', fields: ['shape', 'radius', 'surface', 'depth', 'bg', 'bg2', 'gradient', 'gradientAngle', 'text', 'border', 'borderWidth', 'shadow', 'hover', 'padding', 'gap', 'align', 'height', 'mobileRadius', 'mobileLayout'] },
  { id: 'popups', label: 'Popups', icon: 'info', desc: 'Welcome, exit-intent and email signup popups.', fields: ['shape', 'radius', 'surface', 'depth', 'bg', 'bg2', 'gradient', 'text', 'border', 'borderWidth', 'shadow', 'hover', 'padding', 'width', 'mobileRadius', 'mobileLayout'] },
  { id: 'navigation', label: 'Navigation', icon: 'menu', desc: 'The store header and navigation bar.', fields: ['shape', 'radius', 'surface', 'depth', 'bg', 'bg2', 'gradient', 'gradientAngle', 'text', 'border', 'borderWidth', 'shadow', 'hover', 'padding', 'gap', 'align', 'height', 'mobileRadius', 'mobileLayout'] },
  { id: 'speech-bubbles', label: 'Speech bubbles', icon: 'help', desc: 'What Beans says — the bubble by the mascot and on the banner.', fields: ['shape', 'radius', 'surface', 'depth', 'bg', 'bg2', 'gradient', 'text', 'border', 'borderWidth', 'shadow', 'hover', 'padding', 'align', 'mobileRadius'] },
]);

export const COMPONENT_BY_ID = new Map(APPEARANCE_COMPONENTS.map((c) => [c.id, c]));
export const COMPONENT_IDS = Object.freeze(APPEARANCE_COMPONENTS.map((c) => c.id));

// Click-to-edit (shared/click-map.js) component -> Appearance component.
export const CLICK_MAP_TO_APPEARANCE = Object.freeze({
  countdown: 'countdown-tiles',
  'discount-tile': 'badges',
  'campaign-bubble': 'speech-bubbles',
  campaign: 'banners',
  banner: 'banners',
  beans: 'speech-bubbles',
  cart: 'buttons',
  welcome: 'popups',
  'product-card': 'product-cards',
  search: 'navigation',
  'back-top': 'buttons',
  nav: 'navigation',
  button: 'buttons',
});

// ---- Defaults + fallbacks -------------------------------------------------

export const FALLBACKS = Object.freeze({
  shape: 'rounded-square',
  radius: 12,
  surface: 'subtle-3d',
  depth: 40,
  bg: '#241733',
  bg2: '#17102a',
  gradient: 'none',
  gradientAngle: 135,
  text: '#F5EBD5',
  border: '#3d2a5e',
  borderWidth: 1,
  shadow: 'soft',
  hover: 'lift',
  padding: 16,
  gap: 12,
  align: 'center',
  width: null,
  height: null,
  mobileRadius: null,
  mobileLayout: 'inherit',
  focusColor: '#C6FF00',
});

// Global tokens default to null (follow the original / legacy setting)
// except gradient (none) and the focus color. The built-in FALLBACKS
// below are only the last resort — so opening the studio never restyles
// the store: every component keeps resolving to its existing look until
// a token or override is set explicitly.
function defaultGlobal() {
  return {
    shape: null, radius: null, surface: null, depth: null,
    bg: null, bg2: null, gradient: 'none', gradientAngle: 135,
    text: null, border: null, borderWidth: null,
    shadow: null, hover: null, padding: null, gap: null, align: null,
    focusColor: '#C6FF00',
  };
}

function defaultComponentOverride() {
  return {
    enabled: false,
    shape: null, radius: null, surface: null, depth: null,
    bg: null, bg2: null, gradient: null, gradientAngle: null,
    text: null, border: null, borderWidth: null,
    shadow: null, hover: null, padding: null, gap: null, align: null,
    width: null, height: null, mobileRadius: null, mobileLayout: null,
  };
}

export function defaultAppearance() {
  const components = {};
  for (const c of APPEARANCE_COMPONENTS) components[c.id] = defaultComponentOverride();
  return { global: defaultGlobal(), components };
}

export const APPEARANCE_DEFAULTS = defaultAppearance();

// ---- Helpers --------------------------------------------------------------

export function clone(v) {
  return v === undefined ? undefined : JSON.parse(JSON.stringify(v));
}

const HEX6 = /^#[0-9a-f]{6}$/i;
export function isHexColor(v) {
  return typeof v === 'string' && HEX6.test(v);
}

export function clampNumber(v, min, max, fallback) {
  const n = Number(v);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

export function hexToRgba(hex, alpha) {
  if (!isHexColor(hex)) return hex;
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

// Effective appearance object: defaults deep-merged with whatever the
// draft already holds under `appearance`. Never mutates its inputs.
export function getAppearance(storefrontDraft) {
  const out = defaultAppearance();
  const saved = storefrontDraft?.[APPEARANCE_KEY];
  if (!saved || typeof saved !== 'object') return out;
  if (saved.global && typeof saved.global === 'object') {
    for (const k of Object.keys(out.global)) {
      if (saved.global[k] !== undefined) out.global[k] = clone(saved.global[k]);
    }
    if (saved.global.focusColor !== undefined) out.global.focusColor = clone(saved.global.focusColor);
  }
  if (saved.components && typeof saved.components === 'object') {
    for (const c of APPEARANCE_COMPONENTS) {
      const sc = saved.components[c.id];
      if (!sc || typeof sc !== 'object') continue;
      for (const k of Object.keys(out.components[c.id])) {
        if (sc[k] !== undefined) out.components[c.id][k] = clone(sc[k]);
      }
    }
  }
  return out;
}

// ---- Normalization (shared schema) ---------------------------------------
// Normalize an appearance object for the shared schema
// (shared/config-schema.js: `c.appearance = normalizeAppearance(input?.appearance)`).
// Unknown components/fields are dropped, numbers clamped, bad colors
// nulled — the same validation the admin uses for preset imports
// (validateAppearanceObject). Never throws; a non-object input, or an
// object with a hard type error anywhere, becomes the defaults (the
// whole appearance object, not a half-valid mix — the admin only ever
// sends values its own controls produced or an already-validated
// import, so the server side is a second line of defense).
export function normalizeAppearance(input) {
  const result = validateAppearanceObject(input);
  return result.ok ? result.checked : defaultAppearance();
}

// ---- Legacy fallbacks (existing storefront keys) ---------------------------

const IMAGE_SHAPE_MAP = Object.freeze({
  original: 'square', circle: 'circle', rounded: 'rounded-square', square: 'square', teardrop: 'rounded-square',
});

export function legacyValueFor(componentId, field, legacy) {
  if (!legacy || typeof legacy !== 'object') return undefined;
  switch (componentId) {
    case 'buttons': {
      switch (field) {
        case 'shape': {
          const r = Number(legacy.neonButtonRadius);
          if (!Number.isFinite(r)) return undefined;
          if (r >= 999) return 'pill';
          if (r === 0) return 'square';
          return 'custom';
        }
        case 'radius': return Number.isFinite(Number(legacy.neonButtonRadius)) ? Number(legacy.neonButtonRadius) : undefined;
        case 'bg': return legacy.neonButtonDarkBg;
        case 'text': return legacy.neonButtonDarkText;
        case 'border': return legacy.neonButtonDarkBorder;
        case 'shadow': return legacy.neonButtonGlow === true ? 'soft' : legacy.neonButtonGlow === false ? 'none' : undefined;
        default: return undefined;
      }
    }
    case 'product-images': {
      switch (field) {
        case 'shape': return IMAGE_SHAPE_MAP[legacy.imageShape];
        case 'shadow': return legacy.imageGlow === true ? 'soft' : legacy.imageGlow === false ? 'none' : undefined;
        default: return undefined;
      }
    }
    case 'countdown-tiles': {
      switch (field) {
        case 'bg': return legacy.campaignClock;
        case 'text': return legacy.campaignClockText;
        case 'radius': return Number.isFinite(Number(legacy.banner3dTileRadius)) ? Number(legacy.banner3dTileRadius) : undefined;
        default: return undefined;
      }
    }
    case 'banners': {
      switch (field) {
        case 'bg': return legacy.campaignBg;
        case 'text': return legacy.campaignText;
        case 'bg2': return legacy.campaignBg2;
        default: return undefined;
      }
    }
    case 'badges': {
      switch (field) {
        case 'bg': return legacy.shockSaveBg;
        case 'text': return legacy.shockSaveText;
        default: return undefined;
      }
    }
    default: return undefined;
  }
}

// ---- CSS generation ---------------------------------------------------------

export function shapeBorderRadius(shape, radius) {
  if (shape === 'circle') return '50%';
  if (shape === 'pill') return '999px';
  if (shape === 'custom') return `${clampNumber(radius, 0, 64, 12)}px`;
  const preset = SHAPES[shape];
  return preset && typeof preset.radius === 'number' ? `${preset.radius}px` : '12px';
}

export function backgroundCss(bg, bg2, gradient, angle) {
  const base = isHexColor(bg) ? bg : FALLBACKS.bg;
  if (gradient === 'linear' && isHexColor(bg2)) {
    return `linear-gradient(${clampNumber(angle, 0, 360, 135)}deg, ${base}, ${bg2})`;
  }
  if (gradient === 'radial' && isHexColor(bg2)) {
    return `radial-gradient(circle at 50% 35%, ${base}, ${bg2})`;
  }
  return base;
}

function shadowPresetCss(shadow, depth) {
  const d = clampNumber(depth, 0, 100, 40);
  const scale = 0.5 + d / 100;
  switch (shadow) {
    case 'none': return 'none';
    case 'medium': return `0 ${Math.round(6 * scale)}px ${Math.round(20 * scale)}px rgba(0, 0, 0, 0.35)`;
    case 'strong': return `0 ${Math.round(12 * scale)}px ${Math.round(32 * scale)}px rgba(0, 0, 0, 0.5)`;
    case 'soft':
    default: return `0 ${Math.round(2 * scale)}px ${Math.round(8 * scale)}px rgba(0, 0, 0, 0.25)`;
  }
}

export function surfaceShadowCss(surface, depth, shadow) {
  const d = clampNumber(depth, 0, 100, 40);
  switch (surface) {
    case 'flat': return 'none';
    case 'subtle-3d':
      return `0 ${1 + Math.round(d / 25)}px ${4 + Math.round(d / 5)}px rgba(0, 0, 0, 0.35), inset 0 1px 0 rgba(255, 255, 255, 0.08)`;
    case 'layered':
      return `0 2px 6px rgba(0, 0, 0, 0.35), 0 ${8 + Math.round(d / 10)}px ${24 + Math.round(d / 4)}px rgba(0, 0, 0, 0.45)`;
    case 'glass':
      return `0 8px 32px rgba(0, 0, 0, 0.25), inset 0 1px 0 rgba(255, 255, 255, 0.25)`;
    case 'custom':
    default: return shadowPresetCss(shadow, d);
  }
}

// Glass surfaces render the background translucent + blurred. Returns the
// extra CSS declarations (background override + backdrop-filter), or ''.
export function surfaceExtraCss(surface, bg, bg2, gradient, angle) {
  if (surface !== 'glass') return '';
  const base = isHexColor(bg) ? bg : FALLBACKS.bg;
  if (gradient === 'linear' && isHexColor(bg2)) {
    return `background: linear-gradient(${clampNumber(angle, 0, 360, 135)}deg, ${hexToRgba(base, 0.55)}, ${hexToRgba(bg2, 0.55)}); backdrop-filter: blur(12px); -webkit-backdrop-filter: blur(12px);`;
  }
  if (gradient === 'radial' && isHexColor(bg2)) {
    return `background: radial-gradient(circle at 50% 35%, ${hexToRgba(base, 0.55)}, ${hexToRgba(bg2, 0.55)}); backdrop-filter: blur(12px); -webkit-backdrop-filter: blur(12px);`;
  }
  return `background: ${hexToRgba(base, 0.55)}; backdrop-filter: blur(12px); -webkit-backdrop-filter: blur(12px);`;
}

// ---- Resolution -------------------------------------------------------------
// resolveComponent(id, appearance, legacy, viewport) -> resolved style.
// `appearance` is the effective object from getAppearance(); `legacy` is
// the flat storefront config (draft). viewport: 'desktop' | 'mobile'.

export function resolveComponent(componentId, appearance, legacy, viewport = 'desktop') {
  const comp = COMPONENT_BY_ID.get(componentId);
  if (!comp) throw new Error('Unknown appearance component: ' + componentId);
  const ap = appearance || defaultAppearance();
  const ov = ap.components?.[componentId] || {};
  const gl = ap.global || {};
  const overrideOn = ov.enabled === true;

  const pick = (field) => {
    if (overrideOn && ov[field] !== undefined && ov[field] !== null) return ov[field];
    if (gl[field] !== undefined && gl[field] !== null) return gl[field];
    const lv = legacyValueFor(componentId, field, legacy);
    if (lv !== undefined && lv !== null) return lv;
    return FALLBACKS[field] ?? null;
  };

  const shape = pick('shape');
  let radius = pick('radius');
  if (viewport === 'mobile') {
    const mr = overrideOn && ov.mobileRadius !== undefined && ov.mobileRadius !== null
      ? ov.mobileRadius
      : (gl.mobileRadius !== undefined && gl.mobileRadius !== null ? gl.mobileRadius : null);
    if (mr !== null && mr !== undefined) radius = mr;
  }
  const surface = pick('surface');
  const depth = pick('depth');
  const bg = pick('bg');
  const bg2 = pick('bg2');
  const gradient = pick('gradient');
  const gradientAngle = pick('gradientAngle');
  const text = pick('text');
  const border = pick('border');
  const borderWidth = pick('borderWidth');
  const shadow = pick('shadow');
  const hover = pick('hover');
  const padding = pick('padding');
  const gap = pick('gap');
  const align = pick('align');
  const width = pick('width');
  const height = pick('height');
  const mobileLayout = pick('mobileLayout');
  const focusColor = gl.focusColor || FALLBACKS.focusColor;

  // Sanitize: the draft can hold values that never went through
  // validation (e.g. a hand-edited import), so resolution never trusts a
  // picked value — bad enums / colors / numbers fall back.
  const clean = {
    shape: SHAPE_IDS.includes(shape) ? shape : FALLBACKS.shape,
    radius: clampNumber(radius, 0, 64, FALLBACKS.radius),
    surface: SURFACE_IDS.includes(surface) ? surface : FALLBACKS.surface,
    depth: clampNumber(depth, 0, 100, FALLBACKS.depth),
    bg: isHexColor(bg) ? bg : FALLBACKS.bg,
    bg2: isHexColor(bg2) ? bg2 : null,
    gradient: GRADIENT_IDS.includes(gradient) ? gradient : FALLBACKS.gradient,
    gradientAngle: clampNumber(gradientAngle, 0, 360, FALLBACKS.gradientAngle),
    text: isHexColor(text) ? text : FALLBACKS.text,
    border: isHexColor(border) ? border : FALLBACKS.border,
    borderWidth: clampNumber(borderWidth, 0, 8, FALLBACKS.borderWidth),
    shadow: SHADOW_IDS.includes(shadow) ? shadow : FALLBACKS.shadow,
    hover: HOVER_IDS.includes(hover) ? hover : FALLBACKS.hover,
    padding: clampNumber(padding, 0, 48, FALLBACKS.padding),
    gap: clampNumber(gap, 0, 32, FALLBACKS.gap),
    align: ALIGN_IDS.includes(align) ? align : FALLBACKS.align,
    width: width === null || width === undefined ? null : clampNumber(width, 120, 1200, null),
    height: height === null || height === undefined ? null : clampNumber(height, 40, 800, null),
    mobileLayout: MOBILE_LAYOUT_IDS.includes(mobileLayout) ? mobileLayout : FALLBACKS.mobileLayout,
    focusColor: isHexColor(focusColor) ? focusColor : FALLBACKS.focusColor,
  };

  const borderRadius = shapeBorderRadius(clean.shape, clean.radius);
  const background = backgroundCss(clean.bg, clean.bg2, clean.gradient, clean.gradientAngle);
  const boxShadow = surfaceShadowCss(clean.surface, clean.depth, clean.shadow);
  const extra = surfaceExtraCss(clean.surface, clean.bg, clean.bg2, clean.gradient, clean.gradientAngle);
  const borderCss = (Number(clean.borderWidth) || 0) > 0 ? `${clean.borderWidth}px solid ${clean.border}` : 'none';

  return {
    componentId, viewport, overrideOn,
    ...clean,
    borderRadius, background, boxShadow, borderCss, surfaceExtra: extra,
    cssText: `border-radius: ${borderRadius}; background: ${background}; box-shadow: ${boxShadow}; border: ${borderCss}; color: ${clean.text}; ${extra}`,
  };
}

// ---- Storefront delivery ------------------------------------------------------
// Selectors the storefront appearance client applies resolved values to.
// Grounded in the existing clients + the click-map (shared/click-map.js):
// countdown/banner/bubble selectors are the ones banner.js renders,
// swatch/size selectors are the data-testids neon.js already scans,
// product-card selectors are the ones badges.js scans. Native
// MyDesigns markup for product titles/descriptions/prices is still
// unconfirmed against live markup (same TBD as the Typography Studio) —
// those targets are styled through the product-card selectors here, not
// invented per-element selectors. Nothing here matches checkout /
// payment / account surfaces: the client bundle never runs on those
// pages (enhance.js only enhances allowlisted routes), and the buttons
// selector is scoped to <main> so the header cart button (cart.*
// controls) and the neon-styled header nav are untouched.

// Storefront selectors per appearance component.
export const APPEARANCE_SELECTORS = Object.freeze({
  'product-images': 'a[href^="/products/"] img',
  'product-cards': 'a[href^="/products/"], [data-dh-product-card], .ldd-product-card',
  buttons: 'main button:not(dialog *):not([role="dialog"] *), main [role="button"]:not(dialog *):not([role="dialog"] *), .ldd-btn, .dh-btn',
  badges: '.ldd-shock-badge, .dh-badge, .ldd-badge',
  'color-swatches': '[data-testid*="color" i], [data-testid*="swatch" i]',
  'size-selectors': '[data-testid="size-option"]',
  'countdown-tiles': '.ldd-countdown-tile, .dh-b-ctile',
  banners: '#ldd-banner, .ldd-banner-message, .dh-b-announce, .dh-banner3d',
  popups: '.ldd-welcome, .lddm-popup, .dh-modal',
  navigation: 'nav.ldd-dark-header, header nav, nav',
  'speech-bubbles': '.dh-b-bubble, .ldd-campaign-bubble, .ldd-beans-bubble',
});

// Hover effects, mirroring the Studio preview classes in appearance.css
// (.dh-ap-hover-lift / -glow / -scale / -deepen).
const HOVER_CSS = Object.freeze({
  lift: 'transform:translateY(-3px) !important',
  glow: 'filter:brightness(1.15) !important',
  scale: 'transform:scale(1.04) !important',
  deepen: 'filter:brightness(0.92) saturate(1.1) !important',
});

// Full storefront CSS for the resolved appearance set. The merge wiring
// calls this from the storefront appearance client and injects the result
// as one <style> tag. Only fields the Studio actually set reach the CSS:
// a component override (when enabled) or a global token. Legacy-sourced
// values are already rendered by the existing clients (neon, banner,
// badges), and FALLBACKS are Studio-preview defaults, never the live
// look — so a component with nothing set emits no rules at all, and
// opening the Studio never restyles the store. Grouped fields
// (background, radius, shadow, border) are emitted from the resolved
// values when ANY field of the group was set. Declarations use
// !important: the Studio is the top layer, and the banner client sets
// countdown-tile styles inline (flat banner) and via its own <style>
// block (2.5D banner) — without it an explicit override would silently
// lose. `gap` on a non-flex element is a CSS no-op, so it is emitted
// when set without a layout check. `mobileLayout: compact` only has a
// defined storefront meaning for countdown tiles (mirrors the preview);
// for other components only `stack` is emitted.
export function appearanceCssForStorefront(appearance, legacy) {
  const ap = getAppearance({ [APPEARANCE_KEY]: appearance });
  const gl = ap.global || {};
  // Global defaults keep concrete values for gradient ('none'),
  // gradientAngle (135) and focusColor — those count as "set" only when
  // they differ from the global defaults, not merely when non-null.
  const gd = defaultGlobal();
  const lines = [];
  const isSet = (ov, overrideOn, field) =>
    (overrideOn && ov[field] !== undefined && ov[field] !== null) ||
    (gl[field] !== undefined && gl[field] !== null && gl[field] !== gd[field]);
  for (const comp of APPEARANCE_COMPONENTS) {
    const ov = ap.components[comp.id] || {};
    const overrideOn = ov.enabled === true;
    const has = (field) => isSet(ov, overrideOn, field);
    if (!comp.fields.some(has)) continue;
    const sel = APPEARANCE_SELECTORS[comp.id];
    if (!sel) continue;
    const r = resolveComponent(comp.id, ap, legacy);
    const decls = [];
    if (has('shape') || has('radius')) decls.push(`border-radius:${r.borderRadius} !important`);
    if (has('bg') || has('bg2') || has('gradient') || has('gradientAngle')) decls.push(`background:${r.background} !important`);
    if (has('surface') && r.surface === 'glass' && r.surfaceExtra) {
      for (const d of r.surfaceExtra.split(';')) {
        const t = d.trim();
        if (t) decls.push(`${t} !important`);
      }
    }
    if (has('surface') || has('depth') || has('shadow')) decls.push(`box-shadow:${r.boxShadow} !important`);
    if (has('border') || has('borderWidth')) decls.push(`border:${r.borderCss} !important`);
    if (has('text')) decls.push(`color:${r.text} !important`);
    if (has('padding')) decls.push(`padding:${r.padding}px !important`);
    if (has('gap')) decls.push(`gap:${r.gap}px !important`);
    if (has('align')) decls.push(`text-align:${r.align} !important`);
    if (has('width')) decls.push(`width:${r.width}px !important;max-width:100% !important`);
    if (has('height')) decls.push(`height:${r.height}px !important`);
    if (has('hover') && r.hover !== 'none') decls.push('transition:transform .18s ease, filter .18s ease, box-shadow .18s ease');
    if (decls.length) lines.push(`${sel}{${decls.join(';')}}`);
    if (has('hover') && r.hover !== 'none' && HOVER_CSS[r.hover]) {
      lines.push(`${sel}:hover{${HOVER_CSS[r.hover]}}`);
    }
    const mobileDecls = [];
    if (has('mobileRadius')) {
      // resolveComponent only carries the desktop radius (it resolves one
      // viewport at a time); the mobile radius comes from the raw override.
      const mr = ov.mobileRadius !== undefined && ov.mobileRadius !== null ? ov.mobileRadius : r.radius;
      mobileDecls.push(`border-radius:${shapeBorderRadius(r.shape, mr)} !important`);
    }
    if (has('mobileLayout') && r.mobileLayout === 'stack') {
      mobileDecls.push('flex-direction:column !important;align-items:center !important');
    }
    if (has('mobileLayout') && r.mobileLayout === 'compact' && comp.id === 'countdown-tiles') {
      mobileDecls.push('padding:6px 8px !important');
    }
    if (mobileDecls.length) lines.push(`@media (max-width:640px){${sel}{${mobileDecls.join(';')}}}`);
  }
  // Global focus ring (only when the Studio changed it from the default).
  if (gl.focusColor && gl.focusColor !== FALLBACKS.focusColor && isHexColor(gl.focusColor)) {
    lines.push(`button:focus-visible, a:focus-visible{outline:2px solid ${gl.focusColor} !important;outline-offset:2px !important}`);
  }
  return lines.join('\n');
}

// ---- Contrast (WCAG) ----------------------------------------------------------

function channelLuminance(c) {
  const s = c / 255;
  return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
}

export function relativeLuminance(hex) {
  if (!isHexColor(hex)) return null;
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  return 0.2126 * channelLuminance(r) + 0.7152 * channelLuminance(g) + 0.0722 * channelLuminance(b);
}

export function contrastRatio(fgHex, bgHex) {
  const l1 = relativeLuminance(fgHex);
  const l2 = relativeLuminance(bgHex);
  if (l1 === null || l2 === null) return null;
  const hi = Math.max(l1, l2);
  const lo = Math.min(l1, l2);
  return (hi + 0.05) / (lo + 0.05);
}

// Contrast of a resolved component's text against its (solid) background.
// Gradient backgrounds are checked against the first stop — the note
// says so, rather than pretending a gradient has one ratio.
export function checkComponentContrast(resolved) {
  const ratio = contrastRatio(resolved.text, resolved.bg);
  return {
    ratio,
    pass: ratio !== null && ratio >= CONTRAST_MIN_AA,
    gradientNote: resolved.gradient !== 'none',
  };
}

// ---- Validation ---------------------------------------------------------------
// validateAppearanceObject(obj) -> { errors, warnings, checked }.
// Errors reject; warnings clamp/skip. `checked` is the cleaned object
// (unknown components/fields dropped, numbers clamped, bad colors nulled).

const SLIDER_RANGES = {
  radius: [0, 64], depth: [0, 100], gradientAngle: [0, 360],
  borderWidth: [0, 8], padding: [0, 48], gap: [0, 32],
  width: [120, 1200], height: [40, 800], mobileRadius: [0, 64],
};

function validateFieldValue(componentId, field, value, errors, warnings) {
  const def = FIELD_DEFS[field];
  if (!def) return undefined;
  if (value === null || value === undefined) return null;
  switch (def.kind) {
    case 'shape':
      if (typeof value !== 'string' || !SHAPE_IDS.includes(value)) {
        errors.push(`${componentId}.${field}: expected one of: ${SHAPE_IDS.join(', ')}.`);
        return undefined;
      }
      return value;
    case 'surface':
      if (typeof value !== 'string' || !SURFACE_IDS.includes(value)) {
        errors.push(`${componentId}.${field}: expected one of: ${SURFACE_IDS.join(', ')}.`);
        return undefined;
      }
      return value;
    case 'select': {
      const allowed = def.opts.map(([v]) => v);
      if (!allowed.includes(value)) {
        errors.push(`${componentId}.${field}: expected one of: ${allowed.join(', ')}.`);
        return undefined;
      }
      return value;
    }
    case 'slider': {
      if (typeof value !== 'number' || !Number.isFinite(value)) {
        errors.push(`${componentId}.${field}: expected a number.`);
        return undefined;
      }
      const [lo, hi] = SLIDER_RANGES[field] || [0, 100];
      if (value < lo || value > hi) {
        warnings.push(`${componentId}.${field}: clamped ${value} to ${Math.max(lo, Math.min(hi, value))}.`);
      }
      return Math.max(lo, Math.min(hi, value));
    }
    case 'color':
      if (typeof value !== 'string' || !isHexColor(value)) {
        errors.push(`${componentId}.${field}: expected a #rrggbb color or null.`);
        return undefined;
      }
      return value;
    default:
      return value;
  }
}

export function validateAppearanceObject(obj) {
  const errors = [];
  const warnings = [];
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) {
    return { ok: false, errors: ['Appearance settings must be an object.'], warnings, checked: null };
  }
  const checked = defaultAppearance();
  const g = obj.global;
  if (g !== undefined) {
    if (!g || typeof g !== 'object' || Array.isArray(g)) {
      errors.push('appearance.global: expected an object.');
    } else {
      for (const [field, value] of Object.entries(g)) {
        if (field === 'focusColor') {
          if (value === null || value === undefined) { checked.global.focusColor = null; continue; }
          if (!isHexColor(value)) { errors.push(`global.focusColor: expected a #rrggbb color.`); continue; }
          checked.global.focusColor = value;
          continue;
        }
        if (!GLOBAL_FIELDS.includes(field)) { warnings.push(`Unknown global field “${field}” was skipped.`); continue; }
        const v = validateFieldValue('global', field, value, errors, warnings);
        if (v !== undefined) checked.global[field] = v;
      }
    }
  }
  const comps = obj.components;
  if (comps !== undefined) {
    if (!comps || typeof comps !== 'object' || Array.isArray(comps)) {
      errors.push('appearance.components: expected an object.');
    } else {
      for (const [id, override] of Object.entries(comps)) {
        if (!COMPONENT_BY_ID.has(id)) { warnings.push(`Unknown component “${id}” was skipped.`); continue; }
        if (!override || typeof override !== 'object' || Array.isArray(override)) {
          errors.push(`appearance.components.${id}: expected an object.`);
          continue;
        }
        for (const [field, value] of Object.entries(override)) {
          if (field === 'enabled') {
            if (typeof value !== 'boolean') { errors.push(`appearance.components.${id}.enabled: expected true/false.`); continue; }
            checked.components[id].enabled = value;
            continue;
          }
          if (!FIELD_DEFS[field]) { warnings.push(`Unknown field “${id}.${field}” was skipped.`); continue; }
          const v = validateFieldValue(id, field, value, errors, warnings);
          if (v !== undefined) checked.components[id][field] = v;
        }
      }
    }
  }
  // Contrast is a warning, never a rejection — the admin shows it live.
  for (const c of APPEARANCE_COMPONENTS) {
    const r = resolveComponent(c.id, checked, null);
    const cc = checkComponentContrast(r);
    if (cc.ratio !== null && !cc.pass) {
      warnings.push(`${c.label}: text/background contrast is ${cc.ratio.toFixed(1)}:1, below WCAG AA ${CONTRAST_MIN_AA}:1.`);
    }
  }
  if (errors.length) return { ok: false, errors, warnings, checked: null };
  return { ok: true, errors, warnings, checked };
}

// Validate an imported appearance preset file (JSON text). Returns
// { ok, errors, warnings, name, appearance } — nothing is applied here.
export function validateAppearanceImport(text) {
  const errors = [];
  const warnings = [];
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    return { ok: false, errors: ['File is not valid JSON.'], warnings, name: null, appearance: null };
  }
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    return { ok: false, errors: ['Preset must be a JSON object.'], warnings, name: null, appearance: null };
  }
  if (data.kind !== APPEARANCE_PRESET_KIND) {
    errors.push('Not a DramaHusky appearance preset file (missing kind).');
  }
  if (data.version !== APPEARANCE_PRESET_VERSION) {
    warnings.push(`Preset version ${data.version ?? 'unknown'} — expected ${APPEARANCE_PRESET_VERSION}; fields may differ.`);
  }
  const name = typeof data.name === 'string' && data.name.trim() ? data.name.trim().slice(0, 80) : null;
  if (!name) errors.push('Preset needs a name.');
  const result = validateAppearanceObject(data.appearance);
  errors.push(...result.errors);
  warnings.push(...result.warnings);
  if (errors.length) return { ok: false, errors, warnings, name, appearance: null };
  return { ok: true, errors, warnings, name, appearance: result.checked };
}

export function appearancePresetText(name, appearance) {
  return JSON.stringify({
    kind: APPEARANCE_PRESET_KIND,
    version: APPEARANCE_PRESET_VERSION,
    app: 'DramaHusky Studio',
    exportedAt: new Date().toISOString(),
    name,
    appearance,
  }, null, 2);
}

// Flatten an appearance object into [source, keyPath, value] pairs for
// store.setMany(). `source` is always 'storefront'.
export function appearanceToPairs(appearance) {
  const pairs = [];
  const ap = appearance || defaultAppearance();
  for (const [field, value] of Object.entries(ap.global || {})) {
    pairs.push(['storefront', `${APPEARANCE_KEY}.global.${field}`, clone(value)]);
  }
  for (const c of APPEARANCE_COMPONENTS) {
    const ov = ap.components?.[c.id] || {};
    for (const [field, value] of Object.entries(ov)) {
      pairs.push(['storefront', `${APPEARANCE_KEY}.components.${c.id}.${field}`, clone(value)]);
    }
  }
  return pairs;
}

// ---- Built-in presets ---------------------------------------------------------
// A preset is a complete appearance object (globals + overrides). Applying
// one replaces the current appearance values in the draft — it never
// touches any other setting, and nothing is saved until an explicit save.

function presetAppearance(mutator) {
  const ap = defaultAppearance();
  mutator(ap);
  return ap;
}

export const BUILTIN_PRESETS = Object.freeze([
  {
    id: 'classic',
    label: 'DramaHusky Classic',
    desc: 'The current store look: dark purple, lime accents, pill buttons, round images.',
    appearance: presetAppearance((ap) => {
      ap.global.shape = 'rounded-square';
      ap.global.surface = 'subtle-3d';
      ap.global.gradient = 'none';
      ap.components.buttons.enabled = true;
      ap.components.buttons.shape = 'pill';
      ap.components.buttons.surface = 'subtle-3d';
      ap.components['product-images'].enabled = true;
      ap.components['product-images'].shape = 'circle';
      ap.components.badges.enabled = true;
      ap.components.badges.shape = 'pill';
      ap.components['countdown-tiles'].enabled = true;
      ap.components['countdown-tiles'].shape = 'rounded-square';
      ap.components['countdown-tiles'].surface = 'layered';
    }),
  },
  {
    id: 'midnight-streetwear',
    label: 'Midnight Streetwear',
    desc: 'Near-black surfaces, lime type, layered depth — premium streetwear.',
    appearance: presetAppearance((ap) => {
      ap.global.shape = 'rounded-square';
      ap.global.radius = 10;
      ap.global.surface = 'layered';
      ap.global.depth = 70;
      ap.global.shadow = 'medium';
      ap.global.hover = 'lift';
      ap.global.bg = '#0d0a14';
      ap.global.bg2 = '#17112a';
      ap.global.gradient = 'linear';
      ap.global.gradientAngle = 135;
      ap.global.text = '#F5EBD5';
      ap.global.border = '#2e2145';
      ap.components.buttons.enabled = true;
      ap.components.buttons.shape = 'pill';
      ap.components.buttons.gradient = 'linear';
      ap.components.buttons.bg = '#241733';
      ap.components.buttons.bg2 = '#3b2370';
      ap.components['product-cards'].enabled = true;
      ap.components['product-cards'].surface = 'layered';
      ap.components.navigation.enabled = true;
      ap.components.navigation.surface = 'glass';
      ap.components.navigation.bg = '#0d0a14';
    }),
  },
  {
    id: 'sugar-pop',
    label: 'Sugar Pop',
    desc: 'Light and soft: pale lilac glass, gentle shadows, rounded everything.',
    appearance: presetAppearance((ap) => {
      ap.global.shape = 'rounded-square';
      ap.global.radius = 16;
      ap.global.surface = 'glass';
      ap.global.depth = 30;
      ap.global.shadow = 'soft';
      ap.global.hover = 'scale';
      ap.global.bg = '#faf5ff';
      ap.global.bg2 = '#f3e8ff';
      ap.global.gradient = 'linear';
      ap.global.gradientAngle = 135;
      ap.global.text = '#241733';
      ap.global.border = '#d8b4fe';
      ap.components.buttons.enabled = true;
      ap.components.buttons.shape = 'pill';
      ap.components.buttons.bg = '#7c3aed';
      ap.components.buttons.text = '#ffffff';
      ap.components.buttons.border = '#7c3aed';
      ap.components['speech-bubbles'].enabled = true;
      ap.components['speech-bubbles'].bg = '#FFF8EB';
      ap.components['speech-bubbles'].text = '#183C28';
      ap.components['speech-bubbles'].border = '#e7d9b8';
    }),
  },
]);

export const BUILTIN_PRESET_BY_ID = new Map(BUILTIN_PRESETS.map((p) => [p.id, p]));

// ---- Saved presets (localStorage-backed, admin-local) -------------------------
// User-saved presets live in the admin browser only (same pattern as the
// sidebar state). They are applied into the draft like any preset —
// saving one never publishes anything to the storefront.

export function loadSavedPresets(storage) {
  const store = storage || (typeof globalThis !== 'undefined' ? globalThis.localStorage : null);
  if (!store) return [];
  try {
    const raw = store.getItem('dh-appearance-presets-v1');
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((p) => p && typeof p.name === 'string' && p.appearance && typeof p.appearance === 'object');
  } catch {
    return [];
  }
}

export function saveSavedPresets(storage, list) {
  const store = storage || (typeof globalThis !== 'undefined' ? globalThis.localStorage : null);
  if (!store) return false;
  try {
    store.setItem('dh-appearance-presets-v1', JSON.stringify(list));
    return true;
  } catch {
    return false;
  }
}

// ---- Dirty tracking -------------------------------------------------------------
// The store's dirtySections() only knows FIELD_META keys, so appearance.*
// dirtiness is checked here for the nav dot (see app.js updateDirtyUI).

export function appearanceDirty(store) {
  if (!store || !store.draft || !store.published) return false;
  const a = store.draft.storefront?.[APPEARANCE_KEY];
  const b = store.published.storefront?.[APPEARANCE_KEY];
  if (a === undefined && b === undefined) return false;
  return JSON.stringify(getAppearance(store.draft.storefront)) !== JSON.stringify(getAppearance(store.published.storefront));
}

// Per-component dirty check (for the dot on each component card).
export function componentDirty(store, componentId) {
  if (!store || !store.draft || !store.published) return false;
  const a = JSON.stringify(getAppearance(store.draft.storefront).components[componentId]);
  const b = JSON.stringify(getAppearance(store.published.storefront).components[componentId]);
  return a !== b;
}
