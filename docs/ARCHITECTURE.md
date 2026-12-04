# DramaHusky Studio v1.8 — Architecture (P0, finalized 2026-12-04; P0 integration update 2026-12-04)

> P0 integration (2026-12-04, checkpoint `7bea8eca18` on `studio-v1.8-dev`):
> client delivery is now an esbuild-bundled IIFE (see "Client bundle" below) —
> `storefront/src/inject.js` was deleted; the storefront schema was 128 keys
> (99 snapshot + 29 live-only) at the P0 checkpoint — P1-C adds 20 `banner3d.*`
> keys (schema now 148; see "Storefront config" below); cart settings live in
> `shared/cart-schema.js`.
> Details in STATUS.md ("⏸ PAUSE CHECKPOINT").

Source of truth: `MUSE_REQUIREMENTS.md` + `MUSE_MASTER_PROMPT.md` + Phase 0 inventory
(`STATUS.md`). Originals are the authoritative baseline; nothing below removes a
feature, route, setting, or integration.

## Principles

1. Two independently deployable Workers; one unified admin. Marketing failure
   must never block shopping. Storefront stays lightweight.
2. Modular source, shared schemas, centralized design tokens, typed config.
   No base64 assets inside Worker code (Beans GIF/PNG externalized to
   versioned asset URLs; `/__ldd/beans.gif|.png` routes preserved as aliases).
3. Backward-compatible config: the 148 storefront keys (99 snapshot +
   29 live-only + 20 banner3d, live values as defaults — see "Storefront config"
   below) and 26 marketing keys keep their exact names/defaults.
   `normalize()` rules + migration one-shots (v51/v53/v649) are preserved,
   including the documented v53 quirk (flag it, do not silently change
   behavior).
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
| `shared/config-schema.js` | Storefront schema: **148 defaults** — the 99 keys from original line 3 **plus 29 live-only keys** found in the live KV config **plus 20 `banner3d.*` keys** (P1-C, `shared/banner-presets.js`), with the live values as their defaults. `normalize()` validation/clamps, migration one-shots, config version. Marketing schema: **26 defaults** (not 33 — the original `base` literal has exactly 26 keys; see `docs/PARITY.md`). Single source of truth; `config/*.defaults.json` are generated snapshots. |
| `shared/tokens.js` | Design tokens: accent #9333ea, secondary #baff39, neonPrimary #C084FC, neonAccent #C6FF00, neonBody #E9D5FF, radii, shadows, spacing, typography scale, breakpoints, perf modes (speed/balanced/ultra). |
| `shared/icons.js` | Lucide SVG map (from original `dashIcons`) + accurate social brand SVGs (Facebook, Pinterest, X, Instagram, WhatsApp, email, copy). |
| `shared/security.js` | `esc()` HTML escaping, Bearer auth helper, origin checks, CSRF helpers, bounded JSON parse, size caps, `escapeLt` (`<` → `\u003c` for inlined JSON), `isBot`, `utcDay` (moved here in the P0 integration dedupe — `marketing/src/util.js` is now a thin re-export shim over this file). |
| `marketing/src/events.js` + `marketing/src/stats.js` | D1 `engagement` table (day, product, kind, platform, n), 10 event kinds, metric semantics (favorite = net add−remove, documented — never relabel as unique people), idempotency-key format. (Planned `shared/analytics-schema.js` was never created; the schema lives in the marketing worker.) |
| `shared/cart-schema.js` | Cart Appearance settings (`cart.*` namespace, new keys — see cart spec). **Single source of truth for cart settings:** `storefront/src/clients/cart.js` imports `cartDefaults`/`normalizeCart` from here via a `normalizeCartConfig()` adapter (icon map, border color, modal object, counter show, `modalAnimation` wiring; `modalBeans=false` hides Beans art), and `storefront/src/config.js` applies `normalizeCart()` to every loaded config. Cart acceptance re-run after unification: **17 PASS / 0 FAIL / 5 NOT TESTED** (unchanged — see `docs/cart-acceptance.md`). |

