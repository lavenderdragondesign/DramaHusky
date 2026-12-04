// storefront/src/clients/banner.js — banner + countdown, 2.5D/3D edition (P1-C).
// Ported from the main client() (STOREFRONT_ORIGINAL.js lines 5830–5957) and
// extended per requirements v1.1 (Campaign Studio) + v1.6 (immersive 2.5D/3D
// banner). Two render paths:
//   - 3D (banner3dEnabled, default): independent layers — background
//     environment, seasonal scenery, background decor, dimensional Beans
//     mascot, foreground accents, live HTML headline/subtitle, discount tile,
//     live countdown — with screen-emergence, mouse/touch parallax, hover
//     reactions, speech bubbles, reduced-motion + static fallback.
//   - Flat (banner3dEnabled=false): the P0 banner, behaviour unchanged.
// ALL promo text (headline, subtitle, discount, countdown digits) is live
// HTML text — never baked into artwork. All artwork is decorative SVG/CSS;
// the mascot is the official Beans asset (/__ldd/beans.gif|.png). Presets +
// control schema live in shared/banner-presets.js.

import { resolveBanner3d } from '../../../shared/banner-presets.js';
import { getCampaign, CAMPAIGN_DEFAULTS, TILE_SHAPES } from '../../../admin/src/sections/campaign-schema.js';

const LABELS = ['DAYS', 'HRS', 'MIN', 'SEC'];

// --- Decorative SVG layers (shapes only — no text, no promo copy) ---------
// Each builder returns an inline SVG string sized to its layer. aria-hidden:
// purely decorative; the promo meaning is carried by the live HTML copy.

function svgWrap(inner, viewBox = '0 0 1200 260') {
  return `<svg aria-hidden="true" focusable="false" viewBox="${viewBox}" preserveAspectRatio="xMidYMid slice" xmlns="http://www.w3.org/2000/svg">${inner}</svg>`;
}

function flake(x, y, r, o) {
  return `<g transform="translate(${x} ${y})" opacity="${o}"><circle r="${r}" fill="#fff"/><path d="M-${r * 1.8} 0H${r * 1.8}M0 -${r * 1.8}V${r * 1.8}M-${r * 1.3} -${r * 1.3}L${r * 1.3} ${r * 1.3}M${r * 1.3} -${r * 1.3}L-${r * 1.3} ${r * 1.3}" stroke="#fff" stroke-width="${Math.max(1, r / 3)}" stroke-linecap="round"/></g>`;
}

const SCENERY = {
  snow: () => svgWrap([
    flake(60, 40, 4, 0.9), flake(180, 110, 3, 0.6), flake(300, 50, 5, 0.8),
    flake(430, 150, 3, 0.5), flake(560, 60, 4, 0.9), flake(690, 120, 3, 0.6),
    flake(820, 40, 5, 0.8), flake(950, 130, 3, 0.5), flake(1080, 60, 4, 0.9),
    flake(1150, 160, 3, 0.6), flake(240, 190, 3, 0.5), flake(760, 200, 4, 0.7),
    flake(1020, 210, 3, 0.5), flake(120, 210, 3, 0.6),
  ].join('')),
  bats: () => svgWrap([
    [120, 60, 1], [420, 40, 0.8], [760, 80, 1.1], [1020, 50, 0.9], [600, 150, 0.7],
  ].map(([x, y, s]) => `<g transform="translate(${x} ${y}) scale(${s})" fill="#0B0518" opacity="0.85"><path d="M0 0 Q10 -14 22 -6 Q30 -16 40 0 Q30 6 22 2 Q14 8 0 0Z"/></g>`).join('')),
  confetti: () => svgWrap([
    [80, 60, '#FFD60A', 20], [220, 130, '#FF3B30', -30], [380, 50, '#00E5FF', 45],
    [520, 160, '#C084FC', 10], [680, 70, '#FFD60A', -15], [840, 140, '#FF3B30', 35],
    [980, 60, '#00E5FF', -40], [1120, 150, '#C084FC', 25], [300, 200, '#FFD60A', 60],
    [900, 210, '#00E5FF', -20],
  ].map(([x, y, c, r]) => `<rect x="${x}" y="${y}" width="12" height="7" rx="2" fill="${c}" opacity="0.9" transform="rotate(${r} ${x + 6} ${y + 3})"/>`).join('')),
  fireworks: () => svgWrap([
    [250, 90, '#FFD166'], [650, 60, '#F4D35E'], [1000, 110, '#FFD166'],
  ].map(([x, y, c]) => {
    const rays = Array.from({ length: 10 }, (_, i) => {
      const a = (i / 10) * Math.PI * 2;
      const x2 = x + Math.cos(a) * 34, y2 = y + Math.sin(a) * 34;
      return `<line x1="${x}" y1="${y}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="${c}" stroke-width="3" stroke-linecap="round"/>`;
    }).join('');
    return `<g opacity="0.9">${rays}<circle cx="${x}" cy="${y}" r="4" fill="${c}"/></g>`;
  }).join('')),
  hearts: () => svgWrap([
    [100, 80, 14, 0.8], [320, 50, 10, 0.6], [540, 110, 16, 0.75], [760, 60, 11, 0.6],
    [980, 100, 15, 0.8], [1140, 60, 10, 0.55], [430, 180, 11, 0.6], [880, 190, 12, 0.65],
  ].map(([x, y, s, o]) => `<path transform="translate(${x} ${y}) scale(${s / 16})" opacity="${o}" fill="#FF8FAB" d="M0 5 C-8 -3 -16 2 0 12 C16 2 8 -3 0 5Z"/>`).join('')),
  none: () => '',
};

