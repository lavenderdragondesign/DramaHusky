# DramaHusky Studio v1.8 — Architecture (P0, finalized 2026-12-04; P0 integration update 2026-12-04; P1-B Live Design Studio section added 2026-12-04)

> P0 integration (2026-12-04, checkpoint `7bea8eca18` on `studio-v1.8-dev`):
> client delivery is now an esbuild-bundled IIFE (see "Client bundle" below) —
> `storefront/src/inject.js` was deleted; the storefront schema was 128 keys
> (99 snapshot + 29 live-only) at the P0 checkpoint — P1-C adds 20 `banner3d.*`
> keys (schema now 152; see "Storefront config" below); cart settings live in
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
3. Backward-compatible config: the 152 storefront keys (99 snapshot +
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
| `shared/config-schema.js` | Storefront schema: **152 defaults** — the 99 keys from original line 3 **plus 29 live-only keys** found in the live KV config **plus 20 `banner3d.*` keys** (P1-C, `shared/banner-presets.js`) **plus 4 studio keys** (`typography`, `appearance`, `campaign`, `animation`), with the live values as their defaults. `normalize()` validation/clamps, migration one-shots, config version. Marketing schema: **26 defaults** (not 33 — the original `base` literal has exactly 26 keys; see `docs/PARITY.md`). Single source of truth; `config/*.defaults.json` are generated snapshots. |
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

## Live Design Studio — full-site preview (P1-B, v1.3, 2026-12-04)

P1-B implements requirements §v1.3: a private, authenticated preview of
the **real** storefront — actual catalog content and native page layouts
rendered with draft settings through the same modules as production (same
origin proxy + same `enhanceResponse()` HTMLRewriter pipeline). Nothing in
the preview is a mockup. It is the preview half of the unified
DramaHusky Studio admin (P1-A shell mounts it — see "Open items": the
mount is not yet wired into the shell).

### How it works

**Split pane + viewports.** `admin/live-preview/preview-pane.js`
renders a toolbar, a resizable split, and a same-origin `<iframe>` for
the preview. The iframe is sandboxed (`allow-scripts allow-same-origin
allow-forms` — deliberately **no** `allow-top-navigation`, so the preview
can never navigate the admin, and **no** `allow-popups`) with
`referrerpolicy="no-referrer"`. A drag handle on the pane's left edge
resizes it (320–1400 px). Viewport presets: desktop (full pane width —
fluid, not a fixed pixel width), tablet 768 px, mobile 390 px; a
fullscreen toggle pins the pane over the whole viewport
(`.dh-lp-fullscreen`). The toolbar also carries page navigation, theme,
click-to-edit arm/disarm, animation replay, simulated cart state, the
draft/published/original mode select, Compare, undo/redo/reset, the
unsaved-changes badge, and Publish.

**Draft sessions.** `POST /ldd-preview/session` (Bearer `ADMIN_TOKEN`)
takes `{ draft?, mode? }` where `mode` is `draft` (default) |
`published` | `original`. `resolvePreviewConfig()` merges the draft over
the **published** config with the same `normalize()` the settings API
uses (unknown keys dropped, values clamped/validated), and stores the
resolved render config under `preview:<id>` in the SETTINGS KV with a
**15-minute TTL** (`PREVIEW_SESSION_TTL_SECONDS = 900`). `mode:
'original'` renders storefront defaults, `'published'` the live config
untouched. The preview always renders the **enhanced** view
(`enabled=true`) even if the published config has enhancements off —
preview shows what the design *would* look like; it never changes the
published flag. The session token is an HMAC-SHA256 of a random 16-byte
id under `ADMIN_TOKEN` (WebCrypto); the token carries no payload, the
session lives in KV, and it is delivered as an HttpOnly,
`SameSite=Strict` cookie `dh-preview=<id>.<sig>` scoped to
`/ldd-preview` — **never in a URL** (the token is also returned in the
JSON body for non-browser admin clients). `DELETE /ldd-preview/session`
revokes immediately (KV delete + cleared cookie); sessions also expire
after 15 minutes. Draft state persists across preview navigation because
it lives server-side in the session, not in the page.

**Draft apply is a reload, not a hot patch.** On every draft/mode change
the pane (debounced 350 ms) re-creates the session and posts
`dh-preview:apply`; the bridge reloads and the worker re-renders with
the new draft. If session creation fails, the pane reports the error and
keeps the last-good preview — it never reloads onto a stale draft and
never touches published settings.

**Message protocol.** `shared/preview-protocol.js` is the single
definition both sides use: 13 message types, admin → preview (`apply`,
`navigate`, `theme`, `replay`, `cart-state`, `edit-mode`, `ping`) and
preview → admin (`ready`, `navigated`, `selected`, `blocked`, `pong`,
`error`). Both sides check `event.origin === location.origin` (the pane
additionally checks `event.source === iframe.contentWindow`) and
validate every payload with `validatePreviewMessage()`; unknown types,
wrong shapes, and cross-origin messages are dropped, never acted on. No
message carries a secret or token. `navigate` only accepts paths in
`ALLOWED_PREVIEW_PATHS` (mirrors the enhancement allowlist).

**Click-to-edit.** `shared/click-map.js` is the single source of truth,
used by the bridge and the pane. 13 components, checked most-specific
first (countdown/discount tiles before the banner that contains them,
cart button before generic buttons): countdown, discount tile, campaign
bubble, campaign headline, banner, Beans mascot, View Cart button,
welcome popup, product card, search, back-to-top, navigation, button —
each mapped to its storefront config keys (flat keys, plus `cart.*`
under the shared cart schema; banner selectors cover both the P0 flat
banner and the P1-C 2.5D banner). While edit mode is armed (default on),
clicking a mapped element selects it (lime outline in the preview) and
reports `{ component, label, keys }` to the pane's `onSelect`; the
click's normal navigation is prevented with `preventDefault` only — no
`stopPropagation`, so the target's own handlers (e.g. the favorite heart
toggle) keep working on isolated simulated state. Unmapped clicks
behave normally.

