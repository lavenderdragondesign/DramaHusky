// admin/src/sections/animation-schema.js — Animation Studio schema.
//
// PURE LOGIC, no DOM, no network: every function here is unit-tested in
// repo/tests/animation/ and runs in plain node.
//
// WHAT THIS IS
//   The new animation keys for the storefront config, kept in ONE nested
//   object so the merge into shared/config-schema.js is mechanical:
//     storefront config gains  `animation: <ANIMATION_DEFAULTS>`
//     normalize() gains        `c.animation = normalizeAnimation(input?.animation)`
//   (see MERGE_INSTRUCTIONS below). The merge has landed: the server's
//   normalize() keeps the `animation` key on save/preview, and the
//   temporary save wrapper + localStorage mirror are gone.
//
// MODEL
//   state = {
//     version: 1,
//     global:   { enabled, respectReducedMotion, reducedMode,
//                 mobileIntensity, pauseOffscreen, revealFallback },
//     surfaces: { <surfaceId>: { enabled, style, direction, duration,
//                 speed, easing, intensity, stagger, delay, exit, hover } },
//   }
//
// SURFACES (11) — one independent animation setting per surface, per
// requirements §6: homepage, collections, product pages, extra pages,
// promotional banners, product cards, navigation, buttons, popups, Beans,
// plus cart (drawer/modal transitions only — the View Cart BUTTON is
// excluded from every entrance/reveal animation, see CART_EXCLUSION).
//
// CONTROLS (11 per surface): enabled, style, direction, duration, speed,
// easing, intensity, stagger, delay, exit, hover. Plus 6 global controls.
//
// HARD RULES (requirements §6 + §12 + v1.5 View Cart repair)
//   * GPU-friendly only: every keyframe uses transform and/or opacity.
//     No width/height/margin/top/left animation anywhere.
//   * Nothing is hidden waiting for animation: generated CSS only
//     animates inside `.dh-anim-on` (added by the storefront animation
//     client AFTER it initializes). If init fails, elements are simply
//     visible — the visible fallback (global.revealFallback).
//   * Reduced motion: global.reducedMode decides what happens when
//     prefers-reduced-motion is on ('off' = kill all, 'fade' = fade-only
//     at short duration); each surface can override with its own
//     `reduced` setting ('inherit' | 'off' | 'fade').
//   * Mobile: global.mobileIntensity (0–100%) scales the intensity of
//     every surface under 640 px — adaptive intensity on mobile.
//   * Offscreen: global.pauseOffscreen emits the `.dh-anim-paused`
//     rule; the storefront client toggles it via IntersectionObserver.
//   * View Cart button: #dh-view-cart, [data-dh-cart-slot] and
//     #ldd-purchase-access get `animation: none !important` and no
//     generated rule ever targets them with an entrance/reveal.
//   * No double rendering / FOUC: one <style> tag, one animation per
//     element, `both` fill so the end state is the resting state.

export const ANIMATION_VERSION = 1;

export const ANIMATION_KEY = 'animation';
export const ANIMATION_PRESET_KIND = 'dramahusky-animation-preset';
export const ANIMATION_MIRROR_KEY = 'dh-animation-mirror-v1';
export const ANIMATION_PRESETS_KEY = 'dh-animation-presets-v1';

// The View Cart button must never be entrance/reveal-animated (v1.5:
// the button flashed left, then jumped — post-hoc animation of the
// header control is exactly what caused it). The generated CSS enforces
// this; tests assert no rule targets these selectors with an animation.
export const CART_EXCLUSION_SELECTORS = Object.freeze([
  '#dh-view-cart',
  '[data-dh-cart-slot]',
  '#ldd-purchase-access',
]);

// ---- Surfaces ---------------------------------------------------------------

