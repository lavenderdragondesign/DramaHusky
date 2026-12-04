# DramaHusky Studio v1.8 — Architecture (P0, finalized 2026-12-04)

Source of truth: `MUSE_REQUIREMENTS.md` + `MUSE_MASTER_PROMPT.md` + Phase 0 inventory
(`STATUS.md`). Originals are the authoritative baseline; nothing below removes a
feature, route, setting, or integration.

## Principles

1. Two independently deployable Workers; one unified admin. Marketing failure
   must never block shopping. Storefront stays lightweight.
2. Modular source, shared schemas, centralized design tokens, typed config.
   No base64 assets inside Worker code (Beans GIF/PNG externalized to
   versioned asset URLs; `/__ldd/beans.gif|.png` routes preserved as aliases).
3. Backward-compatible config: the 99 storefront keys and 33 marketing keys
   keep their exact names/defaults. `normalize()` rules + migration one-shots
   (v51/v53/v649) are preserved, including the documented v53 quirk (flag it,
   do not silently change behavior).
4. Safe mode + per-feature kill switches + last-known-good config recovery on
   both Workers. Fail open to the native storefront.
5. No secrets in the repo. Secrets live in Cloudflare secrets only. Scan
   before every commit.
6. SEO Studio (P1.5) storage is isolated from engagement tables. Monitor mode
   default; Autopilot OFF by default.

## Module boundaries

### `shared/` — imported by both Workers and the admin build
| File | Owns |
|---|---|
| `shared/config-schema.js` | Storefront schema: 99 defaults (exact keys/defaults from original line 3), `normalize()` validation/clamps, migration one-shots, config version. Marketing schema: 33 defaults. Single source of truth; `config/*.defaults.json` are generated snapshots. |
| `shared/tokens.js` | Design tokens: accent #9333ea, secondary #baff39, neonPrimary #C084FC, neonAccent #C6FF00, neonBody #E9D5FF, radii, shadows, spacing, typography scale, breakpoints, perf modes (speed/balanced/ultra). |
| `shared/icons.js` | Lucide SVG map (from original `dashIcons`) + accurate social brand SVGs (Facebook, Pinterest, X, Instagram, WhatsApp, email, copy). |
| `shared/security.js` | `esc()` HTML escaping, Bearer auth helper, origin checks, CSRF helpers, bounded JSON parse, size caps. |
| `shared/analytics-schema.js` | D1 `engagement` table (day, product, kind, platform, n), 10 event kinds, metric semantics (favorite = net add−remove, documented — never relabel as unique people), idempotency-key format. |
| `shared/cart-schema.js` | Cart Appearance settings (`cart.*` namespace, new keys — see cart spec). |

### `storefront/` — Worker `ldd` (bindings: SETTINGS KV, ADMIN_TOKEN, LDD_SAFE_MODE)
| File | Owns |
|---|---|
| `storefront/src/index.js` | Fetch router. Order: Google verification → `/__ldd/beans.*` → `/ldd-control` + `/ldd-control/settings` → policy pages → custom pages → passthrough gate → HTMLRewriter enhancement. |
| `storefront/src/routes.js` | Route table + 11-path enhancement allowlist (`/`, `/products/*`, `/collections/*`, `/about`, `/contact`, `/faq`, `/shipping`, `/blog`, `/ldd-faq`, `/ldd-shipping`, `/ldd-blog`), protected-path regex (checkout/payment/order/account/auth/api/login/register), `.xml/.csv/.json` passthrough, `ldd-*` → canonical 302s. |
| `storefront/src/config.js` | KV SETTINGS load/save (`config` + `config:backup` last-known-good), versioned config cache, safe-mode handling. |
| `storefront/src/enhance.js` | HTMLRewriter pipeline: injects `/ldd-marketing/client.js` + client bundle, body-append ordering, `cache-control: private, no-store`, etag/last-modified stripping. Per-module kill switches checked here. |
| `storefront/src/pages.js` | `customPage()` FAQ/Shipping/Blog renderer + starter pages (from `normalize()`). |
| `storefront/src/assets.js` | Beans/logo asset serving with immutable versioned URLs; `/__ldd/beans.gif|.png` compat aliases. |
| `storefront/src/admin.js` | `/ldd-control` shell — DramaHusky Studio branding (P0: shell + settings API compat; P1: full SPA). NOTE: admin page itself is unauthenticated in the original; data endpoints are Bearer-gated. P1 must add authenticated admin sessions — do not ship the P0 shell as the final admin. |
| `storefront/src/inject.js` | Client-bundle serializer (replaces `ultraInject`): enabled clients + config, `<` escaped as `\u003c`, deterministic order, no double render. |
| `storefront/src/clients/*.js` | One idempotent client module each (init guard + cleanup): `beans.js`, `banner.js` (banner + countdown), `dark-mode.js`, `neon.js`, `sticky.js`, `recommendations.js`, `search.js`, `favorites.js`, `share.js`, `grid.js`, `badges.js`, `size-chart.js`, `welcome.js`, `perf.js`, `back-top.js`, `cart.js` (owned by the View Cart workstream — see below). |
| `storefront/wrangler.toml` | name `ldd`, compatibility_date, KV SETTINGS, `LDD_SAFE_MODE` var, routes documented (not changed). |
| `storefront/package.json` | esbuild bundle → `dist/worker.js`; `wrangler dev` script. |

