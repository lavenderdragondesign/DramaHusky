// shared/cart-schema.js — Cart Appearance settings (`cart.*` namespace).
// NEW in v1.8 (View Cart fix, ARCHITECTURE.md §"View Cart fix — design
// contract"). No cart.* keys exist in the original 99 defaults; these are
// additive and never overwrite storefront keys. Schema only — the cart
// client is workstream C's (storefront/src/clients/cart.js, NOT in this tree
// yet). normalizeCart() is applied on top of the storefront config by
// storefront/src/config.js / enhance.js.

export const cartDefaults = {
  enabled: true,
  icon: 'shopping-cart', // lucide icon name: shopping-cart | shopping-bag
  shape: 'pill', // pill | rounded | square | circle
  size: 'medium', // small | medium | large
  colors: { background: '#702BA1', text: '#FFFFFF', border: '#A855F7', badgeBackground: '#C6FF00', badgeText: '#171717' },
  typography: { fontFamily: 'system-ui, sans-serif', fontSize: 14, fontWeight: 700 },
  counter: { enabled: true, style: 'badge' }, // badge | text | hidden
  modalCopy: "Whoa! You gotta add a shirt to pay for my treats!",
  modalBeans: true, // show official Beans art in the empty-cart modal
  modalAnimation: 'fade-scale', // fade-scale | slide-up | none
};

const HEX6 = /^#[0-9a-f]{6}$/i;
const clampNum = (v, lo, hi, fallback) => Number.isFinite(v) ? Math.max(lo, Math.min(hi, v)) : fallback;

export function normalizeCart(input) {
  const cart = JSON.parse(JSON.stringify(cartDefaults));
  const src = input?.cart;
  if (!src || typeof src !== 'object' || Array.isArray(src)) return cart;
  if (typeof src.enabled === 'boolean') cart.enabled = src.enabled;
  if (['shopping-cart', 'shopping-bag'].includes(src.icon)) cart.icon = src.icon;
  if (['pill', 'rounded', 'square', 'circle'].includes(src.shape)) cart.shape = src.shape;
  if (['small', 'medium', 'large'].includes(src.size)) cart.size = src.size;
  if (src.colors && typeof src.colors === 'object') {
    for (const k of ['background', 'text', 'border', 'badgeBackground', 'badgeText'])
      if (typeof src.colors[k] === 'string' && HEX6.test(src.colors[k])) cart.colors[k] = src.colors[k];
  }
  if (src.typography && typeof src.typography === 'object') {
    if (typeof src.typography.fontFamily === 'string' && src.typography.fontFamily.length <= 80) cart.typography.fontFamily = src.typography.fontFamily;
    cart.typography.fontSize = clampNum(src.typography.fontSize, 12, 24, cartDefaults.typography.fontSize);
    cart.typography.fontWeight = clampNum(src.typography.fontWeight, 400, 900, cartDefaults.typography.fontWeight);
  }
  if (src.counter && typeof src.counter === 'object') {
    if (typeof src.counter.enabled === 'boolean') cart.counter.enabled = src.counter.enabled;
    if (['badge', 'text', 'hidden'].includes(src.counter.style)) cart.counter.style = src.counter.style;
  }
  if (typeof src.modalCopy === 'string' && src.modalCopy.trim()) cart.modalCopy = src.modalCopy.slice(0, 200);
  if (typeof src.modalBeans === 'boolean') cart.modalBeans = src.modalBeans;
  if (['fade-scale', 'slide-up', 'none'].includes(src.modalAnimation)) cart.modalAnimation = src.modalAnimation;
  return cart;
}

// Merge cart namespace into a normalized storefront config object.
export function withCart(config) {
  return { ...config, cart: normalizeCart(config) };
}

export default cartDefaults;