export const ANIMATION_SURFACES = Object.freeze([
  { id: 'homepage', label: 'Homepage', desc: 'Cinematic page entrance for the homepage hero and sections.', selectors: ['[data-dh-anim="homepage"]', 'body.dh-page-home .dh-reveal'] },
  { id: 'collections', label: 'Collections', desc: 'Staggered grid reveals on collection pages.', selectors: ['[data-dh-anim="collections"]', '.dh-collection-grid > * /* TBD at merge: native grid selector */'] },
  { id: 'product', label: 'Product pages', desc: 'Product image and detail entrances on product pages.', selectors: ['[data-dh-anim="product"]', '.dh-product-gallery /* TBD at merge: native gallery selector */'] },
  { id: 'extraPages', label: 'Extra pages', desc: 'Entrances for FAQ, Shipping, Blog and other extra pages.', selectors: ['[data-dh-anim="extraPages"]', '.dh-page', '.ldd-page'] },
  { id: 'banner', label: 'Promotional banners', desc: 'Entrance for the promo banner container and copy. The mascot layers themselves are owned by the banner3d keys (Campaign Studio).', selectors: ['[data-dh-anim="banner"]', '.dh-banner3d', '.ldd-banner-message'] },
  { id: 'productCards', label: 'Product cards', desc: 'Staggered reveals and hover lift for product cards everywhere they appear.', selectors: ['[data-dh-anim="productCards"]', 'a[href^="/products/"]', '.ldd-product-card'] },
  { id: 'navigation', label: 'Navigation', desc: 'Header / navigation entrance.', selectors: ['[data-dh-anim="navigation"]', 'header nav', 'nav.ldd-dark-header'] },
  { id: 'buttons', label: 'Buttons', desc: 'Animated buttons: entrance and hover feedback. The View Cart button is excluded — see CART_EXCLUSION_SELECTORS.', selectors: ['[data-dh-anim="buttons"]', 'button:not(#dh-view-cart)', 'a.ldd-button'] },
  { id: 'popups', label: 'Popups', desc: 'Welcome popup, exit-intent and email popups: entrance + exit.', selectors: ['[data-dh-anim="popups"]', '.ldd-welcome', '.lddm-popup', '.dh-modal'] },
  { id: 'beans', label: 'Beans', desc: 'Beans pop-outs, idle reactions and speech bubbles.', selectors: ['[data-dh-anim="beans"]', '#ldd-v2 .dock', '.dh-b-beans', '.ldd-beans-bubble'] },
  { id: 'cart', label: 'Cart transitions', desc: 'Cart drawer / modal slide and fade. Applies to the drawer and modal only — never the View Cart button.', selectors: ['[data-dh-anim="cart"]', '.ldd-cart-drawer /* TBD at merge: native drawer selector */', '[data-dh-cart-modal]'] },
]);

export const SURFACE_BY_ID = new Map(ANIMATION_SURFACES.map((s) => [s.id, s]));
export const SURFACE_IDS = Object.freeze(ANIMATION_SURFACES.map((s) => s.id));

// ---- Controls ---------------------------------------------------------------

export const STYLE_OPTIONS = Object.freeze(['none', 'fade', 'rise', 'slide', 'scale', 'flip', 'zoom', 'pop']);
export const DIRECTION_OPTIONS = Object.freeze(['up', 'down', 'left', 'right']);
export const EASING_OPTIONS = Object.freeze(['ease', 'ease-out', 'ease-in', 'ease-in-out', 'spring', 'linear']);
export const EXIT_OPTIONS = Object.freeze(['none', 'fade', 'slide', 'scale']);
export const HOVER_OPTIONS = Object.freeze(['none', 'lift', 'tilt', 'scale', 'glow', 'bounce']);
export const REDUCED_OPTIONS = Object.freeze(['inherit', 'off', 'fade']);
export const REDUCED_MODE_OPTIONS = Object.freeze(['off', 'fade']);

export const EASING_CSS = Object.freeze({
  ease: 'ease',
  'ease-out': 'ease-out',
  'ease-in': 'ease-in',
  'ease-in-out': 'ease-in-out',
  // Spring: a restrained overshoot curve — bouncy without being silly.
  spring: 'cubic-bezier(0.2, 1.4, 0.4, 1)',
  linear: 'linear',
});

export const CONTROL_DEFS = Object.freeze({
  enabled: { label: 'Enabled', type: 'toggle' },
  style: { label: 'Entrance style', type: 'select', options: STYLE_OPTIONS },
  direction: { label: 'Direction', type: 'select', options: DIRECTION_OPTIONS },
  duration: { label: 'Duration', type: 'ms', min: 100, max: 1200, step: 50, unit: 'ms' },
  speed: { label: 'Speed', type: 'number', min: 0.25, max: 2, step: 0.05, unit: '×' },
  easing: { label: 'Easing', type: 'select', options: EASING_OPTIONS },
  intensity: { label: 'Intensity', type: 'percent', min: 0, max: 100, step: 5, unit: '%' },
  stagger: { label: 'Stagger', type: 'ms', min: 0, max: 300, step: 10, unit: 'ms' },
  delay: { label: 'Delay', type: 'ms', min: 0, max: 1000, step: 50, unit: 'ms' },
  exit: { label: 'Exit effect', type: 'select', options: EXIT_OPTIONS },
  hover: { label: 'Hover effect', type: 'select', options: HOVER_OPTIONS },
});

export const CONTROL_KEYS = Object.keys(CONTROL_DEFS);

export const GLOBAL_CONTROL_DEFS = Object.freeze({
  enabled: { label: 'Animations on (master switch)', type: 'toggle', desc: 'Turning this off disables every animation on the storefront.' },
  respectReducedMotion: { label: 'Respect reduced motion', type: 'toggle', desc: 'When a shopper has “Reduce motion” on in their OS/browser, follow Reduced mode below.' },
  reducedMode: { label: 'Reduced-motion mode', type: 'select', options: REDUCED_MODE_OPTIONS, desc: '“Off” kills all animation for reduced-motion shoppers. “Fade” keeps a short, gentle fade only.' },
  mobileIntensity: { label: 'Mobile intensity', type: 'percent', min: 0, max: 100, step: 5, unit: '%', desc: 'Scales every animation’s intensity on phones (≤640 px). 60% keeps motion calm on small screens.' },
  pauseOffscreen: { label: 'Pause offscreen animations', type: 'toggle', desc: 'Freeze animations (and the banner countdown) while they are scrolled out of view.' },
  revealFallback: { label: 'Visible fallback if init fails', type: 'toggle', desc: 'Elements stay visible when the animation client fails to initialize — nothing is ever hidden waiting for a decorative effect.' },
});

