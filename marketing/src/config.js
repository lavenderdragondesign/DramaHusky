// marketing/src/config.js
// MARKETING KV config: load/save + normalize().
//
// Defaults are EXACTLY the 26 keys of `base` in MARKETING_ORIGINAL.js
// (MARKETING ULTRA v1.3.6). NOTE: STATUS.md / the P0 brief say "33 keys" —
// the original source itself contains 26. Nothing was added or removed here;
// the 33 figure appears to be an inventory error. If a 33-key source ever
// surfaces, add the missing keys here with their original defaults.
//
// normalize() is a faithful port of the original, including its quirks:
//  - legacy headline/message/cta values ('WAIT, HUMAN!' etc.) reset to base
//  - counterSize fallback is 13 (not the 16 default) when unparseable
//  - path() falls back to '/products' for BOTH target and privacy
//  - products[] entries are filtered + truncated, max 500

export const CONFIG_KEY = 'config';

// 1 MB cap on PUT /settings bodies (original: raw.length > 1000000 -> 413).
export const MAX_CONFIG_BYTES = 1_000_000;

export const BASE = {
  enabled: false,
  analytics: false,
  publicCounters: true,
  showViews: true,
  showFavorites: true,
  showShares: true,
  hideZero: false,
  counterSize: 16,
  counterColor: '#a855f7',
  favoriteColor: '#ec4899',
  exit: false,
  email: false,
  organic: false,
  exitMax: 3,
  exitDays: 15,
  exitSeconds: 10,
  beansSize: 80,
  headline: 'Something catch your eye?',
  message: 'Explore our latest husky tees.',
  cta: 'Browse new arrivals',
  target: '/products',
  emailHeadline: 'JOIN THE DRAMA PACK',
  emailMessage: 'New shirts, exclusive deals and husky attitude.',
  delay: 35,
  privacy: '/privacy-policy',
  products: [],
};

// The list of config keys, in original order. Used by the admin page to
// auto-generate campaign controls.
export const CONFIG_KEYS = Object.keys(BASE);

const path = (x) =>
  typeof x === 'string' && /^\/(?!\/)[a-zA-Z0-9/_?&=.%+-]*$/.test(x) ? x : '/products';

export function normalize(x) {
  let c = { ...BASE };
  for (let k in BASE) if (typeof x?.[k] === typeof BASE[k]) c[k] = x[k];
  for (let k of ['headline', 'message', 'cta', 'emailHeadline', 'emailMessage'])
    c[k] = c[k].slice(0, 300);
  for (const [k, lo, hi] of [
    ['exitMax', 1, 10],
    ['exitDays', 1, 90],
    ['exitSeconds', 5, 60],
    ['beansSize', 45, 110],
  ])
    c[k] = Math.max(lo, Math.min(hi, Math.round(Number(c[k]) || BASE[k])));
  // Legacy copy reset: old hard-coded popup lines revert to the base copy.
  for (const [k, old] of [
    ['headline', 'WAIT, HUMAN!'],
    ['message', 'Leaving without a shirt? The disrespect is unreal.'],
    ['cta', 'SHOW ME THE SHIRTS'],
  ])
    if (c[k] === old) c[k] = BASE[k];
  c.counterSize = Math.max(10, Math.min(22, Number(c.counterSize) || 13));
  for (const k of ['counterColor', 'favoriteColor'])
    if (!/^#[0-9a-f]{6}$/i.test(c[k])) c[k] = BASE[k];
  c.target = path(c.target);
  c.privacy = path(c.privacy);
  c.delay = Math.max(15, Math.min(300, Number(c.delay) || 35));
  c.products = Array.isArray(c.products)
    ? c.products
        .slice(0, 500)
        .filter(
          (p) =>
            p &&
            typeof p.title === 'string' &&
            typeof p.url === 'string' &&
            path(p.url).startsWith('/products/') &&
            /^https:\/\//i.test(p.image || ''),
        )
        .map((p) => ({
          title: p.title.slice(0, 200),
          url: path(p.url),
          image: p.image.slice(0, 2000),
          description: String(p.description || '').slice(0, 500),
        }))
    : [];
  return c;
}

// Load the stored config from MARKETING KV ('config' key) and normalize it.
// A missing key yields the base defaults, exactly as the original did.
export async function loadConfig(env) {
  return normalize(await env.MARKETING.get(CONFIG_KEY, 'json'));
}

// Normalize + persist. Returns the normalized config that was stored.
export async function saveConfig(env, input) {
  const c = normalize(input);
  await env.MARKETING.put(CONFIG_KEY, JSON.stringify(c));
  return c;
}
