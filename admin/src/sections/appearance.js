// admin/src/sections/appearance.js — Appearance Studio section UI + logic.
//
// Renders the Appearance section (#/appearance) and wires it:
//   * global design tokens (shape / surface / colors + gradients / depth /
//     shadow / hover / spacing / alignment) with visual selectors
//   * per-component overrides for the 11 components in
//     appearance-schema.js, each with its own live mini preview
//   * global presets (built-in + saved in the admin browser) with
//     save / duplicate / delete / import / export
//   * section reset (back to published) + restore original (defaults)
//   * a live component gallery: every preview re-renders from the
//     resolved draft on every change — draft only, never published
//   * the P1-B live storefront preview pane, synced two-way with the
//     admin store's draft (draft state only until an explicit save)
//
// Standard controls (sliders, color pickers, selects, text) reuse the
// shell's delegated handlers in app.js via data-control / data-source /
// data-key — see controls.js for the markup contract. Shape / surface
// option buttons, override toggles and preset actions are handled by
// this file's own delegated listeners.
//
// Saves round-trip through the server: `appearance` is a merged key in
// shared/config-schema.js, so normalize() keeps it (the temporary
// save-wrapper + localStorage mirror were removed by the merge).

import { esc } from '../../../shared/security.js';
import { icon } from '../icons.js';
import { BEANS_PNG_URL } from '../../../storefront/src/assets.js';
import { storefrontDefaults } from '../../../shared/config-schema.js';
import { clone } from '../store.js';
import {
  APPEARANCE_KEY,
  SHAPES, SHAPE_IDS, SURFACES, SURFACE_IDS, FIELD_DEFS, GLOBAL_FIELDS,
  APPEARANCE_COMPONENTS, COMPONENT_BY_ID, CLICK_MAP_TO_APPEARANCE,
  APPEARANCE_DEFAULTS, FALLBACKS, CONTRAST_MIN_AA,
  defaultAppearance, getAppearance, resolveComponent,
  shapeBorderRadius, surfaceShadowCss,
  checkComponentContrast, validateAppearanceImport, appearancePresetText,
  appearanceToPairs, BUILTIN_PRESETS, BUILTIN_PRESET_BY_ID,
  loadSavedPresets, saveSavedPresets, appearanceDirty,
} from './appearance-schema.js';
import { mountLivePreview, createDraftState } from '../../live-preview/index.js';

const PANE_SYNC_DEBOUNCE_MS = 300;

// ---- small helpers ----------------------------------------------------------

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

function keyPathFor(scope, field) {
  return scope === 'global'
    ? `${APPEARANCE_KEY}.global.${field}`
    : `${APPEARANCE_KEY}.components.${scope}.${field}`;
}

// The value a control should display: the stored value when set, else the
// resolved (inherited) value, flagged so the UI can say "inherited".
function controlValue(appearance, legacy, scope, field, viewport = 'desktop') {
  if (scope === 'global') {
    const stored = appearance.global[field];
    if (stored !== undefined && stored !== null) return { value: stored, inherited: false };
    // A null global token means "follow the original setting": show the
    // value that would actually render (fallback), marked inherited.
    return { value: FALLBACKS[field] ?? null, inherited: true };
  }
  const ov = appearance.components[scope] || {};
  if (ov.enabled === true && ov[field] !== undefined && ov[field] !== null) {
    return { value: ov[field], inherited: false };
  }
  const resolved = resolveComponent(scope, appearance, legacy, viewport);
  return { value: resolved[field], inherited: true };
}

// ---- control renderers (markup contract matches controls.js) ------------------

function shapeSelector(scope, current, inherited) {
  const opts = SHAPE_IDS.map((id) => {
    const radius = shapeBorderRadius(id, 12);
    const label = SHAPES[id].label;
    return `<button type="button" class="dh-ap-shape-opt${current === id ? ' dh-ap-selected' : ''}" data-appearance-option="shape" data-scope="${esc(scope)}" data-value="${esc(id)}" aria-pressed="${current === id ? 'true' : 'false'}" title="${esc(label)}">
      <span class="dh-ap-shape-sw" style="border-radius: ${radius}"></span><span>${esc(label)}</span>
    </button>`;
  }).join('');
  return `<div class="dh-ap-options" role="group" aria-label="Shape">${opts}</div>
    ${inherited ? '<p class="dh-ap-inherited-note">Inherited — pick a shape to set it here.</p>' : ''}`;
}

