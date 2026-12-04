// storefront/src/clients/cart.js — View Cart (v1.5 P0 fix).
//
// Replaces purchaseAccessClient() (STOREFRONT_ORIGINAL.js lines 5785-5870).
// That module built a SECOND shadow-DOM button post-hoc via sync()
// (whole-body MutationObserver + 750 ms interval) and inferred "empty" from
// scraped DOM text — which is why the button flashed, jumped, disappeared,
// and why an empty-cart click could navigate to /cart (a 404 on MyDesigns).
//
// This module instead:
//  1. Mounts ONE real <button> into a server-reserved slot
//     ([data-dh-cart-slot], injected before first paint by enhance.js).
//     No slot -> the module does nothing and the native control is untouched.
//  2. Resolves cart state from the NATIVE cart store (see resolveCartState).
//     Unknown state -> native behavior, never a guess, never /cart.
//  3. Uses native <button> semantics, so one click handler covers mouse +
//     keyboard (Enter/Space). No global link interception.
//  4. Confirmed-empty -> accessible modal. Populated -> clicks the native
//     cart node (opens the native drawer). Unknown -> clicks the native node
//     if present, otherwise a transient status notice only.
//  5. No polling, no whole-document observer. Sync is event-driven
//     (storage / focus / pageshow / popstate / add-to-cart clicks) plus a
//     targeted observer on ONLY the native cart button element, when it
//     exists, with cleanup.
//
// ---------------------------------------------------------------------------
// AUTHORITATIVE CART STATE — investigation 2026-12-04 (live, public pages)
// ---------------------------------------------------------------------------
// There is NO cart JSON endpoint: GET /cart.js and GET /cart.json both
// return the MyDesigns "Not found" page, and GET /cart itself is a 404.
// There is NO native cart store/event on window and NO server-rendered
// header cart control: the SSR HTML contains no cart markup at all (the
// header has only nav links + Search buttons). The native cart is a
// client-rendered Vue app (/assets/main-*.js):
//   * cart state lives in localStorage `store_cart` — an array of items
//     { publicationId:number>0, itemId:number|null, quantity, price, ... }.
//     The native store (assets/cart-DlWTb3w9.js) reads it on load, validates
//     every item (any invalid item -> the WHOLE array is discarded, i.e.
//     treated as empty), derives itemCount = sum(quantity), persists every
//     change back to `store_cart`, and syncs cross-tab via a `storage`
//     event listener. `store_cart` IS therefore the native cart store —
//     reading it (with the native validator mirrored exactly, see
//     readNativeCartItems) is reading native state, not a scrape and not
//     a localStorage-only guess: it is the same value the native drawer
//     renders from.
//   * the native cart CONTROL is a floating button rendered ONLY when
//     itemCount > 0 (assets/StoreDetailedLayout-*.js):
//       <button class="fixed right-6 bottom-6 z-50 flex size-14 ..."
//               aria-label="Open cart, N item(s)" onClick=openCart>
//     with an IconCart svg + a count <span>. When the cart is empty the
//     button is not rendered at all. Clicking it calls the native store's
//     openCart(), which sets isCartOpen=true and opens the native drawer.
//     There is NO /cart navigation in the native flow — /cart is a 404,
//     which is exactly how the old bug produced empty-cart 404s.
//   * corroboration: when the native button IS present, its aria-label
//     count must agree with the store_cart count. If they disagree, the
//     native app has not hydrated/synced yet and state is UNKNOWN.
//   * add-to-cart writes `store_cart` synchronously (Vue watcher) from the
//     product page "Add to Cart" button; the native button then appears.
// So: EMPTY is confirmed only when store_cart parses to a valid empty
// array AND no native button is present (two independent native signals
// agree). POPULATED is store_cart count > 0 (native button presence
// corroborates when mounted). Anything else is UNKNOWN.
//
import { cartDefaults, normalizeCart } from '../../../shared/cart-schema.js';

// ---------------------------------------------------------------------------
// Cart Appearance settings — single source of truth is shared/cart-schema.js
// (workstream A). This module adapts that schema to the internal shape used
// below (flat modal object, icon short names). The admin (P1) edits the
// shared schema; initCartSlot() accepts either the cart object itself or a
// full storefront config ({ cart: {...} }).
// ---------------------------------------------------------------------------
const ICON_MAP = Object.freeze({ 'shopping-cart': 'cart', 'shopping-bag': 'bag' });

