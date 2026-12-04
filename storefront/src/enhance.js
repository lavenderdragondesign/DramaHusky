// storefront/src/enhance.js — HTMLRewriter enhancement pipeline.
// Ported from STOREFRONT_ORIGINAL.js line 2 (the enhancement branch).
//
// Body-append ordering (original): /ldd-marketing/client.js script FIRST,
// then the client bundle, then neon button styles, gallery scrollbar
// styles, and sizeChartClient when enabled. Transformed responses get
// `cache-control: private, no-store` and etag/last-modified stripped.
// Per-module kill switches are checked here (config flags), and safe mode
// bypasses enhancement entirely (handled in index.js).
//
// CLIENT BUNDLE (P0 integration): the browser clients are bundled by
// esbuild (src/client-entry.js) and INLINED here — the original's
// inlining model, no extra request. The old inject.js serialized each
// client via fn.toString(), which broke at runtime because esbuild does
// not inline module-level bindings (see client-entry.js). inject.js is
// retired; do not reintroduce .toString() serialization.
//   <script>window.__DH_CONFIG=<normalized config>;</script>
//   <script><CLIENT_BUNDLE_TEXT></script>   (</script escaped at build time)
//
// NOTE (live routing, unverified — ARCHITECTURE.md open question): the
// storefront injects /ldd-marketing/client.js but has no /ldd-marketing/*
// branch; how it is served live (separate worker route / route ordering)
// is unverified. This module keeps injecting the script tag exactly as the
// original does and does NOT assume a serving route.

import { CLIENT_BUNDLE_TEXT } from './client-bundle-text.js';
import { serializeForHtml } from '../../shared/security.js';

const MARKETING_CLIENT_TAG = '<script defer src="/ldd-marketing/client.js"></script>';

// Neon button + gallery scrollbar styles injected by the original line 2
// handler when neonButtons is on. Kept as the same style blocks (config
// values interpolated after normalize(), so they are hex/clamped).
export function neonButtonStyles(c) {
  if (!c.neonButtons) return '';
  return `<style id="ldd-size-help-match">html body :is(#dh-size-link#dh-size-link,.ldd-native-size-help.ldd-native-size-help):not([role="dialog"] *):not([aria-modal="true"] *){display:inline-flex!important;align-items:center!important;justify-content:center!important;text-align:center!important;width:145px!important;min-width:145px!important;max-width:145px!important;height:48px!important;min-height:48px!important;max-height:48px!important;flex:0 0 145px!important;padding:0 12px!important;box-sizing:border-box!important;font-size:14px!important;font-weight:600!important;line-height:1.2!important;background:var(--ldd-nav-bg)!important;background-image:none!important;color:var(--ldd-nav-text)!important;border:1px solid var(--ldd-nav-bg)!important;border-radius:9px!important;box-shadow:none!important;text-decoration:none!important}html body :is(#dh-size-link#dh-size-link,.ldd-native-size-help.ldd-native-size-help):not([role="dialog"] *):not([aria-modal="true"] *):is(:hover,:focus-visible){background:${c.neonAccent}!important;color:#111!important;border-color:${c.neonAccent}!important}</style>`
    + `<style id="ldd-solid-buttons-fix">html body :is(#dh-size-link,.ldd-polish-help,[data-testid="size-option"],#dh-size-link + button):not([role="dialog"] *):not([aria-modal="true"] *){background:var(--ldd-nav-bg)!important;background-image:none!important;color:var(--ldd-nav-text)!important;border:1px solid var(--ldd-nav-bg)!important;border-radius:9px!important;box-shadow:none!important}html body :is(#dh-size-link,.ldd-polish-help,#dh-size-link + button,[data-testid="size-option"]):is(:hover,:focus-visible,[aria-pressed="true"],[aria-selected="true"],[data-state="checked"],[data-state="on"]):not([role="dialog"] *){background:${c.neonAccent}!important;color:#171717!important;border-color:${c.neonAccent}!important}html body :is(#dh-size-link,.ldd-polish-help,#dh-size-link + button){min-width:130px!important;min-height:44px!important;font-size:14px!important;white-space:nowrap!important}</style>`
    + `<style id="ldd-uniform-header-nav">html{--ldd-nav-bg:${c.neonButtonLightBg};--ldd-nav-text:${c.neonButtonLightText};--ldd-nav-border:${c.neonButtonLightBorder}}html body :is(nav.ldd-dark-header,nav:has(button[aria-controls="store-collections-menu"])) :is(a[href="/"],a[href="/products"],a[href="/about"],a[href="/contact"],#ldd-extra-pages a,button[aria-controls="store-collections-menu"]):not(:has(img,picture)):not(#store-collections-menu *){display:inline-flex!important;align-items:center!important;justify-content:center!important;align-self:center!important;flex:0 0 auto!important;box-sizing:border-box!important;height:40px!important;min-height:40px!important;max-height:40px!important;padding:0 ${c.neonButtonPadding}px!important;margin:0 2px!important;gap:6px!important;background:var(--ldd-nav-bg)!important;color:var(--ldd-nav-text)!important;-webkit-text-fill-color:currentColor!important;border:1px solid var(--ldd-nav-border)!important;border-radius:min(${c.neonButtonRadius}px,12px)!important;font-size:${c.neonButtonSize}px!important;line-height:1!important;white-space:nowrap!important;text-decoration:none!important;transition:background-color .15s,color .15s!important}html body :is(nav.ldd-dark-header,nav:has(button[aria-controls="store-collections-menu"])) :is(a[href="/"],a[href="/products"],a[href="/about"],a[href="/contact"],#ldd-extra-pages a,button[aria-controls="store-collections-menu"]):not(:has(img,picture)):not(#store-collections-menu *):is(:hover,:focus-visible){background:${c.neonAccent}!important;color:#111!important;border-color:${c.neonAccent}!important}</style>`;
}

