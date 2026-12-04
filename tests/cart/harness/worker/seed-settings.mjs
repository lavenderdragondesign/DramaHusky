// tests/cart/harness/worker/seed-settings.js
// Seeds local KV SETTINGS for the staging harness: the 99 storefront
// defaults from shared/config-schema.js plus the proposed cart.* defaults
// (defined locally in storefront/src/clients/cart.js until workstream A
// lands shared/cart-schema.js — same keys, same values).
// Usage: node tests/cart/harness/worker/seed-settings.js
// Prints the JSON value to store under KV key "config".
// With wrangler: wrangler kv key put --binding SETTINGS --local config \
//   "$(node tests/cart/harness/worker/seed-settings.js)"
import { storefrontDefaults } from '../../../../shared/config-schema.js';
import { DEFAULT_CART_CONFIG } from '../../../../storefront/src/clients/cart.js';

const config = { ...storefrontDefaults, enabled: true, cart: JSON.parse(JSON.stringify(DEFAULT_CART_CONFIG)) };
console.log(JSON.stringify(config));