const DECOR = {
  // String lights across the top of the stage (warm bulbs on a swag line).
  lights: () => svgWrap(`<path d="M0 18 Q300 66 600 26 Q900 66 1200 18" fill="none" stroke="#ffffff" stroke-opacity="0.35" stroke-width="2"/>` + [
    [100, 34, '#FFD166'], [220, 48, '#FF8FAB'], [340, 52, '#C6FF00'], [460, 44, '#7DD3FC'],
    [580, 32, '#FFD166'], [700, 36, '#FF8FAB'], [820, 48, '#C6FF00'], [940, 50, '#7DD3FC'],
    [1060, 38, '#FFD166'], [1150, 26, '#FF8FAB'],
  ].map(([x, y, c]) => `<g><line x1="${x}" y1="${y - 8}" x2="${x}" y2="${y}" stroke="#ffffff" stroke-opacity="0.4" stroke-width="1.5"/><circle cx="${x}" cy="${y + 5}" r="5" fill="${c}"/></g>`).join('')),
  pumpkins: () => svgWrap([
    [90, 200, 46], [1120, 205, 40], [1060, 215, 26],
  ].map(([x, y, r]) => `<g transform="translate(${x} ${y})"><ellipse rx="${r}" ry="${r * 0.82}" fill="#E8590C" opacity="0.9"/><rect x="-4" y="${-r * 0.82 - 10}" width="8" height="12" rx="2" fill="#2B7A3D"/></g>`).join('')),
  tags: () => svgWrap([
    [120, 70, '#FFD60A', -18], [1060, 80, '#FF3B30', 14], [600, 40, '#00E5FF', -8],
  ].map(([x, y, c, r]) => `<g transform="translate(${x} ${y}) rotate(${r})"><rect x="-26" y="-14" width="52" height="28" rx="6" fill="${c}" opacity="0.95"/><circle cx="-16" cy="0" r="4" fill="#111"/><rect x="6" y="-2" width="14" height="4" rx="2" fill="#111" opacity="0.6"/></g>`).join('')),
  fireworks: () => SCENERY.fireworks(),
  hearts: () => SCENERY.hearts(),
  none: () => '',
};

function paw(x, y, s, o, color = '#fff') {
  return `<g transform="translate(${x} ${y}) scale(${s})" fill="${color}" opacity="${o}"><ellipse cx="0" cy="4" rx="7" ry="5.5"/><circle cx="-8" cy="-4" r="3.4"/><circle cx="0" cy="-7" r="3.4"/><circle cx="8" cy="-4" r="3.4"/></g>`;
}

const FOREGROUND = {
  snowdrift: () => svgWrap(`<path d="M0 260 L0 218 Q120 190 260 210 Q420 232 580 206 Q760 182 920 208 Q1060 228 1200 204 L1200 260 Z" fill="#ffffff" opacity="0.96"/>` + paw(330, 236, 0.9, 0.85) + paw(400, 224, 0.7, 0.7) + paw(860, 232, 0.9, 0.85) + paw(930, 220, 0.7, 0.7), '0 0 1200 260'),
  pumpkins: () => DECOR.pumpkins(),
  confetti: () => svgWrap([
    [60, 230, '#FFD60A', 20], [300, 240, '#FF3B30', -25], [640, 228, '#00E5FF', 40],
    [980, 238, '#C084FC', -10], [1150, 228, '#FFD60A', 30],
  ].map(([x, y, c, r]) => `<rect x="${x}" y="${y}" width="12" height="7" rx="2" fill="${c}" opacity="0.9" transform="rotate(${r} ${x + 6} ${y + 3})"/>`).join('')),
  fireworks: () => svgWrap(paw(140, 232, 1, 0.5, '#FFD166') + paw(1060, 232, 1, 0.5, '#FFD166')),
  hearts: () => svgWrap(paw(140, 232, 1, 0.5, '#FF8FAB') + paw(1060, 232, 1, 0.5, '#FF8FAB')),
  none: () => '',
};