// Server-side cart-slot reservation (View Cart fix, v1.5).
// The slot <li data-dh-cart-slot> is injected as the LAST child of the SSR
// nav tools area (`div.ml-auto.hidden.items-center.gap-1.sm:flex` — the
// only server-rendered header tools area; live SSR has no cart control
// there at all), BEFORE first paint, so the View Cart button never shifts
// layout when it mounts. First match only; the handler matches on the
// full class set (order-insensitive) so a MyDesigns class reorder does not
// silently drop the slot.
// Skipped when the cart kill switch is off (cart.enabled=false) — then no
// slot exists and initCartSlot() leaves the native control untouched.
// Safe mode never reaches here (index.js bypasses enhancement entirely).
export const CART_SLOT_HTML = '<li data-dh-cart-slot style="display:inline-flex;align-items:center;min-width:132px;min-height:44px;list-style:none"></li>';
const TOOLS_DIV_CLASSES = ['ml-auto', 'hidden', 'items-center', 'gap-1', 'sm:flex'];

export function cartSlotHandler(config) {
  if (config?.cart?.enabled === false) return null;
  let done = false;
  return {
    element(el) {
      if (done) return;
      const cls = (el.getAttribute('class') || '').split(/\s+/);
      if (!TOOLS_DIV_CLASSES.every((k) => cls.includes(k))) return;
      done = true;
      // Append as LAST child: insert just before the closing </div>.
      el.onEndTag((endTag) => {
        endTag.before(CART_SLOT_HTML, { html: true });
      });
    },
  };
}

export function enhanceResponse(response, config) {
  const c = config;
  // Config + bundle, inlined at the end of <body> (original order:
  // marketing client.js first, then the client bundle, then neon styles).
  // serializeForHtml escapes `<` as \u003c so the config JSON cannot
  // terminate its own <script> tag.
  const bodyAppend =
    MARKETING_CLIENT_TAG +
    `<script>window.__DH_CONFIG=${serializeForHtml(c)};</script>` +
    `<script>${CLIENT_BUNDLE_TEXT}</script>` +
    neonButtonStyles(c);
  const headers = new Headers(response.headers);
  headers.set('cache-control', 'private, no-store');
  headers.delete('etag');
  headers.delete('last-modified');
  const rewriter = new HTMLRewriter().on('body', {
    element(el) {
      el.append(bodyAppend, { html: true });
    },
  });
  const slotHandler = cartSlotHandler(c);
  if (slotHandler) rewriter.on('div.ml-auto', slotHandler);
  return rewriter.transform(new Response(response.body, { status: response.status, headers }));
}

// Policy-page light-mode injection (original line 2): a small style block
// appended to <body> forcing readable light styling on policy pages.
export const POLICY_STYLE = '<style>body main,body [role=main]{color:#24212b!important}body main :is(p,h1,h2,h3,h4,li,span),body [role=main] :is(p,h1,h2,h3,h4,li,span){color:inherit!important}body main,body [role=main]{background:#fff!important;border-radius:12px}body main a,body [role=main] a{color:#6530a8!important}</style>';

export function enhancePolicyPage(response) {
  return new HTMLRewriter().on('body', { element(el) { el.append(POLICY_STYLE, { html: true }); } }).transform(response);
}
