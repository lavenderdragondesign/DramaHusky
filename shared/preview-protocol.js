// shared/preview-protocol.js — Live Design Studio message protocol.
//
// The preview iframe and the admin pane talk ONLY through postMessage,
// and ONLY with messages defined here. Both sides validate every message
// with validatePreviewMessage() and check event.origin === location.origin
// (same-origin framing: the admin shell and the preview are served by the
// same storefront worker) and event.source === the expected window.
//
// DIRECTION
//   admin -> preview (parent -> iframe):
//     dh-preview:apply       { draftVersion: number } — the admin has
//                            already stored the new draft server-side
//                            (POST /ldd-preview/session); the bridge
//                            reloads so the worker re-renders with it.
//     dh-preview:navigate    { path: string } — preview path, must be an
//                            enhanceable storefront path (see
//                            ALLOWED_PREVIEW_PATHS); the bridge navigates
//                            inside /ldd-preview/*.
//     dh-preview:theme       { theme: 'light' | 'dark' } — sets the
//                            isolated dark-mode preference and reloads.
//     dh-preview:replay      {} — restart CSS-driven animations in place
//                            (no reload).
//     dh-preview:cart-state  { state: 'empty' | 'populated' | 'unknown' }
//                            — simulated cart state (preview only; the
//                            real store_cart is never read or written).
//     dh-preview:edit-mode   { enabled: boolean } — arm/disarm click-to-edit.
//     dh-preview:ping        {} — liveness check.
//   preview -> admin (iframe -> parent):
//     dh-preview:ready       { path: string } — bridge booted.
//     dh-preview:navigated   { path: string } — preview navigated.
//     dh-preview:selected    { component, label, keys[] } — click-to-edit
//                            hit (see shared/click-map.js).
//     dh-preview:blocked     { kind, detail } — a real action was blocked
//                            in preview (analytics/cart/subscribe/checkout).
//     dh-preview:pong        { path: string } — reply to ping.
//     dh-preview:error       { message: string } — bridge-side failure.
//
// SECURITY
// - No message carries secrets, tokens or credentials. The preview
//   session token lives in an HttpOnly cookie (see storefront/src/preview.js)
//   and is never placed in a message or a URL.
// - Unknown types, wrong payload shapes and cross-origin messages are
//   dropped, never acted on. validatePreviewMessage() returns null for
//   anything it does not recognise.

export const PREVIEW_MESSAGE_TYPES = Object.freeze({
  // admin -> preview
  APPLY: 'dh-preview:apply',
  NAVIGATE: 'dh-preview:navigate',
  THEME: 'dh-preview:theme',
  REPLAY: 'dh-preview:replay',
  CART_STATE: 'dh-preview:cart-state',
  EDIT_MODE: 'dh-preview:edit-mode',
  PING: 'dh-preview:ping',
  // preview -> admin
  READY: 'dh-preview:ready',
  NAVIGATED: 'dh-preview:navigated',
  SELECTED: 'dh-preview:selected',
  BLOCKED: 'dh-preview:blocked',
  PONG: 'dh-preview:pong',
  ERROR: 'dh-preview:error',
});

// Paths the preview may render, mirroring the storefront enhancement
// allowlist (storefront/src/routes.js). Anything else is rejected by
// both the bridge (navigate) and the worker (preview route).
export const ALLOWED_PREVIEW_PATHS = Object.freeze([
  '/', '/products', '/collections', '/about', '/contact', '/faq', '/shipping', '/blog',
]);

export function isAllowedPreviewPath(path) {
  if (typeof path !== 'string') return false;
  const clean = path.split(/[?#]/)[0];
  if (clean === '/') return true;
  if (/^\/(products|collections)\/[^/]+\/?$/.test(clean)) return true;
  return ALLOWED_PREVIEW_PATHS.includes(clean);
}

const isPlainObject = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const isNonEmptyString = (v) => typeof v === 'string' && v.length > 0;

// Validate an inbound postMessage payload. Returns a normalised copy
// { type, ...payload } or null when the message is not a known, well-
// formed preview message. Never throws.
export function validatePreviewMessage(data) {
  if (!isPlainObject(data) || !isNonEmptyString(data.type)) return null;
  switch (data.type) {
    case PREVIEW_MESSAGE_TYPES.APPLY:
      return typeof data.draftVersion === 'number' && Number.isFinite(data.draftVersion)
        ? { type: data.type, draftVersion: data.draftVersion } : null;
    case PREVIEW_MESSAGE_TYPES.NAVIGATE:
      return isNonEmptyString(data.path) && isAllowedPreviewPath(data.path)
        ? { type: data.type, path: data.path } : null;
    case PREVIEW_MESSAGE_TYPES.THEME:
      return data.theme === 'light' || data.theme === 'dark'
        ? { type: data.type, theme: data.theme } : null;
    case PREVIEW_MESSAGE_TYPES.REPLAY:
    case PREVIEW_MESSAGE_TYPES.PING:
      return { type: data.type };
    case PREVIEW_MESSAGE_TYPES.CART_STATE:
      return ['empty', 'populated', 'unknown'].includes(data.state)
        ? { type: data.type, state: data.state } : null;
    case PREVIEW_MESSAGE_TYPES.EDIT_MODE:
      return typeof data.enabled === 'boolean'
        ? { type: data.type, enabled: data.enabled } : null;
    case PREVIEW_MESSAGE_TYPES.READY:
    case PREVIEW_MESSAGE_TYPES.NAVIGATED:
    case PREVIEW_MESSAGE_TYPES.PONG:
      return isNonEmptyString(data.path)
        ? { type: data.type, path: data.path } : null;
    case PREVIEW_MESSAGE_TYPES.SELECTED:
      return isNonEmptyString(data.component) && isNonEmptyString(data.label) && Array.isArray(data.keys)
        && data.keys.every((k) => typeof k === 'string')
        ? { type: data.type, component: data.component, label: data.label, keys: [...data.keys] } : null;
    case PREVIEW_MESSAGE_TYPES.BLOCKED:
      return isNonEmptyString(data.kind)
        ? { type: data.type, kind: data.kind, detail: typeof data.detail === 'string' ? data.detail : '' } : null;
    case PREVIEW_MESSAGE_TYPES.ERROR:
      return isNonEmptyString(data.message)
        ? { type: data.type, message: data.message } : null;
    default:
      return null;
  }
}
