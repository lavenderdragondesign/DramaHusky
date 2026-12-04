# DramaHusky Studio v1.8 — Parity Matrix (Workstream A, P0; P0 integration update 2026-12-04)

> P0 integration (2026-12-04, checkpoint `7bea8eca18`): the client bundle
> replaces `.toString()` serialization — `storefront/src/inject.js` was
> deleted (see "Clients" below); the storefront schema was 128 keys (99
> snapshot + 29 live-only) at P0 — P1-C adds 20 `banner3d.*` keys (now 148); the four studios add 4 keys (now 152);
> cart settings are unified in
> `shared/cart-schema.js`; the cart client is built and registered. The
> `/ldd-marketing/*` serving route is resolved (zone route → `marketing`
> worker). Details in STATUS.md ("⏸ PAUSE CHECKPOINT").

Source of truth: `STOREFRONT_ORIGINAL.js` (LDD ULTRA v6.4.84, SHA-256
`16858e5c…f442e2`) and `MARKETING_ORIGINAL.js` (MARKETING ULTRA v1.3.6).
Phase 0 evidence is in `STATUS.md` (project root). Every row below maps an
original behaviour to its new module. "Ported" means behaviour preserved in
the modular code; "Condensed" means the logic was rewritten in modular form
with the same observable behaviour (storage keys, fetch targets, share URLs,
copy, thresholds) — the original client code is single-line-per-function
minified JS, so a byte-identical port was neither possible nor the goal.
"Open" means a known gap that needs a follow-up before staging.

## Routes

| Original (line 2) | New location | Status |
|---|---|---|
| GET/HEAD `/google054e566d33b5b149.html` | `storefront/src/index.js` + `routes.js` | Ported |
| GET/HEAD `/__ldd/beans.gif`, `/__ldd/beans.png` (inlined base64, `public, max-age=86400`, nosniff) | `storefront/src/assets.js` (`beansAliasResponse` 302s to versioned raw URL; bytes now in `assets/beans/`) | Ported (delivery changed: 302 to versioned URL instead of inline bytes — ARCHITECTURE.md principle 2) |
| `/ldd-control` → admin (no auth on page) | `storefront/src/admin.js` (`adminShell`, `handleAdmin`) | Ported — see security note below |
| `/ldd-control/settings` GET/PUT, Bearer ADMIN_TOKEN, 50 KB cap, origin check, KV `config` | `storefront/src/admin.js` (`handleSettings`) + `shared/security.js` | Ported |
| Policy pages (`/policies/*`, shipping/privacy/refund/terms) light-mode style injection | `storefront/src/enhance.js` (`enhancePolicyPage`, `POLICY_STYLE`) | Ported |
| Enhancement allowlist: `/`, `/products/*`, `/collections/*`, `/about`, `/contact`, `/faq`, `/shipping`, `/blog`, `/ldd-faq`, `/ldd-shipping`, `/ldd-blog` | `storefront/src/routes.js` (`ENHANCE_RE`, `ENHANCE_EXACT`) | Ported |
| Protected regex checkout/payment(s)/order(s)/account/auth/api/login/register | `routes.js` (`PROTECTED_RE`) | Ported |
| `.xml/.csv/.json` passthrough | `routes.js` (`PASSTHROUGH_EXT_RE`) | Ported |
| `ldd-*` → canonical 302s (`/ldd-faq`→`/faq` etc.) | `routes.js` (`CANONICAL_REDIRECTS`), `index.js` | Ported |
| Custom pages faq/shipping/blog via `customPage()` | `storefront/src/pages.js` | Ported (shell CSS condensed — see note) |
| `/ldd-marketing/client.js` injected on every enhanced page, but NO `/ldd-marketing/*` branch in the storefront | `storefront/src/enhance.js` (`MARKETING_CLIENT_TAG`, injected first, verbatim) | Ported as-is. **Serving route RESOLVED 2026-12-04 (live verification):** zone route `dramahusky.com/ldd-marketing*` → `marketing` worker; Cloudflare routes it before the storefront sees it. The storefront correctly has no branch for it |
| Transformed responses: `cache-control: private, no-store`, etag/last-modified stripped | `enhance.js` (`enhanceResponse`) | Ported |
| Safe mode `LDD_SAFE_MODE==='1'` bypasses enhancement | `index.js`, `config.js` (`isSafeMode`) | Ported |