// --- Styles ----------------------------------------------------------------
// One <style> per banner instance, classes prefixed dh-b-. Theme colours come
// from CSS vars set inline on the banner element (live config / preset).
// `camp` is the normalized campaign.* object, or null when the Campaign
// Studio has not changed anything (see the gate in bannerClient): with
// camp === null every line below renders exactly as before the merge.
function bannerStyles(model, c, camp) {
  const fs = model.fontSize;
  const tileR = camp
    ? (TILE_SHAPES[camp.tile.shape]?.radius ?? 12)
    : Math.max(0, Math.min(24, c.banner3dTileRadius ?? 12));
  // Discount tile (campaign.* when active, legacy otherwise). The shadow
  // formula mirrors the Studio mini preview (campaign.js tileStyle).
  const tileShadow = camp
    ? `inset 0 2px 0 rgba(255,255,255,.55),inset 0 -3px 0 rgba(0,0,0,.18),0 ${Math.round(camp.tile.depth / 10)}px ${Math.round(camp.tile.depth / 3)}px rgba(0,0,0,${(0.15 + camp.tile.depth / 200).toFixed(2)})`
    : 'inset 0 2px 0 rgba(255,255,255,.55),inset 0 -3px 0 rgba(0,0,0,.18),0 8px 20px rgba(0,0,0,.35)';
  const tileStrong = camp
    ? `font-size:${camp.tile.fontSize}px;font-weight:${camp.tile.fontWeight}`
    : 'font-size:clamp(26px,3vw,38px);font-weight:900';
  const tileRotate = camp && camp.tile.rotate ? `transform:rotate(${camp.tile.rotate}deg);` : '';
  const ctileStrong = camp
    ? `font-size:${camp.countdown.digitSize}px`
    : 'font-size:clamp(19px,2vw,24px)';
  const headlineGlow = camp
    ? `0 0 ${Math.round(camp.lighting.intensity / 2)}px var(--dh-glow)`
    : '0 0 28px color-mix(in srgb,var(--dh-glow) 45%,transparent)';
  const bgAngle = camp ? camp.lighting.angle : 160;
  const bubbleBg = camp ? camp.mascot.bubbleBg : '#faf7ff';
  const bubbleText = camp ? camp.mascot.bubbleText : '#241733';
  const bubbleRadius = camp && camp.mascot.bubbleStyle === 'cloud' ? '50% / 50%' : '18px 18px 18px 4px';
  const hoverTransform = camp
    ? ({ 'tilt-bounce': 'translateY(-4px) rotate(-2deg) scale(1.03)', tilt: 'rotate(-2deg)', bounce: 'translateY(-4px)', none: '' }[camp.mascot.reaction] ?? 'translateY(-4px) rotate(-2deg) scale(1.03)')
    : 'translateY(-4px) rotate(-2deg) scale(1.03)';
  // Reaction 'none' removes the hover rule entirely (no empty transform).
  const hoverRule = hoverTransform
    ? `.dh-b-hoverable .dh-b-beans:hover img,.dh-b-hoverable .dh-b-beans:focus-visible img{transform:${hoverTransform}}`
    : '';
  // Stage sizing (campaign.layout when active; legacy bannerHeight +
  // fixed padding otherwise). Height 0 means natural height.
  const stageMinHeight = camp
    ? (camp.layout.desktop.height ? `${camp.layout.desktop.height}px` : '0')
    : `${Math.max(220, c.bannerHeight || 150)}px`;
  const stagePadding = camp
    ? `${camp.layout.desktop.padTop}px 24px ${camp.layout.desktop.padBottom}px`
    : '18px 24px 0';
  const stageMinHeightMobile = camp
    ? (camp.layout.mobile.height ? `${camp.layout.mobile.height}px` : '0')
    : '0';
  const stagePaddingMobile = camp
    ? `${camp.layout.mobile.padTop}px 16px ${camp.layout.mobile.padBottom}px`
    : '14px 16px 0';
  return `
.dh-banner3d{position:relative;overflow:hidden;background:linear-gradient(${bgAngle}deg,var(--dh-bg) 0%,var(--dh-bg2) 100%);color:#fff;font-family:system-ui,-apple-system,'Segoe UI',sans-serif}
.dh-banner3d .dh-b-announce{text-align:center;padding:8px 16px;font-size:14px;letter-spacing:.02em;background:rgba(0,0,0,.22)}
.dh-banner3d .dh-b-announce a{color:inherit}
.dh-b-stage{position:relative;display:grid;grid-template-columns:minmax(150px,230px) 1fr;align-items:end;gap:8px;min-height:${stageMinHeight};padding:${stagePadding};perspective:var(--dh-persp,900px);transform-style:preserve-3d;overflow:hidden}
.dh-b-layer{position:relative;transform:translate3d(calc(var(--dh-px,0px)*var(--dh-pf,0)),calc(var(--dh-py,0px)*var(--dh-pf,0)),var(--dh-pz,0px));will-change:transform}
.dh-b-bg{position:absolute;inset:0;--dh-pz:-80px;--dh-pf:-0.35;pointer-events:none}
.dh-b-bg::before{content:"";position:absolute;inset:0;background:radial-gradient(60% 90% at 70% 10%,color-mix(in srgb,var(--dh-glow) 22%,transparent),transparent 70%),radial-gradient(50% 70% at 12% 90%,color-mix(in srgb,var(--dh-accent) 14%,transparent),transparent 70%)}
.dh-b-scenery{position:absolute;inset:0;--dh-pz:-50px;--dh-pf:-0.22;pointer-events:none;opacity:.9}
.dh-b-scenery svg,.dh-b-decor svg,.dh-b-fg svg{width:100%;height:100%;display:block}
.dh-b-decor{position:absolute;left:0;right:0;top:0;height:84px;--dh-pz:-25px;--dh-pf:-0.12;pointer-events:none}
.dh-b-copy{position:relative;z-index:3;--dh-pz:20px;--dh-pf:0.12;text-align:center;padding-bottom:16px;min-width:0;grid-column:2;grid-row:1}
.dh-b-headline{margin:0;font-weight:900;line-height:.95;letter-spacing:.01em;font-size:clamp(30px,4.6vw,${fs}px);color:var(--dh-text);text-wrap:balance;text-shadow:0 2px 0 color-mix(in srgb,var(--dh-text) 55%,#000),0 6px 18px rgba(0,0,0,.45),${headlineGlow}}
.dh-b-subtitle{margin:10px 0 0;font-size:clamp(15px,1.6vw,19px);color:rgba(255,255,255,.92);text-shadow:0 1px 6px rgba(0,0,0,.5)}
.dh-b-row{display:flex;align-items:stretch;justify-content:center;gap:14px;margin-top:14px;flex-wrap:wrap}
.dh-b-tile{display:inline-flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;background:var(--dh-tile);color:var(--dh-tile-text);border-radius:${tileR}px;padding:10px 18px;box-shadow:${tileShadow};min-width:132px;${tileRotate}}
.dh-b-tile strong{${tileStrong};line-height:1}
.dh-b-tile span{font-size:clamp(11px,1.1vw,13px);font-weight:800;letter-spacing:.14em;text-transform:uppercase}
.dh-b-count{display:flex;flex-direction:column;align-items:center;gap:6px}
.dh-b-count-label{display:flex;align-items:center;gap:6px;font-size:12px;font-weight:800;letter-spacing:.18em;text-transform:uppercase;color:rgba(255,255,255,.92)}
.dh-b-count-label svg{width:15px;height:15px}
.dh-b-tiles{display:flex;gap:8px}
.dh-b-ctile{display:flex;flex-direction:column;align-items:center;justify-content:center;background:var(--dh-clock);color:var(--dh-clock-text);border:1px solid rgba(255,255,255,.22);border-radius:${tileR}px;padding:7px 10px;min-width:58px;box-shadow:0 6px 16px rgba(0,0,0,.3)}
.dh-b-ctile strong{${ctileStrong};font-weight:800;font-variant-numeric:tabular-nums;line-height:1}
.dh-b-ctile small{font-size:10px;font-weight:700;letter-spacing:.14em;opacity:.85;margin-top:3px}
.dh-b-mascot{position:relative;z-index:4;--dh-pz:60px;--dh-pf:0.3;display:flex;flex-direction:column;align-items:center;justify-content:flex-end;min-width:0;grid-column:1;grid-row:1}
.dh-b-beans{position:relative;background:none;border:0;padding:0;cursor:pointer;line-height:0;width:calc(190px*var(--dh-mascot-scale,1));max-width:44vw;transform:translate(calc(var(--dh-mx,0)*1%),calc(var(--dh-my,0)*1%));filter:drop-shadow(0 14px 14px rgba(0,0,0,.45)) drop-shadow(0 0 22px color-mix(in srgb,var(--dh-glow) 30%,transparent))}
.dh-b-beans img{width:100%;height:auto;display:block}
.dh-b-beans:focus-visible{outline:3px solid var(--dh-glow);outline-offset:4px;border-radius:12px}
.dh-b-shadow{width:62%;height:14px;margin-top:-6px;border-radius:50%;background:radial-gradient(50% 50% at 50% 50%,rgba(0,0,0,.5),transparent 70%)}
.dh-b-bubble{position:absolute;left:calc(100% - 34px);bottom:calc(100% - 26px);width:max-content;max-width:230px;background:${bubbleBg};color:${bubbleText};border:1px solid #b69ad9;border-radius:${bubbleRadius};padding:10px 14px;font-size:14px;line-height:1.35;box-shadow:0 8px 22px rgba(0,0,0,.35);z-index:6}
.dh-b-bubble[hidden]{display:none}
.dh-b-fg{position:absolute;left:0;right:0;bottom:0;height:64px;--dh-pz:90px;--dh-pf:0.45;pointer-events:none;z-index:5}
.dh-b-fg svg{width:100%;height:100%;display:block}
/* Entrance (emergence) — runs once, on the inner mascot wrapper so it never
   fights the parallax transform on .dh-b-layer. */
.dh-emerge-climb .dh-b-beans{animation:dh-climb calc(.7s/var(--dh-speed,1)) cubic-bezier(.2,1.4,.4,1) both}
.dh-emerge-pop .dh-b-beans{animation:dh-pop calc(.55s/var(--dh-speed,1)) cubic-bezier(.2,1.6,.4,1) both}
.dh-emerge-rise .dh-b-beans{animation:dh-rise calc(.6s/var(--dh-speed,1)) ease-out both}
.dh-emerge-climb .dh-b-shadow{animation:dh-shadow-in calc(.7s/var(--dh-speed,1)) ease-out both}
@keyframes dh-climb{from{transform:translateY(46%) scale(.92);opacity:0}to{transform:translateY(0) scale(1);opacity:1}}
@keyframes dh-pop{from{transform:scale(.45);opacity:0}to{transform:scale(1);opacity:1}}
@keyframes dh-rise{from{transform:translateY(26px);opacity:0}to{transform:translateY(0);opacity:1}}
@keyframes dh-shadow-in{from{transform:scaleX(.4);opacity:0}to{transform:scaleX(1);opacity:1}}
/* Breathing + hover reaction (mascot inner img, transform-only). */
.dh-breathe .dh-b-beans img{animation:dh-breathe calc(4.2s/var(--dh-speed,1)) ease-in-out infinite}
@keyframes dh-breathe{0%,100%{transform:scale(1)}50%{transform:scale(1.018) translateY(-2px)}}
${hoverRule}
.dh-b-hoverable .dh-b-beans img{transition:transform .25s ease}
/* Desktop layouts. */
.dh-layout-center .dh-b-stage{grid-template-columns:1fr;text-align:center}
.dh-layout-center .dh-b-mascot{position:absolute;left:18px;bottom:0;width:calc(150px*var(--dh-mascot-scale,1));z-index:4}
.dh-layout-center .dh-b-copy{padding-left:170px}
/* Mobile: stack (default) or compact. */
@media (max-width:600px){
  .dh-b-stage{grid-template-columns:1fr;gap:0;min-height:${stageMinHeightMobile};padding:${stagePaddingMobile}}
  .dh-b-copy{grid-column:1}
  .dh-b-mascot{grid-column:1;order:-1;align-items:flex-start}
  .dh-b-beans{width:calc(132px*var(--dh-mascot-scale,1)*var(--dh-mascot-mobile,.8))}
  .dh-b-bubble{left:auto;right:0;bottom:calc(100% - 10px);max-width:min(230px,70vw)}
  .dh-b-copy{padding-bottom:14px}
  .dh-b-fg{height:44px}
  .dh-layout-center .dh-b-mascot{position:relative;left:auto;width:auto}
  .dh-layout-center .dh-b-copy{padding-left:0}
  .dh-mobile-compact .dh-b-subtitle{display:none}
  .dh-mobile-compact .dh-b-beans{width:calc(96px*var(--dh-mascot-scale,1)*var(--dh-mascot-mobile,.8))}
  .dh-mobile-compact .dh-b-tile{min-width:104px;padding:8px 12px}
  .dh-mobile-compact .dh-b-ctile{min-width:48px;padding:5px 7px}
}
/* Paused (offscreen): freeze every animation, keep layout identical. */
.dh-paused .dh-b-beans,.dh-paused .dh-b-beans img,.dh-paused .dh-b-shadow{animation-play-state:paused!important}
/* Reduced motion: no entrance, no breathing, no parallax, static art. */
@media (prefers-reduced-motion: reduce){
  .dh-banner3d .dh-b-beans,.dh-banner3d .dh-b-beans img,.dh-banner3d .dh-b-shadow{animation:none!important;transition:none!important}
  .dh-banner3d .dh-b-layer{transform:none!important}
}
.dh-reduced .dh-b-beans,.dh-reduced .dh-b-beans img,.dh-reduced .dh-b-shadow{animation:none!important;transition:none!important}
.dh-reduced .dh-b-layer{transform:none!important}
${camp ? `
/* Campaign exit (campaign.animation.exit) + digit flip (countdown.animateDigits). */
.dh-b-exit-fade{opacity:0;transition:opacity .4s ease}
.dh-b-exit-slide{transform:translateY(100%);opacity:0;transition:transform .4s ease,opacity .4s ease}
${camp.countdown.animateDigits ? `@keyframes dh-cd-flip{from{opacity:.4;transform:translateY(-6px)}to{opacity:1;transform:translateY(0)}}
.dh-cd-flip{animation:dh-cd-flip .3s ease-out both}` : ''}` : ''}
`;
}