export const GLOBAL_CONTROL_KEYS = Object.keys(GLOBAL_CONTROL_DEFS);

// ---- Defaults ---------------------------------------------------------------
// "Original" = the store as it looks today: product cards slide in
// (productSlide), Beans pops in cinematically (beansCinematic), the
// banner rises, popups scale in, the cart drawer slides from the right,
// and everything else is a quiet fade — or off until you turn it on.

function surfaceDefaults(id) {
  const base = {
    enabled: false, style: 'fade', direction: 'up', duration: 500, speed: 1,
    easing: 'ease-out', intensity: 60, stagger: 0, delay: 0, exit: 'none', hover: 'none',
    reduced: 'inherit',
  };
  switch (id) {
    case 'homepage':
      return { ...base, enabled: true, style: 'fade', duration: 600, intensity: 50 };
    case 'collections':
      return { ...base, enabled: true, style: 'rise', duration: 500, stagger: 60, intensity: 60 };
    case 'product':
      return { ...base, enabled: true, style: 'fade', duration: 500, intensity: 50 };
    case 'extraPages':
      return { ...base, enabled: true, style: 'fade', duration: 450, intensity: 40 };
    case 'banner':
      return { ...base, enabled: true, style: 'rise', duration: 600, easing: 'spring', intensity: 70 };
    case 'productCards':
      return { ...base, enabled: true, style: 'slide', direction: 'up', duration: 450, stagger: 50, intensity: 60, hover: 'lift' };
    case 'navigation':
      return { ...base, enabled: true, style: 'fade', duration: 400, intensity: 40 };
    case 'buttons':
      return { ...base, enabled: true, style: 'none', hover: 'lift', duration: 200, intensity: 50 };
    case 'popups':
      return { ...base, enabled: true, style: 'scale', duration: 350, easing: 'spring', exit: 'fade', intensity: 70 };
    case 'beans':
      return { ...base, enabled: true, style: 'pop', duration: 550, easing: 'spring', intensity: 80 };
    case 'cart':
      return { ...base, enabled: true, style: 'slide', direction: 'right', duration: 300, exit: 'fade', intensity: 60 };
    default:
      return base;
  }
}

export function globalDefaults() {
  return {
    enabled: true,
    respectReducedMotion: true,
    reducedMode: 'off',
    mobileIntensity: 60,
    pauseOffscreen: true,
    revealFallback: true,
  };
}

export function animationDefaults() {
  const surfaces = {};
  for (const s of ANIMATION_SURFACES) surfaces[s.id] = surfaceDefaults(s.id);
  return { version: ANIMATION_VERSION, global: globalDefaults(), surfaces };
}

export const ANIMATION_DEFAULTS = animationDefaults();

export function clone(v) {
  return v === undefined ? undefined : JSON.parse(JSON.stringify(v));
}

// ---- Validation / normalization ---------------------------------------------

const clampNum = (v, lo, hi, fallback) => {
  const n = typeof v === 'number' && Number.isFinite(v) ? v : fallback;
  return Math.max(lo, Math.min(hi, n));
};

function normalizeSurface(input, id) {
  const out = surfaceDefaults(id);
  if (!input || typeof input !== 'object' || Array.isArray(input)) return out;
  if (typeof input.enabled === 'boolean') out.enabled = input.enabled;
  if (STYLE_OPTIONS.includes(input.style)) out.style = input.style;
  if (DIRECTION_OPTIONS.includes(input.direction)) out.direction = input.direction;
  out.duration = clampNum(input.duration, CONTROL_DEFS.duration.min, CONTROL_DEFS.duration.max, out.duration);
  out.duration = Math.round(out.duration / CONTROL_DEFS.duration.step) * CONTROL_DEFS.duration.step;
  out.speed = clampNum(input.speed, CONTROL_DEFS.speed.min, CONTROL_DEFS.speed.max, out.speed);
  if (EASING_OPTIONS.includes(input.easing)) out.easing = input.easing;
  out.intensity = clampNum(input.intensity, 0, 100, out.intensity);
  out.stagger = clampNum(input.stagger, CONTROL_DEFS.stagger.min, CONTROL_DEFS.stagger.max, out.stagger);
  out.delay = clampNum(input.delay, CONTROL_DEFS.delay.min, CONTROL_DEFS.delay.max, out.delay);
  if (EXIT_OPTIONS.includes(input.exit)) out.exit = input.exit;
  if (HOVER_OPTIONS.includes(input.hover)) out.hover = input.hover;
  if (REDUCED_OPTIONS.includes(input.reduced)) out.reduced = input.reduced;
  return out;
}

