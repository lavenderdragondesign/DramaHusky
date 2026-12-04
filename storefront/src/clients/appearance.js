// storefront/src/clients/appearance.js — Appearance Studio storefront client.
// Injects the resolved appearance CSS as one <style> tag.
//
// appearanceCssForStorefront() only emits rules for fields the Studio
// actually set (a component override or a global token) — legacy-sourced
// values are already rendered by the existing clients, and a component
// with nothing set emits no rules at all. Opening the Studio never
// restyles the store. Declarations use !important (see the schema): the
// Studio is the top layer, and the banner client sets countdown-tile
// styles inline (flat banner) and via its own <style> block (2.5D
// banner) — without it an explicit override would silently lose.
// Never touches checkout/payment/account surfaces: the bundle only runs
// on allowlisted routes (enhance.js), and the selectors are scoped to
// storefront components (buttons are scoped to <main>, so the header
// cart button and neon-styled header nav are untouched).

import { appearanceCssForStorefront } from '../../../admin/src/sections/appearance-schema.js';

export function appearanceClient(c) {
  if (window.__dhAppearance) return;
  window.__dhAppearance = true;
  const css = appearanceCssForStorefront(c?.appearance, c);
  if (!css) return;
  const style = document.createElement('style');
  style.id = 'dh-appearance';
  style.textContent = css;
  (document.head || document.documentElement).appendChild(style);
}

export default appearanceClient;
