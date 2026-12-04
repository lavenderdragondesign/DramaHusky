# View Cart — Acceptance Record (v1.5, P0)

Owner: workstream C. Date: 2026-12-04. Status: **implementation + jsdom
acceptance complete (17 PASS / 0 FAIL / 5 NOT TESTED)**. The 5 NOT TESTED
cells need a real browser (Playwright/manual) — the release stays blocked
on those until they are run, per v1.5.

Files:
- `storefront/src/clients/cart.js` — the fix (ESM, zero imports, self-contained)
- `tests/cart/run-acceptance.js` — jsdom acceptance runner (`npm test` in `tests/cart/`)
- `tests/cart/harness/mock-origin/server.js` + `mock-native.js` — mock MyDesigns origin
- `tests/cart/harness/worker/worker.js` + `wrangler.toml` + `seed-settings.mjs` — harness worker stand-in + local KV seed
- `tests/cart/package.json` — jsdom 31.0.1 (installed; no browser automation installed)

## §Investigation (Step 1 — live public storefront, 2026-12-04)

Fetched (read-only GETs, no auth, no checkout): `https://dramahusky.com/`,
`/products/aroo-means-no-tee-5515365`, `/collections/all`, plus the JS
chunks the pages reference. All findings are from those public responses.

### Native header/cart control markup
- **There is NO server-rendered cart control.** The SSR HTML contains no
  cart markup at all: the `<nav>` has Home / Products / Collections links,
  About / Contact links, and Search buttons (`aria-label="Search products"`).
  No `header` cart button, no badge element, no `data-testid` cart node,
  no `href="/cart"` in SSR HTML.
- **The native cart control is client-rendered by the Vue app**
  (`/assets/main-*.js` → `StoreDetailedLayout-*.js` → `cart-DlWTb3w9.js`).
  It is a **floating button rendered ONLY when itemCount > 0**:
  ```html
  <button class="fixed right-6 bottom-6 z-50 flex size-14 items-center justify-center rounded-full text-white shadow-lg"
          style="background-color:<store accent>"
          aria-label="Open cart, N item(s)"> <!-- IconCart svg + <span>N</span> -->
  ```
  When the cart is empty the button is **not rendered at all**. Clicking it
  calls the native store's `openCart()`, which sets `isCartOpen=true` and
  opens the native cart drawer (`aria-label="Your Cart"`). There is no
  `/cart` navigation anywhere in the native flow.

### Cart JSON endpoint: NONE — state is UNKNOWN from the server side
- `GET /cart.js` → MyDesigns "Not found" page (57 bytes).
- `GET /cart.json` → MyDesigns "Not found" page (57 bytes).
- `GET /cart` → **404** (confirmed live, follows to the 404 page).
- No native cart store/event on `window` (the Vue store is module-internal;
  only the LDD `window.__ldd*` flags are global). No `__NEXT_DATA__`.

### Authoritative cart-state source — FOUND (native store, not an endpoint)
The native cart store (`assets/cart-DlWTb3w9.js`, fetched and read) keeps
state in **`localStorage` key `store_cart`**: an array of items
`{ publicationId: number > 0, itemId: number | null, quantity, price, … }`.
- It reads `store_cart` on load, validates **every** item (any invalid item
  → the **whole array is discarded**, treated as empty), derives
  `itemCount = sum(quantity)`, persists every change back to `store_cart`,
  and syncs cross-tab via a `storage`-event listener. Related keys:
  `store_cart_meta`, `store_cart_checkout_intent`.
- `store_cart` **is** the native cart store — the same value the native
  drawer renders from. Reading it with the native validator mirrored
  exactly (`readNativeCartItems` in cart.js) is reading native state, not
  a scrape and not a "localStorage-only guess". This is documented in
  cart.js and is the deliberate, narrow exception to "never infer empty
  state from localStorage alone": the rule targets *unrelated* keys
  (e.g. `ldd-*` favorites/welcome keys); here the key *is* the cart.
- **Corroboration rule:** when the native floating button IS mounted, its
  `aria-label` count must agree with the `store_cart` count. Disagreement
  → state UNKNOWN (native app not yet hydrated/synced) → preserve native
  behavior + diagnostic, never guess.
