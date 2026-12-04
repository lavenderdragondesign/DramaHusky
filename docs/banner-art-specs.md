# DramaHusky Studio v1.8 — Banner Art Specs (P1-C, 2026-12-04)

What artwork exists, what is built from code, and what still needs to be
generated. **Nothing in this file claims artwork exists that doesn't.**
Status words: BUILT = in the working tree and verified; SPEC-ONLY = exact
spec for the coordinator to generate later; NOT NEEDED = covered by existing
assets.

## Canonical reference (do not substitute)

- **BUILT / existing — official Beans mascot:** repo root `beans.gif`
  (702,369 B, looping GIF89a 437×399) and `beans.png` (42,598 B, RGBA
  180×164), served as `/__ldd/beans.gif` / `/__ldd/beans.png`. The PNG is
  Beans with sunglasses + blue paw-print bandana — the same character as
  `references/current-promo.webp` ("MERRY & BRIGHT SALE"). The banner uses
  these assets and nothing else for the mascot. No generic husky anywhere.
- **Reference promo:** `references/current-promo.webp` — dark purple
  background, Beans bottom-left, lime 3D headline, lime "50% OFF WHOLE
  STORE" tile, "SALE ENDS IN 03 DAYS 11 HRS 10 MIN 35 SEC" countdown,
  subtitle "Half the price. All the drama." Layout reference only; the
  banner recreates it with live HTML text.

## Built from code (no image files needed)

All decorative layers are inline SVG / CSS in
`storefront/src/clients/banner.js` (shapes only — **no text in any SVG**,
verified by test):

| Layer | Art | Notes |
|---|---|---|
| Scenery — snow | 14 snowflakes (asterisk + circle), white, varied opacity | Merry & Bright |
| Scenery — bats | 5 bat silhouettes | Halloween |
| Scenery — confetti | 10 rotated rects, brand colours | Black Friday / Cyber Monday |
| Scenery — fireworks | 3 radial bursts, 10 rays each | New Year |
| Scenery — hearts | 8 heart paths, pink | Valentine's |
| Decor — string lights | Swag line + 10 warm bulbs | Merry & Bright |
| Decor — pumpkins | 3 pumpkin silhouettes with stems | Halloween |
| Decor — sale tags | 3 rotated tag shapes | Black Friday / Cyber Monday |
| Foreground — snowdrift | White wavy drift + 4 paw prints | Merry & Bright |
| Foreground — others | Confetti / paw prints in preset accent | Other presets |
| Depth | Drop-shadow filters + ground-shadow ellipse + layered text-shadow on the headline | CSS only, restrained (no neon excess, no bevels) |

## SPEC-ONLY — new artwork to generate later (coordinator)

These would improve the banner but are **not required** for it to work, and
none of them is claimed as done. Generate only with Pete's go-ahead; the
banner must keep working with the official GIF/PNG if they never land.

### A. Layered Beans mascot (enables true head/eyebrow movement)
- **Why:** the official art is one flat image, so head tilt and eyebrow
  movement can only be faked with whole-image transforms today.
- **Spec:** transparent PNG (or WebP) cutout set, same character, same
  sunglasses + blue bandana, same icy-blue eyes / dramatic eyebrows / fur
  markings:
  - `beans-body.png` — torso + paws, paws-forward pose, ~900×700 px.
  - `beans-head.png` — head only, ~700×650 px, transparent, aligned so it
    sits on the body layer with the same pose as the official art.
  - `beans-brows.png` — eyebrows only, transparent, same scale/position as
    in `beans-head.png`, so the banner can nudge them ±3 px on hover.
  - All three share one coordinate space; deliver a placement note
    (head offset x/y relative to body) with the files.
- **Location when made:** `assets/beans/layered/` (versioned like the
  other Beans assets; never base64 in Worker code).
- **Integration:** banner mascot layer swaps the single `<img>` for three
  stacked layers; `banner3dHover` moves head ±2° and brows ±3 px. Config
  keys for this are NOT added until the art exists.

### B. Full-body paws-forward Beans cutout (stronger "climbs out" pose)
- **Why:** the official art is a head-and-paws bust; a full-body cutout
  climbing over the banner's lower edge would sell the emergence harder.
- **Spec:** transparent PNG/WebP, Beans full body, front paws reaching
  forward/down over an edge, sunglasses + blue bandana, ~1000×900 px,
  2× export (~2000×1800 px) for retina. Same face as the official art —
  trace/reference the official PNG, do not redraw a new husky.
- **Location when made:** `assets/beans/beans-fullbody.webp` (+ `.png`
  fallback).

### C. Seasonal costume variants (optional, one per preset at most)
- **Why:** presets currently change scenery/decor only; the mascot stays
  the same Beans (correct — mascot identity must not change).
- **Spec (only if Pete wants them):** transparent PNG/WebP, same Beans
  face/pose as the official art, ONE small accessory each, ~900×800 px:
  Santa hat (Christmas), witch hat (Halloween), party hat + shades
  (New Year). Never a different dog, never a redrawn face.
- **Location when made:** `assets/beans/variants/<preset>.webp`.

## Rules for any future art

1. Beans' face is the official art — icy-blue eyes, dramatic eyebrows, fur
   markings, sunglasses + blue bandana. Trace or reuse it; never redraw a
   generic husky.
2. Transparent backgrounds (PNG/WebP with alpha); no baked-in text, prices,
   discounts, or countdown digits in any artwork, ever.
3. Versioned asset URLs under `assets/`; no base64 in Worker code.
4. Every new asset gets a line in this file (BUILT + verified dimensions)
   before the banner references it.
