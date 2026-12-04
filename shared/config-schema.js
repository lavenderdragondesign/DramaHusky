// shared/config-schema.js — single source of truth for config.
// Storefront: 99 defaults, EXACT key names/defaults from STOREFRONT_ORIGINAL.js
// line 3 (LDD ULTRA v6.4.84). Marketing: defaults from MARKETING_ORIGINAL.js
// `base` (see note in marketingDefaults — the source has 26 keys, not the 33
// claimed in STATUS.md §Marketing; see docs/PARITY.md).
// config/*.defaults.json are GENERATED from this file — never hand-edit them.
// Run: node config/generate-defaults.js
//
// P1-C (2026-12-04): +20 banner3d.* keys (shared/banner-presets.js) for the
// immersive 2.5D/3D banner + Campaign Studio controls. Schema is now 148 keys
// (99 snapshot + 29 live-only + 20 banner3d).
//
// P1 integration (2026-12-04): +4 nested studio namespaces (Typography,
// Appearance, Campaign, Animation). Schema is now 152 top-level keys
// (148 + 4). Each studio's defaults + normalize live in its own schema
// file under admin/src/sections/; this file only wires them in.

import { BANNER3D_DEFAULTS, normalizeBanner3d } from './banner-presets.js';
import { TYPOGRAPHY_DEFAULTS, normalizeTypography } from '../admin/src/sections/typography-schema.js';
import { APPEARANCE_DEFAULTS, normalizeAppearance } from '../admin/src/sections/appearance-schema.js';
import { CAMPAIGN_DEFAULTS, validateCampaignObject } from '../admin/src/sections/campaign-schema.js';
import { ANIMATION_DEFAULTS, normalizeAnimation } from '../admin/src/sections/animation-schema.js';

// Deep clone for nested studio defaults (the shared defaults object must
// never be mutated by a caller holding a reference to a studio default).
const deepClone = (v) => JSON.parse(JSON.stringify(v));

export const CONFIG_VERSION = 649;