- **Confirmed-empty** = valid empty `store_cart` array AND no native button
  rendered (two independent native signals agree — the native app renders
  no button when empty). **Populated** = count > 0. **Unknown** = corrupt
  (unparseable / non-array) `store_cart`, `localStorage` unavailable, or
  native-badge/store disagreement. Unknown → click the native node if
  present, otherwise a transient status notice only. **Never navigate to
  `/cart`** (it 404s — that is the original bug's mechanism).
- Add-to-cart writes `store_cart` synchronously from the product-page
  "Add to Cart" button; the native floating button then appears.

### Consequences for the slot (for workstream A)
- The SSR header has no native cart control to sit next to, so the slot
  cannot be "next to the native button" server-side. The slot belongs in
  the only server-rendered header tools area: the `ml-auto … sm:flex`
  `<div>` holding About / Contact / Search (see integration point below).
- Our button is therefore a **persistent** View Cart control (visible even
  when empty — unlike the native button, which only appears when
  populated). That is the intended v1.5 UX: stable, always-visible,
  no flash/jump. When populated it delegates to the native floating button
  (opens the native drawer); it never replaces checkout.
- Beans: `GET /__ldd/beans.png` → **200** (live). Modal uses that URL by
  default; the harness serves the real repo asset `assets/beans/beans.png`.

## Acceptance matrix (v1.5) — REAL results

Run: `cd tests/cart && npm test` (starts mock origin :18091 + harness
worker :18092, runs jsdom). Run on 2026-12-04: **17 PASS, 0 FAIL,
5 NOT TESTED**. Full log is the runner's stdout; per-cell evidence below.

| # | Cell | Result | Evidence |
|---|---|---|---|
| C1 | Hard refresh, empty, home: one button in slot, init + no-anim markers | PASS | status=mounted, buttons=1 |
| C2 | Empty click → modal, NOT /cart navigation | PASS | modal present, copy exact, Beans img `/__ldd/beans.png`, URL unchanged, native not opened |
| C3 | Populated click → native drawer, badge=2, no modal | PASS | `__nativeCartOpened=true`, drawer present, badge "2" |
| C4 | Add item → badge 1; remove → badge hidden | PASS | afterAdd badge=1, afterRemove badge hidden |
| C5 | Button mounts on collection / product / extra pages | PASS | status=mounted on all three |
| C6 | Slow network: slot in raw served HTML, button mounts after load | PASS | `data-dh-cart-slot` present in raw HTML (delay=1200 ms page) |
| C7 | Client navigation (popstate) → badge stays 3 | PASS | badge=3 after popstate |
| C8 | Keyboard: native `<button>` + keyboard-style click → modal | PASS | `BUTTON type=button`, modal opens. Real Enter/Space press NOT TESTED (C18) |
| C9 | Escape (cancel) closes modal, focus returns to View Cart | PASS | closed, focus was on Close on open, focus returned to button. Simulated via `cancel` event (see limits) |
| C10 | Focus trap: Tab from last focusable wraps to first | PASS | activeElement = close button after Tab from Continue Shopping |
| C11 | Unknown (corrupt `store_cart`) → no modal, no navigation | PASS | state=unknown, no modal, URL unchanged |
| C12 | Kill switch `cart.enabled=false` → no button, native untouched | PASS | status=disabled, no button |
| C13 | No slot → module does nothing, native untouched | PASS | status=no-slot, no button |
| C14 | Double init → still one button | PASS | first=mounted, second=already-initialized, buttons=1 |
| C15 | Static guards: no setInterval, no body observer, no /cart nav, no legacy localStorage keys | PASS | all false (see grep report) |
| C16 | Mobile viewport (390 px): modal fits, button reachable | NOT TESTED | jsdom has no layout engine; needs real browser |
| C17 | Reduced-motion: no modal/button animation | NOT TESTED | jsdom cannot render; `prefers-reduced-motion` CSS block present in cart.js — visual check needed |
| C18 | Real Enter/Space key press opens modal; real Escape closes it | NOT TESTED | jsdom cannot synthesize native key activation or dialog `cancel`; see C8/C9 simulations |
| C19 | Animations on/off modes: button excluded in all modes | NOT TESTED | `data-dh-no-anim` + CSS verified statically (C1/C15); visual check needs real browser with animations enabled |
| C20 | Zero CLS / no jump on hard refresh + slow network (visual) | NOT TESTED | slot reservation is server-side in raw HTML (C6) but layout shift needs a real-browser paint measurement |

### Runner limitations (jsdom — stated, not hidden)
- jsdom does **not** execute `<script type="module">`. The harness worker
  serves the real ESM cart.js + module init exactly as a browser would
  receive it, but the runner loads the same served source and evaluates it
  in-window with `export` keywords stripped (test-only transform in
  `run-acceptance.js`) and calls `initCartSlot()` as the esbuild client
  bundle entry (`storefront/src/client-entry.js`, cart first) will.
- jsdom implements `HTMLDialogElement` but **not** `showModal()`/`close()`.
  cart.js falls back to `setAttribute('open','')` when `showModal` throws,
  so jsdom exercises the **fallback path**, not native dialog show. Escape
  is tested by dispatching the `cancel` event browsers fire on Escape.
- No layout engine: no CLS, viewport, or reduced-motion rendering checks.
- No browser automation was available: Playwright/Puppeteer are **not
  installed** (`npx --no-install` fails for both); no heavy browser was
  installed, per the task. Manual checklist for C16–C20 is below.

### Manual checklist (real browser — still open)
1. Open harness (`node tests/cart/harness/mock-origin/server.js 18080` then
   `node tests/cart/harness/worker/worker.js 18787 18080`), visit
   `http://127.0.0.1:18787/` in Chrome/Firefox: hard refresh, confirm the
   View Cart button is present at first paint with no jump (C20).
2. Empty cart: press Enter, then Space, on the button → modal each time;
   press Escape → modal closes, focus back on the button (C18).
3. DevTools mobile emulation 390 px: button reachable, modal fits, no
   horizontal overflow (C16).
4. `prefers-reduced-motion: reduce` emulation: open modal — no entrance
   animation (C17). Toggle the site's animation modes on/off: button never
   animates in (C19).
5. Add a shirt on the product page, confirm the badge goes 1 and the
   native floating button appears; click View Cart → native drawer opens.

## Verification greps (run 2026-12-04)
- `node --check storefront/src/clients/cart.js` → OK. Same for
  `tests/cart/run-acceptance.js`, `harness/mock-origin/server.js`,
  `harness/worker/worker.js` → OK.
- `setInterval` in cart.js: **none**. `setTimeout`: **one** — the 4 s
  auto-hide of the transient status notice only (not polling, not state).
- `MutationObserver` in cart.js: **one instance**, observing **only the
  native cart button element** (childList/characterData/attributes,
  `aria-label` filter), disconnected when the node is removed. No
  `document.body` observation anywhere.
- `/cart` navigation in cart.js: **none** (only comments documenting that
  `/cart` is a 404 and must never be navigated to).
- `localStorage` in cart.js: only the `store_cart` read inside
  `readNativeCartItems` (+ comments). No legacy `ldd-*` keys, no favorites.
- Imports in cart.js: **one** — `{ cartDefaults, normalizeCart }` from
  `shared/cart-schema.js` (the unified cart schema; the old TODO to import
  it at integration is done — cart.js line 64). No dependency on other
  workstream files.

## Integration point (done — esbuild client bundle, `inject.js` deleted 2026-12-04)
cart.js is imported by `storefront/src/clients/index.js` (`cart: initCartSlot`,
first in `CLIENT_ORDER`) and booted by `storefront/src/client-entry.js` as:
```js
import { initCartSlot } from './cart.js'; // via clients/index.js registry
// …inside the client-bundle entry, after the slot exists in the DOM:
run('cart', () => R.cart(c)); // c is the storefront config; cart.js reads config.cart
```
Server-side slot hook — add to `storefront/src/enhance.js`
(HTMLRewriter pipeline; A owns this file, C must not edit it):
1. In the header tools area, inject the reserved slot **before first
   paint**. The live SSR tools container is the `<div class="ml-auto
   hidden items-center gap-1 sm:flex">` that holds About / Contact /
   Search. Exact insertion (string/rewrite equivalent — adapt to A's
   HTMLRewriter element handler):
   ```html
   <li data-dh-cart-slot style="display:inline-flex;align-items:center;min-width:132px;min-height:44px;list-style:none"></li>
   ```
   inserted as the **last child** of that tools `<div>` (so the button
   sits right of Search, in the header, on every allowlisted page:
   `/`, `/products/*`, `/collections/*`, `/about`, `/contact`, `/faq`,
   `/shipping`, `/blog`, `/ldd-faq`, `/ldd-shipping`, `/ldd-blog`).
   The `min-width`/`min-height` reserve the layout space — that is what
   kills the flash/jump; do not render the slot with zero size.
2. Respect the kill switch in enhance.js: if `cart.enabled === false`
   (or safe mode), **do not inject the slot** — cart.js then finds no
   slot and leaves the native control untouched (verified C13). If the
   slot is injected, cart.js mounts exactly one button (verified C14).
3. Config: pass the whole storefront config object to `initCartSlot`
   (it reads `config.cart`); cart defaults live in cart.js until
   `shared/cart-schema.js` lands, at which point swap the local
   `DEFAULT_CART_CONFIG` for the shared import (same key names).
4. Do NOT re-introduce a second button, a MutationObserver over the body,
   or any `/cart` link. The native floating button must stay mounted by
   the native app — cart.js only *clicks* it when populated; it never
   removes, hides, or restyles it.

## What C could not verify
- Wrangler/miniflare path: `tests/cart/harness/worker/wrangler.toml` is
  written and `seed-settings.mjs` verified (100 keys: 99 storefront
  defaults + `cart`), but `wrangler dev --local` produced no usable output
  in this sandbox (wrangler version check also returned empty), so the
  wrangler path is **documented, not verified**. The plain-node path
  (mock origin + harness worker + `npm test`) is the verified path.
- Real-browser cells C16–C20 (above) — no Playwright/Puppeteer installed.
- Live behavior against the real worker: the harness mocks the origin;
  the slot injection must be re-verified once A lands enhance.js.
