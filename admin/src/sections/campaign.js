// admin/src/sections/campaign.js — Campaign Studio section UI + logic.
//
// Renders the Campaigns section (#/campaigns) and wires it:
//   * seasonal presets (Christmas, Halloween, Black Friday, Cyber Monday,
//     New Year, Valentine's, custom) — apply / duplicate / edit / save as
//     custom, from shared/banner-presets.js
//   * campaign copy as editable live text (headline, subtitle, discount,
//     discount LABEL — the Merry & Bright preset writes 'OFF WHOLE STORE',
//     see campaign-schema.js), speech bubble text
//   * countdown: timezone-aware deadline, live accessible digits,
//     configurable labels/tiles, automatic expiry, no fake urgency
//   * the 2.5D banner: layer depth/perspective, lighting, seasonal
//     accents, animation speed/intensity, hover + entrance/exit controls
//   * independent desktop + mobile composition (layout, height, spacing,
//     mascot scale/position per viewport)
//   * Beans mascot: official GIF/PNG artwork selection, reactions,
//     speech bubble, static fallback, reduced-motion support
//   * a live mini banner preview (draft only) + the P1-B live storefront
//     preview pane, synced two-way with the admin store's draft
//   * section reset (back to published) + restore original (defaults)
//
// Standard controls reuse the shell's delegated handlers in app.js via
// data-control / data-source / data-key — see controls.js for the markup
// contract. Shape / art option buttons and preset actions are handled by
// this file's own delegated listeners.
//
// Saves round-trip through the server: `campaign` is a merged key in
// shared/config-schema.js, so normalize() keeps it (the temporary
// save-wrapper + localStorage mirror were removed by the merge).

import { esc } from '../../../shared/security.js';
import { icon } from '../icons.js';
import { BEANS_PNG_URL, BEANS_GIF_URL } from '../../../storefront/src/assets.js';
import { storefrontDefaults } from '../../../shared/config-schema.js';
import { CAMPAIGN_PRESETS, PRESET_IDS } from '../../../shared/banner-presets.js';
import { clone } from '../store.js';
import {
  CAMPAIGN_KEY, CAMPAIGN_PRESET_KIND,
  MERRY_BRIGHT_DISCOUNT_LABEL,
  TILE_SHAPES, TILE_SHAPE_IDS, MASCOT_ARTS, MASCOT_ART_IDS,
  MASCOT_REACTIONS, BUBBLE_STYLES, EXIT_MODES,
  FIELD_DEFS, CAMPAIGN_DEFAULTS,
  defaultCampaign, getCampaign, validateCampaignObject,
  validateCampaignImport, campaignPresetText, campaignToPairs,
  applyPresetPairs, loadCustomPresets, saveCustomPresets,
  countdownState, changedDigits, formatCountdown, describeRemaining,
  resolveCampaignView, campaignDirty,
} from './campaign-schema.js';
import { mountLivePreview, createDraftState } from '../../live-preview/index.js';

const PANE_SYNC_DEBOUNCE_MS = 300;

// Flat storefront keys this studio binds to directly, with the control
// definition the shell's delegated handlers understand (same contract as
// controls.js / schema-meta.js).
const FLAT_DEFS = Object.freeze({
  banner: { label: 'Announcement banner', kind: 'toggle', hint: 'Show the announcement banner at the top of the store.' },
  bannerHeight: { label: 'Announcement banner height', kind: 'slider', min: 100, max: 160, step: 1, unit: 'px' },
  bannerRotation: { label: 'Banner message rotation', kind: 'slider', min: 2, max: 60, step: 1, unit: 's', hint: 'How long each banner message shows before rotating.' },
  message: { label: 'Announcement message', kind: 'text', hint: 'The rotating message at the very top of the banner.' },
  bannerExtra: { label: 'Extra banner text', kind: 'text', hint: 'Additional line shown in the banner rotation.' },
  bannerLink: { label: 'Banner link', kind: 'text', ph: '/collections/all', hint: 'Where the banner links when shoppers click it. Leave empty for no link.' },
  bannerColor: { label: 'Announcement banner background', kind: 'color' },
  countdown: { label: 'Countdown timer', kind: 'toggle', hint: 'Show the sale countdown timer on the banner.' },
  deadline: { label: 'Sale deadline', kind: 'text', ph: '2026-12-07T23:59:00-06:00', hint: 'When the countdown ends, with timezone — for example 2026-12-07T23:59:00-06:00. Saving a countdown with a past deadline is refused.' },
  campaignTimerLabel: { label: 'Countdown label', kind: 'text', hint: 'Small label above the countdown digits, for example “SALE ENDS IN”.' },
  campaignTitle: { label: 'Campaign headline', kind: 'text', hint: 'Big headline on the campaign banner. Live text — never baked into artwork.' },
  campaignSubtitle: { label: 'Campaign subtitle', kind: 'text', hint: 'Subtitle under the campaign headline.' },
  campaignDiscount: { label: 'Discount amount', kind: 'text', hint: 'The big number on the discount tile, for example “50%”. Display text only — it never changes prices or checkout.' },
  campaignDiscountLabel: { label: 'Discount label', kind: 'text', hint: `Small label on the discount tile. The Merry & Bright reference reads “${MERRY_BRIGHT_DISCOUNT_LABEL}” — applying that preset sets this for you. Display text only.` },
  campaignBubble: { label: 'Campaign speech bubble', kind: 'toggle', hint: 'Show Beans’ speech bubble on the campaign banner.' },
  campaignBubbleText: { label: 'Campaign bubble text', kind: 'text', hint: 'What Beans says in the campaign speech bubble.' },
  campaignBg: { label: 'Background', kind: 'color' },
  campaignBg2: { label: 'Background gradient', kind: 'color' },
  campaignText: { label: 'Text', kind: 'color' },
  campaignGlow: { label: 'Glow', kind: 'color' },
  campaignTile: { label: 'Discount tile background', kind: 'color' },
  campaignTileText: { label: 'Discount tile text', kind: 'color' },
  campaignClock: { label: 'Countdown tile background', kind: 'color' },
  campaignClockText: { label: 'Countdown tile text', kind: 'color' },
  campaignFontSize: { label: 'Campaign headline font size', kind: 'slider', min: 16, max: 120, step: 1, unit: 'px' },
  banner3dEnabled: { label: 'Immersive 2.5D banner', kind: 'toggle', hint: 'Off shows the original flat banner instead — the P0 look, unchanged.' },
  banner3dPreset: { label: 'Seasonal preset (live key)', kind: 'select', opts: PRESET_IDS.map((id) => [id, CAMPAIGN_PRESETS[id].label]) },
  banner3dDepth: { label: 'Layer depth', kind: 'slider', min: 0, max: 100, step: 1, unit: '%', hint: 'How far apart the banner layers sit in 3D space. 0 is flat.' },
  banner3dPerspective: { label: 'Perspective', kind: 'slider', min: 400, max: 1600, step: 10, unit: 'px', hint: 'Lower values make the perspective more dramatic.' },
  banner3dParallax: { label: 'Pointer parallax', kind: 'toggle', hint: 'The banner tilts slightly as the shopper moves their mouse or drags on touch.' },
  banner3dMascotScale: { label: 'Mascot size (desktop)', kind: 'slider', min: 0.5, max: 1.5, step: 0.05, unit: '×' },
  banner3dMascotX: { label: 'Mascot horizontal position', kind: 'slider', min: -40, max: 40, step: 1, unit: '%' },
  banner3dMascotY: { label: 'Mascot vertical position', kind: 'slider', min: -20, max: 20, step: 1, unit: '%' },
  banner3dEmergence: { label: 'Entrance animation', kind: 'select', opts: [['climb', 'Climb out of the banner'], ['pop', 'Pop in'], ['rise', 'Rise up'], ['none', 'None — appear instantly']] },
  banner3dHover: { label: 'Hover / tap reactions', kind: 'toggle', hint: 'Beans tilts and the speech bubble shows on hover, focus, or tap.' },
  banner3dSpeech: { label: 'Speech bubble enabled', kind: 'toggle', hint: 'Master switch for the speech bubble on the banner.' },
  banner3dSpeechText: { label: 'Speech override', kind: 'text', hint: 'Leave empty to use the campaign bubble text (or the preset bubble). A value here wins over both.' },
  banner3dSpeed: { label: 'Animation speed', kind: 'slider', min: 0.5, max: 2, step: 0.05, unit: '×' },
  banner3dIntensity: { label: 'Animation intensity', kind: 'slider', min: 0, max: 100, step: 1, unit: '%', hint: 'How strong the parallax and hover motion are.' },
  banner3dScenery: { label: 'Seasonal scenery layer', kind: 'toggle', hint: 'Snow, bats, confetti, fireworks or hearts behind the copy — depends on the preset.' },
  banner3dForeground: { label: 'Foreground accents layer', kind: 'toggle', hint: 'Snowdrift, pumpkins or confetti in front of the mascot.' },
  banner3dMobileMascot: { label: 'Mascot size (mobile)', kind: 'slider', min: 0.5, max: 1.2, step: 0.05, unit: '×' },
  banner3dTileRadius: { label: 'Tile corner radius (legacy)', kind: 'slider', min: 0, max: 24, step: 1, unit: 'px', hint: 'Corner radius for the discount + countdown tiles. The Campaign Studio tile shape below takes precedence once the schema merge lands.' },
  banner3dDesktopLayout: { label: 'Desktop layout (live key)', kind: 'select', opts: [['grid', 'Grid'], ['center', 'Centered']] },
  banner3dMobileLayout: { label: 'Mobile layout (live key)', kind: 'select', opts: [['stack', 'Stacked'], ['compact', 'Compact']] },
});

