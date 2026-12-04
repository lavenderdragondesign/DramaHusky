// shared/banner-presets.js — Campaign Studio: 2.5D/3D banner presets + control schema.
// P1-C (2026-12-04). Single source of truth for the immersive banner; imported
// by the storefront client (banner.js) and, later, the Campaign Studio admin.
//
// DESIGN RULES (requirements v1.1 + v1.6):
// - All promo copy stays LIVE HTML text. Presets supply DEFAULT copy only; a
//   saved (non-empty) config value ALWAYS wins over the preset. Presets never
//   invent a discount that changes pricing — the discount tile is display
//   copy only; checkout/pricing are untouched.
// - The canonical mascot is the official Beans art (repo root beans.gif /
//   beans.png, served as /__ldd/beans.gif|.png). Presets never substitute a
//   generic husky. New artwork variants are spec-only until generated — see
//   docs/banner-art-specs.md.
// - `custom` preset = the saved config values as-is, no preset fill.

// Campaign presets. `theme` colours are the banner's own palette (they ride
// on top of the live campaignBg/campaignBg2/... keys when the admin has not
// set those explicitly — see resolveBanner3d). `scenery` / `decor` / `fg`
// select the inline-SVG layer art in banner.js (no baked-in text anywhere).
export const CAMPAIGN_PRESETS = {
  'merry-bright': {
    id: 'merry-bright',
    label: 'Merry & Bright (Christmas)',
    season: 'christmas',
    headline: 'MERRY & BRIGHT SALE',
    subtitle: 'Half the price. All the drama.',
    discount: '50%',
    discountLabel: 'OFF WHOLE STORE',
    timerLabel: 'SALE ENDS IN',
    bubble: 'Fine. Buy two. I need more treats.',
    theme: {
      bg: '#2A0E4A', bg2: '#150826', text: '#C6FF00', glow: '#C6FF00',
      tile: '#C6FF00', tileText: '#14210A', clock: '#3B1A63', clockText: '#FFFFFF',
      accent: '#FFD166',
    },
    scenery: 'snow', decor: 'lights', fg: 'snowdrift',
  },
  halloween: {
    id: 'halloween',
    label: 'Halloween',
    season: 'halloween',
    headline: 'SPOOKY & DRAMATIC SALE',
    subtitle: 'Scary good prices. All the drama.',
    discount: '31%',
    discountLabel: 'OFF WHOLE STORE',
    timerLabel: 'SALE ENDS IN',
    bubble: 'I only howl at full moons. And discounts.',
    theme: {
      bg: '#1A0B2E', bg2: '#0B0518', text: '#FF9F1C', glow: '#FF9F1C',
      tile: '#FF9F1C', tileText: '#1A0B2E', clock: '#2D1B4E', clockText: '#FFE8C2',
      accent: '#B388FF',
    },
    scenery: 'bats', decor: 'pumpkins', fg: 'pumpkins',
  },
  'black-friday': {
    id: 'black-friday',
    label: 'Black Friday',
    season: 'black-friday',
    headline: 'BLACK FRIDAY CHAOS',
    subtitle: 'Half the price. All the drama.',
    discount: '50%',
    discountLabel: 'OFF WHOLE STORE',
    timerLabel: 'SALE ENDS IN',
    bubble: 'I camped out for this sale. In my own bed.',
    theme: {
      bg: '#111111', bg2: '#000000', text: '#FFD60A', glow: '#FFD60A',
      tile: '#FFD60A', tileText: '#111111', clock: '#262626', clockText: '#FFFFFF',
      accent: '#FF3B30',
    },
    scenery: 'confetti', decor: 'tags', fg: 'confetti',
  },
  'cyber-monday': {
    id: 'cyber-monday',
    label: 'Cyber Monday',
    season: 'cyber-monday',
    headline: 'CYBER MONDAY SALE',
    subtitle: 'Half the price. All the drama.',
    discount: '50%',
    discountLabel: 'OFF WHOLE STORE',
    timerLabel: 'SALE ENDS IN',
    bubble: 'I clicked Add to Cart. You should too.',
    theme: {
      bg: '#0B1030', bg2: '#05081A', text: '#00E5FF', glow: '#00E5FF',
      tile: '#00E5FF', tileText: '#05081A', clock: '#1B2450', clockText: '#FFFFFF',
      accent: '#C084FC',
    },
    scenery: 'confetti', decor: 'tags', fg: 'confetti',
  },
  'new-year': {
    id: 'new-year',
    label: 'New Year',
    season: 'new-year',
    headline: 'NEW YEAR, SAME DRAMA',
    subtitle: 'Fresh year. Fresh shirts. Same attitude.',
    discount: '25%',
    discountLabel: 'OFF WHOLE STORE',
    timerLabel: 'SALE ENDS IN',
    bubble: 'My resolution? More treats. Same as last year.',
    theme: {
      bg: '#0E1A3A', bg2: '#050A1F', text: '#FFD166', glow: '#FFD166',
      tile: '#FFD166', tileText: '#0E1A3A', clock: '#1E2F5E', clockText: '#FFFFFF',
      accent: '#F4D35E',
    },
    scenery: 'fireworks', decor: 'fireworks', fg: 'fireworks',
  },
  valentines: {
    id: 'valentines',
    label: "Valentine's",
    season: 'valentines',
    headline: 'DRAMA, WITH LOVE',
    subtitle: 'Shirts your husky would approve of. Probably.',
    discount: '20%',
    discountLabel: 'OFF WHOLE STORE',
    timerLabel: 'SALE ENDS IN',
    bubble: 'Roses are red. I shed everywhere.',
    theme: {
      bg: '#3D0A24', bg2: '#1F0412', text: '#FF8FAB', glow: '#FF8FAB',
      tile: '#FF8FAB', tileText: '#3D0A24', clock: '#5C1233', clockText: '#FFF0F3',
      accent: '#FFC2D1',
    },
    scenery: 'hearts', decor: 'hearts', fg: 'hearts',
  },
  custom: {
    id: 'custom',
    label: 'Custom (saved settings only)',
    season: 'custom',
    headline: '', subtitle: '', discount: '', discountLabel: '',
    timerLabel: 'SALE ENDS IN',
    bubble: '',
    theme: null, // custom uses the saved campaignBg/campaignBg2/... keys as-is
    scenery: 'none', decor: 'none', fg: 'none',
  },
};