**Theme, replay, simulated cart.** `dh-preview:theme` sets the isolated
`ldd-dark-preference` and reloads (light/dark preview).
`dh-preview:replay` restarts CSS animations in place (freeze class +
forced reflow + release) and dispatches `dh:replay-animations` for
JS-driven entrances. `dh-preview:cart-state` seeds a simulated cart
(`empty` / `populated` / `unknown`) — see "Isolation guarantees".

**Undo/redo, compare, publish.** `admin/live-preview/draft-state.js`
is pure logic, no DOM: `original` (defaults, never mutated), `published`
(live config, never mutated), `draft` (working copy, starts as a clone
of published). `set()` / `patch()` / `replace()` push capped history
(default 100 snapshots); `undo()` / `redo()` swap snapshots;
`resetToPublished()` / `resetToOriginal()` are themselves undoable;
`dirty` and `changedCount` drive the unsaved badge; `diffVsPublished()`
/ `diffVsOriginal()` feed the compare panel. Keys are dotted paths
(`cart.modalCopy` works). The toolbar mode select switches the iframe
render between draft / published / original (via the session `mode`);
the Compare button opens a panel (`compare.js`) listing every key that
differs between any of the three snapshots, side by side, text-only
(`textContent` throughout). **Publish is explicit only:** the Publish
button is disabled when clean and calls the shell's `onPublish` (PUT
`/ldd-control/settings`); on failure the draft stays intact and nothing
is saved; on success `markPublished()` clears dirty and the preview
re-applies. Drafts never auto-publish.

### What renders

`GET /ldd-preview/<storefront-path>` (cookie-authenticated) renders
that path with the session config through `enhanceResponse(..., {
preview: true })` — the real origin fetch plus the production
enhancement pipeline. Previewable: homepage, collections
(`/collections` and `/collections/<slug>`), product detail, and the
extra pages — About, Contact, FAQ, Shipping, Blog (custom pages render
via `customPage()` with the draft config; canonical `/ldd-*` redirects
stay inside the preview as 302s to `/ldd-preview/...`). The
recommendations module renders as a section on the homepage/product
pages through the same client, not as a standalone preview page; the
page dropdown offers one sample product detail URL
(`/products/escape-artist-husky-tee-5515361`) — other products are
reached by navigating links inside the preview. Protected paths
(checkout/payment/order/account/auth/api/login/register) return 403;
feeds/data extensions (`.xml/.csv/.json`) and non-enhanceable paths
return 404. The pane's page dropdown lists Homepage, Collections,
Product detail (sample), About, FAQ, Shipping, Blog.

### Isolation guarantees

- **Published settings are never written by preview.** The only KV
  writes are TTL'd `preview:<id>` keys; `config` / `config:backup` are
  read-only for preview. Preview failures cannot affect production.
