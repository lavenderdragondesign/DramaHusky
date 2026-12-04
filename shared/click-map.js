// shared/click-map.js — click-to-edit element → setting mapping.
//
// Single source of truth for which preview element maps to which
// storefront settings. Used by BOTH sides of the Live Design Studio:
//   * the in-preview bridge (storefront/src/preview-bridge.js) — matches a
//     clicked element and reports the component to the admin pane;
//   * the admin pane (admin/live-preview/) — labels the selection and
//     opens the right settings section.
//
// RULES
// - Entries are checked IN ORDER; the first entry whose selector matches
//   the clicked element (or any ancestor, via closest()) wins. Order is
//   most-specific first: countdown tiles and discount tiles before the
//   banner that contains them, the cart button before generic buttons,
//   Beans before the page chrome.
// - `keys` are storefront config keys (shared/config-schema.js). `cart.*`
//   entries use the shared/cart-schema.js namespace and are spelled
//   `cart.<key>` so the admin knows they live under config.cart.
// - Studio keys are spelled `<studio>.<path>` (typography.elements.*,
//   appearance.components.*, campaign.*, animation.surfaces.*). They are
//   informational — the pane routes by `component` via
//   CLICK_MAP_TO_APPEARANCE (appearance-schema.js) and the section's own
//   mapping; the keys are shown as the selection's status text.
// - Selectors only ever match elements the storefront itself renders
//   (its own injected clients + native MyDesigns markup). Nothing here
//   matches checkout/payment/account surfaces — preview never renders
//   those (storefront/src/preview.js returns 403 for them).
// - Banner selectors cover BOTH banner renders: the P0 flat banner
//   (.ldd-banner-message, .ldd-countdown, .ldd-discount-tile) and the
//   P1-C 2.5D/3D banner (.dh-b-announce, .dh-b-countdown, .dh-b-tile,
//   .dh-b-headline, .dh-b-bubble, .dh-b-beans), which is the default
//   when banner3dEnabled is true.