export const storefrontDefaults = {cleanShopping:true,"v649ButtonsMigrated":false,"neonButtons":true,"neonButtonGlow":true,"neonButtonGap":16,"neonButtonPadding":10,"neonButtonRadius":999,"neonButtonSize":16,"neonButtonDarkText":"#C084FC","neonButtonDarkBorder":"#A855F7","neonButtonDarkBg":"#292333","neonButtonLightText":"#6530A8","neonButtonLightBorder":"#7C3AED","neonButtonLightBg":"#FFFFFF",bannerHeight:150,neonHarmony:true,centerProductOptions:true,neonPrimary:"#C084FC",neonAccent:"#C6FF00",neonBody:"#E9D5FF",neonHeadingSize:24,neonTitleSize:22,neonBodySize:16,neonLinkSize:16,shockwaveDiscountColor:"#E0A0FF",shockwaveGlowColor:"#B65CFF",shockwaveGlowLevel:55,shockwaveGlowDuration:"5",centerProductTitles:true,shockwave:true,shockwaveFrom:"STARTING AT",shockwaveHeadline:"CYBER MONDAY SALE",shockwaveSlogan:"HALF THE PRICE. ALL THE DRAMA.",shopStickyPurchase:true,shopNewSpotlight:true,spotlightHeading:"FRESH FROM THE PACK",spotlightHeadingSize:24,shopRecommendationStyle:true,shopSizeChart:true,darkModeToggle:true,shopFavorites:true,shopSearch:true,shopGrid:true,shopBadges:true,shopShare:true,perfImages:true,perfFonts:true,perfBeans:true,perfMobile:true,perfDOM:true,perfBackground:true,perfPrefetch:false,perfMetrics:true,enabled:false,sourceCodeFont:true,beans:true,beansMobile:true,beansSize:145,beansBottom:90,beansLeft:false,beansIdleSeconds:45,beansBubbleSeconds:7,quotes:'I shed, therefore I am.',accent:'#9333ea',secondary:'#baff39',imageShape:'circle',imageGlow:false,holographic:false,aurora:false,v5ShapeMigrated:true,v51Migrated:true,v53Migrated:true,welcome:false,welcomeTitle:'Welcome to the chaos.',welcomeText:'I’m Beans. I run this place. The humans just pay the bills.',welcomeButton:'ENTER THE CHAOS →',welcomeDelay:0.25,backTop:true,nativeIcons:true,bannerRotation:5,bannerExtra:'',bannerLink:'',bannerColor:'#241733',banner:false,message:'Welcome to DramaHusky!',countdown:false,campaignBubble:false,campaignBubbleText:'Fine. Buy two. I need more treats.',campaignTitle:'',campaignSubtitle:'',campaignDiscount:'',campaignDiscountLabel:'OFF',deadline:'',roulette:false,wishlist:false,recentlyViewed:false,faq:'',shipping:'',blog:'',"beansCinematic":true,"productSlide":true,"shockBg":"#254D35","shockBg2":"#07160E","shockBorder":"#D64B55","shockPrice":"#A9E6BC","shockHead":"#FFF4D6","shockFootBg":"#A52232","shockFootText":"#FFFFFF","shockSaveBg":"#F4D38A","shockSaveText":"#172519","shockOld":"#FFF4D6","shockTheme":"auto","siteTheme":"christmas","themeSnapshot":"{\"neonPrimary\":\"#ffffff\",\"neonAccent\":\"#acdb00\",\"neonBody\":\"#ffffff\",\"neonButtonDarkBg\":\"#7029A4\",\"neonButtonLightBg\":\"#7029A4\",\"neonButtonDarkText\":\"#FFFFFF\",\"neonButtonLightText\":\"#FFFFFF\",\"neonButtonDarkBorder\":\"#7029A4\",\"neonButtonLightBorder\":\"#7029A4\",\"accent\":\"#000000\",\"secondary\":\"#080808\",\"bannerColor\":\"#000000\",\"campaignBg\":\"#102B1C\",\"campaignBg2\":\"#07160E\",\"campaignText\":\"#FFF4D6\",\"campaignGlow\":\"#FFD166\",\"campaignTile\":\"#B91C1C\",\"campaignTileText\":\"#FFFFFF\",\"campaignClock\":\"#254D35\",\"campaignClockText\":\"#FFFFFF\",\"campaignTitle\":\"MERRY & BRIGHT SALE\",\"campaignSubtitle\":\"\",\"shockwaveHeadline\":\"CYBER MONDAY SALE\",\"shockwaveDiscountColor\":\"#E0A0FF\",\"shockwaveGlowColor\":\"#84db00\",\"siteTheme\":\"original\",\"siteDark\":\"#102B1C\",\"siteSurface\":\"#193D29\",\"siteLight\":\"#FFF8EB\",\"siteInk\":\"#183C28\"}","siteDark":"#102B1C","siteSurface":"#193D29","siteLight":"#FFF8EB","siteInk":"#183C28","campaignBg":"#102B1C","campaignBg2":"#07160E","campaignText":"#FFF4D6","campaignGlow":"#FFD166","campaignTile":"#B91C1C","campaignTileText":"#FFFFFF","campaignClock":"#254D35","campaignClockText":"#FFFFFF","campaignTimerLabel":"SALE ENDS IN","campaignFontSize":48,...BANNER3D_DEFAULTS,
  // P1 studios (merged 2026-12-04 — see each studio's MERGE_INSTRUCTIONS).
  // Deep-cloned: the defaults object must never be mutated.
  typography: deepClone(TYPOGRAPHY_DEFAULTS),
  appearance: deepClone(APPEARANCE_DEFAULTS),
  campaign: deepClone(CAMPAIGN_DEFAULTS),
  animation: deepClone(ANIMATION_DEFAULTS)};

// Back-compat alias (original name).
export const defaults = storefrontDefaults;

