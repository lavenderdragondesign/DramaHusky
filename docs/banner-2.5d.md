# DramaHusky Studio v1.8 — Immersive 2.5D/3D Promotional Banner (P1-C, 2026-12-04)

Requirements v1.1 (Campaign Studio) + v1.6 (2.5D/3D banner). Implementation:
`storefront/src/clients/banner.js` (rewritten), `shared/banner-presets.js`
(presets + control schema), `shared/config-schema.js` (+20 `banner3d.*`
keys; schema is now **148 keys**: 99 snapshot + 29 live-only + 20 banner3d).
Verification: `tests/unit/banner-presets.mjs` (**5/5**) and
`scratch/verify-banner-3d.mjs` (**46/46**, jsdom, built bundle).

## What is built (working, not a concept)

A layered banner rendered by the existing `banner` client (same boot order,
same `#ldd-banner` mount point before `<header>`). All promo copy is **live
HTML text** — headline (`<h2>`), subtitle (`<p>`), discount tile, countdown
digits, speech bubble. No sale copy or countdown digits exist in any image
or SVG (verified: zero `<text>` elements in the banner SVGs).

### Layers (independent, each with its own depth + parallax factor)

| # | Layer | Class | Depth (translateZ) | Contents |
|---|---|---|---|---|
| 1 | Background environment | `.dh-b-bg` | −80px | CSS gradient (`campaignBg`→`campaignBg2`) + radial glow, no image |
| 2 | Seasonal scenery | `.dh-b-scenery` | −50px | Inline SVG per preset: snowflakes / bats / confetti / fireworks / hearts |
| 3 | Background decor | `.dh-b-decor` | −25px | Inline SVG: string lights / pumpkins / sale tags / fireworks / hearts |
| 4 | Dimensional Beans mascot | `.dh-b-mascot` | +60px | Official Beans GIF (`/__ldd/beans.gif`), drop-shadow depth, ground shadow ellipse; speech bubble (`role=status`) |
| 5 | Live HTML copy | `.dh-b-copy` | +20px | Headline, subtitle, discount tile, countdown (all live text) |
| 6 | Foreground accents | `.dh-b-fg` | +90px | Inline SVG snowdrift + paw prints (overlaps the mascot's paws) |

The mascot **climbs out of the banner**: entrance animation rises it from
behind the foreground drift (`climb` default; `pop` / `rise` / `none` via
`banner3dEmergence`), with a shadow that scales in with it. Subtle breathing
(scale 1↔1.018) runs on the mascot image. Hover/focus tilts the mascot and
shows the speech bubble; **tap/click toggles it (touch equivalent)**; it also
says hi once shortly after emergence. The mascot is a real `<button>` with an
accessible label, so keyboard users get the same reaction.

### Motion system

- **Parallax:** pointermove over the stage → `rotateX/rotateY` (±4–5° ×
  intensity) + per-layer `translate3d` (depth factor × pointer offset).
  Transform/opacity only, rAF-throttled. Pointer events cover touch drag.
- **Pause offscreen:** `IntersectionObserver` toggles `.dh-paused`
  (freezes all animations) and stops/starts the 1 s countdown interval;
  `visibilitychange` does the same for hidden tabs. The deadline is absolute,
  so resume is exact — no fake urgency, no reset on refresh.
- **Countdown:** digits update only when changed, tabular numerals, fixed
  tile widths (no layout shift). Expired/invalid deadline hides the
  countdown; the banner and headline stay.
- **Reduced motion:** `matchMedia('(prefers-reduced-motion: reduce)')` →
  `.dh-reduced` class + a CSS `@media` backstop: no entrance, no breathing,
  no parallax, and the **static Beans PNG** is served instead of the GIF.
  The bubble then only appears on tap/click, never automatically.
- **Static fallback:** image `onerror` swaps GIF → PNG; `banner3dEnabled:
  false` renders the exact P0 flat banner (verified in jsdom).

### Layout (no clipping / no overflow)

- Desktop: CSS grid `minmax(150px,230px) 1fr` — mascot left, copy centred
  right; `min-width:0` on the copy so long headlines wrap instead of
  overflowing; stage `min-height: max(220px, bannerHeight)`.
- `banner3dDesktopLayout: center` — copy centred, mascot absolute
  bottom-left (170 px gutter reserved).
- Mobile (≤600 px): single-column stack — mascot on top (scaled by
  `banner3dMobileMascot`), copy below; `banner3dMobileLayout: compact`
  additionally hides the subtitle and shrinks tiles. Fluid widths only; no
  fixed pixel widths on copy elements.
- **Honest limit:** jsdom has no layout engine, so clipping/overflow at
  desktop + mobile widths is verified only at DOM/CSS level (media query +
  stack rules present, fluid grid, `min-width:0`). True paint measurement
  needs a real browser — open item for the coordinator's real-browser pass.

## Campaign presets (shared/banner-presets.js)

`merry-bright` (Christmas — recreates `references/current-promo.webp`:
"MERRY & BRIGHT SALE", "Half the price. All the drama.", 50% tile, "SALE
ENDS IN" countdown, snow + string lights + snowdrift), `halloween`,
`black-friday`, `cyber-monday`, `new-year`, `valentines`, `custom`.

**Saved values always win:** a preset only fills campaign fields the saved
config leaves empty (headline, subtitle, discount, discount label, timer
label, bubble) and only supplies theme colours when a campaign colour key is
missing/invalid. The live Christmas palette Pete already saved
(`campaignBg #102B1C` etc.) is therefore untouched by picking the preset —
the preset theme is the fallback for a fresh config. To apply a preset's
exact colours (e.g. the reference's purple `#2A0E4A`), the Campaign Studio
must write the preset theme into the campaign keys as an explicit user
action ("Apply preset theme") — never silently. `custom` fills nothing.

Note: the live config's `campaignDiscountLabel` is the schema default
`'OFF'` (non-empty), so with the preset the tile reads **"50% OFF"**, not
the reference's "OFF WHOLE STORE". Set the label to `OFF WHOLE STORE` to
match the reference exactly. The preset discount (50%) mirrors the reference
promo and the live Christmas campaign; it is display copy only and never
touches pricing or checkout.

## Campaign Studio control interface (config keys — the admin binds to these)

All keys live in `storefrontDefaults` (`shared/config-schema.js`),
validated by `normalizeBanner3d()` (clamps + allowlists). The banner client
honours every key today; the Campaign Studio UI (later) binds to the same
keys, so no client change is needed when the UI lands.

| Key | Type / range | Default | Effect |
|---|---|---|---|
| `banner3dEnabled` | bool | `true` | `false` = original flat banner |
| `banner3dPreset` | preset id | `merry-bright` | `merry-bright` \| `halloween` \| `black-friday` \| `cyber-monday` \| `new-year` \| `valentines` \| `custom` |
| `banner3dDepth` | 0–100 | `40` | Overall translateZ spread of the layers |
| `banner3dPerspective` | 400–1600 px | `900` | Stage perspective |
| `banner3dParallax` | bool | `true` | Pointer parallax on/off |
| `banner3dMascotScale` | 0.5–1.5 | `1` | Mascot size multiplier |
| `banner3dMascotX` | −40–40 (%) | `0` | Mascot horizontal shift |
| `banner3dMascotY` | −20–20 (%) | `0` | Mascot vertical shift |
| `banner3dEmergence` | enum | `climb` | `climb` \| `pop` \| `rise` \| `none` |
| `banner3dHover` | bool | `true` | Hover/focus/tap reactions + bubble |
| `banner3dSpeech` | bool | `true` | Speech bubble enabled at all |
| `banner3dSpeechText` | string ≤140 | `''` | Bubble copy override ('' = preset / `campaignBubbleText`) |
| `banner3dSpeed` | 0.5–2 | `1` | Animation speed multiplier |
| `banner3dIntensity` | 0–100 | `60` | Parallax + hover motion strength |
| `banner3dScenery` | bool | `true` | Seasonal scenery layer on/off |
| `banner3dForeground` | bool | `true` | Foreground accent layer on/off |
| `banner3dMobileMascot` | 0.5–1.2 | `0.8` | Mascot scale on ≤600 px screens |
| `banner3dTileRadius` | 0–24 px | `12` | Discount + countdown tile corner radius |
| `banner3dDesktopLayout` | enum | `grid` | `grid` \| `center` |
| `banner3dMobileLayout` | enum | `stack` | `stack` \| `compact` |

Existing campaign keys still drive the copy: `campaignTitle`,
`campaignSubtitle`, `campaignDiscount`, `campaignDiscountLabel`,
`campaignTimerLabel`, `campaignBubble`/`campaignBubbleText`, `deadline`,
`countdown`, `banner`, `bannerColor` (flat fallback), `bannerHeight`,
`bannerExtra`/`bannerRotation`/`bannerLink` (announcement strip),
`beansBubbleSeconds` (bubble auto-hide).

## Verification (real results, 2026-12-04)

- `node --check` clean on all changed/new source (storefront, shared,
  marketing); `npm run build` clean — client bundle **77,483 B** (was
  53,401 B), worker **118.1 KB** (was 87.7 KB), measured at the P1-C build.
  The +24 KB is the layered banner CSS/SVG + presets; no new runtime
  dependency. (The final tree build at 21:21 is larger — client 78,282 B,
  worker 138.2 KB — because a parallel Live Design Studio workstream's
  preview code landed in the same tree in the meantime; not P1-C code.
  The 46/46 jsdom verification below ran against that final bundle.)
- `tests/unit/banner-presets.mjs`: **5/5 PASS** (7 presets, Merry & Bright
  copy, clamps/allowlist, saved-wins rule, live-config normalize 0/0).
- `scratch/verify-banner-3d.mjs` (jsdom, built bundle): **46/46 PASS** —
  all 6 layers render; headline/subtitle/discount/countdown are live HTML;
  zero `<text>` in SVGs; countdown ticks (SEC changes); expired deadline
  hides countdown; reduced motion → static PNG + `.dh-reduced`, no
  breathing; flat fallback renders P0 banner; bubble toggles on tap;
  parallax rotates on pointermove and resets on leave; offscreen pause
  freezes + resumes the countdown; mobile (390 px) DOM renders with all
  layers; mobile media query + stack rules present in injected CSS.
- P0 regression re-run after this change: `node --check` all clean;
  marketing parity **31/31 + 5/5**; cart acceptance **17 PASS / 0 FAIL /
  5 NOT TESTED** (real-browser cells, unchanged); size-chart route test
  passes; jsdom watchdog + steps smoke pass (cart button true, banner
  true). `normalize()` on the live KV config still drops **0** keys and
  changes **0** values.

## Open items (not claimed as done)

1. **Real-browser layout check** — desktop + mobile paint measurement
   (clipping, overlap, horizontal overflow, CLS) still needs a real browser;
   no headless browser exists in this sandbox.
2. **True head/eyebrow movement** — the official Beans art is a single
   flat GIF/PNG, so "eyebrow movement" is approximated by tilt + bounce +
   bubble. A layered mascot (separate head layer) would enable it — see
   `docs/banner-art-specs.md` (spec-only).
3. **Campaign Studio admin UI** — keys + interface are ready; the UI itself
   is a later workstream and must bind to the keys above, not invent new ones.
4. **New artwork variants** (party Beans, seasonal costumes, full-body
   cutout) — spec-only; see `docs/banner-art-specs.md`.