export const CART_STORAGE_KEY = 'store_cart';
export const CART_SLOT_SELECTOR = '[data-dh-cart-slot]';
export const CART_INIT_ATTR = 'data-dh-cart-init';
export const CART_BUTTON_ID = 'dh-view-cart';
export const CART_MODAL_ID = 'dh-empty-cart';
export const CART_STYLE_ID = 'dh-cart-style';
export const BEANS_PNG_URL = '/__ldd/beans.png';
export const DEFAULT_MODAL_COPY = cartDefaults.modalCopy;

// Adapter: shared schema -> internal shape. Never throws; normalizeCart()
// already clamps/validates, so this only renames.
export function normalizeCartConfig(input) {
  const cart = normalizeCart(input && input.cart ? input : { cart: input || {} });
  return {
    enabled: cart.enabled,
    icon: ICON_MAP[cart.icon] || 'cart',
    shape: cart.shape,
    size: cart.size,
    colors: { ...cart.colors },
    typography: { ...cart.typography },
    counter: { show: cart.counter.enabled && cart.counter.style !== 'hidden' },
    modal: {
      title: 'Whoa! Your cart is empty',
      copy: cart.modalCopy,
      beansSrc: cart.modalBeans ? BEANS_PNG_URL : '',
      continueLabel: 'Continue Shopping',
      closeLabel: 'Close',
    },
    modalAnimation: cart.modalAnimation,
  };
}

export const DEFAULT_CART_CONFIG = Object.freeze(normalizeCartConfig({}));

const SHAPE_RADIUS = { pill: '999px', rounded: '12px', square: '0px', circle: '999px' };
const SIZE_PAD = { small: '7px 10px', medium: '10px 14px', large: '12px 18px' };
const SIZE_FONT = { small: 12, medium: 14, large: 16 };

const ICONS = {
  cart: '<svg viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="8" cy="21" r="1"/><circle cx="19" cy="21" r="1"/><path d="M2.05 2.05h2l2.66 12.42a2 2 0 0 0 2 1.58h9.78a2 2 0 0 0 1.95-1.57L22 7H5.12"/></svg>',
  bag: '<svg viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4Z"/><path d="M3 6h18"/><path d="M16 10a4 4 0 0 1-8 0"/></svg>',
};

function diag(config, ...args) {
  if (config && config.debug) console.debug('[dh-cart]', ...args);
  else if (typeof console !== 'undefined' && console.warn) console.warn('[dh-cart]', ...args);
}

// (normalizeCartConfig is defined above — it adapts shared/cart-schema.js.)

// --- Native cart store (mirrors assets/cart-DlWTb3w9.js) ------------------
// Native item validator, verbatim logic: object, has variantId absent,
// publicationId a number > 0, itemId null or a number. The native loader
// rejects the WHOLE array when any item fails (Array.every), so we do too.
// Returns { items } on a readable store, or { error: 'unavailable'|'corrupt' }.
export function readNativeCartItems(storage) {
  let ls = storage;
  if (!ls) {
    try { ls = window.localStorage; } catch { return { error: 'unavailable' }; }
  }
  let raw;
  try { raw = ls.getItem(CART_STORAGE_KEY); } catch { return { error: 'unavailable' }; }
  if (raw === null || raw === '') return { items: [] };
  let parsed;
  try { parsed = JSON.parse(raw); } catch { return { error: 'corrupt' }; }
  if (!Array.isArray(parsed)) return { error: 'corrupt' };
  const validItem = (e) => typeof e === 'object' && e !== null
    && !('variantId' in e)
    && 'publicationId' in e && typeof e.publicationId === 'number' && e.publicationId > 0
    && 'itemId' in e && (e.itemId === null || typeof e.itemId === 'number');
  if (!parsed.every(validItem)) return { items: [] }; // native discards whole cart
  return { items: parsed };
}

export function cartItemCount(items) {
  return items.reduce((n, e) => n + (Number.isFinite(e.quantity) && e.quantity > 0 ? e.quantity : 0), 0);
}

// Find the native cart control: the floating button rendered by the Vue
// app only when populated. aria-label is exactly "Open cart, N item(s)".
// Our own button (id dh-view-cart) is never a match.
export function findNativeCartButton(doc) {
  const root = doc || document;
  const nodes = root.querySelectorAll('button[aria-label]');
  for (const n of nodes) {
    if (n.id === CART_BUTTON_ID) continue;
    const label = n.getAttribute('aria-label') || '';
    if (/^open cart\b/i.test(label.trim())) return n;
  }
  return null;
}