- **No analytics.** The real marketing client
  (`/ldd-marketing/client.js`) is **not** injected in preview; a no-op
  stub defines `window.__dhMarketing` / `window.__lddTrack` instead.
  The client bundle boots in preview mode (`window.__DH_PREVIEW`, set
  by the bridge before the bundle) and its network guard swallows
  `fetch` / `sendBeacon` to any `/ldd-marketing/*` URL with a fake
  success, so favorites/share promise chains resolve without ever
  reaching the marketing worker.
- **No real favorites/shares, signups, cart mutations, or checkout.**
  The bridge (`preview-bridge.js`, inlined before the bundle) redirects
  `localStorage` / `sessionStorage` keys `ldd-*`, `lddm-*`, and the
  native cart store `store_cart` to in-memory Maps — the real storage on
  the same origin is never read or written (non-DH keys pass through;
  `clear()` clears only isolated keys). Add-to-Cart clicks are
  intercepted and simulated (cart becomes populated, toast shown);
  clicks/submits to checkout/cart/account/auth paths are blocked; every
  block is logged on `window.__dhPreview.blocked` and reported to the
  pane as `dh-preview:blocked`. Simulated cart states: `empty` seeds
  `store_cart = []`, `populated` seeds one sample line, `unknown` makes
  `store_cart` reads throw.
- **No public caching or indexing.** Preview responses carry
  `cache-control: private, no-store`, `x-robots-tag: noindex, nofollow`,
  a `<meta name="robots" content="noindex,nofollow">` tag, and
  `content-security-policy: frame-ancestors 'self'` (same-origin admin
  framing only). Production responses are byte-identical to before — no
  frame protection is weakened globally.
- **Native framing is used, not an isolated renderer.** Admin shell and
  preview are served by the same worker on the same origin, so a
  same-origin `<iframe>` renders the real storefront. If the admin is
  ever served cross-origin, `frame-ancestors 'self'` must be revisited —
  do not silently widen it.

### Test evidence

`tests/preview/run-preview-tests.mjs` — **110 PASS / 0 FAIL** (re-run
2026-12-04 during this docs pass, exit 0, against the built worker).
Three groups: **A. Worker/session** — draft changes the preview render
without touching the published config; preview responses carry noindex +
no-store (+ robots tag + same-origin framing); auth is cookie-only (a
token in the URL does not authenticate); tampered/expired/revoked
sessions rejected; protected paths 403; draft persists across navigation;
original/published/draft modes render their own config; bad draft values
normalized. **B. jsdom isolation** — the built preview page (bridge +
client bundle) emits **no** analytics/cart/subscribe network calls,
including after a favorite click and an Add-to-Cart click; the real
`localStorage` (`store_cart`, favorites) is never read or written;
simulated cart states work; click-to-edit selects the banner; View Cart
opens the empty-cart modal in preview with simulated state.
**C. Pane units** — viewport switching changes frame width, fullscreen
toggles, resize handle changes pane width, undo/redo drive the unsaved
badge, click-map + message-protocol validation. The worker-level tests
run against the **real HTMLRewriter engine**
(`@miniflare/html-rewriter`) with a **stubbed origin** (in-memory KV,
stubbed fetch).

**End-to-end live-origin render: PENDING (not claimed).** Rendering in
`wrangler dev --local` against the live origin is unproven — workerd
repeatedly fails the origin fetch (`Error: Network connection lost`) and
the runtime crashed with `dup(): Too many open files`. Likely sandbox
workerd networking/fd limits; a separate workstream is retrying with a
clean environment and a raised fd limit. Staging verification is required
before release. See STATUS.md ("⏸ PAUSE CHECKPOINT 2", item 1).

### File map (P1-B)