export const starterPages = {"faq": "FREQUENTLY ASKED QUESTIONS\n\nWelcome to the chaos!\n\nWHAT IS DRAMAHUSKY?\nFunny husky apparel from LavenderDragonDesign, celebrating Siberian Huskies and their dramatic personalities.\n\nWHO IS BEANS?\nOur official mascot and self-appointed Chief Drama Officer.\n\nARE PRODUCTS MADE TO ORDER?\nYes. Our apparel is printed to order by 240 Express.\n\nHOW DO I CHOOSE MY SIZE?\nReview the product sizing information before ordering.\n\nCAN I CHANGE MY ORDER?\nContact us promptly. Changes may not be possible once production begins.\n\nRETURNS AND EXCHANGES\nWe generally do not accept returns for incorrect size or changes of mind, subject to applicable consumer rights. Contact us with your order number and photos if an item arrives damaged or incorrect.\n\nAI DISCLOSURE\nDesigns and mockups may be created with AI assistance under our creative direction, then edited and finalized by us.", "shipping": "SHIPPING & DELIVERY\n\nFrom our pack to yours.\n\nPRINTED & FULFILLED BY 240 EXPRESS\nEvery shirt is made to order by our fulfillment partner, 240 Express.\n\nPRODUCTION & TRACKING\nProduction times vary with availability and demand. Shipping options and costs are shown at checkout where available. Tracking is provided when available.\n\nHOLIDAY ORDERS\nOrder early. Delivery estimates are not guaranteed.\n\nSHIPPING ADDRESS\nDouble-check your address before ordering. Changes may not be possible once production begins.\n\nDAMAGED OR INCORRECT ITEMS\nContact DramaHusky with your order number and clear photographs so we can help resolve the issue.\n\nDesigned by DramaHusky. A brand from LavenderDragonDesign. Printed and fulfilled by 240 Express.", "blog": "THE DAILY DRAMA\n\nPowered by attitude, fueled by treats.\n\nWELCOME TO THE CHAOS\nEvery husky owner knows the truth: you don't own a husky. A husky owns you. DramaHusky turns the howling, side-eye and endless shedding into funny apparel.\n\nMEET BEANS\nOur Chief Drama Officer supervises humans, demands snacks and takes credit for everyone else's work.\n\n5 SIGNS YOUR HUSKY RUNS YOUR HOUSE\n1. You apologize when dinner is late.\n2. Your furniture is covered in fur.\n3. Every command becomes a negotiation.\n4. Your neighbors recognize your dog's voice.\n5. You buy treats before buying things for yourself.\n\nJOIN THE PACK\nStay dramatic. Stay fluffy. DramaHusky is a brand from LavenderDragonDesign."};

// NOTE — marketing key count: STATUS.md §Marketing and ARCHITECTURE.md say
// "33 keys", but MARKETING_ORIGINAL.js `base` as supplied contains exactly
// 26 keys (counted 2026-12-04 from the source). The source is authoritative:
// this schema carries the 26 real keys. Do NOT invent 7 extra keys to reach 33.
// See docs/PARITY.md ("Marketing key-count correction").
export const marketingDefaults = {enabled:false,analytics:false,publicCounters:true,showViews:true,showFavorites:true,showShares:true,hideZero:false,counterSize:16,counterColor:"#a855f7",favoriteColor:"#ec4899",exit:false,email:false,organic:false,exitMax:3,exitDays:15,exitSeconds:10,beansSize:80,headline:'Something catch your eye?',message:'Explore our latest husky tees.',cta:'Browse new arrivals',target:'/products',emailHeadline:'JOIN THE DRAMA PACK',emailMessage:'New shirts, exclusive deals and husky attitude.',delay:35,privacy:'/privacy-policy',products:[]};

const HEX6 = /^#[0-9a-f]{6}$/i;
const clamp = (v, lo, hi, fallback) => Number.isFinite(v) ? Math.max(lo, Math.min(hi, v)) : fallback;