export const CLICK_MAP = [
  {
    component: 'countdown',
    label: 'Countdown',
    selectors: ['.ldd-countdown-tile', '.ldd-countdown', '.dh-b-ctile', '.dh-b-countdown'],
    keys: ['countdown', 'deadline', 'campaignTimerLabel', 'campaignClock', 'campaignClockText', 'campaignFontSize',
      'typography.elements.countdown-digits', 'typography.elements.countdown-labels',
      'appearance.components.countdown-tiles', 'campaign.countdown.*', 'animation.surfaces.banner.*'],
  },
  {
    component: 'discount-tile',
    label: 'Discount tile',
    selectors: ['.ldd-discount-tile', '.dh-b-tile'],
    keys: ['campaignDiscount', 'campaignDiscountLabel', 'campaignTile', 'campaignTileText',
      'typography.elements.discount-tile', 'appearance.components.badges', 'campaign.tile.*'],
  },
  {
    component: 'campaign-bubble',
    label: 'Campaign speech bubble',
    selectors: ['.ldd-campaign-bubble', '.dh-b-bubble'],
    keys: ['campaignBubble', 'campaignBubbleText',
      'typography.elements.beans-bubble', 'appearance.components.speech-bubbles', 'campaign.mascot.*'],
  },
  {
    component: 'campaign',
    label: 'Campaign headline',
    selectors: ['.ldd-campaign', '.dh-b-headline', '.dh-b-subtitle'],
    keys: ['campaignTitle', 'campaignSubtitle', 'campaignBg', 'campaignBg2', 'campaignText', 'campaignGlow',
      'typography.elements.promo-headline', 'typography.elements.promo-subtitle',
      'appearance.components.banners'],
  },
  {
    component: 'banner',
    label: 'Announcement banner',
    selectors: ['#ldd-banner', '.ldd-banner-message', '.dh-b-announce', '.dh-banner3d'],
    keys: ['banner', 'bannerHeight', 'bannerColor', 'bannerLink', 'message', 'bannerExtra', 'bannerRotation', 'banner3dEnabled', 'banner3dPreset',
      'appearance.components.banners', 'animation.surfaces.banner.*'],
  },
  {
    component: 'beans',
    label: 'Beans mascot',
    selectors: ['#ldd-v2 .dock', '#ldd-v2', '.ldd-beans', '[data-dh-beans]', '.dh-b-beans'],
    keys: ['beans', 'beansSize', 'beansBottom', 'beansLeft', 'beansIdleSeconds', 'beansBubbleSeconds', 'quotes', 'beansCinematic',
      'appearance.components.speech-bubbles', 'animation.surfaces.beans.*'],
  },
  {
    component: 'cart',
    label: 'View Cart button',
    selectors: ['#dh-view-cart', '[data-dh-cart-slot]'],
    keys: ['cart.enabled', 'cart.icon', 'cart.shape', 'cart.size', 'cart.colors', 'cart.typography', 'cart.counter', 'cart.modalCopy', 'cart.modalBeans', 'cart.modalAnimation',
      'appearance.components.buttons', 'animation.surfaces.cart.*'],
  },
  {
    component: 'welcome',
    label: 'Welcome popup',
    selectors: ['.ldd-welcome', '[data-dh-welcome]'],
    keys: ['welcome', 'welcomeTitle', 'welcomeText', 'welcomeButton', 'welcomeDelay',
      'typography.elements.popups', 'appearance.components.popups', 'animation.surfaces.popups.*'],
  },
  {
    component: 'product-card',
    label: 'Product card',
    selectors: ['a[href^="/products/"]', '[data-dh-product-card]', '.ldd-product-card'],
    keys: ['imageShape', 'imageGlow', 'neonTitleSize', 'neonBodySize', 'centerProductTitles', 'shockwave', 'shockwaveHeadline', 'shockwaveDiscountColor', 'shockwaveGlowColor',
      'typography.elements.product-title', 'typography.elements.product-description', 'typography.elements.product-price', 'typography.elements.badges', 'typography.elements.listing-stats',
      'appearance.components.product-cards', 'appearance.components.product-images', 'appearance.components.badges',
      'animation.surfaces.productCards.*'],
  },
  {
    component: 'search',
    label: 'Search',
    selectors: ['[data-dh-search]', '.ldd-search-btn', '.ldd-search-modal'],
    keys: ['shopSearch', 'appearance.components.navigation'],
  },
  {
    component: 'back-top',
    label: 'Back-to-top button',
    selectors: ['#ldd-back-top', '.ldd-back-top', '[data-dh-back-top]'],
    keys: ['backTop', 'appearance.components.buttons'],
  },
  {
    component: 'nav',
    label: 'Navigation',
    selectors: ['nav.ldd-dark-header', 'header nav', 'nav'],
    keys: ['neonButtons', 'neonButtonGap', 'neonButtonPadding', 'neonButtonRadius', 'neonButtonSize', 'neonPrimary', 'neonAccent',
      'typography.elements.navigation', 'appearance.components.navigation', 'animation.surfaces.navigation.*'],
  },
  {
    component: 'button',
    label: 'Button',
    selectors: ['button', 'a.ldd-button', '[role="button"]'],
    keys: ['neonButtons', 'neonButtonGlow', 'neonButtonGap', 'neonButtonPadding', 'neonButtonRadius', 'neonButtonSize', 'neonButtonDarkBg', 'neonButtonDarkText', 'neonButtonLightBg', 'neonButtonLightText',
      'typography.elements.buttons', 'appearance.components.buttons', 'animation.surfaces.buttons.*'],
  },
  {
    component: 'footer',
    label: 'Footer',
    selectors: ['footer', '.dh-footer'],
    keys: ['typography.elements.footer.*'],
  },
];

// Match a clicked element (or its ancestors) against the map.
// Returns { component, label, keys } or null when nothing matches.
// `el` must be an Element (or null); the function never throws.
export function matchClickTarget(el) {
  const hit = matchClickTargetElement(el);
  return hit ? { component: hit.component, label: hit.label, keys: hit.keys } : null;
}

// Same as matchClickTarget, but also returns the matched ancestor element
// (useful for highlighting the selected component in the preview).
export function matchClickTargetElement(el) {
  if (!el || typeof el.closest !== 'function') return null;
  for (const entry of CLICK_MAP) {
    for (const sel of entry.selectors) {
      let hit = null;
      try { hit = el.closest(sel); } catch { hit = null; }
      if (hit) return { component: entry.component, label: entry.label, keys: [...entry.keys], element: hit };
    }
  }
  return null;
}

export default CLICK_MAP;
