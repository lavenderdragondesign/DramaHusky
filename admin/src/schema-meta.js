// admin/src/schema-meta.js — human metadata for every editable setting.
//
// One entry per setting, exactly once (no duplicated settings). Keys are the
// real config keys from shared/config-schema.js (148 storefront — 99
// snapshot + 29 live-only + 20 banner3d from P1-C — + 26 marketing) plus
// the cart.* namespace from shared/cart-schema.js.
import { CAMPAIGN_PRESETS } from '../../shared/banner-presets.js';
//
// NOT listed here (preserved in the saved config, never edited in the UI):
//   v649ButtonsMigrated, v5ShapeMigrated, v51Migrated, v53Migrated
//     — migration flags; the server manages them.
//   holographic, aurora — orphan flags with no storefront effect
//     (docs/PARITY.md); editing them would do nothing.
//
// Entry shape:
//   k   key path inside its source object ('cart.colors.background' = nested)
//   src 'storefront' | 'marketing'
//   sec settings-section id (nav.js)
//   g   group heading inside the section
//   label, desc — plain-English label + explanation (the contextual help)
//   c   control: toggle | slider | number | text | textarea | color |
//       select | json
//   lv  'basic' | 'advanced' (advanced fields hide behind "Show advanced")
//   min/max/step — slider + number
//   opts — [[value, label], ...] for select
//   suggest — datalist suggestions for text
//   kw  — extra search keywords

