# Live Design Studio — preview pane (`admin/live-preview/`)

P1-B: the preview half of the resizable split-pane admin (v1.3 + master
prompt §9). This folder is the **preview pane only** — it does NOT build
the admin shell. The P1-A admin shell mounts it (see "Mount contract").

## What it is

A real storefront preview: the iframe renders actual catalog pages
through the same storefront worker (origin proxy + HTMLRewriter
enhancement pipeline) as production, with **draft** settings applied.
Nothing in the preview is a mockup.

## Mount contract (P1-A)

```js
import { mountLivePreview, createDraftState } from './live-preview/index.js';
import { storefrontDefaults } from '../../shared/config-schema.js';

const draftState = createDraftState({
  original: storefrontDefaults,          // storefront defaults
  published: await fetchPublished(),     // GET /ldd-control/settings
});

const pane = mountLivePreview(document.getElementById('studio'), {
  draftState,
  // Called (debounced) on every draft/mode change. MUST POST the draft to
  // the preview session; the pane then tells the bridge to reload.
  createSession: async (draft, mode) => {
    const r = await fetch('/ldd-preview/session', {
      method: 'POST',
      headers: {
        'authorization': `Bearer ${adminToken}`,
        'content-type': 'application/json',
      },
      body: JSON.stringify({ draft, mode }), // mode: draft|published|original
    });
    if (!r.ok) throw new Error(`preview session HTTP ${r.status}`);
    return r.json(); // { token, mode, expiresAt }
  },
  revokeSession: async () => {
    await fetch('/ldd-preview/session', {
      method: 'DELETE',
      headers: { 'authorization': `Bearer ${adminToken}` },
    });
  },
  // Explicit publish ONLY — the pane never publishes by itself.
  onPublish: async (draft) => {
    const r = await fetch('/ldd-control/settings', {
      method: 'PUT',
      headers: {
        'authorization': `Bearer ${adminToken}`,
        'content-type': 'application/json',
      },
      body: JSON.stringify(draft),
    });
    if (!r.ok) throw new Error(`publish HTTP ${r.status}`);
    return r.json(); // the saved (normalized) published config
  },
  onSelect: (sel) => openSettingsSection(sel.keys), // click-to-edit
  onBlocked: (b) => console.info('[preview blocked]', b),
  onError: (e) => showToast(e.message),
});
```

`mountLivePreview` returns `{ el, destroy(), getState(), refresh() }`.
`destroy()` revokes the session (best effort) and removes the pane.

Include `live-preview.css` in the admin shell. The pane root is a flex
child; its left-edge handle resizes it within the shell's split layout.

## Server side (storefront worker)

| Route | Auth | Behaviour |
|---|---|---|
| `POST /ldd-preview/session` | Bearer `ADMIN_TOKEN` | Body `{ draft?, mode? }`. Merges the draft over the **published** config with the same `normalize()` as the settings API, stores the resolved render config under `preview:<id>` in the SETTINGS KV (15-min TTL), sets an HttpOnly `SameSite=Strict` cookie `dh-preview=<id>.<hmac>`. Returns `{ token, mode, expiresAt }`. The token is also in the body for non-browser clients — **never put it in a URL**. |
| `DELETE /ldd-preview/session` | Bearer `ADMIN_TOKEN` | Revokes the session (KV delete + cleared cookie). |
| `GET /ldd-preview/*` | Cookie session | Renders the storefront path after the prefix with the session config through `enhanceResponse(..., { preview: true })`. Draft state persists across navigation (it lives server-side). Protected paths (checkout/payment/account/auth/api/login/register) → 403. Non-previewable paths → 404. |

The published config (`config` KV key) is **never written** by any preview
request — only TTL'd `preview:<id>` keys. `mode: 'original'` renders
storefront defaults, `'published'` renders the live published config,
`'draft'` (default) renders published + draft.

Preview responses carry `cache-control: private, no-store`,
`x-robots-tag: noindex, nofollow`, a `<meta name="robots">` tag, and
`content-security-policy: frame-ancestors 'self'`. Production responses
are untouched — no frame protection is weakened globally.

## Isolation guarantees

- The real marketing client (`/ldd-marketing/client.js`) is **not**
  injected in preview; a no-op stub defines `window.__dhMarketing` /
  `window.__lddTrack` instead.