// --- Flat fallback (P0 behaviour, unchanged) ------------------------------
function renderFlat(c, messages) {
  const bar = document.createElement('div');
  bar.id = 'ldd-banner';
  bar.setAttribute('role', 'region');
  bar.setAttribute('aria-label', 'Announcement');
  bar.style.cssText = `background:${c.bannerColor || '#241733'};color:#fff;text-align:center;padding:10px 16px;min-height:${Math.max(0, Math.min(160, c.bannerHeight || 150))}px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:6px`;
  const msg = document.createElement('div');
  msg.className = 'ldd-banner-message';
  msg.textContent = messages[0] || 'Welcome to DramaHusky!';
  if (c.bannerLink) {
    const a = document.createElement('a');
    a.href = c.bannerLink;
    a.textContent = msg.textContent;
    a.style.color = 'inherit';
    msg.replaceChildren(a);
  }
  bar.append(msg);
  if (c.campaignTitle || c.campaignSubtitle || c.campaignDiscount) {
    const camp = document.createElement('div');
    camp.className = 'ldd-campaign';
    if (c.campaignTitle) { const h = document.createElement('strong'); h.textContent = c.campaignTitle; camp.append(h); }
    if (c.campaignSubtitle) { const p = document.createElement('span'); p.textContent = c.campaignSubtitle; camp.append(p); }
    if (c.campaignDiscount) {
      const tile = document.createElement('span');
      tile.className = 'ldd-discount-tile';
      tile.textContent = `${c.campaignDiscount} ${c.campaignDiscountLabel || 'OFF'}`;
      tile.style.cssText = 'background:#C6FF00;color:#111;font-weight:800;padding:4px 12px;border-radius:8px';
      camp.append(tile);
    }
    bar.append(camp);
  }
  let countdownEl = null, countdownTimer = null;
  if (c.countdown && c.deadline) {
    countdownEl = document.createElement('div');
    countdownEl.className = 'ldd-countdown';
    countdownEl.setAttribute('aria-live', 'polite');
    countdownEl.style.cssText = 'display:flex;gap:8px';
    bar.append(countdownEl);
    const tick = () => {
      const end = new Date(c.deadline).getTime();
      let diff = end - Date.now();
      if (!Number.isFinite(end) || diff <= 0) {
        countdownEl.hidden = true;
        clearInterval(countdownTimer);
        return;
      }
      const d = Math.floor(diff / 86400000); diff -= d * 86400000;
      const h = Math.floor(diff / 3600000); diff -= h * 3600000;
      const m = Math.floor(diff / 60000); diff -= m * 60000;
      const s = Math.floor(diff / 1000);
      const vals = [d, h, m, s];
      countdownEl.replaceChildren(...vals.map((v, i) => {
        const tile = document.createElement('span');
        tile.className = 'ldd-countdown-tile';
        tile.style.cssText = 'background:rgba(255,255,255,.12);border-radius:8px;padding:6px 10px;min-width:56px';
        tile.innerHTML = `<strong>${String(v).padStart(2, '0')}</strong><br><small>${LABELS[i]}</small>`;
        return tile;
      }));
    };
    tick();
    countdownTimer = setInterval(tick, 1000);
  }
  if (c.campaignBubble && c.campaignBubbleText) {
    const b = document.createElement('p');
    b.className = 'ldd-campaign-bubble';
    b.textContent = c.campaignBubbleText;
    bar.append(b);
  }
  return { bar, msg, messages };
}