Dead code removed (not ported): `/ldd-wishlist` branch (unreachable in original),
SEO/Analytics admin `draw()` branches (no tabs), 17 dead admin labels, orphaned
`holographic`/`aurora` flags, `ldd-history` dead write, duplicate `isSizeFinder`.
Each removal is logged in `docs/PARITY.md` with the Phase 0 evidence.

### `marketing/` — Marketing Worker (bindings: MARKETING KV, ANALYTICS D1, ADMIN_TOKEN, MARKETING_SAFE_MODE, KLAVIYO_PRIVATE_KEY, KLAVIYO_LIST_ID, optional KLAVIYO_REVISION)
| File | Owns |
|---|---|
| `marketing/src/index.js` | Fetch router: `/ldd-marketing` admin, `/settings`, `/stats`, `/counts`, `/event`, `/client.js`, `/subscribe`, `/feed.xml`, `/discover`. Safe mode. |
| `marketing/src/config.js` | MARKETING KV config (33 defaults), normalize, 1 MB cap, origin check. |
| `marketing/src/events.js` | Event ingestion: validation, bot UA filter, origin check, **server-side idempotency** (Idempotency-Key header + dedupe KV, 24h TTL), D1 upsert. 10 kinds. |
| `marketing/src/stats.js` | `/stats` aggregations, `/counts` (≤40 products), metric semantics preserved. |
| `marketing/src/client.js` | Client script: batched view beacons + visibility API (replaces 1s interval + `seen` set), referral tracking, `cart_click`, exit-intent popup, email popup. **Counters' visual rendering moves to storefront**; marketing serves data only. No 2s DOM rescan. |
| `marketing/src/klaviyo.js` | `/subscribe`: SHA-256 email dedupe (`signup:<hash>`, 24h TTL), honeypot `website`, bulk-create-jobs call, diagnostics. Secrets server-side only. |
| `marketing/src/feeds.js` | `/feed.xml` + `/discover` from config `products[]`. |
| `marketing/src/admin.js` | Marketing admin page (token unlock, live stats, campaign controls, catalog import, Social Marketing Studio). |
| `marketing/src/seo/` | P1.5: isolated D1/KV tables, scanner, overrides, audit jobs. Monitor mode default. (Scaffold only in P0.) |
| `marketing/wrangler.toml` | KV MARKETING, D1 ANALYTICS, cron (P1.5 SEO audits only — none in P0). |

### `admin/` — unified DramaHusky Studio SPA (P1)
Served from the storefront worker. Sidebar nav: Dashboard, Live Design Studio,
Appearance, Typography, Animations, Campaigns, Beans, Shopping (incl. Cart
Appearance), Favorites & Sharing, Marketing, Klaviyo, SEO Studio (P1.5),
Analytics, Assets, Performance, System & Backups. Draft/preview/publish,
undo/redo, presets, import/export, section resets, restore-original.
P0: shell + branding constants only. P1: full build.