function normalizeGlobal(input) {
  const out = globalDefaults();
  if (!input || typeof input !== 'object' || Array.isArray(input)) return out;
  if (typeof input.enabled === 'boolean') out.enabled = input.enabled;
  if (typeof input.respectReducedMotion === 'boolean') out.respectReducedMotion = input.respectReducedMotion;
  if (REDUCED_MODE_OPTIONS.includes(input.reducedMode)) out.reducedMode = input.reducedMode;
  out.mobileIntensity = clampNum(input.mobileIntensity, 0, 100, out.mobileIntensity);
  if (typeof input.pauseOffscreen === 'boolean') out.pauseOffscreen = input.pauseOffscreen;
  if (typeof input.revealFallback === 'boolean') out.revealFallback = input.revealFallback;
  return out;
}

// Normalize an animation state: unknown surfaces/fields are dropped,
// values are clamped, missing levels are filled with defaults.
// Never throws; a non-object input becomes the defaults.
export function normalizeAnimation(input) {
  const out = animationDefaults();
  if (!input || typeof input !== 'object' || Array.isArray(input)) return out;
  out.version = ANIMATION_VERSION;
  if (input.global && typeof input.global === 'object') out.global = normalizeGlobal(input.global);
  if (input.surfaces && typeof input.surfaces === 'object') {
    for (const s of ANIMATION_SURFACES) {
      if (input.surfaces[s.id] && typeof input.surfaces[s.id] === 'object') {
        out.surfaces[s.id] = normalizeSurface(input.surfaces[s.id], s.id);
      }
    }
  }
  return out;
}

// ---- Resolution (reduced motion + mobile + master switch) -------------------
// Effective settings for one surface under a runtime environment:
//   env = { reducedMotion: bool, mobile: bool }
// Resolution order: master switch > reduced motion (global mode, then
// per-surface override) > surface enabled > defaults.
// Returns a fully concrete object the CSS generator consumes.

export function resolveSurface(surfaceId, state, env = {}) {
  const s = normalizeAnimation(state);
  const surf = s.surfaces[surfaceId];
  if (!surf) throw new Error('Unknown animation surface: ' + surfaceId);
  const reducedMotion = !!env.reducedMotion;
  const mobile = !!env.mobile;
  const reduced = surf.reduced === 'inherit'
    ? s.global.reducedMode
    : surf.reduced === 'fade' ? 'fade' : 'off';
  let enabled = s.global.enabled && surf.enabled;
  let style = surf.style;
  let duration = Math.round(surf.duration / surf.speed);
  let intensity = surf.intensity;
  let stagger = surf.stagger;
  let delay = surf.delay;
  let hover = surf.hover;
  let exit = surf.exit;
  if (reducedMotion && s.global.respectReducedMotion) {
    if (reduced === 'off') {
      enabled = false;
    } else if (reduced === 'fade') {
      style = style === 'none' ? 'none' : 'fade';
      duration = Math.min(duration, 200);
      intensity = Math.min(intensity, 30);
      stagger = 0;
      delay = 0;
      hover = 'none';
      exit = exit === 'none' ? 'none' : 'fade';
    }
  }
  if (mobile) {
    intensity = Math.round((intensity * s.global.mobileIntensity) / 100);
  }
  return {
    surface: surfaceId,
    enabled,
    style, direction: surf.direction, duration, speed: surf.speed,
    easing: surf.easing, intensity, stagger, delay, exit, hover,
    reduced: reducedMotion && s.global.respectReducedMotion ? reduced : null,
    mobile,
  };
}

export function resolveAllSurfaces(state, env = {}) {
  const out = {};
  for (const s of ANIMATION_SURFACES) out[s.id] = resolveSurface(s.id, state, env);
  return out;
}

// Which surfaces are actually enabled (for badges + the preview).
export function enabledSurfaces(state, env = {}) {
  const resolved = resolveAllSurfaces(state, env);
  return Object.values(resolved).filter((r) => r.enabled).map((r) => r.surface);
}

// ---- CSS generation ---------------------------------------------------------
// One <style> tag's worth of CSS for the resolved animation set.
// Transform/opacity only — no layout properties are ever animated.
// Elements only animate inside `.dh-anim-on` (added by the storefront
// animation client after init), so a failed init leaves everything
// visible (the visible fallback). `scope` prefixes every selector so
// the admin's local preview can render the same CSS in isolation.