### `storefront/` — Worker `dramahusky-newest-sort2` (live name, verified 2026-12-04 — NOT `ldd`; bindings: SETTINGS KV, ADMIN_TOKEN, LDD_SAFE_MODE)
| File | Owns |
|---|---|
| `storefront/src/index.js` | Fetch router. Order: Google verification → `/__ldd/beans.*` → `/ldd-control` + `/ldd-control/settings` → policy pages → custom pages → passthrough gate → HTMLRewriter enhancement. |
| `storefront/src/routes.js` | Route table + 11-path enhancement allowlist (`/`, `/products/*`, `/collections/*`, `/about`, `/contact`, `/faq`, `/shipping`, `/blog`, `/ldd-faq`, `/ldd-shipping`, `/ldd-blog`), protected-path regex (checkout/payment/order/account/auth/api/login/register), `.xml/.csv/.json` passthrough, `ldd-*` → canonical 302s. |
| `storefront/src/config.js` | KV SETTINGS load/save (`config` + `config:backup` last-known-good), versioned config cache, safe-mode handling. Applies `normalizeCart()` from `shared/cart-schema.js` to every loaded config. |
| `storefront/src/enhance.js` | HTMLRewriter pipeline: injects `/ldd-marketing/client.js` + the client bundle (see "Client bundle" below), body-append ordering, `cache-control: private, no-store`, etag/last-modified stripping. Per-module kill switches checked here. Also reserves the cart slot server-side (`<li data-dh-cart-slot>` as last child of the SSR header tools div, skipped when `cart.enabled=false` or safe mode) — verified with the real HTMLRewriter engine: **13/13 checks pass** (STATUS.md). |
| `storefront/src/pages.js` | `customPage()` FAQ/Shipping/Blog renderer + starter pages (from `normalize()`). |
| `storefront/src/assets.js` | Beans/logo asset serving with immutable versioned URLs; `/__ldd/beans.gif|.png` compat aliases. |
| `storefront/src/admin.js` | `/ldd-control` shell — DramaHusky Studio branding (P0: shell + settings API compat; P1: full SPA). NOTE: admin page itself is unauthenticated in the original; data endpoints are Bearer-gated. P1 must add authenticated admin sessions — do not ship the P0 shell as the final admin. |
| `storefront/src/client-entry.js` | Browser entry point for the client bundle (replaces `ultraInject` + the deleted `inject.js` — see "Client bundle" below). Imports all 16 clients + cart from `clients/index.js`, boots from `window.__DH_CONFIG` in the original ultraInject order/gating, per-client try/catch isolation. Cart runs first. |
| `storefront/scripts/build-client-bundle.mjs` | Build script (`npm run build:client`, also run by `npm run build`): esbuild-bundles `client-entry.js` → `dist/client-bundle.js` (minified IIFE) and generates the committed `src/client-bundle-text.js`, escaping `</script` at build time. |
| `storefront/src/client-bundle-text.js` | GENERATED (do not hand-edit) — the inlined bundle text `enhance.js` embeds in enhanced pages. Committed so `wrangler deploy` works from a clean checkout without a build step. |
| `storefront/src/clients/*.js` | One idempotent client module each (init guard + cleanup): `beans.js`, `banner.js` (banner + countdown — P1-C: layered 2.5D/3D banner, presets in `shared/banner-presets.js`, see `docs/banner-2.5d.md`), `dark-mode.js`, `neon.js`, `sticky.js`, `recommendations.js`, `search.js`, `favorites.js`, `share.js`, `grid.js`, `badges.js`, `size-chart.js`, `welcome.js`, `perf.js`, `back-top.js`, `cart.js` (View Cart — see below), `index.js` (registry; `cart` registered first, `CLIENT_ORDER` matches the original ultraInject order). |
| `storefront/wrangler.toml` | name `dramahusky-newest-sort2` (live worker name), compatibility_date, KV SETTINGS (live id `ba63b93a…`), `LDD_SAFE_MODE` var, routes documented (not changed). |
| `storefront/package.json` | esbuild bundle → `dist/worker.js`; `wrangler dev` script. |

Dead code removed (not ported): `/ldd-wishlist` branch (unreachable in original),
SEO/Analytics admin `draw()` branches (no tabs), 17 dead admin labels, orphaned
`holographic`/`aurora` flags, `ldd-history` dead write, duplicate `isSizeFinder`.
Each removal is logged in `docs/PARITY.md` with the Phase 0 evidence.