- The client bundle boots in preview mode (`window.__DH_PREVIEW`) and
  swallows `fetch`/`sendBeacon` to any `/ldd-marketing/*` URL with a fake
  success (see `storefront/src/client-entry.js`).
- The preview bridge (`storefront/src/preview-bridge.js`, inlined before
  the bundle) redirects `localStorage`/`sessionStorage` keys `ldd-*`,
  `lddm-*` and the native cart store `store_cart` to an in-memory store,
  blocks checkout/cart/account navigation and form submits, intercepts
  Add-to-Cart clicks (simulated: cart becomes populated, toast shown),
  and seeds simulated cart states on `dh-preview:cart-state`.
- No analytics writes, no real favorites/shares, no subscriptions, no
  outbound campaigns, no real cart mutations, no checkout — in preview.
  Blocked attempts are logged on `window.__dhPreview.blocked` and
  reported to the pane as `dh-preview:blocked`.

## Message protocol

Defined in `shared/preview-protocol.js` (both sides validate origin ===
`location.origin` and the message schema; unknown/malformed messages are
dropped). No message carries a secret or token.

- Admin → preview: `dh-preview:apply` `{draftVersion}` (reload with the
  new server-side draft), `dh-preview:navigate` `{path}`, `dh-preview:theme`
  `{theme}`, `dh-preview:replay` (restart CSS animations in place),
  `dh-preview:cart-state` `{state}`, `dh-preview:edit-mode` `{enabled}`,
  `dh-preview:ping`.
- Preview → admin: `dh-preview:ready` / `dh-preview:navigated` `{path}`,
  `dh-preview:selected` `{component, label, keys[]}`,
  `dh-preview:blocked` `{kind, detail}`, `dh-preview:pong`,
  `dh-preview:error` `{message}`.

## Click-to-edit

Mapping table: `shared/click-map.js` (single source of truth, used by the
bridge and the pane). While edit mode is armed (default on), clicking a
mapped element selects it (lime outline in the preview) and reports
`{ component, label, keys }` to `onSelect`; the click's normal navigation
is prevented. Unmapped clicks behave normally. Order is most-specific
first (countdown tiles before banner, cart button before generic buttons).

Components mapped: countdown, discount tile, campaign bubble, campaign
headline, banner, Beans, View Cart, welcome popup, product card, search,
back-to-top, navigation, button.

## Draft state (`draft-state.js`)

`createDraftState({ original, published })` — pure logic, no DOM.
`set(path, value)` / `patch(partial)` / `replace(config)`,
`undo()` / `redo()` (capped history, default 100), `resetToPublished()` /
`resetToOriginal()`, `markPublished(config)` after a successful publish,
`dirty`, `changedCount`, `diffVsPublished()` / `diffVsOriginal()`,
`subscribe(fn)`. Keys are dotted paths (`cart.modalCopy` works).

## Compare

The toolbar mode select switches the iframe render between draft /
published / original (via the session `mode`). The Compare button opens a
panel (`compare.js`) listing every key that differs between any of the
three snapshots, side by side.

## Limitations (disclosed, not hidden)

- **Native framing is used, not an isolated renderer.** The admin shell
  and the preview are served by the same worker on the same origin, so a
  same-origin `<iframe>` renders the real storefront. If the admin is ever
  served cross-origin, `frame-ancestors 'self'` on preview responses must
  be revisited — do not silently widen it.
- **Draft apply is a reload, not a live patch.** Applying a draft
  re-renders the whole preview page (debounced 350 ms). Individual
  settings are not hot-patched in place; the reload is fast (local
  worker) and always shows the true render.
- **Animation replay restarts CSS animations** (freeze + reflow +
  release) and dispatches `dh:replay-animations` for JS-driven
  entrances; JS-driven sequences that do not listen for that event do
  not restart.
- **jsdom has no layout engine**: viewport switching is verified by the
  frame width/style change, not by rendered pixels; real-browser visual
  checks are still on the manual checklist (see `tests/preview/`).
- The preview always renders the **enhanced** view (`enabled=true`),
  even if the published config has enhancements off — preview shows what
  the design *would* look like; it never changes the published flag.