## Settings — storefront (152 keys: 99 snapshot + 29 live-only + 20 banner3d + 4 studios)

The original line-3 `defaults` literal has 99 keys, but the live KV config
(verified 2026-12-04, `scratch/cf-live-config.json`) has **128 keys** — all
99 snapshot keys plus 29 live-only keys the snapshot never defined:
`beansCinematic`, `productSlide`, `shockBg`, `shockBg2`, `shockBorder`,
`shockPrice`, `shockHead`, `shockFootBg`, `shockFootText`, `shockSaveBg`,
`shockSaveText`, `shockOld`, `shockTheme`, `siteTheme`, `themeSnapshot`
(JSON string with the neon theme), `siteDark`, `siteSurface`, `siteLight`,
`siteInk`, `campaignBg`, `campaignBg2`, `campaignText`, `campaignGlow`,
`campaignTile`, `campaignTileText`, `campaignClock`, `campaignClockText`,
`campaignTimerLabel`, `campaignFontSize`. All 99 snapshot keys keep their
EXACT names/defaults from original line 3; the 29 live-only keys carry the
live values as their effective defaults in `shared/config-schema.js`
(`storefrontDefaults`), generated snapshot `config/storefront.defaults.json`
(152 keys, verified by `config/generate-defaults.js`). Verified against the
live config snapshot: `normalize()` drops **0** keys and changes **0**
values — a snapshot-only schema would have dropped live Christmas/campaign
theme settings.
`normalize()` ported rule-for-rule from original line 9: type-check vs
defaults, clamps (beansSize 80–240, beansBottom 0–300, beansIdleSeconds
15–180, beansBubbleSeconds 2–30, welcomeDelay 0–60, bannerRotation 2–60,
bannerHeight 100–160, neon sizes, neonButton gaps/padding/radius/size,
spotlightHeadingSize 16–36, shockwaveGlowLevel 0–100), hex validation,
imageShape allowlist (original/circle/rounded/square/teardrop), headline
truncation to 100 chars, shockwaveGlowDuration allowlist
0|1|3|5|10|always, starter-page fill for empty faq/shipping/blog, and the
migration one-shots v51 (imageShape→circle), v53 (welcomeDelay→0.25),
v649 (old purple button colors rewritten).

**P1-C (2026-12-04):** +20 `banner3d.*` keys (`shared/banner-presets.js` —
`BANNER3D_DEFAULTS`, validated by `normalizeBanner3d()` from `normalize()`).
Defaults: `banner3dEnabled` true, preset `merry-bright`, depth 40, perspective
900, parallax on, emergence `climb`, intensity 60. `normalize()` on the live
KV config still drops **0** keys and changes **0** values (unit test
`tests/unit/banner-presets.mjs` 5/5).

### v53 welcomeDelay quirk (flagged, preserved)
`normalize()` resets a saved `welcomeDelay` to 0.25 whenever the saved
config has `v53Migrated !== true` — even if the saved value was deliberate.
Flagged in a code comment in `shared/config-schema.js`. Do NOT silently
change this; changing it needs Pete's call.

## Settings — marketing

**Key-count correction:** earlier drafts of STATUS.md / ARCHITECTURE.md said the
marketing base has "33 keys". The supplied `MARKETING_ORIGINAL.js` `base`
contains exactly **26 keys** (counted 2026-12-04 from the source:
enabled, analytics, publicCounters, showViews, showFavorites, showShares,
hideZero, counterSize, counterColor, favoriteColor, exit, email, organic,
exitMax, exitDays, exitSeconds, beansSize, headline, message, cta, target,
emailHeadline, emailMessage, delay, privacy, products). The source is
authoritative: `shared/config-schema.js` (`marketingDefaults`) and
`config/marketing.defaults.json` carry the 26 real keys. No keys were
invented to reach 33. `normalizeMarketing()` ports the original marketing
`normalize()` (300-char truncations, exit/beans clamps, legacy headline
rewrites, counterSize 10–22, hex checks, path validation, products[] filter
≤500). The marketing worker (workstream B) imports this schema.