### `config/`
`config/storefront.defaults.json`, `config/marketing.defaults.json` (generated
from `shared/config-schema.js` — never hand-edited), `config/migrations/`
(v51/v53/v649 notes + future migrations).

### `tests/`
- `tests/parity/` — route/setting parity matrix vs originals (generated from
  inventory; every row must pass before cutover).
- `tests/cart/` — View Cart acceptance matrix harness (v1.5).
- `tests/unit/` — normalize, idempotency, esc, config, tokens.

### `docs/`
`ARCHITECTURE.md` (this file), `PARITY.md`, `DEPLOYMENT.md`, `ROLLBACK.md`,
`MIGRATION.md`, `cart-acceptance.md`.

## View Cart fix — design contract (v1.5, P0)

Root cause (Phase 0, verified): a second shadow-DOM button is post-hoc
docked by `sync()` (MutationObserver + 750ms interval); empty state is inferred
from scraped DOM text, not authoritative cart state.

Fix (module `storefront/src/clients/cart.js` + server slot in `enhance.js`):
1. **Reserve the slot server-side before first paint.** HTMLRewriter injects a
   placeholder (`<li data-dh-cart-slot>` or equivalent in the native header
   tools area) with fixed min-width/min-height matching the native cart
   control. Layout space exists from first paint — no flash, no jump.
2. **One real button, idempotent init.** The slot contains OUR `<button>`
   (not a shadow-DOM second button docked next to native). Init guard
   (`data-dh-cart-init` + module flag) prevents duplicates. Excluded from all
   entrance/reveal animations.
3. **Authoritative cart state only.** Before implementing, investigate the live
   storefront (fetch https://dramahusky.com HTML + probe cart endpoints) to
   find what MyDesigns exposes: cart JSON endpoint, native store events, or
   the native-rendered badge. If no authoritative source exists, state is
   UNKNOWN → preserve native behavior and log a diagnostic (never guess,
   never localStorage-only, never arbitrary timeouts).
4. **Interception covers all activation paths.** Our button is a native
   `<button>` so keyboard (Enter/Space) fires `click` — one handler covers
   mouse + keyboard. Programmatic clicks on the native node keep working
   (native node is never removed). No global link interception.
5. **Confirmed-empty → modal; populated → native; unknown → native.**
   Modal: official Beans PNG, white rounded card, subtle depth, blurred
   backdrop, close button, Continue Shopping, focus trap + return, Escape,
   mobile + reduced motion. Default copy (editable): “Whoa! You gotta add a
   shirt to pay for my treats!”
6. **Cart Appearance settings** (`cart.*`): icon, shape, size, colors,
   typography, counter, modal copy/Beans/animation. Kill switch `cart.enabled`
   (default true) + safe-mode bypass. Preview supports simulated
   empty/populated/unknown states without touching real carts.
7. **No polling, no whole-subtree observer.** Targeted observation of only the
   native cart control subtree (if needed at all) + native cart-state events;
   cleanup on navigation.

Acceptance matrix (v1.5): hard refresh, slow network, client navigation,
homepage/collections/product/extra pages, empty/populated carts, add/remove,
keyboard/touch, mobile/desktop, all animation modes. Zero jump, duplicate,
disappearance, or empty-cart 404. Record real results in
`docs/cart-acceptance.md` + STATUS.md. Unresolved = release blocked.

## Open questions (do not guess)
- Live routing: storefront injects `/ldd-marketing/client.js` but has no
  `/ldd-marketing/*` branch — how it is served live is unverified. Note as
  pending live verification; the marketing worker must serve it under its own
  route, and the storefront must not assume.
- Live Cloudflare bindings, deployed settings, route config, D1 schema —
  unverified (not in snapshots). Verify separately before any staging deploy.

## Staging
Local: `wrangler dev` + miniflare (local KV/D1) with a mock MyDesigns origin
serving captured/approximated storefront HTML in empty/populated cart states.
No production traffic, no real carts, no campaign sends.