// Keyframes use CSS vars for distance/scale so intensity is a multiplier:
//   --dh-anim-<surface>-intensity (0–1) scales translate/scale deltas.
const KEYFRAMES = `
@keyframes dh-a-fade{from{opacity:0}to{opacity:1}}
@keyframes dh-a-rise{from{opacity:0;transform:translateY(calc(24px*var(--dh-anim-i,1)))}to{opacity:1;transform:translateY(0)}}
@keyframes dh-a-slide-up{from{opacity:0;transform:translateY(calc(32px*var(--dh-anim-i,1)))}to{opacity:1;transform:translateY(0)}}
@keyframes dh-a-slide-down{from{opacity:0;transform:translateY(calc(-32px*var(--dh-anim-i,1)))}to{opacity:1;transform:translateY(0)}}
@keyframes dh-a-slide-left{from{opacity:0;transform:translateX(calc(32px*var(--dh-anim-i,1)))}to{opacity:1;transform:translateX(0)}}
@keyframes dh-a-slide-right{from{opacity:0;transform:translateX(calc(-32px*var(--dh-anim-i,1)))}to{opacity:1;transform:translateX(0)}}
@keyframes dh-a-scale{from{opacity:0;transform:scale(calc(1 - .12*var(--dh-anim-i,1)))}to{opacity:1;transform:scale(1)}}
@keyframes dh-a-flip{from{opacity:0;transform:perspective(900px) rotateX(calc(24deg*var(--dh-anim-i,1)))}to{opacity:1;transform:perspective(900px) rotateX(0)}}
@keyframes dh-a-zoom{from{opacity:0;transform:scale(calc(1 + .18*var(--dh-anim-i,1)))}to{opacity:1;transform:scale(1)}}
@keyframes dh-a-pop{from{opacity:0;transform:scale(calc(1 - .45*var(--dh-anim-i,1)))}to{opacity:1;transform:scale(1)}}
@keyframes dh-a-exit-fade{to{opacity:0}}
@keyframes dh-a-exit-slide{to{opacity:0;transform:translateY(calc(16px*var(--dh-anim-i,1)))}}
@keyframes dh-a-exit-scale{to{opacity:0;transform:scale(calc(1 - .1*var(--dh-anim-i,1)))}}
@keyframes dh-a-bubble{0%,100%{transform:translateY(0)}50%{transform:translateY(calc(-3px*var(--dh-anim-i,1)))}}
@keyframes dh-a-countdown-flip{from{opacity:.4;transform:translateY(calc(6px*var(--dh-anim-i,1)))}to{opacity:1;transform:translateY(0)}}
`;

function keyframeFor(style, direction) {
  switch (style) {
    case 'fade': return 'dh-a-fade';
    case 'rise': return 'dh-a-rise';
    case 'slide':
      return direction === 'down' ? 'dh-a-slide-down'
        : direction === 'left' ? 'dh-a-slide-left'
        : direction === 'right' ? 'dh-a-slide-right'
        : 'dh-a-slide-up';
    case 'scale': return 'dh-a-scale';
    case 'flip': return 'dh-a-flip';
    case 'zoom': return 'dh-a-zoom';
    case 'pop': return 'dh-a-pop';
    default: return null;
  }
}

function exitKeyframeFor(exit) {
  switch (exit) {
    case 'fade': return 'dh-a-exit-fade';
    case 'slide': return 'dh-a-exit-slide';
    case 'scale': return 'dh-a-exit-scale';
    default: return null;
  }
}

function hoverDecls(hover) {
  switch (hover) {
    case 'lift': return 'transform:translateY(-4px)';
    case 'tilt': return 'transform:translateY(-2px) rotate(-1.5deg)';
    case 'scale': return 'transform:scale(1.04)';
    case 'glow': return 'filter:brightness(1.12)';
    case 'bounce': return 'transform:translateY(-6px) scale(1.02)';
    default: return null;
  }
}