function surfaceSelector(scope, current, inherited) {
  const opts = SURFACE_IDS.map((id) => {
    const shadow = surfaceShadowCss(id, 50, 'soft');
    const extra = id === 'glass' ? 'background: rgba(192, 132, 252, 0.35); backdrop-filter: blur(2px);' : '';
    return `<button type="button" class="dh-ap-shape-opt${current === id ? ' dh-ap-selected' : ''}" data-appearance-option="surface" data-scope="${esc(scope)}" data-value="${esc(id)}" aria-pressed="${current === id ? 'true' : 'false'}" title="${esc(SURFACES[id].label)} — ${esc(SURFACES[id].desc)}">
      <span class="dh-ap-shape-sw dh-ap-surface-sw" style="box-shadow: ${shadow}; ${extra}"></span><span>${esc(SURFACES[id].label)}</span>
    </button>`;
  }).join('');
  return `<div class="dh-ap-options" role="group" aria-label="Surface">${opts}</div>
    <p class="dh-field-desc">${esc(SURFACES[current]?.desc || '')}</p>
    ${inherited ? '<p class="dh-ap-inherited-note">Inherited — pick a surface to set it here.</p>' : ''}`;
}

function sliderControl(scope, field, value, def) {
  const kp = keyPathFor(scope, field);
  const id = `ap-${scope}-${field}`;
  const v = typeof value === 'number' && Number.isFinite(value) ? value : def.min;
  return `<div class="dh-slider-wrap"><input type="range" id="${id}" class="dh-slider" min="${def.min}" max="${def.max}" step="${def.step ?? 1}" value="${v}" data-control data-source="storefront" data-key="${kp}" aria-label="${esc(def.label)}"><output class="dh-slider-out" for="${id}">${v}${def.unit ? ' ' + def.unit : ''}</output></div>`;
}

function selectControl(scope, field, value, def) {
  const kp = keyPathFor(scope, field);
  const id = `ap-${scope}-${field}`;
  const opts = def.opts.map(([ov, label]) => `<option value="${esc(String(ov))}"${String(value) === String(ov) ? ' selected' : ''}>${esc(label)}</option>`).join('');
  return `<select id="${id}" class="dh-input dh-select" data-control data-source="storefront" data-key="${kp}" aria-label="${esc(def.label)}">${opts}</select>`;
}

function colorControl(scope, field, value, def) {
  const kp = keyPathFor(scope, field);
  const id = `ap-${scope}-${field}`;
  const v = typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value) ? value : '#241733';
  return `<span class="dh-color-wrap"><input type="color" class="dh-color" value="${v}" data-control data-source="storefront" data-key="${kp}" aria-label="${esc(def.label)} color picker"><input type="text" class="dh-input dh-hex" value="${v}" maxlength="7" spellcheck="false" data-control data-source="storefront" data-key="${kp}" aria-label="${esc(def.label)} hex value"></span>${def.nullable ? ` <button type="button" class="dh-btn dh-btn-ghost dh-ap-inherit" data-appearance-action="inherit-field" data-scope="${esc(scope)}" data-inherit-field="${esc(field)}" title="Follow the original setting instead">Inherit</button>` : ''}`;
}

function fieldControlHtml(scope, field, value, def) {
  switch (def.kind) {
    case 'shape': return shapeSelector(scope, value, false);
    case 'surface': return surfaceSelector(scope, value, false);
    case 'slider': return sliderControl(scope, field, value, def);
    case 'select': return selectControl(scope, field, value, def);
    case 'color': return colorControl(scope, field, value, def);
    default: return '';
  }
}

// One control row. `inherited` marks a row that currently shows a value
// from a lower precedence level (the control still edits the local level).
function fieldRow(scope, field, appearance, legacy, store, viewport) {
  const def = FIELD_DEFS[field];
  const kp = keyPathFor(scope, field);
  const { value, inherited } = controlValue(appearance, legacy, scope, field, viewport);
  const isDirty = store.isDirty('storefront', kp);
  let control;
  if (def.kind === 'shape') control = shapeSelector(scope, value, inherited);
  else if (def.kind === 'surface') control = surfaceSelector(scope, value, inherited);
  else control = fieldControlHtml(scope, field, value, def);
  return `<div class="dh-field${isDirty ? ' dh-dirty' : ''}${inherited ? ' dh-ap-inherited' : ''}" data-field data-source="storefront" data-key="${kp}">
    <div class="dh-field-head">
      <label class="dh-field-label" for="ap-${esc(scope)}-${esc(field)}">${esc(def.label)}${inherited ? ' <span class="dh-tag">Inherited</span>' : ''}<span class="dh-dot" title="Unsaved change" aria-label="Unsaved change"></span></label>
      <div class="dh-field-control">${control}</div>
    </div>
    ${def.hint ? `<p class="dh-field-desc">${esc(def.hint)}</p>` : ''}
  </div>`;
}

// ---- mini previews --------------------------------------------------------------
// Each preview is real markup styled from the resolved component values.
// updatePreviews() re-renders these on every draft change.

function pvStyle(r, extra = '') {
  return `border-radius: ${r.borderRadius}; background: ${r.background}; box-shadow: ${r.boxShadow}; border: ${r.borderCss}; color: ${r.text}; ${r.surfaceExtra} ${extra}`;
}