export const PRESET_IDS = Object.keys(CAMPAIGN_PRESETS);

// banner3d.* — per-layer Campaign Studio controls (config keys, flat, in
// storefrontDefaults alongside the 128 P0 keys). The banner client honours
// every key below TODAY; the Campaign Studio admin UI (later) binds to the
// same keys, so a control built against this schema needs no client change.
// Desktop/mobile composition: banner3dDesktopLayout / banner3dMobileLayout.
export const BANNER3D_DEFAULTS = {
  banner3dEnabled: true,        // false = original flat banner (P0 behaviour)
  banner3dPreset: 'merry-bright',
  banner3dDepth: 40,            // 0–100: overall translateZ spread of the layers
  banner3dPerspective: 900,     // 400–1600 px: stage perspective
  banner3dParallax: true,       // pointer parallax (mouse + touch drag)
  banner3dMascotScale: 1,       // 0.5–1.5: mascot size multiplier
  banner3dMascotX: 0,           // -40–40 (% of stage width): mascot horizontal shift
  banner3dMascotY: 0,           // -20–20 (% of stage height): mascot vertical shift
  banner3dEmergence: 'climb',   // climb | pop | rise | none: entrance effect
  banner3dHover: true,          // hover/tap reactions (tilt + speech bubble)
  banner3dSpeech: true,         // speech bubble enabled at all
  banner3dSpeechText: '',       // '' = preset bubble / campaignBubbleText
  banner3dSpeed: 1,             // 0.5–2: animation speed multiplier
  banner3dIntensity: 60,        // 0–100: parallax + hover motion strength
  banner3dScenery: true,        // seasonal scenery layer on/off
  banner3dForeground: true,     // foreground accent layer on/off
  banner3dMobileMascot: 0.8,    // 0.5–1.2: mascot scale on <=600px screens
  banner3dTileRadius: 12,       // 0–24 px: discount tile + countdown tile radius
  banner3dDesktopLayout: 'grid', // grid | center: desktop composition
  banner3dMobileLayout: 'stack', // stack | compact: mobile composition
};