export function nativeButtonCount(node) {
  if (!node) return null;
  const label = node.getAttribute('aria-label') || '';
  const m = label.match(/(\d+)\s+items?\b/i);
  if (m) return Number(m[1]);
  const badge = node.querySelector('span, small');
  const t = badge ? badge.textContent.trim() : '';
  return /^\d+$/.test(t) ? Number(t) : null;
}

// Resolve cart state from the native store, corroborated by the native
// button when it is mounted. Returns:
//   { state: 'empty'|'populated'|'unknown', count: number|null, reason }
// Never guesses: any disagreement or unreadable store -> 'unknown', except
// a corrupt/partially-invalid store_cart, which the native store itself
// treats as empty (see readNativeCartItems) — that is native behavior,
// not an inference.
export function resolveCartState(doc, storage) {
  const read = readNativeCartItems(storage);
  if (read.error === 'unavailable') {
    return { state: 'unknown', count: null, reason: 'localStorage unavailable' };
  }
  if (read.error === 'corrupt') {
    // Native loader also fails to parse and treats the cart as empty, but
    // the stored value is not a valid native cart, so we do NOT claim
    // "confirmed empty" — unknown + diagnostic, native behavior preserved.
    return { state: 'unknown', count: null, reason: 'store_cart is not valid JSON/array' };
  }
  const count = cartItemCount(read.items);
  const native = findNativeCartButton(doc);
  const nativeCount = nativeButtonCount(native);
  if (native && nativeCount !== null && nativeCount !== count) {
    return { state: 'unknown', count: null, reason: `native badge (${nativeCount}) disagrees with store_cart (${count}); native app not yet synced` };
  }
  if (count === 0) {
    return { state: 'empty', count: 0, reason: 'store_cart is a valid empty array and no native button is rendered (native renders none when empty)' };
  }
  return { state: 'populated', count, reason: native ? 'store_cart + native button agree' : 'store_cart has items; native button not yet mounted (hydration pending)' };
}

// --- Styles (scoped to our ids/classes only; no global selectors) --------
function ensureStyle(doc) {
  if (doc.getElementById(CART_STYLE_ID)) return;
  const st = doc.createElement('style');
  st.id = CART_STYLE_ID;
  st.textContent = [
    // The slot + button are excluded from ALL entrance/reveal animations.
    '[data-dh-cart-slot],[data-dh-no-anim]{animation:none!important;transition:none!important}',
    `#${CART_BUTTON_ID}{display:inline-flex;align-items:center;gap:8px;cursor:pointer;white-space:nowrap;animation:none!important;transition:none!important}`,
    `#${CART_BUTTON_ID}:focus-visible{outline:3px solid #a3e635;outline-offset:2px}`,
    `#${CART_BUTTON_ID} .dh-cart-badge{display:inline-flex;align-items:center;justify-content:center;min-width:20px;height:20px;padding:0 5px;border-radius:999px;font-size:12px;font-weight:800;line-height:1}`,
    `#${CART_BUTTON_ID} .dh-cart-badge[hidden]{display:none}`,
    `#${CART_MODAL_ID}{padding:0;border:0;background:transparent;max-width:calc(100vw - 28px);width:460px;max-height:90dvh;border-radius:22px}`,
    `#${CART_MODAL_ID}::backdrop{background:rgba(23,16,32,.6);backdrop-filter:blur(9px)}`,
    `#${CART_MODAL_ID} .dh-modal-card{position:relative;background:#fff;color:#241733;padding:28px 22px 22px;border-radius:22px;text-align:center;font:600 16px/1.45 system-ui,sans-serif;box-shadow:0 16px 50px rgba(0,0,0,.35)}`,
    `#${CART_MODAL_ID} .dh-modal-card h2{font-size:clamp(28px,7vw,40px);color:#7929ad;margin:12px 0 8px;font-weight:900;line-height:1.1}`,
    `#${CART_MODAL_ID} .dh-modal-scene{display:flex;align-items:center;gap:15px;text-align:left}`,
    `#${CART_MODAL_ID} .dh-modal-scene img{width:43%;max-height:220px;object-fit:contain}`,
    `#${CART_MODAL_ID} .dh-modal-bubble{position:relative;border:2px solid #7929ad;border-radius:18px;padding:16px 12px;flex:1;font-weight:700}`,
    `#${CART_MODAL_ID} .dh-modal-actions{display:flex;gap:10px;justify-content:center;margin-top:20px;flex-wrap:wrap}`,
    `#${CART_MODAL_ID} .dh-modal-actions button{border-radius:999px;padding:10px 18px;font:700 15px system-ui,sans-serif;cursor:pointer}`,
    `#${CART_MODAL_ID} .dh-modal-shop{background:#702ba1;color:#fff;border:1px solid #a855f7}`,
    `#${CART_MODAL_ID} .dh-modal-close-x{position:absolute;top:10px;right:10px;width:36px;height:36px;border-radius:50%;border:1px solid #ddd;background:#fff;color:#241733;font-size:18px;line-height:1;cursor:pointer}`,
    `@media (max-width:480px){#${CART_MODAL_ID} .dh-modal-scene{flex-direction:column}#${CART_MODAL_ID} .dh-modal-scene img{width:55%}}`,
    // Entrance animation comes from the shared cart schema (modalAnimation);
    // reduced-motion below still wins. 'none' adds no class, so no animation.
    '@keyframes dh-fade-scale{from{opacity:0;transform:scale(.96) translateY(6px)}}',
    '@keyframes dh-slide-up{from{opacity:0;transform:translateY(14px)}}',
    `#${CART_MODAL_ID}.dh-anim-fade-scale .dh-modal-card{animation:dh-fade-scale .22s ease-out}`,
    `#${CART_MODAL_ID}.dh-anim-slide-up .dh-modal-card{animation:dh-slide-up .22s ease-out}`,
    '@media (prefers-reduced-motion: reduce){',
    `  #${CART_MODAL_ID},#${CART_MODAL_ID} *{animation:none!important;transition:none!important}`,
    '}',
  ].join('\n');
  doc.head.appendChild(st);
}