// Click-map component -> card to scroll to when clicked in the live preview.
const CLICK_MAP_TO_CAMPAIGN = Object.freeze({
  countdown: 'countdown',
  'discount-tile': 'tile',
  'campaign-bubble': 'mascot',
  campaign: 'copy',
  banner: 'banner',
  beans: 'mascot',
});

function toast(message, kind = '') {
  const box = document.getElementById('dh-toasts');
  if (!box) return;
  const el = document.createElement('div');
  el.className = 'dh-toast' + (kind ? ' dh-toast-' + kind : '');
  el.textContent = message;
  box.appendChild(el);
  setTimeout(() => el.remove(), 4500);
}

function download(filename, text) {
  try {
    const blob = new Blob([text], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    return true;
  } catch (e) {
    toast('Download failed: ' + (e?.message || e), 'error');
    return false;
  }
}

function confirmDialog(title, body, confirmLabel = 'Confirm') {
  return new Promise((resolve) => {
    const back = document.createElement('div');
    back.className = 'dh-modal-backdrop';
    back.innerHTML = `<div class="dh-modal" role="dialog" aria-modal="true" aria-label="${esc(title)}">
      <h3>${esc(title)}</h3><p>${esc(body)}</p>
      <div class="dh-modal-actions">
        <button type="button" class="dh-btn dh-btn-secondary" data-close>Cancel</button>
        <button type="button" class="dh-btn dh-btn-danger" data-ok>${esc(confirmLabel)}</button>
      </div></div>`;
    const done = (v) => { back.remove(); resolve(v); };
    back.querySelector('[data-close]').onclick = () => done(false);
    back.querySelector('[data-ok]').onclick = () => done(true);
    back.addEventListener('click', (e) => { if (e.target === back) done(false); });
    document.body.appendChild(back);
    back.querySelector('[data-ok]').focus();
  });
}

// ---- control renderers (markup contract matches controls.js) ------------------

function fieldId(keyPath) {
  return `cp-${keyPath.replace(/[^a-zA-Z0-9]+/g, '-')}`;
}

function controlHtml(keyPath, def, value) {
  const id = fieldId(keyPath);
  const kp = esc(keyPath);
  switch (def.kind) {
    case 'toggle':
      return `<button type="button" class="dh-switch" role="switch" aria-checked="${value ? 'true' : 'false'}" aria-label="${esc(def.label)}" data-control data-source="storefront" data-key="${kp}"><span class="dh-switch-knob"></span></button>`;
    case 'slider': {
      const v = typeof value === 'number' && Number.isFinite(value) ? value : def.min;
      return `<div class="dh-slider-wrap"><input type="range" id="${id}" class="dh-slider" min="${def.min}" max="${def.max}" step="${def.step ?? 1}" value="${v}" data-control data-source="storefront" data-key="${kp}" aria-label="${esc(def.label)}"><output class="dh-slider-out" for="${id}">${v}${def.unit ? ' ' + def.unit : ''}</output></div>`;
    }
    case 'select': {
      const opts = def.opts.map(([ov, label]) => `<option value="${esc(String(ov))}"${String(value) === String(ov) ? ' selected' : ''}>${esc(label)}</option>`).join('');
      return `<select id="${id}" class="dh-input dh-select" data-control data-source="storefront" data-key="${kp}" aria-label="${esc(def.label)}">${opts}</select>`;
    }
    case 'color': {
      const v = typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value) ? value : '#241733';
      return `<span class="dh-color-wrap"><input type="color" class="dh-color" value="${v}" data-control data-source="storefront" data-key="${kp}" aria-label="${esc(def.label)} color picker"><input type="text" class="dh-input dh-hex" value="${v}" maxlength="7" spellcheck="false" data-control data-source="storefront" data-key="${kp}" aria-label="${esc(def.label)} hex value"></span>`;
    }
    case 'text':
    default:
      return `<input type="text" id="${id}" class="dh-input" value="${esc(value ?? '')}"${def.ph ? ` placeholder="${esc(def.ph)}"` : ''}${def.maxLength ? ` maxlength="${def.maxLength}"` : ''} data-control data-source="storefront" data-key="${kp}" aria-label="${esc(def.label)}">`;
  }
}