export function animationCssForStorefront(state, opts = {}) {
  const scope = opts.scope ? `${opts.scope} ` : '';
  const env = opts.env || {};
  const s = normalizeAnimation(state);
  const resolved = resolveAllSurfaces(s, env);
  const lines = [KEYFRAMES.trim()];
  // Per-surface intensity variables (desktop values).
  lines.push(`${scope}:root{`);
  for (const id of SURFACE_IDS) {
    lines.push(`--dh-anim-${id}-i:${(resolved[id].intensity / 100).toFixed(2)};`);
  }
  lines.push('}');
  // Entrance rules: only inside .dh-anim-on (init-gated, visible fallback).
  for (const id of SURFACE_IDS) {
    const r = resolved[id];
    const sel = `[data-dh-anim="${id}"]`;
    const kf = r.enabled ? keyframeFor(r.style, r.direction) : null;
    if (kf) {
      lines.push(`${scope}.dh-anim-on ${sel}{--dh-anim-i:var(--dh-anim-${id}-i);animation:${kf} ${r.duration}ms ${EASING_CSS[r.easing]} ${r.delay}ms both}`);
      if (r.stagger > 0) {
        lines.push(`${scope}.dh-anim-on ${sel}[data-dh-anim-index]{animation-delay:calc(${r.delay}ms + var(--dh-anim-index,0)*${r.stagger}ms)}`);
      }
    }
    // Exit rules: applied by the storefront client via .dh-anim-exiting.
    const exitKf = r.enabled ? exitKeyframeFor(r.exit) : null;
    if (exitKf) {
      lines.push(`${scope}.dh-anim-on ${sel}.dh-anim-exiting{--dh-anim-i:var(--dh-anim-${id}-i);animation:${exitKf} ${Math.min(r.duration, 300)}ms ease-in both}`);
    }
    // Hover rules (transform/filter only, no layout).
    const hover = r.enabled ? hoverDecls(r.hover) : null;
    if (hover) {
      lines.push(`${scope}.dh-anim-on ${sel}:hover{${hover}}`);
      lines.push(`${scope}.dh-anim-on ${sel}{transition:transform .2s ease,filter .2s ease}`);
    }
  }
  // Beans bubble bob + countdown digit flip (JS-driven sequences listen
  // for dh:replay-animations; the CSS here is the visual half).
  if (resolved.beans.enabled) {
    lines.push(`${scope}.dh-anim-on [data-dh-anim="beans"] .dh-b-bubble{animation:dh-a-bubble 3.2s ease-in-out infinite}`);
  }
  if (resolved.banner.enabled) {
    lines.push(`${scope}.dh-anim-on [data-dh-anim="banner"] .dh-b-ctile{animation:dh-a-countdown-flip .3s ease-out both}`);
  }
  // Offscreen pause: the storefront client toggles .dh-anim-paused via
  // IntersectionObserver; layout is untouched, only play-state freezes.
  if (s.global.pauseOffscreen) {
    lines.push(`${scope}.dh-anim-paused [data-dh-anim],${scope}.dh-anim-paused [data-dh-anim] *{animation-play-state:paused!important}`);
  }
  // Reduced motion: the storefront client adds .dh-anim-reduced to <html>
  // (which also carries .dh-anim-on) when matchMedia(
  // '(prefers-reduced-motion: reduce)') matches, mirroring the media
  // query below (same rule, two triggers).
  if (s.global.respectReducedMotion) {
    const inner = s.global.reducedMode === 'fade'
      ? '[data-dh-anim]{animation-duration:200ms!important;animation-name:dh-a-fade!important}'
      : '[data-dh-anim],[data-dh-anim] *{animation:none!important;transition:none!important}';
    lines.push(`@media (prefers-reduced-motion: reduce){${scope}.dh-anim-on ${inner}}`);
    // Class trigger: the reduced class sits on the SAME element as
    // .dh-anim-on (<html> on the storefront, the preview root in admin).
    const classSel = scope ? `${scope.trim()}.dh-anim-reduced.dh-anim-on ` : '.dh-anim-reduced.dh-anim-on ';
    lines.push(`${classSel}${inner}`);
  }
  // Mobile adaptive intensity: scale every surface's intensity var.
  const mob = (s.global.mobileIntensity / 100).toFixed(2);
  lines.push(`@media (max-width:640px){${scope}:root{`);
  for (const id of SURFACE_IDS) {
    lines.push(`--dh-anim-${id}-i:calc(${(resolved[id].intensity / 100).toFixed(2)}*${mob});`);
  }
  lines.push('}}');
  // CART EXCLUSION — hard rule, always emitted last so it wins.
  lines.push(`/* View Cart button: never entrance/reveal-animated (v1.5). */`);
  lines.push(`${scope}${CART_EXCLUSION_SELECTORS.join(',')}{animation:none!important}`);
  return lines.join('\n');
}

// ---- Presets ------------------------------------------------------------------

export const BUILTIN_PRESETS = Object.freeze([
  {
    id: 'original',
    name: 'Original (store default)',
    desc: 'The store as it looks today — product cards slide, Beans pops in, everything else quiet.',
    animation: animationDefaults(),
  },
  {
    id: 'cinematic',
    name: 'Cinematic',
    desc: 'Slow, dramatic entrances with spring easing and long staggers — the full red-carpet treatment.',
    animation: (() => {
      const s = animationDefaults();
      for (const id of SURFACE_IDS) {
        const surf = s.surfaces[id];
        surf.enabled = true;
        surf.duration = 900;
        surf.easing = 'spring';
        surf.intensity = 90;
        surf.stagger = 120;
      }
      s.surfaces.homepage.style = 'rise';
      s.surfaces.productCards.style = 'rise';
      s.surfaces.beans.style = 'pop';
      s.surfaces.banner.style = 'rise';
      s.surfaces.popups.style = 'scale';
      return s;
    })(),
  },
  {
    id: 'snappy',
    name: 'Snappy',
    desc: 'Fast and subtle — 250 ms, low intensity, no stagger. Motion you feel, not motion you watch.',
    animation: (() => {
      const s = animationDefaults();
      for (const id of SURFACE_IDS) {
        const surf = s.surfaces[id];
        surf.enabled = true;
        surf.duration = 250;
        surf.easing = 'ease-out';
        surf.intensity = 40;
        surf.stagger = 0;
        surf.delay = 0;
      }
      s.surfaces.buttons.hover = 'lift';
      s.surfaces.productCards.hover = 'lift';
      return s;
    })(),
  },
  {
    id: 'playful',
    name: 'Playful',
    desc: 'Pops, zooms and bounce hovers with spring easing — Beans energy across the whole store.',
    animation: (() => {
      const s = animationDefaults();
      for (const id of SURFACE_IDS) {
        const surf = s.surfaces[id];
        surf.enabled = true;
        surf.duration = 550;
        surf.easing = 'spring';
        surf.intensity = 85;
        surf.stagger = 80;
      }
      s.surfaces.homepage.style = 'pop';
      s.surfaces.productCards.style = 'pop';
      s.surfaces.productCards.hover = 'bounce';
      s.surfaces.buttons.hover = 'bounce';
      s.surfaces.beans.style = 'pop';
      s.surfaces.banner.style = 'zoom';
      s.surfaces.popups.style = 'pop';
      return s;
    })(),
  },
  {
    id: 'calm',
    name: 'Calm',
    desc: 'Fade-only, short and gentle — the quietest motion that still feels alive. A good default for reduced-motion shoppers.',
    animation: (() => {
      const s = animationDefaults();
      for (const id of SURFACE_IDS) {
        const surf = s.surfaces[id];
        surf.enabled = true;
        surf.style = 'fade';
        surf.duration = 400;
        surf.easing = 'ease-out';
        surf.intensity = 30;
        surf.stagger = 0;
        surf.hover = 'none';
        surf.exit = surf.exit === 'none' ? 'none' : 'fade';
      }
      s.global.reducedMode = 'fade';
      return s;
    })(),
  },
]);