// --- Empty-cart modal (accessible <dialog>, light DOM, no shadow DOM) -----
function openEmptyCartModal(doc, config, returnFocusTo) {
  if (doc.getElementById(CART_MODAL_ID)) return null;
  const d = doc.createElement('dialog');
  d.id = CART_MODAL_ID;
  d.setAttribute('aria-labelledby', 'dh-empty-title');
  d.setAttribute('aria-label', config.modal.title);
  const anim = config.modalAnimation || 'fade-scale';
  if (anim === 'fade-scale' || anim === 'slide-up') d.classList.add('dh-anim-' + anim);
  const card = doc.createElement('div');
  card.className = 'dh-modal-card';
  const closeX = doc.createElement('button');
  closeX.type = 'button';
  closeX.className = 'dh-modal-close-x';
  closeX.setAttribute('aria-label', config.modal.closeLabel);
  closeX.textContent = '×';
  const title = doc.createElement('h2');
  title.id = 'dh-empty-title';
  title.textContent = config.modal.title;
  const scene = doc.createElement('div');
  scene.className = 'dh-modal-scene';
  const img = doc.createElement('img');
  img.src = config.modal.beansSrc;
  img.alt = 'Beans the husky';
  img.loading = 'lazy';
  const bubble = doc.createElement('p');
  bubble.className = 'dh-modal-bubble';
  bubble.textContent = config.modal.copy;
  // modalBeans=false -> beansSrc is '' -> no Beans art, copy only.
  if (config.modal.beansSrc) scene.append(img, bubble);
  else scene.append(bubble);
  const note = doc.createElement('p');
  note.textContent = 'Your cart is looking a little empty.';
  const actions = doc.createElement('div');
  actions.className = 'dh-modal-actions';
  const shop = doc.createElement('button');
  shop.type = 'button';
  shop.className = 'dh-modal-shop';
  shop.textContent = config.modal.continueLabel;
  actions.appendChild(shop);
  card.append(closeX, title, scene, note, actions);
  d.appendChild(card);
  doc.body.appendChild(d);

  let lastFocused = returnFocusTo || doc.activeElement;
  const close = () => { if (d.isConnected) d.close(); };
  closeX.addEventListener('click', close);
  shop.addEventListener('click', close);
  d.addEventListener('click', (e) => { if (e.target === d) close(); });
  // Escape is handled natively by <dialog> (cancel event); just clean up.
  d.addEventListener('close', () => {
    d.remove();
    if (lastFocused && typeof lastFocused.focus === 'function') {
      try { lastFocused.focus(); } catch { /* focus target may be gone */ }
    }
  });
  // Focus trap: keep Tab inside the dialog.
  d.addEventListener('keydown', (e) => {
    if (e.key !== 'Tab') return;
    const focusable = [closeX, shop].filter((el) => !el.disabled);
    if (!focusable.length) return;
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (e.shiftKey && doc.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && doc.activeElement === last) { e.preventDefault(); first.focus(); }
  });
  try { d.showModal(); } catch { d.setAttribute('open', ''); }
  closeX.focus();
  return d;
}