// --- 3D banner -------------------------------------------------------------
// `camp` is the normalized campaign.* object, or null when the Campaign
// Studio has not changed anything (whole-object gate in bannerClient).
// With camp === null every line below renders exactly as before the merge.
function render3d(c, model, messages, reduced, camp) {
  const speed = Number.isFinite(c.banner3dSpeed) ? c.banner3dSpeed : 1;
  const bar = document.createElement('div');
  bar.id = 'ldd-banner';
  bar.className = 'dh-banner3d'
    + ` dh-emerge-${c.banner3dEmergence || 'climb'}`
    + (c.banner3dHover ? ' dh-b-hoverable' : '')
    + ` dh-layout-${camp ? camp.layout.desktop.composition : (c.banner3dDesktopLayout || 'grid')}`
    + ` dh-mobile-${camp ? camp.layout.mobile.composition : (c.banner3dMobileLayout || 'stack')}`
    + (reduced ? ' dh-reduced' : ' dh-breathe');
  bar.setAttribute('role', 'region');
  bar.setAttribute('aria-label', 'Announcement');
  bar.style.cssText = `--dh-bg:${model.theme.bg};--dh-bg2:${model.theme.bg2};--dh-text:${model.theme.text};`
    + `--dh-glow:${model.theme.glow};--dh-tile:${model.theme.tile};--dh-tile-text:${model.theme.tileText};`
    + `--dh-clock:${model.theme.clock};--dh-clock-text:${model.theme.clockText};--dh-accent:${model.theme.accent};`
    + `--dh-persp:${c.banner3dPerspective || 900}px;--dh-mascot-scale:${c.banner3dMascotScale || 1};`
    + `--dh-mascot-mobile:${c.banner3dMobileMascot || 0.8};--dh-mx:${c.banner3dMascotX || 0};--dh-my:${c.banner3dMascotY || 0};`;
  bar.style.setProperty('--dh-speed', String(speed));

  const style = document.createElement('style');
  style.textContent = bannerStyles(model, c, camp);
  bar.append(style);

  // Announcement strip (rotating messages), above the 3D stage.
  let msg = null;
  if (messages.length) {
    const ann = document.createElement('div');
    ann.className = 'dh-b-announce';
    msg = document.createElement('span');
    msg.textContent = messages[0] || 'Welcome to DramaHusky!';
    if (c.bannerLink) {
      const a = document.createElement('a');
      a.href = c.bannerLink;
      a.textContent = msg.textContent;
      a.style.color = 'inherit';
      msg.replaceChildren(a);
    }
    ann.append(msg);
    bar.append(ann);
  }

  const stage = document.createElement('div');
  stage.className = 'dh-b-stage';
  bar.append(stage);

  // Layer 1 — background environment (gradient + glow, CSS only).
  const bg = document.createElement('div');
  bg.className = 'dh-b-layer dh-b-bg';
  bg.setAttribute('aria-hidden', 'true');
  stage.append(bg);

  // Layer 2 — seasonal scenery (inline SVG, preset-selected).
  // Campaign accents.intensity: how strongly the seasonal layers show
  // (intensity/100 on scenery, decor and foreground alike). The Studio
  // mini preview does not render this slider — storefront only.
  if (c.banner3dScenery) {
    const sc = document.createElement('div');
    sc.className = 'dh-b-layer dh-b-scenery';
    sc.setAttribute('aria-hidden', 'true');
    sc.innerHTML = (SCENERY[model.scenery] || SCENERY.none)();
    if (camp) sc.style.opacity = (camp.accents.intensity / 100).toFixed(2);
    stage.append(sc);
  }

  // Layer 3 — background decor (string lights / pumpkins / tags / ...).
  if (c.banner3dScenery) {
    const dc = document.createElement('div');
    dc.className = 'dh-b-layer dh-b-decor';
    dc.setAttribute('aria-hidden', 'true');
    dc.innerHTML = (DECOR[model.decor] || DECOR.none)();
    if (camp) dc.style.opacity = (camp.accents.intensity / 100).toFixed(2);
    stage.append(dc);
  }

  // Layer 5 — live HTML copy (headline / subtitle / discount / countdown).
  const copy = document.createElement('div');
  copy.className = 'dh-b-layer dh-b-copy';
  if (model.headline) {
    const h = document.createElement('h2');
    h.className = 'dh-b-headline';
    h.textContent = model.headline;
    copy.append(h);
  }
  if (model.subtitle) {
    const p = document.createElement('p');
    p.className = 'dh-b-subtitle';
    p.textContent = model.subtitle;
    copy.append(p);
  }
  const row = document.createElement('div');
  row.className = 'dh-b-row';
  if (model.discount) {
    const tile = document.createElement('div');
    tile.className = 'dh-b-tile';
    const big = document.createElement('strong');
    big.textContent = model.discount;
    const lab = document.createElement('span');
    lab.textContent = model.discountLabel || 'OFF';
    tile.append(big, lab);
    row.append(tile);
  }
  let countdownEl = null;
  const digitEls = [];
  if (c.countdown && c.deadline) {
    const count = document.createElement('div');
    count.className = 'dh-b-count';
    const label = document.createElement('div');
    label.className = 'dh-b-count-label';
    label.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="13" r="8"/><path d="M12 9v4l2 2M9 2h6"/></svg>';
    const lt = document.createElement('span');
    lt.textContent = model.timerLabel || 'SALE ENDS IN';
    label.append(lt);
    const tiles = document.createElement('div');
    tiles.className = 'dh-b-tiles';
    // Campaign countdown labels (custom text) + showLabels toggle; the
    // legacy LABELS are used until the gate opens.
    const labelTexts = camp
      ? [camp.countdown.labels.days, camp.countdown.labels.hrs, camp.countdown.labels.min, camp.countdown.labels.sec]
      : LABELS;
    for (const labText of labelTexts) {
      const t = document.createElement('div');
      t.className = 'dh-b-ctile';
      const v = document.createElement('strong');
      v.textContent = '00';
      const s = document.createElement('small');
      s.textContent = labText;
      t.append(v);
      if (!camp || camp.countdown.showLabels) t.append(s);
      tiles.append(t);
      digitEls.push(v);
    }
    countdownEl = document.createElement('div');
    countdownEl.className = 'dh-b-countdown';
    countdownEl.setAttribute('aria-live', 'polite');
    count.append(label, tiles);
    countdownEl.append(count);
    row.append(countdownEl);
  }
  if (row.children.length) copy.append(row);
  stage.append(copy);

  // Layer 4 — dimensional Beans mascot (official art, climbs out of the
  // foreground drift). Bubble is live text, shown on hover/focus/tap.
  const mascot = document.createElement('div');
  mascot.className = 'dh-b-layer dh-b-mascot';
  const beansBtn = document.createElement('button');
  beansBtn.className = 'dh-b-beans';
  beansBtn.type = 'button';
  beansBtn.setAttribute('aria-label', 'Beans, the DramaHusky mascot — say hi');
  beansBtn.setAttribute('aria-expanded', 'false');
  const im = document.createElement('img');
  im.alt = 'Beans the husky';
  // Campaign mascot.art: 'png' forces the static art, 'gif'/'layers'
  // use the animated art ('layers' falls back to the GIF until the art
  // exists — see campaign-schema.js MERGE_INSTRUCTIONS step 5).
  im.src = reduced
    ? '/__ldd/beans.png'
    : (camp && camp.mascot.art === 'png' ? '/__ldd/beans.png' : '/__ldd/beans.gif');
  im.addEventListener('error', () => { if (!im.src.endsWith('/__ldd/beans.png')) im.src = '/__ldd/beans.png'; });
  beansBtn.append(im);
  const shadow = document.createElement('div');
  shadow.className = 'dh-b-shadow';
  shadow.setAttribute('aria-hidden', 'true');
  mascot.append(beansBtn, shadow);
  let bubble = null;
  // Campaign bubbleStyle 'none' removes the bubble (the mini preview
  // still renders its text — see open items).
  if (c.banner3dSpeech && model.bubble && (!camp || camp.mascot.bubbleStyle !== 'none')) {
    bubble = document.createElement('div');
    bubble.className = 'dh-b-bubble';
    bubble.setAttribute('role', 'status');
    bubble.hidden = true;
    bubble.textContent = model.bubble;
    mascot.append(bubble);
  }
  stage.append(mascot);

  // Layer 6 — foreground accents (snowdrift / paw prints, overlaps mascot).
  if (c.banner3dForeground) {
    const fg = document.createElement('div');
    fg.className = 'dh-b-layer dh-b-fg';
    fg.setAttribute('aria-hidden', 'true');
    fg.innerHTML = (FOREGROUND[model.fg] || FOREGROUND.none)();
    if (camp) fg.style.opacity = (camp.accents.intensity / 100).toFixed(2);
    stage.append(fg);
  }

  return { bar, msg, stage, mascot, beansBtn, bubble, countdownEl, digitEls };
}