function fieldRow(keyPath, def, value, store) {
  const isDirty = store.isDirty('storefront', keyPath);
  return `<div class="dh-field${isDirty ? ' dh-dirty' : ''}" data-field data-source="storefront" data-key="${esc(keyPath)}">
    <div class="dh-field-head">
      <label class="dh-field-label" for="${fieldId(keyPath)}">${esc(def.label)}<span class="dh-dot" title="Unsaved change" aria-label="Unsaved change"></span></label>
      <div class="dh-field-control">${controlHtml(keyPath, def, value)}</div>
    </div>
    ${def.hint ? `<p class="dh-field-desc">${esc(def.hint)}</p>` : ''}
  </div>`;
}

// Flat-key row (key lives at the top of the storefront draft).
function flatRow(key, store) {
  return fieldRow(key, FLAT_DEFS[key], store.value('storefront', key), store);
}

// campaign.* row (key lives under the campaign namespace).
function campaignRow(field, store) {
  const def = FIELD_DEFS[field];
  const kp = `${CAMPAIGN_KEY}.${field}`;
  const value = field.split('.').reduce((c, p) => (c == null ? undefined : c[p]), getCampaign(store.draft.storefront));
  return fieldRow(kp, def, value, store);
}

function tileShapeSelector(current) {
  const opts = TILE_SHAPE_IDS.map((id) => {
    const radius = TILE_SHAPES[id].radius === 999 ? '50%' : `${TILE_SHAPES[id].radius}px`;
    return `<button type="button" class="dh-cp-shape-opt${current === id ? ' dh-cp-selected' : ''}" data-campaign-option="tileShape" data-value="${esc(id)}" aria-pressed="${current === id ? 'true' : 'false'}" title="${esc(TILE_SHAPES[id].label)}">
      <span class="dh-cp-shape-sw" style="border-radius: ${radius}"></span><span>${esc(TILE_SHAPES[id].label)}</span>
    </button>`;
  }).join('');
  return `<div class="dh-cp-options" role="group" aria-label="Discount tile shape">${opts}</div>`;
}

function mascotArtSelector(current) {
  const opts = MASCOT_ART_IDS.map((id) => {
    const disabled = id === 'layers' ? ' disabled' : '';
    const note = id === 'layers' ? ' (spec-only — falls back to GIF)' : '';
    return `<button type="button" class="dh-cp-shape-opt${current === id ? ' dh-cp-selected' : ''}" data-campaign-option="mascotArt" data-value="${esc(id)}" aria-pressed="${current === id ? 'true' : 'false'}" title="${esc(MASCOT_ARTS[id].desc)}"${disabled}>
      <span class="dh-cp-shape-sw dh-cp-art-sw">${id === 'gif' ? 'GIF' : id === 'png' ? 'PNG' : 'SVG'}</span><span>${esc(MASCOT_ARTS[id].label)}${note}</span>
    </button>`;
  }).join('');
  return `<div class="dh-cp-options" role="group" aria-label="Mascot artwork">${opts}</div>
    <p class="dh-field-desc">Always the official Beans artwork — never a generic husky. The layered SVG art is spec-only until it is generated; choosing it today still shows the GIF on the storefront.</p>`;
}

// ---- mini preview ------------------------------------------------------------
// A real-HTML banner mock rendered from the resolved draft. Desktop uses
// the desktop composition; mobile constrains to 390 px and uses the mobile
// composition. The countdown ticks in place (see mountCampaign).

function tileRadius(shape) {
  return TILE_SHAPES[shape]?.radius === 999 ? '999px' : `${TILE_SHAPES[shape]?.radius ?? 12}px`;
}

function miniPreviewHtml(view, viewport) {
  const t = view.theme;
  const c = view.campaign;
  const isMobile = viewport === 'mobile';
  const comp = isMobile ? view.mobile : view.desktop;
  const height = comp.height ? `min-height: ${comp.height}px;` : '';
  const pad = `padding: ${comp.padTop}px 16px ${comp.padBottom}px;`;
  const tileR = tileRadius(c.tile.shape);
  const tileStyle = `border-radius: ${tileR}; background: ${t.tile}; color: ${t.tileText}; font-size: ${c.tile.fontSize}px; font-weight: ${c.tile.fontWeight}; transform: rotate(${c.tile.rotate}deg); box-shadow: 0 ${Math.round(c.tile.depth / 10)}px ${Math.round(c.tile.depth / 3)}px rgba(0,0,0,${(0.15 + c.tile.depth / 200).toFixed(2)});`;
  const count = view.countdown;
  const labels = c.countdown.labels;
  const units = [['days', labels.days], ['hrs', labels.hrs], ['min', labels.min], ['sec', labels.sec]];
  const digits = count.parts
    ? units.map(([u, lab]) => `<span class="dh-cp-ctile" style="border-radius: ${tileR}; background: ${t.clock}; color: ${t.clockText};"><strong data-cp-digit="${u}" style="font-size: ${c.countdown.digitSize}px;">${String(count.parts[u]).padStart(2, '0')}</strong>${c.countdown.showLabels ? `<small>${esc(lab)}</small>` : ''}</span>`).join('')
    : '';
  const countdownHtml = view.countdownEnabled && count.status === 'running'
    ? `<div class="dh-cp-countdown" aria-live="polite"><div class="dh-cp-count-label">${esc(view.timerLabel || 'SALE ENDS IN')}</div><div class="dh-cp-tiles">${digits}</div></div>`
    : view.countdownEnabled && count.status === 'expired'
      ? `<div class="dh-cp-countdown dh-cp-expired" role="status">Sale ended — the countdown hides automatically when the deadline passes.</div>`
      : view.countdownEnabled && count.status === 'invalid'
        ? `<div class="dh-cp-countdown dh-cp-expired" role="status">Deadline is not a valid date — fix it below to show the countdown.</div>`
        : '';
  const bubbleHtml = view.speechEnabled && view.bubble
    ? `<div class="dh-cp-bubble" role="status" style="background: ${c.mascot.bubbleBg}; color: ${c.mascot.bubbleText}; border-radius: ${c.mascot.bubbleStyle === 'cloud' ? '50% / 50%' : c.mascot.bubbleStyle === 'none' ? '0' : '14px'};">${esc(view.bubble)}</div>`
    : '';
  const mascotImg = c.mascot.art === 'png' ? BEANS_PNG_URL : BEANS_GIF_URL;
  const glow = `0 0 ${Math.round(c.lighting.intensity / 2)}px ${t.glow}`;
  return `<div class="dh-cp-mini dh-cp-mini-${isMobile ? 'mobile' : 'desktop'}" style="background: linear-gradient(160deg, ${t.bg} 0%, ${t.bg2} 100%); color: ${t.text}; ${height} ${pad}">
    <div class="dh-cp-mini-copy" style="text-align: ${comp.composition === 'center' ? 'center' : 'left'};">
      ${view.headline ? `<h2 class="dh-cp-mini-headline" style="font-size: ${view.fontSize}px; text-shadow: ${glow};">${esc(view.headline)}</h2>` : ''}
      ${view.subtitle ? `<p class="dh-cp-mini-subtitle">${esc(view.subtitle)}</p>` : ''}
      <div class="dh-cp-mini-row">
        ${view.discount ? `<div class="dh-cp-mini-tile" style="${tileStyle}"><strong>${esc(view.discount)}</strong><span>${esc(view.discountLabel || 'OFF')}</span></div>` : ''}
        ${countdownHtml}
      </div>
    </div>
    <div class="dh-cp-mini-mascot">
      ${bubbleHtml}
      <img src="${mascotImg}" alt="Beans, the DramaHusky mascot">
    </div>
  </div>`;
}