// normalize() — ported from STOREFRONT_ORIGINAL.js line 9, rule for rule.
// Migration one-shots preserved: v51 (imageShape -> circle), v53
// (welcomeDelay -> 0.25), v649 (old purple button colors rewritten).
export function normalize(input) {
  const c = { ...storefrontDefaults };
  for (const k in c) if (typeof input?.[k] === typeof c[k]) c[k] = input[k];
  // QUIRK (v53, preserved — do NOT "fix" silently): when an old saved config
  // has v53Migrated !== true, a saved welcomeDelay is discarded and reset to
  // 0.25 on first load, even if the saved value was a deliberate choice.
  // Flagged here per ARCHITECTURE.md principle 3; changing it needs Pete's call.
  if (input?.v53Migrated !== true) c.welcomeDelay = 0.25;
  if (input?.v51Migrated !== true) { c.imageShape = 'circle'; }
  for (const [k, a, b] of [['beansSize', 80, 240], ['beansBottom', 0, 300], ['beansIdleSeconds', 15, 180], ['beansBubbleSeconds', 2, 30], ['welcomeDelay', 0, 60], ['bannerRotation', 2, 60], ['bannerHeight', 100, 160]])
    c[k] = Number.isFinite(c[k]) ? Math.max(a, Math.min(b, c[k])) : storefrontDefaults[k];
  for (const k of ['accent', 'secondary', 'bannerColor']) if (!HEX6.test(c[k])) c[k] = storefrontDefaults[k];
  if (!['original', 'circle', 'rounded', 'square', 'teardrop'].includes(c.imageShape)) c.imageShape = 'original';
  for (const k of ['faq', 'shipping', 'blog']) if (!c[k].trim()) c[k] = starterPages[k];
  for (const k of ['shockwaveHeadline', 'shockwaveFrom', 'shockwaveSlogan']) c[k] = c[k].slice(0, 100);
  c.shockwaveGlowLevel = Math.max(0, Math.min(100, Number.isFinite(c.shockwaveGlowLevel) ? c.shockwaveGlowLevel : 55));
  if (!HEX6.test(c.shockwaveDiscountColor)) c.shockwaveDiscountColor = storefrontDefaults.shockwaveDiscountColor;
  if (!HEX6.test(c.shockwaveGlowColor)) c.shockwaveGlowColor = storefrontDefaults.shockwaveGlowColor;
  if (!['0', '1', '3', '5', '10', 'always'].includes(c.shockwaveGlowDuration)) c.shockwaveGlowDuration = '5';
  for (const k of ['neonPrimary', 'neonAccent', 'neonBody']) if (!HEX6.test(c[k])) c[k] = storefrontDefaults[k];
  for (const [k, a, b] of [['neonHeadingSize', 14, 36], ['neonTitleSize', 14, 32], ['neonBodySize', 12, 24], ['neonLinkSize', 12, 24]])
    c[k] = Number.isFinite(c[k]) ? Math.round(Math.max(a, Math.min(b, c[k]))) : storefrontDefaults[k];
  for (const k of Object.keys(storefrontDefaults).filter(k => /^neonButton(?:Dark|Light)/.test(k))) if (!HEX6.test(c[k])) c[k] = storefrontDefaults[k];
  for (const [k, a, b] of [['neonButtonGap', 16, 32], ['neonButtonPadding', 6, 20], ['neonButtonRadius', 0, 999], ['neonButtonSize', 12, 24]])
    c[k] = Number.isFinite(c[k]) ? Math.round(Math.max(a, Math.min(b, c[k]))) : storefrontDefaults[k];
  if (input?.v649ButtonsMigrated !== true) {
    for (const [k, old, val] of [['neonButtonDarkBg', '#292333', '#7029A4'], ['neonButtonLightBg', '#FFFFFF', '#7029A4'], ['neonButtonDarkText', '#C084FC', '#FFFFFF'], ['neonButtonLightText', '#6530A8', '#FFFFFF'], ['neonButtonDarkBorder', '#A855F7', '#7029A4'], ['neonButtonLightBorder', '#7C3AED', '#7029A4']])
      if (c[k].toUpperCase() === old.toUpperCase()) c[k] = val;
    c.v649ButtonsMigrated = true;
  }
  // LIVE-ONLY KEYS (verified 2026-12-04 from the live KV config — not in the
  // snapshot's 99 defaults; the live worker evidently passes them through).
  // They are first-class schema keys here so a migration through normalize()
  // cannot drop live Christmas/campaign theme settings. Defaults = live values.
  for (const k of ['shockBg','shockBg2','shockBorder','shockPrice','shockHead','shockFootBg','shockFootText','shockSaveBg','shockSaveText','shockOld','siteDark','siteSurface','siteLight','siteInk','campaignBg','campaignBg2','campaignText','campaignGlow','campaignTile','campaignTileText','campaignClock','campaignClockText']) if (!HEX6.test(c[k])) c[k] = storefrontDefaults[k];
  c.campaignFontSize = Number.isFinite(c.campaignFontSize) ? Math.max(16, Math.min(120, Math.round(c.campaignFontSize))) : storefrontDefaults.campaignFontSize;
  for (const k of ['shockTheme','siteTheme']) if (typeof c[k] !== 'string') c[k] = storefrontDefaults[k]; else c[k] = c[k].slice(0, 40);
  if (typeof c.themeSnapshot !== 'string') c.themeSnapshot = storefrontDefaults.themeSnapshot; else c.themeSnapshot = c.themeSnapshot.slice(0, 10000);
  if (typeof c.campaignTimerLabel !== 'string') c.campaignTimerLabel = storefrontDefaults.campaignTimerLabel; else c.campaignTimerLabel = c.campaignTimerLabel.slice(0, 60);
  c.spotlightHeading = c.spotlightHeading.slice(0, 100);
  c.spotlightHeadingSize = Math.max(16, Math.min(36, Number.isFinite(c.spotlightHeadingSize) ? c.spotlightHeadingSize : 24));
  // P1-C: banner3d.* Campaign Studio controls (shared/banner-presets.js).
  normalizeBanner3d(c);
  // P1 studios (merged 2026-12-04): Typography, Appearance, Campaign,
  // Animation. Each normalize is lenient (bad/missing input -> defaults)
  // and never throws, so a bad studio value can never break a save.
  c.typography = normalizeTypography(input?.typography);
  c.appearance = normalizeAppearance(input?.appearance);
  c.campaign = validateCampaignObject(input?.campaign).checked;
  c.animation = normalizeAnimation(input?.animation);
  return c;
}