// --- Main entry ------------------------------------------------------------
export function bannerClient(c) {
  if (window.__dhBanner) return;
  window.__dhBanner = true;
  if (!c.banner && !c.countdown && !c.campaignTitle) return;
  const messages = [c.message, ...(c.bannerExtra ? c.bannerExtra.split('\n').map(s => s.trim()).filter(Boolean) : [])].filter(Boolean);
  const reduced = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

  // Flat path — P0 behaviour, unchanged.
  if (c.banner3dEnabled === false) {
    const { bar, msg } = renderFlat(c, messages);
    const anchor = document.querySelector('header,[role="banner"]') || document.body.firstChild;
    (anchor.parentNode || document.body).insertBefore(bar, anchor);
    startRotation(msg, messages, c);
    return;
  }

  const model = resolveBanner3d(c);
  // Campaign gate (whole-object): the campaign.* defaults do NOT exactly
  // reproduce the legacy banner (tile fontWeight 800 vs 900, fontSize
  // 40px vs clamp(26px,3vw,38px), depth 40 vs fixed shadow, digitSize
  // 28px vs clamp), so the campaign keys only take effect once the
  // Studio has changed something — the normalized object differs from
  // CAMPAIGN_DEFAULTS. Until then the banner renders exactly as today
  // (verify-banner-3d stays green); once any campaign edit lands, the
  // storefront matches the Studio mini preview. Applying a preset opens
  // the gate (it sets campaign.preset), which is the intended look.
  const campaign = getCampaign(c);
  const camp = JSON.stringify(campaign) !== JSON.stringify(CAMPAIGN_DEFAULTS) ? campaign : null;
  const { bar, msg, stage, beansBtn, bubble, countdownEl, digitEls } = render3d(c, model, messages, reduced, camp);
  const anchor = document.querySelector('header,[role="banner"]') || document.body.firstChild;
  (anchor.parentNode || document.body).insertBefore(bar, anchor);
  startRotation(msg, messages, c);

  // --- Campaign exit on countdown expiry --------------------------------
  // Whole-banner exit (campaign.animation.exit + exitOnExpiry); 'slide'
  // is translateY(100%) per the EXIT_MODES label "Slide down". The
  // banner client runs once at load, so a "turned off" exit trigger
  // (exit when the campaign is switched off) is not implementable here
  // — open item.
  const exitBanner = () => {
    if (!camp) return;
    const mode = camp.animation.exit;
    if (mode === 'none') { bar.style.display = 'none'; return; }
    bar.classList.add(mode === 'slide' ? 'dh-b-exit-slide' : 'dh-b-exit-fade');
    setTimeout(() => { bar.style.display = 'none'; }, 450);
  };

  // --- Countdown: live digits, update-only-changed, pause offscreen. -----
  let countdownTimer = null;
  const tick = () => {
    if (!countdownEl) return;
    const end = new Date(c.deadline).getTime();
    let diff = end - Date.now();
    if (!Number.isFinite(end) || diff <= 0) {
      stopCountdown();
      if (camp?.animation.exitOnExpiry) exitBanner();
      else countdownEl.hidden = true;
      return;
    }
    const d = Math.floor(diff / 86400000); diff -= d * 86400000;
    const h = Math.floor(diff / 3600000); diff -= h * 3600000;
    const m = Math.floor(diff / 60000); diff -= m * 60000;
    const s = Math.floor(diff / 1000);
    [d, h, m, s].forEach((v, i) => {
      const txt = String(v).padStart(2, '0');
      if (digitEls[i] && digitEls[i].textContent !== txt) {
        digitEls[i].textContent = txt;
        // Campaign digit flip (countdown.animateDigits): restart the
        // flip animation on the changed digit only.
        if (camp?.countdown.animateDigits) {
          digitEls[i].classList.remove('dh-cd-flip');
          void digitEls[i].offsetWidth; // restart the animation
          digitEls[i].classList.add('dh-cd-flip');
        }
      }
    });
  };
  const startCountdown = () => {
    if (!countdownEl || countdownTimer) return;
    tick();
    countdownTimer = setInterval(tick, 1000);
  };
  const stopCountdown = () => {
    if (countdownTimer) { clearInterval(countdownTimer); countdownTimer = null; }
  };
  if (countdownEl) {
    startCountdown();
    // Pause when offscreen (IntersectionObserver) or tab hidden — no wasted
    // ticks, no fake urgency; the deadline is absolute so resume is exact.
    const setVisible = (visible) => {
      bar.classList.toggle('dh-paused', !visible);
      if (visible) startCountdown(); else stopCountdown();
    };
    if (typeof IntersectionObserver === 'function') {
      new IntersectionObserver((entries) => setVisible(entries[0].isIntersecting), { threshold: 0 }).observe(bar);
    }
    document.addEventListener('visibilitychange', () => setVisible(!document.hidden));
  }

  // Replay (Animation Studio): re-trigger the digit flip on all digits
  // so a replay replays the countdown animation as well as the CSS
  // entrances the animation client restarts on the same event.
  if (camp?.countdown.animateDigits) {
    document.addEventListener('dh:replay-animations', () => {
      for (const el of digitEls) {
        if (!el) continue;
        el.classList.remove('dh-cd-flip');
        void el.offsetWidth;
        el.classList.add('dh-cd-flip');
      }
    });
  }

  // --- Speech bubble: hover / focus / tap, auto-hide, once after emerge. --
  let hideTimer = null;
  const showBubble = (ms) => {
    if (!bubble || !c.banner3dSpeech) return;
    clearTimeout(hideTimer);
    bubble.hidden = false;
    beansBtn.setAttribute('aria-expanded', 'true');
    hideTimer = setTimeout(() => {
      bubble.hidden = true;
      beansBtn.setAttribute('aria-expanded', 'false');
    }, ms || (c.beansBubbleSeconds || 7) * 1000);
  };
  const hideBubble = () => {
    if (!bubble) return;
    clearTimeout(hideTimer);
    bubble.hidden = true;
    beansBtn.setAttribute('aria-expanded', 'false');
  };
  if (bubble && c.banner3dHover && !reduced) {
    beansBtn.addEventListener('mouseenter', () => showBubble());
    beansBtn.addEventListener('mouseleave', hideBubble);
    beansBtn.addEventListener('focus', () => showBubble());
    beansBtn.addEventListener('blur', hideBubble);
    // Touch equivalent: tap toggles the bubble (click fires for tap + keys).
    beansBtn.addEventListener('click', () => {
      if (bubble.hidden) showBubble(); else hideBubble();
    });
    // Say hi once after the emergence finishes (skip when reduced motion).
    const emergeMs = ({ climb: 700, pop: 550, rise: 600, none: 0 }[c.banner3dEmergence || 'climb'] || 0) / (Number.isFinite(c.banner3dSpeed) && c.banner3dSpeed > 0 ? c.banner3dSpeed : 1);
    if (emergeMs) setTimeout(() => showBubble(), emergeMs + 250);
  }

  // --- Parallax: pointer position -> stage rotate + per-layer translate. ---
  // Transform/opacity only, rAF-throttled, disabled for reduced motion.
  // Touch drag moves the pointer too (pointermove covers touch pointers).
  if (c.banner3dParallax && !reduced && typeof matchMedia === 'function') {
    const intensity = (Number.isFinite(c.banner3dIntensity) ? c.banner3dIntensity : 60) / 100;
    let raf = null;
    let target = { x: 0, y: 0 };
    const apply = () => {
      raf = null;
      stage.style.setProperty('--dh-rx', `${(target.y * 4 * intensity).toFixed(2)}deg`);
      stage.style.setProperty('--dh-ry', `${(target.x * 5 * intensity).toFixed(2)}deg`);
      stage.style.setProperty('--dh-px', `${(target.x * 14 * intensity).toFixed(1)}px`);
      stage.style.setProperty('--dh-py', `${(target.y * 9 * intensity).toFixed(1)}px`);
      stage.style.transform = 'rotateX(var(--dh-rx,0deg)) rotateY(var(--dh-ry,0deg))';
    };
    stage.addEventListener('pointermove', (e) => {
      const r = stage.getBoundingClientRect();
      if (!r.width || !r.height) return;
      target = { x: ((e.clientX - r.left) / r.width) * 2 - 1, y: ((e.clientY - r.top) / r.height) * 2 - 1 };
      if (!raf) raf = requestAnimationFrame(apply);
    });
    stage.addEventListener('pointerleave', () => {
      target = { x: 0, y: 0 };
      if (!raf) raf = requestAnimationFrame(apply);
    });
    // Replay (Animation Studio): reset the parallax target so the next
    // pointer move re-animates from the neutral position.
    document.addEventListener('dh:replay-animations', () => {
      target = { x: 0, y: 0 };
      if (!raf) raf = requestAnimationFrame(apply);
    });
  }

  // Cleanup on navigation (SPA): banner persists across SPA nav in the
  // original; keep.
  addEventListener('popstate', () => { /* banner persists across SPA nav in the original; keep */ });
}

function startRotation(msg, messages, c) {
  if (!msg || messages.length < 2) return;
  let i = 0;
  setInterval(() => {
    i = (i + 1) % messages.length;
    const text = messages[i];
    const link = msg.querySelector('a');
    if (link) link.textContent = text; else msg.textContent = text;
  }, (c.bannerRotation || 5) * 1000);
}

export default bannerClient;