## Clients (original lines 5693–6019)

| Original function | New module | Status / notes |
|---|---|---|
| `installDarkMode` | `clients/dark-mode.js` | Ported (toggle `#ldd-theme-toggle`, `ldd-dark-preference`, dialog suspension) |
| `neonClient` | `clients/neon.js` | Ported (CSS vars, centered options) |
| `stickyPurchaseClient` | `clients/sticky.js` | Ported (5 newest via `/products?sort=newest`, 12 s rotation) |
| `recommendationStyleClient` | `clients/recommendations.js` | Ported ("MORE DRAMA, PLEASE!") |
| `purchaseAccessClient` (View Cart) | `storefront/src/clients/cart.js` (registered first in `clients/index.js`; slot reserved server-side by `enhance.js`) | Ported + fixed (workstream C, P0 integration). Cart settings unified in `shared/cart-schema.js` (`cartDefaults`/`normalizeCart`, `normalizeCartConfig()` adapter in `cart.js`); acceptance re-run **17 PASS / 0 FAIL / 5 NOT TESTED** (real-browser cells C16–C20 still NOT TESTED — see `docs/cart-acceptance.md`) |
| `ultraInject` | **Replaced, not ported** — see "Client delivery" below | The original serialized each client via `.toString()`; that is BROKEN in the modular build (see below). Delivery is now an esbuild-bundled IIFE: `storefront/src/client-entry.js` imports all 16 clients + cart, boots from `window.__DH_CONFIG` in the original ultraInject order/gating (cart first), per-client try/catch isolation; `storefront/scripts/build-client-bundle.mjs` generates the committed `src/client-bundle-text.js` (`</script` escaped at build time), inlined by `enhance.js`. `storefront/src/inject.js` (the planned serializer) was **deleted 2026-12-04** — do not re-add it |
| `client` (main) — dock/Beans | `clients/beans.js` | Ported (shadow host `#ldd-v2`, GIF↔PNG wake, idle/bubble timers, extra nav, footer credit "Customizations made with ♥ by Andrea", image shape/glow, Source Code Pro, legacy-key deletion) |
| `client` — banner + countdown | `clients/banner.js` | Ported (bannerHeight/color/link/extra/rotation, DAYS/HRS/MIN/SEC, campaign fields, expiry hides countdown) + P1-C 2.5D/3D edition: 6 independent layers, official Beans GIF/PNG, emergence + parallax + hover/tap reactions + speech bubble, reduced-motion/static fallback, flat fallback when `banner3dEnabled=false`; presets in `shared/banner-presets.js` (Merry & Bright first). All copy live HTML, zero `<text>` in SVGs — see `docs/banner-2.5d.md`, verified `scratch/verify-banner-3d.mjs` 46/46 |
| `client` — welcome popup | `clients/welcome.js` | Ported (`ldd-welcome-dismissed`, sessionStorage `ldd-welcome-seen`, focus return) |
| `client` — back-to-top | `clients/back-top.js` | Ported (500 px threshold) |
| `client` — shop tools: search | `clients/search.js` | Ported (fuzzy search over `/meta-feed.csv` + 11 collections, native-search interception) |
| `client` — shop tools: favorites | `clients/favorites.js` | Ported (`ldd-shop-v2-favorites`, POST `/ldd-marketing/event` favorite_add/remove, `ldd-count-update`) |
| `client` — shop tools: share | `clients/share.js` | Ported (facebook/pinterest/twitter/instagram/copy/native share URLs verbatim) |
| `client` — shop tools: grid + badges | `clients/grid.js` | Ported (`ldd-shop-v2-grid` compact/large, SALE badge on verified price drop) |
| `client` — perf | `clients/perf.js` | Ported (`ldd-perf-metrics` LCP/CLS/TTFB, hover prefetch max 5, lazy images, background suspension flag) |
| `customPage` | `storefront/src/pages.js` | Ported (titles, icons, 12-collection nav, block rendering, `esc()`). NOTE: the original line 5967 embeds a long header/style shell; the P0 port keeps the same structure/titles/nav with condensed CSS. A P1 visual pass may restyle; content/behaviour unchanged |
| `sizeChartClient` | `clients/size-chart.js` | Ported (dialog `#dh-size-dialog`, Inches/Centimeters toggle, backdrop/Escape/close, focus return). OPEN: chart images — see below |
| `shockwaveClient` | `clients/badges.js` | Ported (badges, glow, centered titles, titleMax scaling, glowDuration allowlist) |
| `DRAMAHUSKY_LOGO` (base64, line 5958) | `storefront/src/assets.js` (`LOGO_URL` = versioned Beans PNG) | Replaced by versioned URL per ARCHITECTURE.md principle 2 |