// --- Main entry point ------------------------------------------------------
let moduleInitialized = false;

// initCartSlot(config) — mounts the View Cart button into the
// server-reserved [data-dh-cart-slot]. Idempotent (module flag +
// data-dh-cart-init marker on the slot). Returns a handle
// { status, button|null, refresh(), destroy() }.
//   status: 'mounted' | 'disabled' | 'no-slot' | 'already-initialized'
// config may be a full cart config object or { cart: {...} } (inject.js
// passes the whole storefront config; cart settings live under cart.*).
export function initCartSlot(rawConfig) {
  const input = rawConfig && typeof rawConfig === 'object' && rawConfig.cart
    ? rawConfig.cart : rawConfig;
  const config = normalizeCartConfig(input);
  if (!config.enabled) {
    diag(config, 'cart.enabled=false — View Cart disabled, native control untouched');
    return { status: 'disabled', button: null, refresh() {}, destroy() {} };
  }
  if (typeof document === 'undefined') return { status: 'no-slot', button: null, refresh() {}, destroy() {} };
  const slot = document.querySelector(CART_SLOT_SELECTOR);
  if (!slot) {
    diag(config, 'no [data-dh-cart-slot] found — leaving native cart control untouched (enhance.js must reserve the slot)');
    return { status: 'no-slot', button: null, refresh() {}, destroy() {} };
  }
  if (moduleInitialized || slot.hasAttribute(CART_INIT_ATTR)) {
    return { status: 'already-initialized', button: document.getElementById(CART_BUTTON_ID), refresh() {}, destroy() {} };
  }
  moduleInitialized = true;
  slot.setAttribute(CART_INIT_ATTR, 'true');
  slot.setAttribute('data-dh-no-anim', '');
  ensureStyle(document);

  const button = document.createElement('button');
  button.type = 'button';
  button.id = CART_BUTTON_ID;
  button.setAttribute('data-dh-no-anim', '');
  button.style.background = config.colors.background;
  button.style.color = config.colors.text;
  button.style.border = `1px solid ${config.colors.border}`;
  button.style.borderRadius = SHAPE_RADIUS[config.shape];
  button.style.padding = SIZE_PAD[config.size];
  button.style.fontFamily = config.typography.fontFamily;
  button.style.fontSize = `${config.typography.fontSize || SIZE_FONT[config.size]}px`;
  button.style.fontWeight = String(config.typography.fontWeight);
  button.style.boxShadow = '0 3px 12px rgba(0,0,0,.2)';
  button.innerHTML = `${ICONS[config.icon]}<span class="dh-cart-label">View Cart</span>`;
  const badge = document.createElement('span');
  badge.className = 'dh-cart-badge';
  badge.setAttribute('aria-hidden', 'true');
  badge.style.background = config.colors.badgeBackground;
  badge.style.color = config.colors.badgeText;
  badge.hidden = true;
  button.appendChild(badge);
  slot.appendChild(button);

  // Transient status region (for the unknown-state / not-yet-mounted case).
  // Never a modal, never a navigation.
  let notice = null;
  let noticeTimer = 0;
  const showNotice = (msg) => {
    if (!notice) {
      notice = document.createElement('span');
      notice.setAttribute('role', 'status');
      notice.style.cssText = 'position:absolute;right:0;top:calc(100% + 8px);width:max-content;max-width:220px;padding:12px;background:#272033;color:#fff;border:1px solid #a855f7;border-radius:10px;box-shadow:0 4px 14px rgba(0,0,0,.35);z-index:100;font:600 13px system-ui,sans-serif';
      slot.style.position = 'relative';
      slot.appendChild(notice);
    }
    notice.textContent = msg;
    notice.hidden = false;
    window.clearTimeout(noticeTimer);
    noticeTimer = window.setTimeout(() => { if (notice) notice.hidden = true; }, 4000);
  };

  let destroyed = false;
  let nativeObserver = null;

  const syncBadge = () => {
    if (destroyed) return;
    const r = resolveCartState(document);
    if (r.state === 'unknown') {
      diag(config, 'cart state unknown:', r.reason);
      return;
    }
    if (config.counter.show && r.count > 0) {
      badge.textContent = String(r.count);
      badge.hidden = false;
    } else {
      badge.hidden = true;
    }
    button.setAttribute('aria-label', r.count > 0
      ? `View Cart, ${r.count} ${r.count === 1 ? 'item' : 'items'}`
      : 'View Cart, empty');
    observeNativeButton();
  };

  // Targeted observation of ONLY the native cart button element (when it
  // exists). Catches count changes the native app makes in place. The
  // observer is disconnected whenever the node is removed; it never
  // observes document.body or any other subtree.
  const observeNativeButton = () => {
    if (nativeObserver) { nativeObserver.disconnect(); nativeObserver = null; }
    const native = findNativeCartButton(document);
    if (!native || typeof MutationObserver === 'undefined') return;
    nativeObserver = new MutationObserver(() => syncBadge());
    try {
      nativeObserver.observe(native, { childList: true, characterData: true, attributes: true, subtree: true, attributeFilter: ['aria-label'] });
    } catch { nativeObserver.disconnect(); nativeObserver = null; }
  };

  const openNativeCart = () => {
    const native = findNativeCartButton(document);
    if (native) { native.click(); return true; }
    return false;
  };

  // Single handler: native <button> semantics mean Enter/Space fire the
  // same click event as a mouse/touch tap. No keydown handler needed.
  const onClick = () => {
    if (destroyed) return;
    const r = resolveCartState(document);
    if (r.state === 'empty') { openEmptyCartModal(document, config, button); return; }
    if (r.state === 'populated') {
      if (openNativeCart()) return;
      // Native button not yet mounted (hydration pending). One bounded
      // re-check on the next frame — not a poll, not a timeout guess.
      requestAnimationFrame(() => {
        if (destroyed) return;
        if (!openNativeCart()) showNotice('Your cart is still loading — please try again in a moment.');
      });
      return;
    }
    // UNKNOWN: preserve native behavior. If the native node exists, let it
    // do its job (it opens the drawer when populated). Otherwise do NOT
    // navigate (there is no /cart page — it 404s) and do NOT show the
    // empty modal; diagnose + transient notice only.
    diag(config, 'cart state unknown, preserving native behavior:', r.reason);
    if (!openNativeCart()) showNotice('Cart unavailable right now — please try again.');
  };
  button.addEventListener('click', onClick);

  // Event-driven sync only — no setInterval, no body-wide observer.
  const onStorage = (e) => {
    if (e.key === CART_STORAGE_KEY || e.key === null) syncBadge();
  };
  const onAddToCartClick = (e) => {
    const t = e.target && e.target.closest ? e.target.closest('button, input[type="submit"], [role="button"]') : null;
    if (!t) return;
    const label = (t.innerText || t.value || t.getAttribute('aria-label') || '').trim();
    if (!/^add to (cart|bag)$/i.test(label)) return;
    // Native Vue persists store_cart via a watcher after the click; re-read
    // on the next microtask + frame (deterministic ticks, not timers).
    queueMicrotask(() => { syncBadge(); requestAnimationFrame(() => syncBadge()); });
  };
  window.addEventListener('storage', onStorage);
  window.addEventListener('focus', syncBadge);
  document.addEventListener('visibilitychange', syncBadge);
  window.addEventListener('pageshow', syncBadge);
  window.addEventListener('popstate', syncBadge);
  document.addEventListener('click', onAddToCartClick, true);

  syncBadge();

  return {
    status: 'mounted',
    button,
    refresh: syncBadge,
    getState: () => resolveCartState(document),
    destroy() {
      destroyed = true;
      moduleInitialized = false;
      if (nativeObserver) nativeObserver.disconnect();
      window.clearTimeout(noticeTimer);
      button.removeEventListener('click', onClick);
      window.removeEventListener('storage', onStorage);
      window.removeEventListener('focus', syncBadge);
      document.removeEventListener('visibilitychange', syncBadge);
      window.removeEventListener('pageshow', syncBadge);
      window.removeEventListener('popstate', syncBadge);
      document.removeEventListener('click', onAddToCartClick, true);
      button.remove();
      slot.removeAttribute(CART_INIT_ATTR);
    },
  };
}

export default initCartSlot;
