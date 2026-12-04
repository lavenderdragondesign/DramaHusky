// storefront/src/clients/typography.js — Typography Studio storefront client.
// Loads only the font families/weights the draft actually uses (Google
// Fonts css2, WOFF2, font-display: swap) and injects the resolved
// typography CSS as one <style> tag.
//
// GATING: the defaults resolve to the original look, so injecting them
// would be a no-op at best and a restyle risk at worst (the `button`
// selector reaches every button). Only a state that differs from the
// defaults is delivered — opening the Studio never restyles the store.
// Never touches checkout/payment/account surfaces: the bundle only runs
// on allowlisted routes (enhance.js), and this client only adds a <link>
// and a <style> to <head>.
//
// Boot order (client-entry.js): LAST, after the main bundle loop, so the
// typography <style> is the last stylesheet in the document and wins
// equal-specificity ties against the banner's own <style> — the merge
// instruction's "typography wins because it sets the same properties
// last", applied to the banner as well as neon.

import {
  TYPOGRAPHY_DEFAULTS, normalizeTypography, diffTypography,
  collectSelectedFonts, buildFontCss2Url, typographyCssForStorefront, baseSizesFromConfig,
} from '../../../admin/src/sections/typography-schema.js';

export function typographyClient(c) {
  if (window.__dhTypography) return;
  window.__dhTypography = true;
  const state = normalizeTypography(c?.typography);
  if (diffTypography(state, TYPOGRAPHY_DEFAULTS).length === 0) return;
  const baseSizes = baseSizesFromConfig(c);
  const url = buildFontCss2Url(collectSelectedFonts(state, baseSizes));
  if (url) {
    const head = document.head || document.getElementsByTagName('head')[0];
    if (head && !document.querySelector('link[data-dh-typo-fonts]')) {
      const pre1 = document.createElement('link');
      pre1.rel = 'preconnect';
      pre1.href = 'https://fonts.googleapis.com';
      const pre2 = document.createElement('link');
      pre2.rel = 'preconnect';
      pre2.href = 'https://fonts.gstatic.com';
      pre2.crossOrigin = '';
      const link = document.createElement('link');
      link.rel = 'stylesheet';
      link.setAttribute('data-dh-typo-fonts', '');
      link.href = url;
      head.append(pre1, pre2, link);
    }
  }
  const css = typographyCssForStorefront(state, baseSizes);
  const style = document.createElement('style');
  style.id = 'dh-typography';
  style.textContent = css;
  (document.head || document.documentElement).appendChild(style);
}

export default typographyClient;