### Client delivery — the `.toString()` finding (P0 integration, 2026-12-04)

The original `ultraInject` serialized each client function with
`.toString()` and inlined the source into the page. The P0 plan was to
reproduce that in `storefront/src/inject.js`. That plan was abandoned
after the finding that **esbuild does not inline module-level bindings**:
serialized source referenced names that do not exist in browser scope
(`SEARCH_COLLECTIONS`, `SHARE_URLS`, `SIZE_CHART_ASSETS`, `GRID_KEY`, and
15 module-level names in `cart.js`) — a `ReferenceError` at runtime for
5 clients. The replacement is a real bundle (Option 1):

- `storefront/src/client-entry.js` — browser entry; imports all 16 clients
  + cart from `clients/index.js` (cart registered first), boots from
  `window.__DH_CONFIG` in the original ultraInject order/gating, per-client
  try/catch isolation, `cleanShopping` override preserved.
- `storefront/scripts/build-client-bundle.mjs` — esbuild (minified IIFE,
  `dist/client-bundle.js`, 53,357 bytes measured) → generates committed
  `src/client-bundle-text.js`, `</script` escaped at build time (zero
  occurrences in the bundle text of this build).
- `storefront/src/enhance.js` — inlines `window.__DH_CONFIG` + the bundle
  at the end of `<body>`; config JSON still uses `<` → `\u003c` escaping
  (`serializeForHtml` in `shared/security.js`).
- `storefront/src/inject.js` — **deleted**; no `.toString()` serialization
  of client functions remains anywhere in the tree.
- Unresolved: jsdom smoke test of the built bundle hangs (possible infinite
  MutationObserver microtask loop — unproven real-browser vs jsdom-only).
  See STATUS.md ("⏸ PAUSE CHECKPOINT", item 1). Do not call P0 verified
  until bisected.

### Storage keys preserved
localStorage: `ldd-favorites` (dead wishlist only — not read), `ldd-welcome-dismissed`,
`ldd-perf-metrics`, `ldd-dark-preference`, `ldd-shop-v2-favorites`, `ldd-shop-v2-grid`;
sessionStorage: `ldd-welcome-seen`. Legacy keys deleted on load:
`ldd-shop-recent`, `ldd-shop-v2-recent`, `ldd-shop-v1-recent`.

### Client fetches preserved
`/products?sort=newest`, `/meta-feed.csv`, `POST /ldd-marketing/event`
(favorite add/remove, share), Google Fonts preconnect + Source Code Pro.

## Dead code removed (NOT ported) — Phase 0 evidence