// Validate an imported animation preset file. Returns
// { ok, errors, name, animation } — animation is null when invalid.
// A preset file is ONLY animation (kind 'dramahusky-animation-preset'),
// never a whole-store preset.
export function validateAnimationPreset(data) {
  const errors = [];
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    return { ok: false, errors: ['Preset must be a JSON object.'], name: null, animation: null };
  }
  if (data.kind !== ANIMATION_PRESET_KIND) {
    errors.push('Not a DramaHusky animation preset file (missing kind).');
  }
  if (typeof data.name !== 'string' || !data.name.trim()) {
    errors.push('Preset needs a name.');
  }
  if (!data.animation || typeof data.animation !== 'object') {
    errors.push('Preset has no animation settings.');
  }
  if (errors.length) return { ok: false, errors, name: null, animation: null };
  return {
    ok: true,
    errors: [],
    name: data.name.trim().slice(0, 80),
    animation: normalizeAnimation(data.animation),
  };
}

export function animationPresetFile(name, animation) {
  return JSON.stringify({
    kind: ANIMATION_PRESET_KIND,
    app: 'DramaHusky Studio',
    version: 1,
    exportedAt: new Date().toISOString(),
    name,
    animation: normalizeAnimation(animation),
  }, null, 2);
}

// ---- Reset / restore / diff ----------------------------------------------------

// Reset one surface to the published value (used by "Reset surface").
export function resetSurfaceTo(state, publishedState, surfaceId) {
  const s = normalizeAnimation(state);
  const p = normalizeAnimation(publishedState);
  if (surfaceId === 'global') s.global = clone(p.global);
  else if (s.surfaces[surfaceId]) s.surfaces[surfaceId] = clone(p.surfaces[surfaceId]);
  return s;
}

// Restore original: the defaults (the store as it looks today).
export function restoreOriginalAnimation() {
  return animationDefaults();
}

// Flat diff of two animation states: [{ path, from, to }] — used by the
// unsaved badge and the preset "what changed" line.
export function diffAnimation(a, b, prefix = 'animation') {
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
  walk(normalizeAnimation(a), normalizeAnimation(b), prefix);
  return out;
}

// ---- Store integration helpers (mirror the Typography/Appearance pattern) ----

// Normalized animation state for a storefront config object (draft or
// published). Missing key -> defaults (the original look).
export function getAnimation(storefrontConfig) {
  return normalizeAnimation(storefrontConfig?.[ANIMATION_KEY]);
}

// [source, keyPath, value] pairs for store.setMany() — one pair per
// control, so a preset/apply/restore is a single undo snapshot.
export function animationToPairs(state) {
  const s = normalizeAnimation(state);
  const pairs = [];
  for (const k of GLOBAL_CONTROL_KEYS) pairs.push(['storefront', `${ANIMATION_KEY}.global.${k}`, clone(s.global[k])]);
  for (const id of SURFACE_IDS) {
    for (const k of [...CONTROL_KEYS, 'reduced']) {
      pairs.push(['storefront', `${ANIMATION_KEY}.surfaces.${id}.${k}`, clone(s.surfaces[id][k])]);
    }
  }
  return pairs;
}