### `marketing/` — Marketing Worker (bindings: MARKETING KV, ANALYTICS D1, ADMIN_TOKEN, MARKETING_SAFE_MODE, KLAVIYO_PRIVATE_KEY, KLAVIYO_LIST_ID, optional KLAVIYO_REVISION)
| File | Owns |
|---|---|
| `marketing/src/index.js` | Fetch router: `/ldd-marketing` admin, `/settings`, `/stats`, `/counts`, `/event`, `/client.js`, `/subscribe`, `/feed.xml`, `/discover`. Safe mode. |
| `marketing/src/config.js` | MARKETING KV config (26 defaults), normalize, 1 MB cap, origin check. |
| `marketing/src/events.js` | Event ingestion: validation, bot UA filter, origin check, **server-side idempotency** (Idempotency-Key header + dedupe KV, 24h TTL), D1 upsert. 10 kinds. |
| `marketing/src/stats.js` | `/stats` aggregations, `/counts` (≤40 products), metric semantics preserved. |
| `marketing/src/client.js` | Client script: batched view beacons + visibility API (replaces 1s interval + `seen` set), referral tracking, `cart_click`, exit-intent popup, email popup. **Counters' visual rendering moves to storefront**; marketing serves data only. No 2s DOM rescan. |
| `marketing/src/klaviyo.js` | `/subscribe`: SHA-256 email dedupe (`signup:<hash>`, 24h TTL), honeypot `website`, bulk-create-jobs call, diagnostics. Secrets server-side only. |
| `marketing/src/feeds.js` | `/feed.xml` + `/discover` from config `products[]`. |
| `marketing/src/admin.js` | Marketing admin page (token unlock, live stats, campaign controls, catalog import, Social Marketing Studio). |
| `marketing/src/util.js` | Thin re-export shim over `shared/security.js` (P0 integration dedupe — `isBot` + `utcDay` moved to shared; existing imports in events/stats/klaviyo/feeds/index unchanged). |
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
`ARCHITECTURE.md` (this file), `PARITY.md`, `cart-acceptance.md`.
`DEPLOYMENT.md`, `ROLLBACK.md`, `MIGRATION.md` — not yet written (P1).

## Client bundle — how client code reaches the browser (P0 integration)

The original delivered its clients with `ultraInject(c)`: it serialized each
client function with `.toString()` and inlined the source plus
`JSON.stringify(c)` (with `<` escaped as `\u003c`) into the page. That
approach does not survive the modular rebuild. **`.toString()` finding
(P0 integration, 2026-12-04):** esbuild does not inline module-level
bindings, so the serialized source referenced names that do not exist in
browser scope (`SEARCH_COLLECTIONS`, `SHARE_URLS`, `SIZE_CHART_ASSETS`,
`GRID_KEY`, and 15 module-level names in `cart.js`) — a `ReferenceError` at
runtime for 5 clients. The serializer was therefore replaced, not ported:

- **Build:** `storefront/scripts/build-client-bundle.mjs` (`npm run
  build:client`) esbuild-bundles `storefront/src/client-entry.js` into a
  minified IIFE, `dist/client-bundle.js` (53,357 bytes measured), and
  generates the committed `src/client-bundle-text.js` from it. The build
  escapes `</script` so the inlined bundle cannot terminate its own
  `<script>` tag (zero occurrences of `</script` in the bundle text of this
  build; the escape is a safeguard, and the generated file's header comment
  is the only place the literal appears).
- **Entry:** `storefront/src/client-entry.js` imports all 16 clients + cart
  as real modules from `storefront/src/clients/index.js`, so esbuild resolves
  every binding at build time. It boots from `window.__DH_CONFIG` (inlined
  by `enhance.js` immediately before the bundle, at the end of `<body>`),
  in the original ultraInject order and gating — cart first, then
  recommendations, sticky, neon, badges, dark mode, then the main-client
  group (beans, banner, welcome, back-top, search, favorites, share, grid,
  perf), then size chart. The `cleanShopping` override (original ultraInject
  line 5827) still runs before any client reads the config. Each client call
  is wrapped in its own try/catch, preserving the original's isolation (the
  original got it free by emitting one `<script>` per client). The worker
  bundle builds: `dist/worker.js` 86.2 KB.