function previewHtml(componentId, r, viewport) {
  const hoverCls = r.hover !== 'none' ? ` dh-ap-hover-${r.hover}` : '';
  const mobile = viewport === 'mobile';
  switch (componentId) {
    case 'product-images':
      return `<div class="dh-ap-pv dh-ap-pv-images" style="text-align: ${r.align}">
        <div class="dh-ap-pv-img${hoverCls}" style="${pvStyle(r)}overflow: hidden;"><img src="${BEANS_PNG_URL}" alt="Beans, the DramaHusky mascot"></div>
        <p class="dh-ap-pv-caption">Escape Artist Husky Tee</p></div>`;
    case 'product-cards': {
      const w = r.width ? `max-width: ${r.width}px;` : 'max-width: 220px;';
      const imgR = shapeBorderRadius(r.shape, r.radius);
      return `<div class="dh-ap-pv dh-ap-pv-cards" style="text-align: ${r.align}">
        <div class="dh-ap-pv-card${hoverCls}" style="${pvStyle(r)}padding: ${r.padding}px; ${w}">
          <div class="dh-ap-pv-card-img" style="border-radius: ${imgR};"><img src="${BEANS_PNG_URL}" alt="Beans"></div>
          <p class="dh-ap-pv-card-title">Escape Artist Husky Tee</p>
          <p class="dh-ap-pv-card-price">$24.99</p>
          <span class="dh-ap-pv-card-btn" style="border-radius: ${shapeBorderRadius('pill', 999)}">Add to cart</span>
        </div></div>`;
    }
    case 'buttons':
      return `<div class="dh-ap-pv dh-ap-pv-buttons" style="gap: ${r.gap}px; text-align: ${r.align}">
        <span class="dh-ap-pv-btn${hoverCls}" style="${pvStyle(r)}padding: ${r.padding}px ${r.padding + 8}px;">Add to cart</span>
        <span class="dh-ap-pv-btn dh-ap-pv-btn-focus${hoverCls}" style="${pvStyle(r)}padding: ${r.padding}px ${r.padding + 8}px; outline: 2px solid ${r.focusColor}; outline-offset: 2px;">View cart (focused)</span>
        <p class="dh-ap-pv-caption">Focus ring: ${esc(r.focusColor)} — always visible on keyboard focus.</p></div>`;
    case 'badges':
      return `<div class="dh-ap-pv dh-ap-pv-badges" style="gap: ${r.gap}px;">
        <span class="dh-ap-pv-badge${hoverCls}" style="${pvStyle(r)}padding: ${Math.max(2, r.padding / 4)}px ${r.padding / 2}px;">SALE</span>
        <span class="dh-ap-pv-badge${hoverCls}" style="${pvStyle(r)}padding: ${Math.max(2, r.padding / 4)}px ${r.padding / 2}px;">NEW</span>
        <span class="dh-ap-pv-badge${hoverCls}" style="${pvStyle(r)}padding: ${Math.max(2, r.padding / 4)}px ${r.padding / 2}px;">50% OFF</span></div>`;
    case 'color-swatches': {
      const colors = ['#111111', '#1e3a5f', '#254d35', '#1d4ed8', '#b91c1c'];
      return `<div class="dh-ap-pv dh-ap-pv-swatches" style="gap: ${r.gap}px;">
        ${colors.map((c, i) => `<span class="dh-ap-pv-swatch${hoverCls}${i === 0 ? ' dh-ap-pv-swatch-sel' : ''}" style="border-radius: ${r.borderRadius}; box-shadow: ${r.boxShadow}; border: ${r.borderCss}; background: ${c};" title="Swatch ${i + 1}"></span>`).join('')}
        <p class="dh-ap-pv-caption">First swatch selected — lime ring shows the pick.</p></div>`;
    }
    case 'size-selectors': {
      const sizes = ['S', 'M', 'L', 'XL'];
      return `<div class="dh-ap-pv dh-ap-pv-sizes" style="gap: ${r.gap}px;">
        ${sizes.map((s, i) => `<span class="dh-ap-pv-size${hoverCls}${i === 1 ? ' dh-ap-pv-size-sel' : ''}" style="${pvStyle(r)}padding: ${Math.max(4, r.padding / 2)}px ${r.padding}px;">${s}</span>`).join('')}
        <p class="dh-ap-pv-caption">M selected.</p></div>`;
    }
    case 'countdown-tiles': {
      const tiles = [['03', 'DAYS'], ['11', 'HRS'], ['10', 'MIN'], ['35', 'SEC']];
      const size = r.width ? `width: ${r.width}px; height: ${r.height || r.width}px;` : '';
      const layoutCls = mobile && r.mobileLayout === 'stack' ? ' dh-ap-pv-stack' : mobile && r.mobileLayout === 'compact' ? ' dh-ap-pv-compact' : '';
      return `<div class="dh-ap-pv dh-ap-pv-countdown${layoutCls}" style="gap: ${r.gap}px;">
        ${tiles.map(([n, l]) => `<span class="dh-ap-pv-tile${hoverCls}" style="${pvStyle(r)}${size}"><strong>${n}</strong><small>${l}</small></span>`).join('')}
        <p class="dh-ap-pv-caption">Sale ends in — live digits on the storefront.</p></div>`;
    }
    case 'banners': {
      const h = r.height ? `min-height: ${r.height}px;` : '';
      return `<div class="dh-ap-pv dh-ap-pv-banners" style="text-align: ${r.align}">
        <div class="dh-ap-pv-banner${hoverCls}" style="${pvStyle(r)}padding: ${r.padding}px; ${h}">
          <strong>MERRY &amp; BRIGHT SALE</strong><span>Half the price. All the drama.</span>
          <em style="border-radius: ${r.borderRadius};">50% OFF</em>
        </div></div>`;
    }
    case 'popups': {
      const w = r.width ? `max-width: ${r.width}px;` : 'max-width: 340px;';
      return `<div class="dh-ap-pv dh-ap-pv-popups">
        <div class="dh-ap-pv-popup${hoverCls}" style="${pvStyle(r)}padding: ${r.padding}px; ${w}">
          <span class="dh-ap-pv-popup-x" aria-hidden="true">×</span>
          <img src="${BEANS_PNG_URL}" alt="Beans">
          <strong>Welcome to the chaos.</strong>
          <p>I’m Beans. I run this place. The humans just pay the bills.</p>
          <span class="dh-ap-pv-popup-btn">ENTER THE CHAOS →</span>
        </div></div>`;
    }
    case 'navigation': {
      const h = r.height ? `min-height: ${r.height}px;` : '';
      return `<div class="dh-ap-pv dh-ap-pv-nav">
        <div class="dh-ap-pv-navbar${hoverCls}" style="${pvStyle(r)}padding: ${r.padding / 2}px ${r.padding}px; ${h}">
          <span class="dh-ap-pv-nav-logo"><img src="${BEANS_PNG_URL}" alt="Beans"></span>
          <span class="dh-ap-pv-nav-links">Home&nbsp;&nbsp;Shop&nbsp;&nbsp;About&nbsp;&nbsp;FAQ</span>
          <span class="dh-ap-pv-nav-cart">Cart (0)</span>
        </div></div>`;
    }
    case 'speech-bubbles':
      return `<div class="dh-ap-pv dh-ap-pv-bubbles" style="text-align: ${r.align}">
        <div class="dh-ap-pv-bubble${hoverCls}" style="${pvStyle(r)}padding: ${r.padding}px;">
          <span>Fine. Buy two. I need more treats.</span><i style="border-top-color: ${r.bg};"></i>
        </div>
        <img class="dh-ap-pv-bubble-beans" src="${BEANS_PNG_URL}" alt="Beans"></div>`;
    default:
      return '';
  }
}