// Marketing normalize() — ported from MARKETING_ORIGINAL.js normalize().
// Kept here so the marketing worker imports the same single source of truth.
const marketingPath = x => typeof x === 'string' && /^\/(?!\/)[a-zA-Z0-9/_?&=.%+-]*$/.test(x) ? x : '/products';
export function normalizeMarketing(x) {
  let c = { ...marketingDefaults };
  for (let k in marketingDefaults) if (typeof x?.[k] === typeof marketingDefaults[k]) c[k] = x[k];
  for (let k of ['headline', 'message', 'cta', 'emailHeadline', 'emailMessage']) c[k] = c[k].slice(0, 300);
  for (const [k, lo, hi] of [['exitMax', 1, 10], ['exitDays', 1, 90], ['exitSeconds', 5, 60], ['beansSize', 45, 110]])
    c[k] = Math.max(lo, Math.min(hi, Math.round(Number(c[k]) || marketingDefaults[k])));
  for (const [k, old] of [['headline', 'WAIT, HUMAN!'], ['message', 'Leaving without a shirt? The disrespect is unreal.'], ['cta', 'SHOW ME THE SHIRTS']]) if (c[k] === old) c[k] = marketingDefaults[k];
  c.counterSize = Math.max(10, Math.min(22, Number(c.counterSize) || 13));
  for (const k of ['counterColor', 'favoriteColor']) if (!HEX6.test(c[k])) c[k] = marketingDefaults[k];
  c.target = marketingPath(c.target);
  c.privacy = marketingPath(c.privacy);
  c.delay = Math.max(15, Math.min(300, Number(c.delay) || 35));
  c.products = Array.isArray(c.products) ? c.products.slice(0, 500).filter(p => p && typeof p.title === 'string' && typeof p.url === 'string' && marketingPath(p.url).startsWith('/products/') && /^https:\/\//i.test(p.image || '')).map(p => ({ title: p.title.slice(0, 200), url: marketingPath(p.url), image: p.image.slice(0, 2000), description: String(p.description || '').slice(0, 500) })) : [];
  return c;
}

export { clamp };