// Validate an animation object for whole-store preset import
// (store.js validateSourceConfig branch). Errors reject; warnings note
// dropped unknowns. `checked` is the cleaned state.
export function validateAnimationObject(obj) {
  const errors = [];
  const warnings = [];
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) {
    return { ok: false, errors: ['Animation settings must be an object.'], warnings, checked: null };
  }
  for (const k of Object.keys(obj)) {
    if (!['version', 'global', 'surfaces'].includes(k)) {
      warnings.push(`Unknown animation key “${k}” was skipped.`);
    }
  }
  if (obj.surfaces && typeof obj.surfaces === 'object') {
    for (const id of Object.keys(obj.surfaces)) {
      if (!SURFACE_BY_ID.has(id)) warnings.push(`Unknown animation surface “${id}” was skipped.`);
    }
  }
  for (const level of [obj.global, ...(obj.surfaces ? Object.values(obj.surfaces) : [])]) {
    if (!level || typeof level !== 'object') continue;
    for (const k of Object.keys(level)) {
      const allowed = level === obj.global ? GLOBAL_CONTROL_KEYS : [...CONTROL_KEYS, 'reduced'];
      if (!allowed.includes(k)) warnings.push(`Unknown animation control “${k}” was skipped.`);
    }
  }
  return { ok: true, errors, warnings, checked: normalizeAnimation(obj) };
}

// True when the draft animation differs from the published animation
// (store.dirtySections only knows FIELD_META — same gap the Typography
// and Appearance Studios' *Dirty() helpers fill).
export function animationDirty(store) {
  if (!store || !store.draft || !store.published) return false;
  const a = store.draft.storefront?.[ANIMATION_KEY];
  const b = store.published.storefront?.[ANIMATION_KEY];
  if (a === undefined && b === undefined) return false;
  return JSON.stringify(getAnimation(store.draft.storefront)) !== JSON.stringify(getAnimation(store.published.storefront));
}

// Saved presets in localStorage. `storage` is a localStorage-shaped
// object (or null -> empty list); the Studio passes window.localStorage.
export function loadSavedAnimationPresets(storage) {
  if (!storage) return [];
  try {
    const list = JSON.parse(storage.getItem(ANIMATION_PRESETS_KEY) || '[]');
    return Array.isArray(list) ? list.filter((p) => p && typeof p.name === 'string' && p.animation) : [];
  } catch { return []; }
}

export function saveSavedAnimationPresets(storage, list) {
  if (!storage) return false;
  try {
    storage.setItem(ANIMATION_PRESETS_KEY, JSON.stringify(list || []));
    return true;
  } catch { return false; }
}

// ---- Merge instructions (for the coordinator) ---------------------------------

export const MERGE_INSTRUCTIONS = `
Animation Studio merge into shared/config-schema.js (mechanical):
  1. import { ANIMATION_DEFAULTS, normalizeAnimation } from
     '../admin/src/sections/animation-schema.js';
  2. In storefrontDefaults, add:  animation: clone(ANIMATION_DEFAULTS)
     (use a deep clone — the defaults object must never be mutated).
  3. In normalize(), after the banner3d block, add:
       c.animation = normalizeAnimation(input?.animation);
  4. Regenerate config/storefront.defaults.json (node config/generate-defaults.js).
  5. Storefront application: add an animation client
     (storefront/src/clients/animation.js) that:
       a. injects animationCssForStorefront(c.animation) as one <style>
          tag (id dh-anim-css);
       b. adds .dh-anim-on to <html> AFTER init (visible fallback);
          if init throws, never add it — elements stay visible;
       c. observes each [data-dh-anim] region with IntersectionObserver
          and toggles .dh-anim-paused on the region while offscreen
          (only when c.animation.global.pauseOffscreen);
       d. listens for 'dh:replay-animations' and restarts JS-driven
          sequences (banner countdown digit flip, Beans idle timer +
          bubble cycle, banner parallax) — CSS animations restart via
          the preview bridge's freeze/reflow;
       e. adds .dh-anim-reduced to <html> when
          matchMedia('(prefers-reduced-motion: reduce)') matches;
       f. tags the right elements with data-dh-anim="<surface>" (see
          SURFACE selectors in animation-schema.js; native-markup
          selectors marked TBD must be confirmed against live markup);
       g. NEVER tags #dh-view-cart / [data-dh-cart-slot] /
          #ldd-purchase-access with data-dh-anim, and never adds an
          entrance/reveal animation to them.
     Wire it into client-entry.js FIRST (before the other clients) so
     .dh-anim-on is present before they render their elements.
  6. Preview: no change needed — preview.js already merges the draft
     through normalize(), so animation keys flow to the preview render
     once step 3 lands. The preview bridge already dispatches
     dh:replay-animations on REPLAY (storefront/src/preview-bridge.js).
  7. click-map.js: add the animation.* keys to the matching components
     (banner -> animation.surfaces.banner.*, product card ->
     animation.surfaces.productCards.*, Beans ->
     animation.surfaces.beans.*, popups -> animation.surfaces.popups.*,
     cart -> animation.surfaces.cart.*) so click-to-edit opens the
     Animation Studio for them.
  8. Remove the temporary save wrapper + localStorage mirror in
     admin/src/sections/animation.js (marked TEMPORARY-ANIM-MERGE) and
     the validateSourceConfig branch in admin/src/store.js stays — it is
     the real import validation for the key.
  9. Re-run: node --check, admin bundle build, tests/animation,
     tests/preview (110/110), marketing parity, cart acceptance.
`.trim();