export const FIELD_META = [
  // ---- Appearance -------------------------------------------------------
  { k: 'neonButtons', src: 'storefront', sec: 'appearance', g: 'Buttons', label: 'Neon buttons', desc: 'Use the glowing neon button style on shop buttons instead of the plain native buttons.', c: 'toggle', lv: 'basic' },
  { k: 'neonButtonGlow', src: 'storefront', sec: 'appearance', g: 'Buttons', label: 'Button glow', desc: 'Adds a soft glow around neon buttons.', c: 'toggle', lv: 'basic' },
  { k: 'neonButtonGap', src: 'storefront', sec: 'appearance', g: 'Buttons', label: 'Button gap', desc: 'Space between buttons in a row, in pixels.', c: 'slider', lv: 'basic', min: 16, max: 32, step: 1 },
  { k: 'neonButtonPadding', src: 'storefront', sec: 'appearance', g: 'Buttons', label: 'Button padding', desc: 'Inner padding of neon buttons, in pixels.', c: 'slider', lv: 'basic', min: 6, max: 20, step: 1 },
  { k: 'neonButtonRadius', src: 'storefront', sec: 'appearance', g: 'Buttons', label: 'Button corner radius', desc: '0 is square corners, 999 is a full pill shape.', c: 'slider', lv: 'basic', min: 0, max: 999, step: 1 },
  { k: 'neonButtonSize', src: 'storefront', sec: 'appearance', g: 'Buttons', label: 'Button text size', desc: 'Font size of neon button labels, in pixels.', c: 'slider', lv: 'basic', min: 12, max: 24, step: 1 },
  { k: 'neonButtonDarkBg', src: 'storefront', sec: 'appearance', g: 'Button colors — dark mode', label: 'Background', desc: 'Neon button background in dark mode.', c: 'color', lv: 'advanced' },
  { k: 'neonButtonDarkText', src: 'storefront', sec: 'appearance', g: 'Button colors — dark mode', label: 'Text', desc: 'Neon button text in dark mode.', c: 'color', lv: 'advanced' },
  { k: 'neonButtonDarkBorder', src: 'storefront', sec: 'appearance', g: 'Button colors — dark mode', label: 'Border', desc: 'Neon button border in dark mode.', c: 'color', lv: 'advanced' },
  { k: 'neonButtonLightBg', src: 'storefront', sec: 'appearance', g: 'Button colors — light mode', label: 'Background', desc: 'Neon button background in light mode.', c: 'color', lv: 'advanced' },
  { k: 'neonButtonLightText', src: 'storefront', sec: 'appearance', g: 'Button colors — light mode', label: 'Text', desc: 'Neon button text in light mode.', c: 'color', lv: 'advanced' },
  { k: 'neonButtonLightBorder', src: 'storefront', sec: 'appearance', g: 'Button colors — light mode', label: 'Border', desc: 'Neon button border in light mode.', c: 'color', lv: 'advanced' },
  { k: 'neonHarmony', src: 'storefront', sec: 'appearance', g: 'Theme colors', label: 'Neon harmony', desc: 'Keeps the neon colors in harmony with the site theme instead of using fixed values.', c: 'toggle', lv: 'advanced' },
  { k: 'neonPrimary', src: 'storefront', sec: 'appearance', g: 'Theme colors', label: 'Primary neon color', desc: 'Main neon purple used for headings and highlights.', c: 'color', lv: 'basic' },
  { k: 'neonAccent', src: 'storefront', sec: 'appearance', g: 'Theme colors', label: 'Accent color', desc: 'Bright accent used for highlights and the glow.', c: 'color', lv: 'basic' },
  { k: 'neonBody', src: 'storefront', sec: 'appearance', g: 'Theme colors', label: 'Body text color', desc: 'Body text color used by the neon theme.', c: 'color', lv: 'basic' },
  { k: 'accent', src: 'storefront', sec: 'appearance', g: 'Theme colors', label: 'Brand accent', desc: 'Main brand purple used across the storefront.', c: 'color', lv: 'basic' },
  { k: 'secondary', src: 'storefront', sec: 'appearance', g: 'Theme colors', label: 'Brand secondary', desc: 'Lime accent used for highlights and badges.', c: 'color', lv: 'basic' },
  { k: 'imageShape', src: 'storefront', sec: 'appearance', g: 'Product images', label: 'Product image shape', desc: 'Shape of product images on cards and listings.', c: 'select', lv: 'basic', opts: [['original', 'Original (as uploaded)'], ['circle', 'Circle'], ['rounded', 'Rounded'], ['square', 'Square'], ['teardrop', 'Teardrop']] },
  { k: 'imageGlow', src: 'storefront', sec: 'appearance', g: 'Product images', label: 'Image glow', desc: 'Adds a soft glow behind product images.', c: 'toggle', lv: 'basic' },
  { k: 'centerProductOptions', src: 'storefront', sec: 'appearance', g: 'Product layout', label: 'Center product options', desc: 'Center the size and color option selectors on product pages.', c: 'toggle', lv: 'basic' },
  { k: 'centerProductTitles', src: 'storefront', sec: 'appearance', g: 'Product layout', label: 'Center product titles', desc: 'Center product titles on listings.', c: 'toggle', lv: 'basic' },
  { k: 'siteTheme', src: 'storefront', sec: 'appearance', g: 'Site theme', label: 'Site theme', desc: 'Named theme for the whole site. Christmas, Halloween and Black Friday are the seasonal presets; anything else is a custom theme name.', c: 'text', lv: 'basic', suggest: ['original', 'christmas', 'halloween', 'black-friday', 'custom'] },
  { k: 'siteDark', src: 'storefront', sec: 'appearance', g: 'Site theme colors', label: 'Dark surface', desc: 'Dark background color for the active site theme.', c: 'color', lv: 'advanced' },
  { k: 'siteSurface', src: 'storefront', sec: 'appearance', g: 'Site theme colors', label: 'Surface', desc: 'Panel and card background for the active site theme.', c: 'color', lv: 'advanced' },
  { k: 'siteLight', src: 'storefront', sec: 'appearance', g: 'Site theme colors', label: 'Light background', desc: 'Light background color for the active site theme.', c: 'color', lv: 'advanced' },
  { k: 'siteInk', src: 'storefront', sec: 'appearance', g: 'Site theme colors', label: 'Text ink', desc: 'Main text color for the active site theme.', c: 'color', lv: 'advanced' },
  { k: 'shockTheme', src: 'storefront', sec: 'appearance', g: 'Site theme', label: 'Shockwave theme', desc: 'Which Shockwave color theme to use. Auto follows the site theme.', c: 'text', lv: 'advanced', suggest: ['auto', 'dark', 'light'] },
  { k: 'themeSnapshot', src: 'storefront', sec: 'appearance', g: 'Site theme', label: 'Theme snapshot (JSON)', desc: 'The saved theme preset as JSON. Advanced — only edit if you know the format. Invalid JSON is rejected on save.', c: 'json', lv: 'advanced' },
  { k: 'sourceCodeFont', src: 'storefront', sec: 'appearance', g: 'Fonts', label: 'Source Code Pro font', desc: 'Use the Source Code Pro typeface where the storefront offers it.', c: 'toggle', lv: 'advanced' },
  { k: 'nativeIcons', src: 'storefront', sec: 'appearance', g: 'Fonts', label: 'Native icons', desc: 'Use the store’s native icons instead of custom ones where available.', c: 'toggle', lv: 'advanced' },

  // ---- Typography -------------------------------------------------------
  { k: 'neonHeadingSize', src: 'storefront', sec: 'typography', g: 'Sizes', label: 'Heading size', desc: 'Font size of section headings, in pixels.', c: 'slider', lv: 'basic', min: 14, max: 36, step: 1 },
  { k: 'neonTitleSize', src: 'storefront', sec: 'typography', g: 'Sizes', label: 'Product title size', desc: 'Font size of product titles, in pixels.', c: 'slider', lv: 'basic', min: 14, max: 32, step: 1 },
  { k: 'neonBodySize', src: 'storefront', sec: 'typography', g: 'Sizes', label: 'Body text size', desc: 'Font size of body copy, in pixels.', c: 'slider', lv: 'basic', min: 12, max: 24, step: 1 },
  { k: 'neonLinkSize', src: 'storefront', sec: 'typography', g: 'Sizes', label: 'Link size', desc: 'Font size of links, in pixels.', c: 'slider', lv: 'basic', min: 12, max: 24, step: 1 },
  { k: 'campaignFontSize', src: 'storefront', sec: 'typography', g: 'Sizes', label: 'Campaign headline size', desc: 'Font size of the campaign headline on the banner, in pixels.', c: 'slider', lv: 'basic', min: 16, max: 120, step: 1 },
  { k: 'spotlightHeadingSize', src: 'storefront', sec: 'typography', g: 'Sizes', label: 'Spotlight heading size', desc: 'Font size of the “Fresh from the pack” spotlight heading, in pixels.', c: 'slider', lv: 'basic', min: 16, max: 36, step: 1 },

  // ---- Animations -------------------------------------------------------
  { k: 'productSlide', src: 'storefront', sec: 'animations', g: 'Entrances', label: 'Product slide-in', desc: 'Slides product cards in as they appear on the page.', c: 'toggle', lv: 'basic' },
  { k: 'beansCinematic', src: 'storefront', sec: 'animations', g: 'Entrances', label: 'Beans cinematic entrance', desc: 'Gives Beans a cinematic pop-out entrance instead of appearing instantly.', c: 'toggle', lv: 'basic' },
  { k: 'shockwaveGlowLevel', src: 'storefront', sec: 'animations', g: 'Shockwave glow', label: 'Glow level', desc: 'How strong the Shockwave glow is, from 0 (off) to 100 (full).', c: 'slider', lv: 'basic', min: 0, max: 100, step: 1 },
  { k: 'shockwaveGlowDuration', src: 'storefront', sec: 'animations', g: 'Shockwave glow', label: 'Glow duration', desc: 'How long the Shockwave glow pulses, in seconds. “Always” keeps it on.', c: 'select', lv: 'basic', opts: [['0', 'Off'], ['1', '1 second'], ['3', '3 seconds'], ['5', '5 seconds'], ['10', '10 seconds'], ['always', 'Always']] },

  // ---- Campaigns --------------------------------------------------------
  { k: 'banner', src: 'storefront', sec: 'campaigns', g: 'Announcement banner', label: 'Announcement banner', desc: 'Show the announcement banner at the top of the store.', c: 'toggle', lv: 'basic' },
  { k: 'bannerHeight', src: 'storefront', sec: 'campaigns', g: 'Announcement banner', label: 'Banner height', desc: 'Height of the announcement banner, in pixels.', c: 'slider', lv: 'basic', min: 100, max: 160, step: 1 },
  { k: 'bannerRotation', src: 'storefront', sec: 'campaigns', g: 'Announcement banner', label: 'Banner rotation', desc: 'How long each banner message shows before rotating, in seconds.', c: 'slider', lv: 'basic', min: 2, max: 60, step: 1 },
  { k: 'message', src: 'storefront', sec: 'campaigns', g: 'Announcement banner', label: 'Banner message', desc: 'The main message shown in the announcement banner.', c: 'text', lv: 'basic' },
  { k: 'bannerExtra', src: 'storefront', sec: 'campaigns', g: 'Announcement banner', label: 'Extra banner text', desc: 'Additional line shown in the banner rotation.', c: 'text', lv: 'basic' },
  { k: 'bannerLink', src: 'storefront', sec: 'campaigns', g: 'Announcement banner', label: 'Banner link', desc: 'Where the banner links when shoppers click it. Leave empty for no link.', c: 'text', lv: 'basic', ph: '/collections/all' },
  { k: 'bannerColor', src: 'storefront', sec: 'campaigns', g: 'Announcement banner', label: 'Banner background', desc: 'Background color of the announcement banner.', c: 'color', lv: 'basic' },
  { k: 'countdown', src: 'storefront', sec: 'campaigns', g: 'Countdown', label: 'Countdown timer', desc: 'Show the sale countdown timer on the banner.', c: 'toggle', lv: 'basic' },
  { k: 'deadline', src: 'storefront', sec: 'campaigns', g: 'Countdown', label: 'Sale deadline', desc: 'When the countdown ends, with timezone — for example 2026-12-07T23:59:00-06:00. Saving a countdown with a past deadline is refused.', c: 'text', lv: 'basic', ph: '2026-12-07T23:59:00-06:00' },
  { k: 'campaignTimerLabel', src: 'storefront', sec: 'campaigns', g: 'Countdown', label: 'Countdown label', desc: 'Small label above the countdown digits, for example “SALE ENDS IN”.', c: 'text', lv: 'basic' },
  { k: 'campaignTitle', src: 'storefront', sec: 'campaigns', g: 'Campaign copy', label: 'Campaign headline', desc: 'Big headline on the campaign banner, for example “MERRY & BRIGHT SALE”.', c: 'text', lv: 'basic' },
  { k: 'campaignSubtitle', src: 'storefront', sec: 'campaigns', g: 'Campaign copy', label: 'Campaign subtitle', desc: 'Subtitle under the campaign headline.', c: 'text', lv: 'basic' },
  { k: 'campaignDiscount', src: 'storefront', sec: 'campaigns', g: 'Campaign copy', label: 'Discount text', desc: 'The discount shown on the tile, for example “50% OFF WHOLE STORE”. This is display text only — it never changes prices or checkout.', c: 'text', lv: 'basic' },
  { k: 'campaignDiscountLabel', src: 'storefront', sec: 'campaigns', g: 'Campaign copy', label: 'Discount label', desc: 'Small label next to the discount, usually “OFF”.', c: 'text', lv: 'basic' },
  { k: 'campaignBubble', src: 'storefront', sec: 'campaigns', g: 'Campaign copy', label: 'Campaign speech bubble', desc: 'Show Beans’ speech bubble on the campaign banner.', c: 'toggle', lv: 'basic' },
  { k: 'campaignBubbleText', src: 'storefront', sec: 'campaigns', g: 'Campaign copy', label: 'Campaign bubble text', desc: 'What Beans says in the campaign speech bubble.', c: 'text', lv: 'basic' },
  { k: 'campaignBg', src: 'storefront', sec: 'campaigns', g: 'Campaign colors', label: 'Background', desc: 'Campaign banner background color.', c: 'color', lv: 'advanced' },
  { k: 'campaignBg2', src: 'storefront', sec: 'campaigns', g: 'Campaign colors', label: 'Background gradient', desc: 'Second background color for the campaign banner gradient.', c: 'color', lv: 'advanced' },
  { k: 'campaignText', src: 'storefront', sec: 'campaigns', g: 'Campaign colors', label: 'Text', desc: 'Campaign banner text color.', c: 'color', lv: 'advanced' },
  { k: 'campaignGlow', src: 'storefront', sec: 'campaigns', g: 'Campaign colors', label: 'Glow', desc: 'Glow color around the campaign headline.', c: 'color', lv: 'advanced' },
  { k: 'campaignTile', src: 'storefront', sec: 'campaigns', g: 'Campaign colors', label: 'Discount tile', desc: 'Background color of the discount tile.', c: 'color', lv: 'advanced' },
  { k: 'campaignTileText', src: 'storefront', sec: 'campaigns', g: 'Campaign colors', label: 'Discount tile text', desc: 'Text color on the discount tile.', c: 'color', lv: 'advanced' },
  { k: 'campaignClock', src: 'storefront', sec: 'campaigns', g: 'Campaign colors', label: 'Countdown tile', desc: 'Background color of the countdown digit tiles.', c: 'color', lv: 'advanced' },
  { k: 'campaignClockText', src: 'storefront', sec: 'campaigns', g: 'Campaign colors', label: 'Countdown tile text', desc: 'Text color of the countdown digits.', c: 'color', lv: 'advanced' },
  { k: 'shockwave', src: 'storefront', sec: 'campaigns', g: 'Shockwave sale badges', label: 'Shockwave badges', desc: 'Show the Shockwave sale badges and centered titles on product listings.', c: 'toggle', lv: 'basic' },
  { k: 'shockwaveHeadline', src: 'storefront', sec: 'campaigns', g: 'Shockwave sale badges', label: 'Shockwave headline', desc: 'Headline on Shockwave badges (max 100 characters).', c: 'text', lv: 'basic' },
  { k: 'shockwaveSlogan', src: 'storefront', sec: 'campaigns', g: 'Shockwave sale badges', label: 'Shockwave slogan', desc: 'Slogan under the Shockwave headline (max 100 characters).', c: 'text', lv: 'basic' },
  { k: 'shockwaveFrom', src: 'storefront', sec: 'campaigns', g: 'Shockwave sale badges', label: 'Price prefix', desc: 'Text shown before the sale price, for example “STARTING AT” (max 100 characters).', c: 'text', lv: 'basic' },
  { k: 'shockwaveDiscountColor', src: 'storefront', sec: 'campaigns', g: 'Shockwave sale badges', label: 'Discount color', desc: 'Color of the discount text on Shockwave badges.', c: 'color', lv: 'basic' },
  { k: 'shockwaveGlowColor', src: 'storefront', sec: 'campaigns', g: 'Shockwave sale badges', label: 'Glow color', desc: 'Color of the Shockwave glow.', c: 'color', lv: 'basic' },
  { k: 'shockBg', src: 'storefront', sec: 'campaigns', g: 'Shockwave card colors', label: 'Card background', desc: 'Shockwave card background color.', c: 'color', lv: 'advanced' },
  { k: 'shockBg2', src: 'storefront', sec: 'campaigns', g: 'Shockwave card colors', label: 'Card background gradient', desc: 'Second background color for the Shockwave card gradient.', c: 'color', lv: 'advanced' },
  { k: 'shockBorder', src: 'storefront', sec: 'campaigns', g: 'Shockwave card colors', label: 'Card border', desc: 'Border color of Shockwave cards.', c: 'color', lv: 'advanced' },
  { k: 'shockPrice', src: 'storefront', sec: 'campaigns', g: 'Shockwave card colors', label: 'Price', desc: 'Price text color on Shockwave cards.', c: 'color', lv: 'advanced' },
  { k: 'shockHead', src: 'storefront', sec: 'campaigns', g: 'Shockwave card colors', label: 'Headline', desc: 'Headline text color on Shockwave cards.', c: 'color', lv: 'advanced' },
  { k: 'shockFootBg', src: 'storefront', sec: 'campaigns', g: 'Shockwave card colors', label: 'Footer background', desc: 'Footer background color on Shockwave cards.', c: 'color', lv: 'advanced' },
  { k: 'shockFootText', src: 'storefront', sec: 'campaigns', g: 'Shockwave card colors', label: 'Footer text', desc: 'Footer text color on Shockwave cards.', c: 'color', lv: 'advanced' },
  { k: 'shockSaveBg', src: 'storefront', sec: 'campaigns', g: 'Shockwave card colors', label: 'Save badge background', desc: 'Background color of the “you save” badge.', c: 'color', lv: 'advanced' },
  { k: 'shockSaveText', src: 'storefront', sec: 'campaigns', g: 'Shockwave card colors', label: 'Save badge text', desc: 'Text color of the “you save” badge.', c: 'color', lv: 'advanced' },
  { k: 'shockOld', src: 'storefront', sec: 'campaigns', g: 'Shockwave card colors', label: 'Old price', desc: 'Color of the struck-through old price.', c: 'color', lv: 'advanced' },
  { k: 'banner3dEnabled', src: 'storefront', sec: 'campaigns', g: 'Immersive banner (2.5D/3D)', label: 'Immersive 3D banner', desc: 'Use the layered 2.5D/3D banner with separated background, scenery, mascot and foreground. When off, the original flat banner is shown.', c: 'toggle', lv: 'basic' },
  { k: 'banner3dPreset', src: 'storefront', sec: 'campaigns', g: 'Immersive banner (2.5D/3D)', label: 'Seasonal preset', desc: 'Seasonal look for the 3D banner. Presets supply default copy and colors only — a saved campaign value always wins over the preset. “Custom” uses your saved settings only.', c: 'select', lv: 'basic', opts: Object.values(CAMPAIGN_PRESETS).map((p) => [p.id, p.label]) },
  { k: 'banner3dDepth', src: 'storefront', sec: 'campaigns', g: 'Immersive banner (2.5D/3D)', label: 'Layer depth', desc: 'How far apart the banner layers sit in 3D space (translateZ spread), from 0 (flat) to 100.', c: 'slider', lv: 'basic', min: 0, max: 100, step: 1 },
  { k: 'banner3dPerspective', src: 'storefront', sec: 'campaigns', g: 'Immersive banner (2.5D/3D)', label: 'Perspective', desc: 'Stage perspective of the 3D banner, in pixels. Lower values look more dramatic.', c: 'slider', lv: 'advanced', min: 400, max: 1600, step: 10 },
  { k: 'banner3dParallax', src: 'storefront', sec: 'campaigns', g: 'Immersive banner (2.5D/3D)', label: 'Pointer parallax', desc: 'Let the banner layers shift with the mouse (and touch drag) for a parallax effect.', c: 'toggle', lv: 'basic' },
  { k: 'banner3dMascotScale', src: 'storefront', sec: 'campaigns', g: 'Immersive banner (2.5D/3D)', label: 'Mascot size', desc: 'Size multiplier for Beans in the banner.', c: 'slider', lv: 'basic', min: 0.5, max: 1.5, step: 0.05 },
  { k: 'banner3dMascotX', src: 'storefront', sec: 'campaigns', g: 'Immersive banner (2.5D/3D)', label: 'Mascot position (left/right)', desc: 'Horizontal shift of Beans in the banner, as a percentage of the stage width.', c: 'slider', lv: 'advanced', min: -40, max: 40, step: 1 },
  { k: 'banner3dMascotY', src: 'storefront', sec: 'campaigns', g: 'Immersive banner (2.5D/3D)', label: 'Mascot position (up/down)', desc: 'Vertical shift of Beans in the banner, as a percentage of the stage height.', c: 'slider', lv: 'advanced', min: -20, max: 20, step: 1 },
  { k: 'banner3dEmergence', src: 'storefront', sec: 'campaigns', g: 'Immersive banner (2.5D/3D)', label: 'Mascot entrance', desc: 'How Beans appears in the banner.', c: 'select', lv: 'basic', opts: [['climb', 'Climb out'], ['pop', 'Pop out'], ['rise', 'Rise up'], ['none', 'None (static)']] },
  { k: 'banner3dHover', src: 'storefront', sec: 'campaigns', g: 'Immersive banner (2.5D/3D)', label: 'Hover reactions', desc: 'Beans reacts (tilt + speech bubble) when shoppers hover or tap the banner.', c: 'toggle', lv: 'basic' },
  { k: 'banner3dSpeech', src: 'storefront', sec: 'campaigns', g: 'Immersive banner (2.5D/3D)', label: 'Speech bubble', desc: 'Show the speech bubble on the 3D banner at all.', c: 'toggle', lv: 'basic' },
  { k: 'banner3dSpeechText', src: 'storefront', sec: 'campaigns', g: 'Immersive banner (2.5D/3D)', label: 'Banner speech text', desc: 'What Beans says in the 3D banner bubble. Empty means the preset bubble (or the campaign bubble text).', c: 'text', lv: 'basic' },
  { k: 'banner3dSpeed', src: 'storefront', sec: 'campaigns', g: 'Immersive banner (2.5D/3D)', label: 'Animation speed', desc: 'Speed multiplier for the banner animations.', c: 'slider', lv: 'advanced', min: 0.5, max: 2, step: 0.05 },
  { k: 'banner3dIntensity', src: 'storefront', sec: 'campaigns', g: 'Immersive banner (2.5D/3D)', label: 'Motion intensity', desc: 'How strong the parallax and hover motion is, from 0 (still) to 100.', c: 'slider', lv: 'advanced', min: 0, max: 100, step: 1 },
  { k: 'banner3dScenery', src: 'storefront', sec: 'campaigns', g: 'Immersive banner (2.5D/3D)', label: 'Seasonal scenery layer', desc: 'Show the seasonal scenery layer (snow, bats, confetti, fireworks, hearts…).', c: 'toggle', lv: 'basic' },
  { k: 'banner3dForeground', src: 'storefront', sec: 'campaigns', g: 'Immersive banner (2.5D/3D)', label: 'Foreground layer', desc: 'Show the foreground accent layer in front of the mascot.', c: 'toggle', lv: 'basic' },
  { k: 'banner3dMobileMascot', src: 'storefront', sec: 'campaigns', g: 'Immersive banner (2.5D/3D)', label: 'Mascot size on mobile', desc: 'Size multiplier for Beans in the banner on small screens.', c: 'slider', lv: 'advanced', min: 0.5, max: 1.2, step: 0.05 },
  { k: 'banner3dTileRadius', src: 'storefront', sec: 'campaigns', g: 'Immersive banner (2.5D/3D)', label: 'Tile corner radius', desc: 'Corner radius of the discount and countdown tiles, in pixels.', c: 'slider', lv: 'advanced', min: 0, max: 24, step: 1 },
  { k: 'banner3dDesktopLayout', src: 'storefront', sec: 'campaigns', g: 'Immersive banner (2.5D/3D)', label: 'Desktop layout', desc: 'How the banner is composed on desktop.', c: 'select', lv: 'advanced', opts: [['grid', 'Grid'], ['center', 'Centered']] },
  { k: 'banner3dMobileLayout', src: 'storefront', sec: 'campaigns', g: 'Immersive banner (2.5D/3D)', label: 'Mobile layout', desc: 'How the banner is composed on small screens.', c: 'select', lv: 'advanced', opts: [['stack', 'Stacked'], ['compact', 'Compact']] },

  // ---- Beans ------------------------------------------------------------
  { k: 'beans', src: 'storefront', sec: 'beans', g: 'Mascot', label: 'Beans mascot', desc: 'Show Beans on the storefront.', c: 'toggle', lv: 'basic' },
  { k: 'beansMobile', src: 'storefront', sec: 'beans', g: 'Mascot', label: 'Beans on mobile', desc: 'Show Beans on small screens too.', c: 'toggle', lv: 'basic' },
  { k: 'beansSize', src: 'storefront', sec: 'beans', g: 'Mascot', label: 'Beans size', desc: 'How big Beans appears, in pixels.', c: 'slider', lv: 'basic', min: 80, max: 240, step: 1 },
  { k: 'beansBottom', src: 'storefront', sec: 'beans', g: 'Mascot', label: 'Distance from bottom', desc: 'How far up from the bottom of the screen Beans sits, in pixels.', c: 'slider', lv: 'basic', min: 0, max: 300, step: 1 },
  { k: 'beansLeft', src: 'storefront', sec: 'beans', g: 'Mascot', label: 'Beans on the left', desc: 'Put Beans on the left side of the screen instead of the right.', c: 'toggle', lv: 'basic' },
  { k: 'beansIdleSeconds', src: 'storefront', sec: 'beans', g: 'Behavior', label: 'Idle time', desc: 'Seconds of no activity before Beans does something idle, like a speech bubble.', c: 'slider', lv: 'basic', min: 15, max: 180, step: 1 },
  { k: 'beansBubbleSeconds', src: 'storefront', sec: 'beans', g: 'Behavior', label: 'Bubble time', desc: 'How long a speech bubble stays visible, in seconds.', c: 'slider', lv: 'basic', min: 2, max: 30, step: 1 },
  { k: 'quotes', src: 'storefront', sec: 'beans', g: 'Behavior', label: 'Beans speech', desc: 'What Beans says in the speech bubble.', c: 'text', lv: 'basic' },

  // ---- Shopping Experience ----------------------------------------------
  { k: 'shopStickyPurchase', src: 'storefront', sec: 'shopping', g: 'Buying', label: 'Sticky purchase bar', desc: 'Keep a purchase bar pinned while shoppers scroll a product page.', c: 'toggle', lv: 'basic' },
  { k: 'shopNewSpotlight', src: 'storefront', sec: 'shopping', g: 'Buying', label: 'New spotlight', desc: 'Show the “Fresh from the pack” spotlight of newest products.', c: 'toggle', lv: 'basic' },
  { k: 'spotlightHeading', src: 'storefront', sec: 'shopping', g: 'Buying', label: 'Spotlight heading', desc: 'Heading above the newest-products spotlight.', c: 'text', lv: 'basic' },
  { k: 'shopRecommendationStyle', src: 'storefront', sec: 'shopping', g: 'Buying', label: 'Recommendation styling', desc: 'Restyle the “You may also like” recommendations in the DramaHusky voice.', c: 'toggle', lv: 'basic' },
  { k: 'shopSizeChart', src: 'storefront', sec: 'shopping', g: 'Buying', label: 'Size chart', desc: 'Show the Gildan 5000 size chart dialog on product pages.', c: 'toggle', lv: 'basic' },
  { k: 'welcome', src: 'storefront', sec: 'shopping', g: 'Welcome popup', label: 'Welcome popup', desc: 'Show the welcome popup to first-time visitors.', c: 'toggle', lv: 'basic' },
  { k: 'welcomeTitle', src: 'storefront', sec: 'shopping', g: 'Welcome popup', label: 'Welcome title', desc: 'Heading of the welcome popup.', c: 'text', lv: 'basic' },
  { k: 'welcomeText', src: 'storefront', sec: 'shopping', g: 'Welcome popup', label: 'Welcome text', desc: 'Body text of the welcome popup.', c: 'text', lv: 'basic' },
  { k: 'welcomeButton', src: 'storefront', sec: 'shopping', g: 'Welcome popup', label: 'Welcome button', desc: 'Text on the welcome popup’s button.', c: 'text', lv: 'basic' },
  { k: 'welcomeDelay', src: 'storefront', sec: 'shopping', g: 'Welcome popup', label: 'Welcome delay', desc: 'Seconds after the page loads before the welcome popup appears.', c: 'slider', lv: 'basic', min: 0, max: 60, step: 0.25 },
  { k: 'darkModeToggle', src: 'storefront', sec: 'shopping', g: 'Shop tools', label: 'Dark mode toggle', desc: 'Show the light/dark theme toggle for shoppers.', c: 'toggle', lv: 'basic' },
  { k: 'shopSearch', src: 'storefront', sec: 'shopping', g: 'Shop tools', label: 'Product search', desc: 'Enable the fuzzy product search modal.', c: 'toggle', lv: 'basic' },
  { k: 'shopGrid', src: 'storefront', sec: 'shopping', g: 'Shop tools', label: 'Grid switcher', desc: 'Let shoppers switch the product grid layout.', c: 'toggle', lv: 'basic' },
  { k: 'shopBadges', src: 'storefront', sec: 'shopping', g: 'Shop tools', label: 'SALE / NEW badges', desc: 'Show SALE and NEW badges on product cards.', c: 'toggle', lv: 'basic' },
  { k: 'backTop', src: 'storefront', sec: 'shopping', g: 'Shop tools', label: 'Back to top', desc: 'Show the back-to-top paw button.', c: 'toggle', lv: 'basic' },
  { k: 'cleanShopping', src: 'storefront', sec: 'shopping', g: 'Shop tools', label: 'Clean shopping', desc: 'Advanced: strip extra shopping UI for a cleaner storefront.', c: 'toggle', lv: 'advanced' },
  { k: 'roulette', src: 'storefront', sec: 'shopping', g: 'Legacy features', label: 'Roulette', desc: 'Roulette feature flag carried over from the original build. Its storefront effect is not documented; the setting is preserved as-is.', c: 'toggle', lv: 'advanced' },
  { k: 'wishlist', src: 'storefront', sec: 'shopping', g: 'Legacy features', label: 'Wishlist page', desc: 'Legacy toggle. The standalone wishlist page is not reachable in the current storefront (the original route was dead); the setting is preserved for compatibility.', c: 'toggle', lv: 'advanced' },
  { k: 'recentlyViewed', src: 'storefront', sec: 'shopping', g: 'Legacy features', label: 'Recently viewed', desc: 'Legacy toggle. Recently-viewed recording is disabled in the current storefront; the setting is preserved for compatibility.', c: 'toggle', lv: 'advanced' },
  { k: 'cart.enabled', src: 'storefront', sec: 'shopping', g: 'View Cart button', label: 'View Cart button', desc: 'Master switch for the custom View Cart button. When off, the native store cart control is used untouched.', c: 'toggle', lv: 'basic' },
  { k: 'cart.icon', src: 'storefront', sec: 'shopping', g: 'View Cart button', label: 'Cart icon', desc: 'Icon on the View Cart button.', c: 'select', lv: 'basic', opts: [['shopping-cart', 'Shopping cart'], ['shopping-bag', 'Shopping bag']] },
  { k: 'cart.shape', src: 'storefront', sec: 'shopping', g: 'View Cart button', label: 'Cart button shape', desc: 'Shape of the View Cart button.', c: 'select', lv: 'basic', opts: [['pill', 'Pill'], ['rounded', 'Rounded'], ['square', 'Square'], ['circle', 'Circle']] },
  { k: 'cart.size', src: 'storefront', sec: 'shopping', g: 'View Cart button', label: 'Cart button size', desc: 'Size of the View Cart button.', c: 'select', lv: 'basic', opts: [['small', 'Small'], ['medium', 'Medium'], ['large', 'Large']] },
  { k: 'cart.colors.background', src: 'storefront', sec: 'shopping', g: 'View Cart colors', label: 'Button background', desc: 'Background color of the View Cart button.', c: 'color', lv: 'basic' },
  { k: 'cart.colors.text', src: 'storefront', sec: 'shopping', g: 'View Cart colors', label: 'Button text', desc: 'Text color of the View Cart button.', c: 'color', lv: 'basic' },
  { k: 'cart.colors.border', src: 'storefront', sec: 'shopping', g: 'View Cart colors', label: 'Button border', desc: 'Border color of the View Cart button.', c: 'color', lv: 'basic' },
  { k: 'cart.colors.badgeBackground', src: 'storefront', sec: 'shopping', g: 'View Cart colors', label: 'Count badge background', desc: 'Background color of the cart count badge.', c: 'color', lv: 'basic' },
  { k: 'cart.colors.badgeText', src: 'storefront', sec: 'shopping', g: 'View Cart colors', label: 'Count badge text', desc: 'Text color of the cart count badge.', c: 'color', lv: 'basic' },
  { k: 'cart.typography.fontFamily', src: 'storefront', sec: 'shopping', g: 'View Cart text', label: 'Font family', desc: 'Font used on the View Cart button.', c: 'text', lv: 'advanced', ph: 'system-ui, sans-serif' },
  { k: 'cart.typography.fontSize', src: 'storefront', sec: 'shopping', g: 'View Cart text', label: 'Font size', desc: 'Font size of the View Cart button text, in pixels.', c: 'slider', lv: 'basic', min: 12, max: 24, step: 1 },
  { k: 'cart.typography.fontWeight', src: 'storefront', sec: 'shopping', g: 'View Cart text', label: 'Font weight', desc: 'How bold the View Cart button text is.', c: 'select', lv: 'advanced', opts: [['400', 'Regular (400)'], ['500', 'Medium (500)'], ['600', 'Semi-bold (600)'], ['700', 'Bold (700)'], ['800', 'Extra bold (800)'], ['900', 'Black (900)']] },
  { k: 'cart.counter.enabled', src: 'storefront', sec: 'shopping', g: 'View Cart counter', label: 'Show item count', desc: 'Show the number of items in the cart on the button.', c: 'toggle', lv: 'basic' },
  { k: 'cart.counter.style', src: 'storefront', sec: 'shopping', g: 'View Cart counter', label: 'Counter style', desc: 'How the item count is shown: a badge, plain text, or hidden.', c: 'select', lv: 'basic', opts: [['badge', 'Badge'], ['text', 'Text'], ['hidden', 'Hidden']] },
  { k: 'cart.modalCopy', src: 'storefront', sec: 'shopping', g: 'Empty-cart modal', label: 'Empty-cart message', desc: 'What the empty-cart modal says when a shopper opens an empty cart.', c: 'text', lv: 'basic' },
  { k: 'cart.modalBeans', src: 'storefront', sec: 'shopping', g: 'Empty-cart modal', label: 'Beans in the modal', desc: 'Show the official Beans artwork in the empty-cart modal.', c: 'toggle', lv: 'basic' },
  { k: 'cart.modalAnimation', src: 'storefront', sec: 'shopping', g: 'Empty-cart modal', label: 'Modal animation', desc: 'How the empty-cart modal appears.', c: 'select', lv: 'basic', opts: [['fade-scale', 'Fade + scale'], ['slide-up', 'Slide up'], ['none', 'None']] },
  { k: 'faq', src: 'storefront', sec: 'shopping', g: 'Extra pages', label: 'FAQ page text', desc: 'Content of the FAQ extra page. Leave empty to use the built-in starter text.', c: 'textarea', lv: 'basic' },
  { k: 'shipping', src: 'storefront', sec: 'shopping', g: 'Extra pages', label: 'Shipping page text', desc: 'Content of the Shipping extra page. Leave empty to use the built-in starter text.', c: 'textarea', lv: 'basic' },
  { k: 'blog', src: 'storefront', sec: 'shopping', g: 'Extra pages', label: 'Blog page text', desc: 'Content of the Blog extra page. Leave empty to use the built-in starter text.', c: 'textarea', lv: 'basic' },

  // ---- Favorites and Sharing --------------------------------------------
  { k: 'shopFavorites', src: 'storefront', sec: 'favorites', g: 'Favorites', label: 'Favorites', desc: 'Let shoppers favorite products with a heart overlay (saved in their browser).', c: 'toggle', lv: 'basic' },
  { k: 'shopShare', src: 'storefront', sec: 'favorites', g: 'Sharing', label: 'Share panel', desc: 'Show the share panel on products (Facebook, Pinterest, X, Instagram, copy link).', c: 'toggle', lv: 'basic' },
  { k: 'showViews', src: 'marketing', sec: 'favorites', g: 'Listing counters', label: 'Show view counts', desc: 'Show the view count on listings.', c: 'toggle', lv: 'basic' },
  { k: 'showFavorites', src: 'marketing', sec: 'favorites', g: 'Listing counters', label: 'Show favorite counts', desc: 'Show the favorite count on listings. Counts are net favorite-add minus favorite-remove events, not unique people.', c: 'toggle', lv: 'basic' },
  { k: 'showShares', src: 'marketing', sec: 'favorites', g: 'Listing counters', label: 'Show share counts', desc: 'Show the share count on listings. A share count means the share dialog was opened, not a confirmed post.', c: 'toggle', lv: 'basic' },
  { k: 'publicCounters', src: 'marketing', sec: 'favorites', g: 'Listing counters', label: 'Public counters', desc: 'Show listing counters to shoppers at all. When off, counters are recorded but not displayed.', c: 'toggle', lv: 'basic' },
  { k: 'hideZero', src: 'marketing', sec: 'favorites', g: 'Listing counters', label: 'Hide zero counts', desc: 'Hide a counter entirely until it has at least one event.', c: 'toggle', lv: 'basic' },
  { k: 'counterSize', src: 'marketing', sec: 'favorites', g: 'Listing counters', label: 'Counter text size', desc: 'Font size of the listing counters, in pixels.', c: 'slider', lv: 'basic', min: 10, max: 22, step: 1 },
  { k: 'counterColor', src: 'marketing', sec: 'favorites', g: 'Listing counters', label: 'Counter color', desc: 'Text color of the view and share counters.', c: 'color', lv: 'basic' },
  { k: 'favoriteColor', src: 'marketing', sec: 'favorites', g: 'Listing counters', label: 'Favorite color', desc: 'Color of the favorite count and heart.', c: 'color', lv: 'basic' },

  // ---- Marketing ----------------------------------------------------------
  { k: 'enabled', src: 'marketing', sec: 'marketing', g: 'Master switches', label: 'Marketing features', desc: 'Master switch for the marketing worker: popups, counters and event tracking. When off, the marketing script is empty and shopping is unaffected.', c: 'toggle', lv: 'basic' },
  { k: 'analytics', src: 'marketing', sec: 'marketing', g: 'Master switches', label: 'Engagement analytics', desc: 'Record views, favorites, shares, cart clicks and other engagement events into the analytics database.', c: 'toggle', lv: 'basic' },
  { k: 'exit', src: 'marketing', sec: 'marketing', g: 'Exit-intent popup', label: 'Exit-intent popup', desc: 'Show a popup when a shopper’s mouse heads for the browser chrome to leave.', c: 'toggle', lv: 'basic' },
  { k: 'headline', src: 'marketing', sec: 'marketing', g: 'Exit-intent popup', label: 'Exit headline', desc: 'Headline of the exit-intent popup.', c: 'text', lv: 'basic' },
  { k: 'message', src: 'marketing', sec: 'marketing', g: 'Exit-intent popup', label: 'Exit message', desc: 'Message of the exit-intent popup.', c: 'text', lv: 'basic' },
  { k: 'cta', src: 'marketing', sec: 'marketing', g: 'Exit-intent popup', label: 'Exit button text', desc: 'Text on the exit popup’s button.', c: 'text', lv: 'basic' },
  { k: 'target', src: 'marketing', sec: 'marketing', g: 'Exit-intent popup', label: 'Exit button link', desc: 'Where the exit popup button sends shoppers. Must be a path on this store, like /products.', c: 'text', lv: 'basic' },
  { k: 'exitMax', src: 'marketing', sec: 'marketing', g: 'Exit-intent popup', label: 'Max shows per shopper', desc: 'How many times the exit popup may appear for one shopper before it stops.', c: 'slider', lv: 'basic', min: 1, max: 10, step: 1 },
  { k: 'exitDays', src: 'marketing', sec: 'marketing', g: 'Exit-intent popup', label: 'Remember for (days)', desc: 'How many days the popup history is remembered in the shopper’s browser.', c: 'slider', lv: 'basic', min: 1, max: 90, step: 1 },
  { k: 'exitSeconds', src: 'marketing', sec: 'marketing', g: 'Exit-intent popup', label: 'Wait before showing (seconds)', desc: 'Minimum time on the page before the exit popup can appear.', c: 'slider', lv: 'basic', min: 5, max: 60, step: 1 },
  { k: 'beansSize', src: 'marketing', sec: 'marketing', g: 'Exit-intent popup', label: 'Beans size in popups', desc: 'Size of Beans in the marketing popups, in pixels.', c: 'slider', lv: 'basic', min: 45, max: 110, step: 1 },
  { k: 'email', src: 'marketing', sec: 'marketing', g: 'Email signup popup', label: 'Email signup popup', desc: 'Show the email signup popup after a delay. Signups go to Klaviyo when it is connected.', c: 'toggle', lv: 'basic' },
  { k: 'emailHeadline', src: 'marketing', sec: 'marketing', g: 'Email signup popup', label: 'Email headline', desc: 'Headline of the email signup popup.', c: 'text', lv: 'basic' },
  { k: 'emailMessage', src: 'marketing', sec: 'marketing', g: 'Email signup popup', label: 'Email message', desc: 'Message of the email signup popup.', c: 'text', lv: 'basic' },
  { k: 'delay', src: 'marketing', sec: 'marketing', g: 'Email signup popup', label: 'Show after (seconds)', desc: 'How long a shopper is on the page before the email popup appears.', c: 'slider', lv: 'basic', min: 15, max: 300, step: 5 },
  { k: 'privacy', src: 'marketing', sec: 'marketing', g: 'Email signup popup', label: 'Privacy page path', desc: 'Link to the privacy page shown near the signup form. Must be a path on this store.', c: 'text', lv: 'basic' },
  { k: 'organic', src: 'marketing', sec: 'marketing', g: 'Organic traffic', label: 'Organic traffic engine', desc: 'Enable the RSS feed (/ldd-marketing/feed.xml) and discovery page (/ldd-marketing/discover) for the product catalog below.', c: 'toggle', lv: 'basic' },
  { k: 'products', src: 'marketing', sec: 'marketing', g: 'Organic traffic', label: 'Product catalog (JSON)', desc: 'Catalog used by the feed and discovery page. A JSON array of title, url (/products/...), image (https://...), and description. Entries with a bad URL or image are skipped on save.', c: 'json', lv: 'advanced' },

  // ---- Performance --------------------------------------------------------
  { k: 'perfImages', src: 'storefront', sec: 'performance', g: 'Loading', label: 'Image optimization', desc: 'Lazy-load offscreen images and reserve their dimensions.', c: 'toggle', lv: 'basic' },
  { k: 'perfFonts', src: 'storefront', sec: 'performance', g: 'Loading', label: 'Font optimization', desc: 'Preconnect to font hosts and load fonts efficiently.', c: 'toggle', lv: 'basic' },
  { k: 'perfBeans', src: 'storefront', sec: 'performance', g: 'Effects', label: 'Beans effects', desc: 'Allow Beans animations and idle behavior. Turning this off keeps Beans static.', c: 'toggle', lv: 'basic' },
  { k: 'perfMobile', src: 'storefront', sec: 'performance', g: 'Effects', label: 'Mobile effects', desc: 'Allow decorative effects on mobile devices.', c: 'toggle', lv: 'basic' },
  { k: 'perfDOM', src: 'storefront', sec: 'performance', g: 'Effects', label: 'DOM effects', desc: 'Allow effects that watch the page structure (reveals and docks).', c: 'toggle', lv: 'basic' },
  { k: 'perfBackground', src: 'storefront', sec: 'performance', g: 'Effects', label: 'Background effects', desc: 'Allow animated background effects.', c: 'toggle', lv: 'basic' },
  { k: 'perfPrefetch', src: 'storefront', sec: 'performance', g: 'Loading', label: 'Link prefetch', desc: 'Prefetch safe public pages when shoppers hover links. Off by default.', c: 'toggle', lv: 'basic' },
  { k: 'perfMetrics', src: 'storefront', sec: 'performance', g: 'Diagnostics', label: 'Performance metrics', desc: 'Record load timing (LCP / CLS / TTFB) in the shopper’s browser for diagnostics.', c: 'toggle', lv: 'basic' },

  // ---- System -------------------------------------------------------------
  { k: 'enabled', src: 'storefront', sec: 'system', g: 'Master switch', label: 'Storefront enhancements', desc: 'Master switch. When off, the storefront is served without any DramaHusky enhancements — shoppers see the native store.', c: 'toggle', lv: 'basic' },
];

// Fields for one settings section, in definition order.
export function fieldsForSection(sectionId) {
  return FIELD_META.filter((f) => f.sec === sectionId);
}

// Grouped fields for one settings section: [[groupName, fields], ...]
// preserving first-seen group order.
export function groupedFieldsForSection(sectionId) {
  const groups = [];
  const byName = new Map();
  for (const f of fieldsForSection(sectionId)) {
    if (!byName.has(f.g)) { byName.set(f.g, []); groups.push([f.g, byName.get(f.g)]); }
    byName.get(f.g).push(f);
  }
  return groups;
}

// Unique (source, key) lookup for validation + search.
export const FIELD_BY_KEY = new Map(FIELD_META.map((f) => [`${f.src}:${f.k}`, f]));

// Sections that have editable settings (used by dirty-section tracking).
export const SETTINGS_SECTIONS = [...new Set(FIELD_META.map((f) => f.sec))];