// ---- section HTML ---------------------------------------------------------------

export function renderAppearance(app) {
  const store = app.store;
  const draft = store.draft?.storefront || {};
  const appearance = getAppearance(draft);

  const presetCards = BUILTIN_PRESETS.map((p) => `
    <div class="dh-ap-preset">
      <div><strong>${esc(p.label)}</strong><p class="dh-field-desc">${esc(p.desc)}</p></div>
      <button type="button" class="dh-btn dh-btn-secondary" data-appearance-action="apply-preset" data-preset="builtin:${esc(p.id)}">Apply</button>
    </div>`).join('');

  const savedList = `<div id="dh-ap-saved-list"></div>`;

  const globalRows = GLOBAL_FIELDS.map((f) => fieldRow('global', f, appearance, draft, store, 'desktop')).join('');
  const focusRow = (() => {
    const kp = `${APPEARANCE_KEY}.global.focusColor`;
    const v = appearance.global.focusColor || FALLBACKS.focusColor;
    return `<div class="dh-field${store.isDirty('storefront', kp) ? ' dh-dirty' : ''}" data-field data-source="storefront" data-key="${kp}">
      <div class="dh-field-head">
        <label class="dh-field-label" for="ap-global-focusColor">Focus ring color<span class="dh-dot" title="Unsaved change" aria-label="Unsaved change"></span></label>
        <div class="dh-field-control">${colorControl('global', 'focusColor', v, { label: 'Focus ring color' })}</div>
      </div>
      <p class="dh-field-desc">The visible keyboard-focus outline on buttons and links. Keep it bright against dark surfaces.</p>
    </div>`;
  })();

  const gradientPreview = (() => {
    const r = resolveComponent('buttons', appearance, draft);
    return `<div class="dh-ap-gradient-preview" id="dh-ap-gradient-preview" style="background: ${r.background};">Aa</div>`;
  })();

  const componentCards = APPEARANCE_COMPONENTS.map((c) => {
    const ov = appearance.components[c.id] || {};
    const rows = c.fields.map((f) => fieldRow(c.id, f, appearance, draft, store, 'desktop')).join('');
    return `<section class="dh-card dh-ap-component" id="dh-ap-comp-${esc(c.id)}" data-component="${esc(c.id)}" aria-label="${esc(c.label)}">
      <h3>${icon(c.icon || 'sliders', 18)} ${esc(c.label)}
        <span class="dh-dot" title="Unsaved changes in this component" aria-label="Unsaved changes in this component"></span>
        <span class="dh-ap-override-state" data-override-state="${esc(c.id)}">${ov.enabled ? 'Custom overrides on' : 'Using global tokens'}</span>
      </h3>
      <p class="dh-field-desc">${esc(c.desc)}</p>
      <div class="dh-ap-preview" data-preview="${esc(c.id)}" data-viewport="desktop"></div>
      <p class="dh-ap-contrast" data-contrast="${esc(c.id)}" role="status"></p>
      <div class="dh-ap-override-row">
        <button type="button" class="dh-switch" role="switch" aria-checked="${ov.enabled ? 'true' : 'false'}" aria-label="Custom overrides for ${esc(c.label)}" data-appearance-toggle="${esc(c.id)}"><span class="dh-switch-knob"></span></button>
        <span>Custom overrides for this component</span>
        <span class="dh-spacer"></span>
        <button type="button" class="dh-btn dh-btn-ghost" data-appearance-action="reset-component" data-component="${esc(c.id)}">${icon('rotateCcw', 14)} Reset component</button>
      </div>
      <div class="dh-ap-fields${ov.enabled ? '' : ' dh-ap-fields-off'}" data-fields="${esc(c.id)}">${rows}</div>
    </section>`;
  }).join('');

  return `<div id="dh-ap-root">
    <div class="dh-section-head">
      <div><h2>Appearance</h2><p class="dh-section-desc">Shapes, surfaces, colors and gradients for every storefront component. Everything here is a draft until you save — the live preview below follows the draft, never the published settings.</p></div>
      <div class="dh-section-tools">
        <button type="button" class="dh-btn dh-btn-secondary" data-appearance-action="reset-appearance">${icon('rotateCcw', 16)} Reset section</button>
        <button type="button" class="dh-btn dh-btn-secondary" data-appearance-action="restore-appearance">${icon('history', 16)} Restore original</button>
      </div>
    </div>
    <div class="dh-note">${icon('info', 16)}<div><strong>Draft only.</strong> Changes here update the previews instantly and are saved with the rest of the studio settings. The <code>appearance.*</code> keys reach the storefront on save, and the live preview below shows them.</div></div>

    <section class="dh-card" aria-label="Live storefront preview">
      <h3>${icon('eye', 18)} Live storefront preview <span class="dh-tag">Draft</span></h3>
      <p class="dh-field-desc">The real storefront with your draft settings. Click an element to jump to its component below. No analytics, cart, signup or marketing events leave this preview.</p>
      <div id="dh-ap-live"></div>
    </section>

    <div id="dh-ap-body">
      <section class="dh-card" aria-label="Appearance presets">
        <h3>${icon('layers', 18)} Presets</h3>
        <p class="dh-field-desc">A preset fills in the global tokens and component overrides below. Nothing is saved until you save.</p>
        <div class="dh-ap-presets">${presetCards}</div>
        <h4>Your saved presets</h4>
        <div class="dh-ap-preset-save">
          <input type="text" id="dh-ap-preset-name" class="dh-input" placeholder="Preset name — e.g. “Holiday pop”" maxlength="80" aria-label="New preset name">
          <button type="button" class="dh-btn dh-btn-secondary" data-appearance-action="save-preset">${icon('save', 16)} Save current look</button>
          <button type="button" class="dh-btn dh-btn-secondary" data-appearance-action="export-current">${icon('download', 16)} Export current</button>
          <button type="button" class="dh-btn dh-btn-secondary" data-appearance-action="import-preset">${icon('upload', 16)} Import preset…</button>
          <input type="file" id="dh-ap-import-file" accept="application/json,.json" hidden>
        </div>
        ${savedList}
      </section>

      <section class="dh-card dh-ap-globals" aria-label="Global design tokens">
        <h3>${icon('sliders', 18)} Global tokens</h3>
        <p class="dh-field-desc">These are the defaults every component inherits. A component only departs from them when its own overrides are switched on. Colors left on “Inherit” keep following the original storefront setting.</p>
        <div class="dh-ap-gradient-row">
          <div class="dh-field-desc">Gradient preview</div>
          ${gradientPreview}
        </div>
        ${globalRows}
        ${focusRow}
      </section>

      <div class="dh-ap-gallery-tools" role="group" aria-label="Component preview viewport">
        <span class="dh-field-label">Component previews</span>
        <button type="button" class="dh-btn dh-btn-secondary dh-ap-vp-btn" data-appearance-action="gallery-viewport" data-viewport="desktop" aria-pressed="true">Desktop</button>
        <button type="button" class="dh-btn dh-btn-secondary dh-ap-vp-btn" data-appearance-action="gallery-viewport" data-viewport="mobile" aria-pressed="false">Mobile</button>
        <span class="dh-field-desc">Mobile previews use each component’s mobile radius and layout.</span>
      </div>

      <div class="dh-ap-components">${componentCards}</div>
    </div>
  </div>`;
}