export const EMERGENCE_MODES = ['climb', 'pop', 'rise', 'none'];
export const DESKTOP_LAYOUTS = ['grid', 'center'];
export const MOBILE_LAYOUTS = ['stack', 'compact'];

// Validate/clamp a banner3d value set (called from normalize() in
// shared/config-schema.js; also usable standalone in tests/admin).
export function normalizeBanner3d(c) {
  const d = BANNER3D_DEFAULTS;
  const num = (k, lo, hi) => {
    c[k] = Number.isFinite(c[k]) ? Math.max(lo, Math.min(hi, c[k])) : d[k];
  };
  num('banner3dDepth', 0, 100);
  num('banner3dPerspective', 400, 1600);
  num('banner3dMascotScale', 0.5, 1.5);
  num('banner3dMascotX', -40, 40);
  num('banner3dMascotY', -20, 20);
  num('banner3dSpeed', 0.5, 2);
  num('banner3dIntensity', 0, 100);
  num('banner3dMobileMascot', 0.5, 1.2);
  num('banner3dTileRadius', 0, 24);
  if (!EMERGENCE_MODES.includes(c.banner3dEmergence)) c.banner3dEmergence = d.banner3dEmergence;
  if (!DESKTOP_LAYOUTS.includes(c.banner3dDesktopLayout)) c.banner3dDesktopLayout = d.banner3dDesktopLayout;
  if (!MOBILE_LAYOUTS.includes(c.banner3dMobileLayout)) c.banner3dMobileLayout = d.banner3dMobileLayout;
  if (typeof c.banner3dPreset !== 'string' || !PRESET_IDS.includes(c.banner3dPreset)) c.banner3dPreset = d.banner3dPreset;
  if (typeof c.banner3dSpeechText !== 'string') c.banner3dSpeechText = d.banner3dSpeechText;
  else c.banner3dSpeechText = c.banner3dSpeechText.slice(0, 140);
  return c;
}

// Resolve the effective banner model from a normalized config.
// Saved values win: a preset only fills fields the saved config leaves empty
// (headline/subtitle/discount/label/timer label/bubble) and only supplies
// theme colours when the preset is not 'custom'. The live campaign keys
// (campaignBg, campaignBg2, campaignText, campaignGlow, campaignTile,
// campaignTileText, campaignClock, campaignClockText, campaignFontSize)
// keep their saved values; the preset theme is the fallback for a fresh
// config (where those keys hold the live Christmas values anyway).
export function resolveBanner3d(c) {
  const preset = CAMPAIGN_PRESETS[c.banner3dPreset] || CAMPAIGN_PRESETS.custom;
  const t = preset.theme || {};
  const pick = (saved, fallback) => (typeof saved === 'string' && saved.trim() ? saved : fallback);
  const hex = (v) => typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v);
  return {
    preset: preset.id,
    headline: pick(c.campaignTitle, preset.headline),
    subtitle: pick(c.campaignSubtitle, preset.subtitle),
    discount: pick(c.campaignDiscount, preset.discount),
    discountLabel: pick(c.campaignDiscountLabel, preset.discountLabel),
    timerLabel: pick(c.campaignTimerLabel, preset.timerLabel),
    bubble: pick(c.banner3dSpeechText, pick(c.campaignBubbleText, preset.bubble)),
    theme: {
      bg: hex(c.campaignBg) ? c.campaignBg : (t.bg || '#241733'),
      bg2: hex(c.campaignBg2) ? c.campaignBg2 : (t.bg2 || '#150826'),
      text: hex(c.campaignText) ? c.campaignText : (t.text || '#FFFFFF'),
      glow: hex(c.campaignGlow) ? c.campaignGlow : (t.glow || '#C6FF00'),
      tile: hex(c.campaignTile) ? c.campaignTile : (t.tile || '#C6FF00'),
      tileText: hex(c.campaignTileText) ? c.campaignTileText : (t.tileText || '#111111'),
      clock: hex(c.campaignClock) ? c.campaignClock : (t.clock || '#3B1A63'),
      clockText: hex(c.campaignClockText) ? c.campaignClockText : (t.clockText || '#FFFFFF'),
      accent: t.accent || '#FFD166',
    },
    scenery: preset.scenery,
    decor: preset.decor,
    fg: preset.fg,
    fontSize: Number.isFinite(c.campaignFontSize) ? c.campaignFontSize : 48,
  };
}