function countdownStatusHtml(view) {
  const count = view.countdown;
  if (!view.countdownEnabled) return '<p class="dh-field-desc" role="status">Countdown is off — turn it on to show the timer on the banner.</p>';
  if (count.status === 'off') return '<p class="dh-field-desc" role="status">No deadline set — the countdown will not show until you set one.</p>';
  if (count.status === 'invalid') return '<p class="dh-field-desc dh-cp-status-bad" role="status">Deadline is not a valid date/time. Use a full date with timezone, e.g. 2026-12-07T23:59:00-06:00.</p>';
  if (count.status === 'expired') return `<p class="dh-field-desc dh-cp-status-bad" role="status">Sale ended — the deadline passed. The countdown hides automatically; set a future deadline to run the sale again. (Saving a past deadline is refused.)</p>`;
  return `<p class="dh-field-desc" role="status">Sale ends ${describeRemaining(count.remainingMs)} — ${formatCountdown(count.parts)} remaining. The deadline is absolute, so refreshing the page never restarts the countdown.</p>`;
}

// ---- section HTML ---------------------------------------------------------------

export function renderCampaign(app) {
  const store = app.store;
  const draft = store.draft?.storefront || {};
  const view = resolveCampaignView(draft);
  const campaign = view.campaign;

  const presetCards = Object.values(CAMPAIGN_PRESETS).map((p) => {
    const isCustom = p.id === 'custom';
    const themeSwatch = p.theme
      ? `<span class="dh-cp-swatch" style="background: linear-gradient(135deg, ${p.theme.bg}, ${p.theme.bg2});" title="Theme colors"></span>`
      : '';
    return `<div class="dh-cp-preset${view.preset === p.id ? ' dh-cp-preset-active' : ''}">
      <div>${themeSwatch}<strong>${esc(p.label)}</strong><p class="dh-field-desc">${isCustom ? 'Your saved settings, untouched.' : `“${esc(p.headline)}” — ${esc(p.discount)} ${esc(p.discountLabel)}`}</p></div>
      <div class="dh-actions-row">
        <button type="button" class="dh-btn dh-btn-secondary" data-campaign-action="apply-preset" data-preset="${esc(p.id)}">Apply</button>
        ${!isCustom ? `<button type="button" class="dh-btn dh-btn-secondary" data-campaign-action="save-preset-as" data-preset="${esc(p.id)}">Save as custom</button>` : ''}
      </div>
    </div>`;
  }).join('');

  const copyRows = ['campaignTitle', 'campaignSubtitle', 'campaignDiscount', 'campaignDiscountLabel', 'campaignTimerLabel'].map((k) => flatRow(k, store)).join('');
  const countdownRows = [flatRow('countdown', store), flatRow('deadline', store)].join('')
    + ['countdown.labels.days', 'countdown.labels.hrs', 'countdown.labels.min', 'countdown.labels.sec'].map((f) => campaignRow(f, store)).join('')
    + campaignRow('countdown.digitSize', store) + campaignRow('countdown.animateDigits', store) + campaignRow('countdown.showLabels', store);
  const layersRows = ['banner3dEnabled', 'banner3dDepth', 'banner3dPerspective', 'banner3dParallax', 'banner3dScenery', 'banner3dForeground'].map((k) => flatRow(k, store)).join('')
    + campaignRow('lighting.intensity', store) + campaignRow('lighting.angle', store) + campaignRow('accents.intensity', store);
  const desktopRows = [flatRow('banner3dDesktopLayout', store)].join('')
    + ['layout.desktop.composition', 'layout.desktop.height', 'layout.desktop.padTop', 'layout.desktop.padBottom'].map((f) => campaignRow(f, store)).join('')
    + ['banner3dMascotScale', 'banner3dMascotX', 'banner3dMascotY'].map((k) => flatRow(k, store)).join('');
  const mobileRows = [flatRow('banner3dMobileLayout', store)].join('')
    + ['layout.mobile.composition', 'layout.mobile.height', 'layout.mobile.padTop', 'layout.mobile.padBottom'].map((f) => campaignRow(f, store)).join('')
    + flatRow('banner3dMobileMascot', store);
  const mascotRows = [flatRow('banner3dHover', store), flatRow('banner3dSpeech', store), flatRow('campaignBubble', store), flatRow('campaignBubbleText', store), flatRow('banner3dSpeechText', store)].join('')
    + campaignRow('mascot.reaction', store) + campaignRow('mascot.bubbleStyle', store)
    + campaignRow('mascot.bubbleBg', store) + campaignRow('mascot.bubbleText', store);
  const tileRows = ['campaignTile', 'campaignTileText'].map((k) => flatRow(k, store)).join('')
    + campaignRow('tile.depth', store) + campaignRow('tile.fontSize', store)
    + campaignRow('tile.fontWeight', store) + campaignRow('tile.rotate', store);
  const animationRows = ['banner3dSpeed', 'banner3dIntensity', 'banner3dEmergence'].map((k) => flatRow(k, store)).join('')
    + campaignRow('animation.exit', store) + campaignRow('animation.exitOnExpiry', store);
  const bannerRows = ['banner', 'bannerHeight', 'bannerRotation', 'message', 'bannerExtra', 'bannerLink', 'bannerColor'].map((k) => flatRow(k, store)).join('');
  const themeRows = ['campaignBg', 'campaignBg2', 'campaignText', 'campaignGlow', 'campaignClock', 'campaignClockText', 'campaignFontSize'].map((k) => flatRow(k, store)).join('');

  return `<div id="dh-cp-root">
    <div class="dh-section-head">
      <div><h2>Campaigns</h2><p class="dh-section-desc">The campaign banner, sale countdown, discount tile and the immersive 2.5D Beans banner. Everything here is a draft until you save — the previews follow the draft, never the published settings.</p></div>
      <div class="dh-section-tools">
        <button type="button" class="dh-btn dh-btn-secondary" data-campaign-action="reset-campaign">${icon('rotateCcw', 16)} Reset section</button>
        <button type="button" class="dh-btn dh-btn-secondary" data-campaign-action="restore-campaign">${icon('history', 16)} Restore original</button>
      </div>
    </div>
    <div class="dh-note">${icon('info', 16)}<div><strong>Draft only.</strong> Changes here update the previews instantly and are saved with the rest of the studio settings. The discount label is display text only — it never changes product prices or checkout. The <code>campaign.*</code> keys reach the storefront on save, and the storefront preview below shows them.</div></div>

    <section class="dh-card" aria-label="Live storefront preview">
      <h3>${icon('eye', 18)} Live storefront preview <span class="dh-tag">Draft</span></h3>
      <p class="dh-field-desc">The real storefront with your draft settings. Click the banner, countdown, discount tile or Beans to jump to its controls below. No analytics, cart, signup or marketing events leave this preview.</p>
      <div id="dh-cp-live"></div>
    </section>

    <div id="dh-cp-body">
      <section class="dh-card" aria-label="Banner preview">
        <h3>${icon('eye', 18)} Banner preview <span class="dh-tag">Draft</span></h3>
        <p class="dh-field-desc">How the banner looks with the current draft — desktop and mobile compositions are independent, so check both.</p>
        <div class="dh-cp-vp-tools" role="group" aria-label="Preview viewport">
          <button type="button" class="dh-btn dh-btn-secondary dh-cp-vp-btn" data-campaign-action="preview-viewport" data-viewport="desktop" aria-pressed="true">Desktop</button>
          <button type="button" class="dh-btn dh-btn-secondary dh-cp-vp-btn" data-campaign-action="preview-viewport" data-viewport="mobile" aria-pressed="false">Mobile</button>
        </div>
        <div id="dh-cp-mini" data-viewport="desktop">${miniPreviewHtml(view, 'desktop')}</div>
        <div id="dh-cp-status" data-countdown-status>${countdownStatusHtml(view)}</div>
      </section>

      <section class="dh-card" aria-label="Seasonal presets">
        <h3>${icon('megaphone', 18)} Seasonal presets</h3>
        <p class="dh-field-desc">A preset fills in the campaign copy, colors and banner preset below. Applying Merry &amp; Bright sets the discount label to “${MERRY_BRIGHT_DISCOUNT_LABEL}”, matching the reference banner. Nothing is saved until you save.</p>
        <div class="dh-cp-presets">${presetCards}</div>
        <h4>Your custom campaigns</h4>
        <div class="dh-cp-preset-save">
          <input type="text" id="dh-cp-preset-name" class="dh-input" placeholder="Custom campaign name — e.g. “Spring Drama”" maxlength="80" aria-label="New custom campaign name">
          <button type="button" class="dh-btn dh-btn-secondary" data-campaign-action="save-custom">${icon('save', 16)} Save current as custom</button>
          <button type="button" class="dh-btn dh-btn-secondary" data-campaign-action="export-current">${icon('download', 16)} Export current</button>
          <button type="button" class="dh-btn dh-btn-secondary" data-campaign-action="import-preset">${icon('upload', 16)} Import campaign…</button>
          <input type="file" id="dh-cp-import-file" accept="application/json,.json" hidden>
        </div>
        <div id="dh-cp-saved-list"></div>
      </section>

      <section class="dh-card" id="dh-cp-card-copy" aria-label="Campaign copy">
        <h3>${icon('megaphone', 18)} Campaign copy</h3>
        <p class="dh-field-desc">All promo wording stays editable live text — it is never baked into artwork. The discount label is text only; pricing is untouched.</p>
        ${copyRows}
      </section>

      <section class="dh-card" id="dh-cp-card-countdown" aria-label="Countdown">
        <h3>${icon('clock', 18)} Countdown</h3>
        <p class="dh-field-desc">Live accessible HTML digits. The deadline is absolute and timezone-aware — refreshing the page never restarts it, and there is no fake urgency: when the deadline passes, the countdown hides on its own.</p>
        <div data-countdown-status>${countdownStatusHtml(view)}</div>
        ${countdownRows}
      </section>

      <section class="dh-card" id="dh-cp-card-layers" aria-label="2.5D layers">
        <h3>${icon('layers', 18)} 2.5D layers &amp; lighting</h3>
        <p class="dh-field-desc">Depth, perspective and lighting for the immersive banner. The scenery and foreground layers follow the seasonal preset.</p>
        ${layersRows}
      </section>

      <section class="dh-card" id="dh-cp-card-desktop" aria-label="Desktop composition">
        <h3>${icon('sliders', 18)} Desktop composition</h3>
        <p class="dh-field-desc">How the banner is composed on desktop — independent from mobile below.</p>
        ${desktopRows}
      </section>

      <section class="dh-card" id="dh-cp-card-mobile" aria-label="Mobile composition">
        <h3>${icon('sliders', 18)} Mobile composition</h3>
        <p class="dh-field-desc">How the banner is composed on phones — independent from desktop above. Natural height (0) is recommended so nothing clips or overlaps.</p>
        ${mobileRows}
      </section>

      <section class="dh-card" id="dh-cp-card-mascot" aria-label="Beans mascot">
        <h3>${icon('beans', 18)} Beans mascot</h3>
        <p class="dh-field-desc">Official Beans artwork only. The animated GIF is the live mascot; the PNG is the static fallback and what reduced-motion shoppers see.</p>
        <div class="dh-field" data-field data-source="storefront" data-key="${CAMPAIGN_KEY}.mascot.art">
          <div class="dh-field-head">
            <label class="dh-field-label">Mascot artwork<span class="dh-dot" title="Unsaved change" aria-label="Unsaved change"></span></label>
            <div class="dh-field-control">${mascotArtSelector(campaign.mascot.art)}</div>
          </div>
        </div>
        ${mascotRows}
      </section>

      <section class="dh-card" id="dh-cp-card-tile" aria-label="Discount tile">
        <h3>${icon('sliders', 18)} Discount tile</h3>
        <p class="dh-field-desc">Shape, depth and typography for the discount tile. The tile text itself is edited under Campaign copy above.</p>
        <div class="dh-field" data-field data-source="storefront" data-key="${CAMPAIGN_KEY}.tile.shape">
          <div class="dh-field-head">
            <label class="dh-field-label">Discount tile shape<span class="dh-dot" title="Unsaved change" aria-label="Unsaved change"></span></label>
            <div class="dh-field-control">${tileShapeSelector(campaign.tile.shape)}</div>
          </div>
        </div>
        ${tileRows}
      </section>

      <section class="dh-card" id="dh-cp-card-animation" aria-label="Animation">
        <h3>${icon('sparkles', 18)} Animation</h3>
        <p class="dh-field-desc">Speed, intensity, entrance and exit. Reduced-motion shoppers always get the static banner, whatever these say.</p>
        ${animationRows}
      </section>

      <section class="dh-card" id="dh-cp-card-banner" aria-label="Announcement banner">
        <h3>${icon('megaphone', 18)} Announcement banner</h3>
        <p class="dh-field-desc">The slim announcement bar at the very top of the store, above the campaign banner.</p>
        ${bannerRows}
      </section>

      <section class="dh-card" id="dh-cp-card-theme" aria-label="Campaign colors and typography">
        <h3>${icon('sliders', 18)} Campaign colors &amp; typography</h3>
        <p class="dh-field-desc">The campaign palette. Applying a preset fills these in from the preset theme; editing here overrides the preset.</p>
        ${themeRows}
      </section>
    </div>
  </div>`;
}