| File | Role |
|---|---|
| `storefront/src/preview.js` | Preview routes: session create/delete, HMAC token mint/verify, TTL KV session store, render with session config, preview headers, protected-path 403. |
| `storefront/src/preview-bridge.js` | In-preview browser bridge: storage isolation, real-action blocking, click-to-edit, animation replay, simulated cart, postMessage handler. |
| `storefront/src/preview-bridge-text.js` | GENERATED (do not hand-edit) — inlined bridge text `enhance.js` embeds in preview pages. |
| `storefront/src/index.js` | Routes `/ldd-preview/*` to `handlePreview` before the passthrough gate. |
| `storefront/src/enhance.js` | `enhanceResponse(..., { preview: true })`: marketing-client stub instead of the real client, bridge injected before the bundle, noindex/CSP headers, robots meta. |
| `storefront/src/client-entry.js` | Preview-mode network guard: swallows `fetch`/`sendBeacon` to `/ldd-marketing/*` with a fake success when `window.__DH_PREVIEW`. |
| `storefront/scripts/build-client-bundle.mjs` | Also builds the preview bridge (`preview-bridge.js` → `dist/` + `preview-bridge-text.js`). |
| `storefront/meta.json` | esbuild metafile for the client-bundle build (generated module graph; no preview-specific entries — the bridge is a separate esbuild entry point). |
| `admin/live-preview/index.js` | Public entry point: re-exports the pane, draft state, compare, protocol, and click-map for the P1-A shell. |
| `admin/live-preview/preview-pane.js` | The pane: toolbar, viewports, fullscreen, resize handle, page navigation, debounced draft apply, publish, inbound-message handling. |
| `admin/live-preview/draft-state.js` | Pure draft state: original/published/draft snapshots, capped undo/redo history, diffs, dirty/changed-count. |
| `admin/live-preview/compare.js` | Original/published/draft diff table for the compare panel (text-only rendering). |
| `admin/live-preview/live-preview.css` | Pane styles, including the fullscreen pin. |
| `admin/live-preview/README.md` | Mount contract for the P1-A shell, server routes, isolation guarantees, message protocol, disclosed limitations. |
| `shared/preview-protocol.js` | 13 postMessage types, `validatePreviewMessage()`, `ALLOWED_PREVIEW_PATHS`. |
| `shared/click-map.js` | 13-component click-to-edit map (element → setting keys), shared by bridge and pane. |
| `tests/preview/run-preview-tests.mjs` | 110-check suite (A worker/session, B jsdom isolation, C pane units). Run after `cd storefront && npm run build`. |

### Open items — gaps vs requirements §v1.3 (honest list)

1. **End-to-end live-origin render pending** (see "Test evidence"
   above) — sandbox workerd limitation under retry; staging
   verification required before release.
2. **Admin-shell mounting not wired.** The P1-A shell (`admin/src/`)
   does not yet import or mount `mountLivePreview`; `admin/src/nav.js`
   still lists Live Design Studio as "coming: P1-B". The pane is built
   and unit-tested standalone, but there is no admin Studio page hosting
   it yet — so the "collapsible controls" half of §v1.3 (a shell layout
   concern) is also not yet in place.
3. **No studio editors feed the preview yet.** Typography (full Google
   Fonts catalog), Appearance, Animation, and Campaign UI are not built
   (STATUS.md: not started), so §v1.3's "integrate all visual settings
   including full Google Fonts catalog" is unmet — the preview renders
   whatever draft config exists, but there is no UI to edit fonts,
   shapes, or animation controls into it.
4. **Desktop viewport is fluid, not fixed 1280 px.** The desktop preset
   is full pane width; only tablet (768) and mobile (390) are fixed
   frame widths.
5. **Draft apply is a debounced full-page reload (350 ms), not instant
   in-place patching.** §v1.3's "instant draft updates" is met as a fast
   reload, not a live hot-patch.
6. **Animation replay restarts CSS animations only.** JS-driven
   sequences that do not listen for `dh:replay-animations` do not
   restart.
7. **One sample product in the page dropdown.** Other products are
   reachable only by in-preview navigation or a `navigate` message;
   there is no product picker.
8. **Idle session expiry is not handled gracefully.** A session that
   expires after 15 minutes of inactivity returns a 401 JSON body
   inside the iframe until the next draft change re-creates it — no
   auto re-create on iframe 401 and no expiry countdown in the pane.
9. **No standalone recommendations preview page.** Recommendations
   render as a section on homepage/product pages through the same
   client modules; that satisfies "render recommendations" via the
   production path, but there is no recommendations-only view.

## Storefront config — 152 keys (99 snapshot + 29 live-only + 20 banner3d + 4 studios)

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
is regenerated with all 152 keys (128 live + 20 banner3d + 4 studios).

**P1-C (2026-12-04):** the extra 20 keys are the `banner3d.*` Campaign Studio
controls for the immersive 2.5D/3D banner (`shared/banner-presets.js`:
`BANNER3D_DEFAULTS`, `CAMPAIGN_PRESETS`, `resolveBanner3d()`; client
`storefront/src/clients/banner.js`). Defaults: preset `merry-bright`, depth 40,
perspective 900, parallax on, emergence `climb`, intensity 60. Re-verified
2026-12-04: `normalize()` on the live KV config still drops **0** keys and
changes **0** values with the 152-key schema. Full spec: `docs/banner-2.5d.md`;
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