- **Delivery:** `enhance.js` inlines `window.__DH_CONFIG` +
  `<script><CLIENT_BUNDLE_TEXT></script>` at the end of `<body>` — the same
  inlining model as the original (no extra request, no cache-busting
  question). `storefront/src/inject.js` (the planned serializer) was
  **deleted**; do not re-add it or any `.toString()` serialization of client
  functions.
- **Known gap (unresolved, do not call P0 verified):** a jsdom smoke test of
  the built bundle hangs — consistent with an infinite MutationObserver
  microtask loop in a ported client, unproven whether real-browser or
  jsdom-only. See STATUS.md ("⏸ PAUSE CHECKPOINT", item 1).

## Storefront config — 148 keys (99 snapshot + 29 live-only + 20 banner3d)

The original's `defaults` literal has 99 keys, but the live KV config
(verified 2026-12-04, `scratch/cf-live-config.json`) has **128 keys** — all
99 snapshot keys plus 29 live-only keys the snapshot never defined. A
migration through a snapshot-only `normalize()` would have dropped live
Christmas/campaign theme settings, so the rebuild schema includes all 29
with the live values as their effective defaults. The 29 live-only keys:

`beansCinematic`, `productSlide`, `shockBg`, `shockBg2`, `shockBorder`,
`shockPrice`, `shockHead`, `shockFootBg`, `shockFootText`, `shockSaveBg`,
`shockSaveText`, `shockOld`, `shockTheme`, `siteTheme`, `themeSnapshot`
(JSON string with the neon theme), `siteDark`, `siteSurface`, `siteLight`,
`siteInk`, `campaignBg`, `campaignBg2`, `campaignText`, `campaignGlow`,
`campaignTile`, `campaignTileText`, `campaignClock`, `campaignClockText`,
`campaignTimerLabel`, `campaignFontSize`.

Verified against the live config snapshot: `normalize()` on the live KV
config drops **0** keys and changes **0** values. `config/storefront.defaults.json`
is regenerated with all 148 keys (128 live + 20 banner3d).

**P1-C (2026-12-04):** the extra 20 keys are the `banner3d.*` Campaign Studio
controls for the immersive 2.5D/3D banner (`shared/banner-presets.js`:
`BANNER3D_DEFAULTS`, `CAMPAIGN_PRESETS`, `resolveBanner3d()`; client
`storefront/src/clients/banner.js`). Defaults: preset `merry-bright`, depth 40,
perspective 900, parallax on, emergence `climb`, intensity 60. Re-verified
2026-12-04: `normalize()` on the live KV config still drops **0** keys and
changes **0** values with the 148-key schema. Full spec: `docs/banner-2.5d.md`;
art specs (built vs spec-only): `docs/banner-art-specs.md`.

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

Acceptance re-run after the cart-schema unification (P0 integration,
2026-12-04): **17 PASS / 0 FAIL / 5 NOT TESTED** (unchanged). The 5 NOT
TESTED are the real-browser cells C16–C20 (mobile viewport, reduced-motion
rendering, real Enter/Space/Escape, animation modes, CLS) — release stays
blocked on them.

## Open questions — RESOLVED 2026-12-04 (live Cloudflare verification)
- ~~Live routing: storefront injects `/ldd-marketing/client.js` but has no
  `/ldd-marketing/*` branch — how it is served live is unverified.~~
  **RESOLVED:** zone route `dramahusky.com/ldd-marketing*` → `marketing`
  worker. Cloudflare routes it before the storefront sees it; the storefront
  correctly has no branch for it. The marketing worker serves it under its
  own route.
- ~~Live Cloudflare bindings, deployed settings, route config, D1 schema —
  unverified (not in snapshots).~~ **VERIFIED 2026-12-04 — see STATUS.md
  "Live Cloudflare verification".** Live storefront worker name is
  `dramahusky-newest-sort2` (not `ldd`); live marketing worker has NO
  Klaviyo bindings; live storefront config has 29 keys beyond the snapshot
  defaults (now in the rebuild schema — see "Storefront config"
  above); D1 `engagement` schema matches; 126 events over 2026-12-03→04.

## Staging
Local: `wrangler dev` + miniflare (local KV/D1) with a mock MyDesigns origin
serving captured/approximated storefront HTML in empty/populated cart states.
No production traffic, no real carts, no campaign sends.