// ---- mount / live wiring ---------------------------------------------------------

export function mountCampaign(app, container, opts = {}) {
  const root = container.querySelector ? (container.querySelector('#dh-cp-root') || container) : container;
  const store = app.store;
  if (!store?.draft?.storefront) return { destroy() {} };

  let destroyed = false;
  let viewport = 'desktop';
  let paneTimer = 0;
  let syncingFromPane = false;
  let pane = null;
  let paneDraft = null;
  let tickTimer = 0;
  let lastParts = null;
  const reducedMotion = typeof window !== 'undefined' && typeof window.matchMedia === 'function'
    && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function updateDirtyUI() {
    const dirtySections = store.dirtySections();
    const navItem = document.querySelector('[data-nav="campaigns"]');
    if (navItem) {
      navItem.classList.toggle('dh-dirty', dirtySections.has('campaigns') || campaignDirty(store));
    }
    const badge = document.getElementById('dh-dirty-badge');
    if (badge) badge.classList.toggle('dh-show', store.dirty);
    const bar = document.getElementById('dh-savebar');
    if (bar) bar.classList.toggle('dh-show', store.dirty);
    const undo = document.getElementById('dh-undo');
    const redo = document.getElementById('dh-redo');
    if (undo) undo.disabled = !store.canUndo;
    if (redo) redo.disabled = !store.canRedo;
    root.querySelectorAll('[data-field][data-source][data-key]').forEach((el) => {
      el.classList.toggle('dh-dirty', store.isDirty(el.getAttribute('data-source'), el.getAttribute('data-key')));
    });
  }

  function renderSavedCustoms() {
    const list = root.querySelector('#dh-cp-saved-list');
    if (!list) return;
    const saved = loadCustomPresets(typeof localStorage !== 'undefined' ? localStorage : null);
    if (!saved.length) {
      list.innerHTML = '<p class="dh-muted">No custom campaigns yet — set a look you like and save it here.</p>';
      return;
    }
    list.innerHTML = saved.map((p, i) => `
      <div class="dh-cp-preset">
        <div><strong>${esc(p.name)}</strong><p class="dh-field-desc">Saved in this browser.</p></div>
        <div class="dh-actions-row">
          <button type="button" class="dh-btn dh-btn-secondary" data-campaign-action="apply-custom" data-index="${i}">Apply</button>
          <button type="button" class="dh-btn dh-btn-secondary" data-campaign-action="duplicate-custom" data-index="${i}">Duplicate</button>
          <button type="button" class="dh-btn dh-btn-secondary" data-campaign-action="export-custom" data-index="${i}">Export</button>
          <button type="button" class="dh-btn dh-btn-danger" data-campaign-action="delete-custom" data-index="${i}">Delete</button>
        </div>
      </div>`).join('');
  }

  function updatePreviews() {
    if (destroyed) return;
    const draft = store.draft.storefront || {};
    const view = resolveCampaignView(draft);
    const mini = root.querySelector('#dh-cp-mini');
    if (mini) {
      mini.setAttribute('data-viewport', viewport);
      mini.innerHTML = miniPreviewHtml(view, viewport);
      lastParts = view.countdown.parts ? { ...view.countdown.parts } : null;
    }
    root.querySelectorAll('[data-countdown-status]').forEach((el) => {
      el.innerHTML = countdownStatusHtml(view);
    });
    // Tile-shape / mascot-art pressed states follow the draft.
    root.querySelectorAll('[data-campaign-option="tileShape"]').forEach((btn) => {
      const on = btn.getAttribute('data-value') === view.campaign.tile.shape;
      btn.classList.toggle('dh-cp-selected', on);
      btn.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    root.querySelectorAll('[data-campaign-option="mascotArt"]').forEach((btn) => {
      const on = btn.getAttribute('data-value') === view.campaign.mascot.art;
      btn.classList.toggle('dh-cp-selected', on);
      btn.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    renderSavedCustoms();
    updateDirtyUI();
  }

  function refreshBody() {
    const body = root.querySelector('#dh-cp-body');
    if (!body) return;
    const full = renderCampaign(app);
    const tmp = document.createElement('div');
    tmp.innerHTML = full;
    const next = tmp.querySelector('#dh-cp-body');
    if (next) body.innerHTML = next.innerHTML;
    updatePreviews();
  }

  // ---- live countdown tick (in-place digit updates, no layout shift) ----
  function tickCountdown() {
    if (destroyed) return;
    const draft = store.draft.storefront || {};
    if (!draft.countdown) return;
    const state = countdownState(draft.deadline);
    if (state.status === 'expired' && lastParts !== null) {
      // Deadline just passed — re-render so the countdown hides.
      lastParts = null;
      updatePreviews();
      return;
    }
    if (state.status !== 'running' || !state.parts) return;
    const changed = changedDigits(lastParts, state.parts);
    lastParts = { ...state.parts };
    const campaign = getCampaign(draft);
    for (const unit of changed) {
      const el = root.querySelector(`[data-cp-digit="${unit}"]`);
      if (!el) continue;
      el.textContent = String(state.parts[unit]).padStart(2, '0');
      if (campaign.countdown.animateDigits && !reducedMotion) {
        el.classList.remove('dh-cp-digit-flip');
        void el.offsetWidth; // restart the animation
        el.classList.add('dh-cp-digit-flip');
      }
    }
    const statusEls = root.querySelectorAll('[data-countdown-status] .dh-field-desc');
    if (statusEls.length && changed.length) {
      const view = resolveCampaignView(draft);
      root.querySelectorAll('[data-countdown-status]').forEach((el) => {
        el.innerHTML = countdownStatusHtml(view);
      });
    }
  }

  // ---- live storefront preview pane (P1-B) ---------------------------------
  function mountPane() {
    if (opts.mountPreview === false) return;
    const host = root.querySelector('#dh-cp-live');
    if (!host || typeof document === 'undefined') return;
    const published = store.published.storefront || {};
    const draft = store.draft.storefront || {};
    paneDraft = createDraftState({
      original: { ...storefrontDefaults, [CAMPAIGN_KEY]: clone(CAMPAIGN_DEFAULTS) },
      published: { ...clone(published), [CAMPAIGN_KEY]: getCampaign(published) },
    });
    paneDraft.replace({ ...clone(draft), [CAMPAIGN_KEY]: getCampaign(draft) });
    const unsubscribePane = paneDraft.subscribe(() => {
      if (destroyed || syncingFromPane) return;
      const next = paneDraft.draft;
      if (JSON.stringify(next) === JSON.stringify(store.draft.storefront)) return;
      syncingFromPane = true;
      try {
        store.applyImport({ storefront: next });
        refreshBody();
      } finally {
        syncingFromPane = false;
      }
    });
    try {
      pane = mountLivePreview(host, {
        draftState: paneDraft,
        createSession: async (draftCfg, mode) => {
          const r = await fetch('/ldd-preview/session', {
            method: 'POST',
            headers: { authorization: 'Bearer ' + app.token, 'content-type': 'application/json' },
            body: JSON.stringify({ draft: draftCfg, mode }),
          });
          if (!r.ok) throw new Error(`preview session HTTP ${r.status}`);
          return r.json();
        },
        revokeSession: async () => {
          await fetch('/ldd-preview/session', {
            method: 'DELETE',
            headers: { authorization: 'Bearer ' + app.token },
          });
        },
        onPublish: async () => {
          const res = await store.save(app.token);
          if (!res.ok) throw new Error((res.errors || ['Save failed']).join(' '));
          return store.published.storefront;
        },
        onSelect: (sel) => {
          const target = CLICK_MAP_TO_CAMPAIGN[sel.component];
          if (!target) return;
          const card = root.querySelector(`#dh-cp-card-${target}`);
          if (card) {
            card.classList.add('dh-flash');
            try { card.scrollIntoView({ block: 'center' }); } catch { /* jsdom */ }
            setTimeout(() => card.classList.remove('dh-flash'), 2500);
          }
          toast(`Selected in preview: ${sel.label} — see its controls below.`);
        },
        onBlocked: (b) => toast(`Preview blocked a real action (${b.kind}) — nothing left the preview.`),
        onError: (e) => toast('Preview: ' + (e?.message || e), 'error'),
      });
      pane._unsubscribePane = unsubscribePane;
    } catch (e) {
      toast('Live preview could not start: ' + (e?.message || e), 'error');
    }
  }

  function syncPaneFromStore() {
    if (!paneDraft || syncingFromPane) return;
    const next = { ...clone(store.draft.storefront), [CAMPAIGN_KEY]: getCampaign(store.draft.storefront) };
    if (JSON.stringify(next) === JSON.stringify(paneDraft.draft)) return;
    paneDraft.replace(next);
  }

  // ---- events ---------------------------------------------------------------
  const unsubscribeStore = store.onChange(() => {
    if (destroyed) return;
    updatePreviews();
    window.clearTimeout(paneTimer);
    paneTimer = window.setTimeout(syncPaneFromStore, PANE_SYNC_DEBOUNCE_MS);
  });

  function onClick(e) {
    const opt = e.target.closest('[data-campaign-option]');
    if (opt) {
      const field = opt.getAttribute('data-campaign-option');
      const value = opt.getAttribute('data-value');
      if (field === 'tileShape') store.set('storefront', `${CAMPAIGN_KEY}.tile.shape`, value);
      else if (field === 'mascotArt') store.set('storefront', `${CAMPAIGN_KEY}.mascot.art`, value);
      return;
    }
    const actionEl = e.target.closest('[data-campaign-action]');
    if (!actionEl) return;
    const action = actionEl.getAttribute('data-campaign-action');
    void (async () => {
      if (action === 'preview-viewport') {
        viewport = actionEl.getAttribute('data-viewport') === 'mobile' ? 'mobile' : 'desktop';
        root.querySelectorAll('.dh-cp-vp-btn').forEach((b) => b.setAttribute('aria-pressed', b.getAttribute('data-viewport') === viewport ? 'true' : 'false'));
        updatePreviews();
      } else if (action === 'apply-preset') {
        const id = actionEl.getAttribute('data-preset');
        const pairs = applyPresetPairs(id);
        if (!pairs) { toast('Preset not found.', 'error'); return; }
        store.setMany(pairs);
        refreshBody();
        toast(`Applied preset “${CAMPAIGN_PRESETS[id]?.label || id}” (unsaved).`, 'ok');
      } else if (action === 'save-preset-as' || action === 'save-custom') {
        const nameInput = root.querySelector('#dh-cp-preset-name');
        let name = (nameInput?.value || '').trim();
        if (action === 'save-preset-as') {
          const id = actionEl.getAttribute('data-preset');
          name = `${CAMPAIGN_PRESETS[id]?.label || id} (copy)`;
        }
        if (!name) { toast('Give the custom campaign a name first.', 'error'); nameInput?.focus(); return; }
        const saved = loadCustomPresets(typeof localStorage !== 'undefined' ? localStorage : null);
        const entry = {
          name,
          campaign: getCampaign(store.draft.storefront),
          // Snapshot the flat campaign copy + theme so a custom campaign
          // restores the whole look, not just the campaign.* keys.
          flat: {
            campaignTitle: store.value('storefront', 'campaignTitle'),
            campaignSubtitle: store.value('storefront', 'campaignSubtitle'),
            campaignDiscount: store.value('storefront', 'campaignDiscount'),
            campaignDiscountLabel: store.value('storefront', 'campaignDiscountLabel'),
            campaignTimerLabel: store.value('storefront', 'campaignTimerLabel'),
            campaignBubbleText: store.value('storefront', 'campaignBubbleText'),
            campaignBg: store.value('storefront', 'campaignBg'),
            campaignBg2: store.value('storefront', 'campaignBg2'),
            campaignText: store.value('storefront', 'campaignText'),
            campaignGlow: store.value('storefront', 'campaignGlow'),
            campaignTile: store.value('storefront', 'campaignTile'),
            campaignTileText: store.value('storefront', 'campaignTileText'),
            campaignClock: store.value('storefront', 'campaignClock'),
            campaignClockText: store.value('storefront', 'campaignClockText'),
            banner3dPreset: store.value('storefront', 'banner3dPreset'),
          },
        };
        const existing = saved.findIndex((p) => p.name.toLowerCase() === name.toLowerCase());
        if (existing >= 0) saved[existing] = entry; else saved.push(entry);
        if (saveCustomPresets(typeof localStorage !== 'undefined' ? localStorage : null, saved)) {
          if (nameInput) nameInput.value = '';
          refreshBody();
          toast(`Custom campaign “${name}” saved in this browser.`, 'ok');
        } else {
          toast('Could not save the custom campaign in this browser.', 'error');
        }
      } else if (action === 'apply-custom') {
        const saved = loadCustomPresets(typeof localStorage !== 'undefined' ? localStorage : null);
        const src = saved[Number(actionEl.getAttribute('data-index'))];
        if (!src) return;
        const pairs = campaignToPairs(src.campaign || {});
        if (src.flat && typeof src.flat === 'object') {
          for (const [k, v] of Object.entries(src.flat)) {
            if (v !== undefined) pairs.push(['storefront', k, v]);
          }
        }
        store.setMany(pairs);
        refreshBody();
        toast(`Applied custom campaign “${src.name}” (unsaved).`, 'ok');
      } else if (action === 'duplicate-custom') {
        const saved = loadCustomPresets(typeof localStorage !== 'undefined' ? localStorage : null);
        const src = saved[Number(actionEl.getAttribute('data-index'))];
        if (!src) return;
        saved.push({ name: `${src.name} (copy)`, campaign: clone(src.campaign), flat: clone(src.flat || {}) });
        saveCustomPresets(typeof localStorage !== 'undefined' ? localStorage : null, saved);
        refreshBody();
        toast(`Duplicated “${src.name}”.`, 'ok');
      } else if (action === 'delete-custom') {
        const saved = loadCustomPresets(typeof localStorage !== 'undefined' ? localStorage : null);
        const idx = Number(actionEl.getAttribute('data-index'));
        const src = saved[idx];
        if (!src) return;
        const ok = await confirmDialog('Delete custom campaign?', `“${src.name}” will be removed from this browser.`, 'Delete');
        if (!ok) return;
        saved.splice(idx, 1);
        saveCustomPresets(typeof localStorage !== 'undefined' ? localStorage : null, saved);
        refreshBody();
        toast(`Deleted custom campaign “${src.name}”.`);
      } else if (action === 'export-custom') {
        const saved = loadCustomPresets(typeof localStorage !== 'undefined' ? localStorage : null);
        const src = saved[Number(actionEl.getAttribute('data-index'))];
        if (!src) return;
        if (download(`dramahusky-campaign-${src.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.json`, campaignPresetText(src.name, src.campaign))) toast('Custom campaign exported.', 'ok');
      } else if (action === 'export-current') {
        if (download('dramahusky-campaign-current.json', campaignPresetText('DramaHusky campaign', getCampaign(store.draft.storefront)))) toast('Current campaign exported.', 'ok');
      } else if (action === 'import-preset') {
        root.querySelector('#dh-cp-import-file')?.click();
      } else if (action === 'reset-campaign') {
        store.resetSection('campaigns');
        const pub = getCampaign(store.published.storefront || {});
        store.setMany(campaignToPairs(pub));
        refreshBody();
        toast('Campaign reset to its saved values.');
      } else if (action === 'restore-campaign') {
        const ok = await confirmDialog('Restore original campaign?', 'Campaign copy, colors, banner settings and the new campaign controls return to the original defaults in the draft. Save to publish.', 'Restore original');
        if (!ok) return;
        store.restoreOriginal('campaigns');
        store.setMany(campaignToPairs(defaultCampaign()));
        refreshBody();
        toast('Campaign restored to original defaults (unsaved).');
      }
    })();
  }

  function onChange(e) {
    const fileInput = e.target.closest ? e.target.closest('#dh-cp-import-file') : null;
    if (fileInput && fileInput.files && fileInput.files[0]) {
      const file = fileInput.files[0];
      file.text().then((text) => {
        const result = validateCampaignImport(text);
        if (!result.ok) {
          toast('Import rejected: ' + result.errors.join(' '), 'error');
          return;
        }
        store.setMany(campaignToPairs(result.campaign));
        refreshBody();
        const warns = result.warnings.length ? ` Warnings: ${result.warnings.join(' ')}` : '';
        toast(`Campaign “${result.name}” imported into the draft — review, then save.${warns}`, 'ok');
      }).catch((err) => toast('Could not read that file: ' + (err?.message || err), 'error'));
      fileInput.value = '';
    }
  }

  root.addEventListener('click', onClick);
  root.addEventListener('change', onChange);

  updatePreviews();
  mountPane();
  tickTimer = window.setInterval(tickCountdown, 1000);

  return {
    destroy() {
      destroyed = true;
      window.clearInterval(tickTimer);
      window.clearTimeout(paneTimer);
      unsubscribeStore();
      root.removeEventListener('click', onClick);
      root.removeEventListener('change', onChange);
      if (pane) {
        try { pane._unsubscribePane?.(); } catch { /* already gone */ }
        try { pane.destroy(); } catch { /* already gone */ }
        pane = null;
      }
    },
  };
}