| Removal | Evidence (STATUS.md) | Location of note |
|---|---|---|
| `/ldd-wishlist` branch | Not in the passthrough allowlist, so `return fetch(r)` fires before the branch is ever evaluated | `routes.js` (`REMOVED_ROUTES`), `index.js` comment, this doc |
| Admin `draw()` SEO + Analytics branches | Tabs array has no SEO/Analytics entries — unreachable | P1 admin scope; not in P0 shell |
| 17 dead admin labels (ultra, glow, recent, shape, newestHome, newestDefault, circular, sizePills, squareSwatches, hideCartHeader, dark, beansCart, sticky, seo, title, description) | Keys absent from `defaults` | Not present in `admin.js` tab/field lists |
| Orphaned flags `holographic`, `aurora` | No UI, no visible use (defaults keep the keys for compat; `cleanShopping` still forces them off in `client-entry.js`) | `config-schema.js` (keys preserved), `client-entry.js` |
| `ldd-history` write | Permanently disabled (`if(false&&...)`) | `beans.js` header comment |
| Duplicate `isSizeFinder` (dark-mode vs neon `isSizeFinderLocal`) | Two definitions, lines 5694 / 5731 | Single `window.__dhIsSizeFinder` in `dark-mode.js`; `neon.js` reuses it |
| `ultraInject(c)+''+''` double empty-string concat | Cosmetic | Not reproduced in the bundle entry |

## Security notes

- Admin page (`/ldd-control`) is unauthenticated in the original; only the
  settings endpoints are Bearer-gated. The P0 shell preserves this exactly
  and says so in a code comment in `storefront/src/admin.js`. **P1 must add
  authenticated admin sessions — do not present the P0 shell as final.**
- No secrets in the repo (verified by grep — see verification section in the
  workstream report). `ADMIN_TOKEN` is referenced by binding name only.
- `esc()` is used in `customPage` (as in the original) and config values
  interpolated into injected CSS/HTML pass through `normalize()` +
  `\u003c` escaping.

## Assets

- `assets/beans/beans.gif` (702,369 B) and `assets/beans/beans.png`
  (42,598 B) were decoded from the originals' base64 payloads
  (lines 11–5691) and verified byte-exact against the original decode
  (GIF89a, looping). No base64 remains in Worker code.
- `assets/beans/` in the GitHub repo root layout: the P0 mirror holds the
  files at `repo/assets/beans/`; the live repo root copies (main `46601e13`)
  are the same bytes.

## Open items (P0, for follow-up — not silently closed)

1. **Size-chart images:** the original embeds two ~1.1 MB `data:image/webp`
   chart images in line 5976. They are now extracted to
   `assets/size-chart/gildan-5000-in.webp` (272,332 B) and
   `gildan-5000-cm.webp` (276,950 B), both valid WebP 1536×1024, decoded
   from original line 5976 (byte-identical sources). **Still open:** the
   files are local-only (binaries, not on the dev branch — see STATUS.md)
   and **no worker route serves `/assets/size-chart/*` yet**, so with
   `shopSizeChart` on the client HEAD-check warns and the dialog images
   404. Needs a serving route or a GitHub-raw URL switch before any
   staging test with the size chart on.
2. **Marketing key count:** 26 real keys vs "33" claimed in earlier drafts
   (see above). ARCHITECTURE.md now says 26. If a 33-key marketing config
   exists live, it must be supplied — do not invent keys.
3. **`/ldd-marketing/*` serving route:** ~~unverified live~~ **RESOLVED
   2026-12-04** — zone route `dramahusky.com/ldd-marketing*` → `marketing`
   worker (see Routes table above).
4. **KV id / routes / bindings:** `storefront/wrangler.toml` now carries the
   live KV id (`ba63b93a…`, DRAMAHUSKY_SETTINGS) and the live worker name
   `dramahusky-newest-sort2`; routes are documented as comments. Marketing
   wrangler ids come from live config before any deploy.
5. **Custom-page shell CSS:** condensed in P0 (see table). Verify visually
   against the original in staging (P1 visual pass).
6. **Cart client:** ~~workstream C (`clients/cart.js`, `maybeReserveCartSlot`
   in `enhance.js`, `// TODO(P0-C)` in `clients/index.js`)~~ **DONE in P0
   integration** — `clients/cart.js` built and registered first, real slot
   reservation in `enhance.js` (HTMLRewriter-verified 13/13), cart schema
   unified in `shared/cart-schema.js`, acceptance **17 PASS / 0 FAIL /
   5 NOT TESTED** (real-browser cells C16–C20 still NOT TESTED).
7. **Live verification:** no live browser / staging test was run in P0
   (local `node --check` + esbuild bundle only). Staging harness is
   workstream C's scope.