// ---- mount / live wiring ---------------------------------------------------------

function componentResetPairs(componentId) {
  const defaults = defaultAppearance().components[componentId];
  return Object.entries(defaults).map(([field, value]) => ['storefront', `${APPEARANCE_KEY}.components.${componentId}.${field}`, clone(value)]);
}

export function mountAppearance(app, container, opts = {}) {
  const root = container.querySelector ? (container.querySelector('#dh-ap-root') || container) : container;
  const store = app.store;
  if (!store?.draft?.storefront) return { destroy() {} };

  let destroyed = false;
  let viewport = 'desktop';
  let paneTimer = 0;
  let syncingFromPane = false;
  let pane = null;
  let paneDraft = null;

  function updateDirtyUI() {
    const dirtySections = store.dirtySections();
    // Nav dot for Appearance (store.dirtySections only knows FIELD_META).
    const navItem = document.querySelector('[data-nav="appearance"]');
    if (navItem) {
      navItem.classList.toggle('dh-dirty', dirtySections.has('appearance') || appearanceDirty(store));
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

  function updatePreviews() {
    if (destroyed) return;
    const draft = store.draft.storefront || {};
    const appearance = getAppearance(draft);
    for (const c of APPEARANCE_COMPONENTS) {
      const r = resolveComponent(c.id, appearance, draft, viewport);
      const holder = root.querySelector(`[data-preview="${c.id}"]`);
      if (holder) {
        holder.setAttribute('data-viewport', viewport);
        holder.innerHTML = previewHtml(c.id, r, viewport);
      }
      const contrastEl = root.querySelector(`[data-contrast="${c.id}"]`);
      if (contrastEl) {
        const cc = checkComponentContrast(r);
        if (cc.ratio === null) {
          contrastEl.textContent = '';
        } else if (cc.pass) {
          contrastEl.textContent = `Contrast ${cc.ratio.toFixed(1)}:1 — passes WCAG AA.${cc.gradientNote ? ' (Checked against the first gradient stop.)' : ''}`;
          contrastEl.classList.remove('dh-ap-contrast-bad');
        } else {
          contrastEl.textContent = `Contrast ${cc.ratio.toFixed(1)}:1 — below WCAG AA ${CONTRAST_MIN_AA}:1. Lighten the text or darken the background.${cc.gradientNote ? ' (Checked against the first gradient stop.)' : ''}`;
          contrastEl.classList.add('dh-ap-contrast-bad');
        }
      }
      const stateEl = root.querySelector(`[data-override-state="${c.id}"]`);
      if (stateEl) stateEl.textContent = r.overrideOn ? 'Custom overrides on' : 'Using global tokens';
      const fieldsEl = root.querySelector(`[data-fields="${c.id}"]`);
      if (fieldsEl) fieldsEl.classList.toggle('dh-ap-fields-off', !r.overrideOn);
      const toggle = root.querySelector(`[data-appearance-toggle="${c.id}"]`);
      if (toggle) toggle.setAttribute('aria-checked', r.overrideOn ? 'true' : 'false');
      const card = root.querySelector(`#dh-ap-comp-${c.id}`);
      if (card) {
        const ov = appearance.components[c.id] || {};
        const pub = getAppearance(store.published.storefront || {}).components[c.id] || {};
        card.classList.toggle('dh-dirty', JSON.stringify(ov) !== JSON.stringify(pub));
      }
      // Shape / surface selector pressed states follow the resolved value.
      for (const field of ['shape', 'surface']) {
        root.querySelectorAll(`[data-appearance-option="${field}"][data-scope="${c.id}"]`).forEach((btn) => {
          const on = btn.getAttribute('data-value') === String(r[field]);
          btn.classList.toggle('dh-ap-selected', on);
          btn.setAttribute('aria-pressed', on ? 'true' : 'false');
        });
      }
    }
    // Global selectors follow the resolved global values.
    const globalShape = appearance.global.shape || FALLBACKS.shape;
    const globalSurface = appearance.global.surface || FALLBACKS.surface;
    root.querySelectorAll('[data-appearance-option="shape"][data-scope="global"]').forEach((btn) => {
      const on = btn.getAttribute('data-value') === String(globalShape);
      btn.classList.toggle('dh-ap-selected', on);
      btn.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    root.querySelectorAll('[data-appearance-option="surface"][data-scope="global"]').forEach((btn) => {
      const on = btn.getAttribute('data-value') === String(globalSurface);
      btn.classList.toggle('dh-ap-selected', on);
      btn.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    const grad = root.querySelector('#dh-ap-gradient-preview');
    if (grad) {
      const r = resolveComponent('buttons', appearance, draft);
      grad.style.background = r.background;
    }
    renderSavedPresets();
    updateDirtyUI();
  }

  function renderSavedPresets() {
    const list = root.querySelector('#dh-ap-saved-list');
    if (!list) return;
    const saved = loadSavedPresets(typeof localStorage !== 'undefined' ? localStorage : null);
    if (!saved.length) {
      list.innerHTML = '<p class="dh-muted">No saved presets yet — set a look you like and save it here.</p>';
      return;
    }
    list.innerHTML = saved.map((p, i) => `
      <div class="dh-ap-preset">
        <div><strong>${esc(p.name)}</strong><p class="dh-field-desc">Saved in this browser.</p></div>
        <div class="dh-actions-row">
          <button type="button" class="dh-btn dh-btn-secondary" data-appearance-action="apply-preset" data-preset="saved:${i}">Apply</button>
          <button type="button" class="dh-btn dh-btn-secondary" data-appearance-action="duplicate-preset" data-index="${i}">Duplicate</button>
          <button type="button" class="dh-btn dh-btn-secondary" data-appearance-action="export-preset" data-index="${i}">Export</button>
          <button type="button" class="dh-btn dh-btn-danger" data-appearance-action="delete-preset" data-index="${i}">Delete</button>
        </div>
      </div>`).join('');
  }

  function refreshBody() {
    const body = root.querySelector('#dh-ap-body');
    if (!body) return;
    const full = renderAppearance(app);
    const tmp = document.createElement('div');
    tmp.innerHTML = full;
    const next = tmp.querySelector('#dh-ap-body');
    if (next) body.innerHTML = next.innerHTML;
    updatePreviews();
  }

  // ---- live storefront preview pane (P1-B) ---------------------------------
  function mountPane() {
    if (opts.mountPreview === false) return;
    const host = root.querySelector('#dh-ap-live');
    if (!host || typeof document === 'undefined') return;
    const published = store.published.storefront || {};
    const draft = store.draft.storefront || {};
    paneDraft = createDraftState({
      original: { ...storefrontDefaults, [APPEARANCE_KEY]: clone(APPEARANCE_DEFAULTS) },
      published: { ...clone(published), [APPEARANCE_KEY]: getAppearance(published) },
    });
    // Seed the pane draft from the admin draft (appearance included).
    paneDraft.replace({ ...clone(draft), [APPEARANCE_KEY]: getAppearance(draft) });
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
          const target = CLICK_MAP_TO_APPEARANCE[sel.component];
          if (!target) return;
          const card = root.querySelector(`#dh-ap-comp-${target}`);
          if (card) {
            card.classList.add('dh-flash');
            try { card.scrollIntoView({ block: 'center' }); } catch { /* jsdom */ }
            setTimeout(() => card.classList.remove('dh-flash'), 2500);
          }
          toast(`Selected in preview: ${sel.label} — see ${COMPONENT_BY_ID.get(target)?.label || target} below.`);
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
    const next = { ...clone(store.draft.storefront), [APPEARANCE_KEY]: getAppearance(store.draft.storefront) };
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
    const opt = e.target.closest('[data-appearance-option]');
    if (opt) {
      const scope = opt.getAttribute('data-scope');
      const field = opt.getAttribute('data-appearance-option');
      const value = opt.getAttribute('data-value');
      store.set('storefront', keyPathFor(scope, field), value);
      return;
    }
    const toggle = e.target.closest('[data-appearance-toggle]');
    if (toggle) {
      const id = toggle.getAttribute('data-appearance-toggle');
      const next = toggle.getAttribute('aria-checked') !== 'true';
      store.set('storefront', `${APPEARANCE_KEY}.components.${id}.enabled`, next);
      return;
    }
    const actionEl = e.target.closest('[data-appearance-action]');
    if (!actionEl) return;
    const action = actionEl.getAttribute('data-appearance-action');
    void (async () => {
      if (action === 'gallery-viewport') {
        viewport = actionEl.getAttribute('data-viewport') === 'mobile' ? 'mobile' : 'desktop';
        root.querySelectorAll('.dh-ap-vp-btn').forEach((b) => b.setAttribute('aria-pressed', b.getAttribute('data-viewport') === viewport ? 'true' : 'false'));
        updatePreviews();
      } else if (action === 'inherit-field') {
        store.set('storefront', keyPathFor(actionEl.getAttribute('data-scope'), actionEl.getAttribute('data-inherit-field')), null);
        refreshBody();
        toast('Following the original setting again.');
      } else if (action === 'reset-component') {
        const id = actionEl.getAttribute('data-component');
        store.setMany(componentResetPairs(id));
        refreshBody();
        toast(`${COMPONENT_BY_ID.get(id)?.label || id} reset to inherit everything.`);
      } else if (action === 'reset-appearance') {
        store.resetSection('appearance');
        const pub = getAppearance(store.published.storefront || {});
        store.setMany(appearanceToPairs(pub));
        refreshBody();
        toast('Appearance reset to its saved values.');
      } else if (action === 'restore-appearance') {
        const ok = await confirmDialog('Restore original appearance?', 'Global tokens and every component override return to the original defaults in the draft. Save to publish.', 'Restore original');
        if (!ok) return;
        store.restoreOriginal('appearance');
        store.setMany(appearanceToPairs(defaultAppearance()));
        refreshBody();
        toast('Appearance restored to original defaults (unsaved).');
      } else if (action === 'apply-preset') {
        const ref = actionEl.getAttribute('data-preset') || '';
        let preset = null;
        if (ref.startsWith('builtin:')) preset = BUILTIN_PRESET_BY_ID.get(ref.slice(8));
        else if (ref.startsWith('saved:')) preset = loadSavedPresets(typeof localStorage !== 'undefined' ? localStorage : null)[Number(ref.slice(6))];
        if (!preset) { toast('Preset not found.', 'error'); return; }
        store.setMany(appearanceToPairs(getAppearance({ [APPEARANCE_KEY]: preset.appearance })));
        refreshBody();
        toast(`Applied preset “${preset.label || preset.name}” (unsaved).`, 'ok');
      } else if (action === 'save-preset') {
        const input = root.querySelector('#dh-ap-preset-name');
        const name = (input?.value || '').trim();
        if (!name) { toast('Give the preset a name first.', 'error'); input?.focus(); return; }
        const saved = loadSavedPresets(typeof localStorage !== 'undefined' ? localStorage : null);
        const existing = saved.findIndex((p) => p.name.toLowerCase() === name.toLowerCase());
        const entry = { name, appearance: getAppearance(store.draft.storefront) };
        if (existing >= 0) saved[existing] = entry; else saved.push(entry);
        if (saveSavedPresets(typeof localStorage !== 'undefined' ? localStorage : null, saved)) {
          if (input) input.value = '';
          refreshBody();
          toast(`Preset “${name}” saved in this browser.`, 'ok');
        } else {
          toast('Could not save the preset in this browser.', 'error');
        }
      } else if (action === 'duplicate-preset') {
        const saved = loadSavedPresets(typeof localStorage !== 'undefined' ? localStorage : null);
        const src = saved[Number(actionEl.getAttribute('data-index'))];
        if (!src) return;
        saved.push({ name: `${src.name} (copy)`, appearance: clone(src.appearance) });
        saveSavedPresets(typeof localStorage !== 'undefined' ? localStorage : null, saved);
        refreshBody();
        toast(`Duplicated “${src.name}”.`, 'ok');
      } else if (action === 'delete-preset') {
        const saved = loadSavedPresets(typeof localStorage !== 'undefined' ? localStorage : null);
        const idx = Number(actionEl.getAttribute('data-index'));
        const src = saved[idx];
        if (!src) return;
        const ok = await confirmDialog('Delete preset?', `“${src.name}” will be removed from this browser.`, 'Delete');
        if (!ok) return;
        saved.splice(idx, 1);
        saveSavedPresets(typeof localStorage !== 'undefined' ? localStorage : null, saved);
        refreshBody();
        toast(`Deleted preset “${src.name}”.`);
      } else if (action === 'export-preset') {
        const saved = loadSavedPresets(typeof localStorage !== 'undefined' ? localStorage : null);
        const src = saved[Number(actionEl.getAttribute('data-index'))];
        if (!src) return;
        if (download(`dramahusky-appearance-${src.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.json`, appearancePresetText(src.name, src.appearance))) toast('Preset exported.', 'ok');
      } else if (action === 'export-current') {
        if (download('dramahusky-appearance-current.json', appearancePresetText('DramaHusky appearance', getAppearance(store.draft.storefront)))) toast('Current look exported.', 'ok');
      } else if (action === 'import-preset') {
        root.querySelector('#dh-ap-import-file')?.click();
      }
    })();
  }

  function onChange(e) {
    const fileInput = e.target.closest ? e.target.closest('#dh-ap-import-file') : null;
    if (fileInput && fileInput.files && fileInput.files[0]) {
      const file = fileInput.files[0];
      file.text().then((text) => {
        const result = validateAppearanceImport(text);
        if (!result.ok) {
          toast('Import rejected: ' + result.errors.join(' '), 'error');
          return;
        }
        store.setMany(appearanceToPairs(result.appearance));
        refreshBody();
        const warns = result.warnings.length ? ` Warnings: ${result.warnings.join(' ')}` : '';
        toast(`Preset “${result.name}” imported into the draft — review, then save.${warns}`, 'ok');
      }).catch((err) => toast('Could not read that file: ' + (err?.message || err), 'error'));
      fileInput.value = '';
    }
  }

  root.addEventListener('click', onClick);
  root.addEventListener('change', onChange);

  updatePreviews();
  mountPane();

  return {
    destroy() {
      destroyed = true;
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
