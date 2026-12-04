// admin/src/sections/animation.js — Animation Studio section (v1.8, §6).
//
// The admin section for the animation system: graphical controls for
// effect style, direction, speed, duration, intensity, easing, stagger,
// delay, entrance + exit effects and hover effects, independently per
// surface (homepage, collections, product pages, extra pages, promo
// banners, product cards, navigation, buttons, popups, Beans, cart),
// plus global controls (master switch, reduced-motion kill-switch +
// per-surface override, mobile intensity, offscreen pause, visible
// fallback), saved animation presets, and a live preview that plays the
// configured animations in the admin itself.
//
// STORE INTEGRATION
//   Every edit goes through app.store.set('storefront', 'animation.…')
//   so undo/redo, the dirty badge and the save bar all work exactly like
//   every other setting. The section subscribes to store changes to
//   refresh the preview and summaries (undo/redo included).
//   The section never publishes: edits are drafts until the admin's
//   explicit Save, and the in-section preview is local DOM — no
//   analytics, cart, signup or marketing events ever leave it.
//   Saves round-trip through the server: `animation` is a merged key
//   in shared/config-schema.js, so normalize() keeps it (the temporary
//   save-wrapper + localStorage mirror were removed by the merge).
//
// LIVE PREVIEW WIRING
//   Two preview paths, both draft-only:
//   1. The in-section preview below renders the same CSS the storefront
//      will use (animationCssForStorefront, scoped to the preview root),
//      with a Replay button that restarts CSS animations (remove the
//      .dh-anim-on gate, force reflow, re-add it) and dispatches
//      `dh:replay-animations` on the preview root so JS-driven
//      sequences restart — the same convention the preview bridge uses
//      (storefront/src/preview-bridge.js).
//   2. If the Live Design Studio pane is open in the same admin page,
//      the Replay button also postMessages `dh-preview:replay` to its
//      iframe (.dh-lp-iframe); the bridge freezes/reflows and dispatches
//      the same event in the real preview. If no pane is open, that step
//      is a harmless no-op.
//   The real storefront animation client (merge step 5 in
//   animation-schema.js, storefront/src/clients/animation.js) applies
//   the same CSS + .dh-anim-on gating to the live preview render.
//
// HARD RULES (enforced here, not just documented)
//   * The View Cart button is excluded from entrance/reveal animation:
//     the generated CSS emits `animation:none!important` for
//     #dh-view-cart / [data-dh-cart-slot] / #ldd-purchase-access, and
//     the preview's cart sample renders the button WITHOUT any
//     data-dh-anim attribute.
//   * The preview never hides content waiting for animation: samples
//     are visible by default; .dh-anim-on is added only after the
//     preview renders, and removed on replay before the reflow.

import { esc } from '../../../shared/security.js';
import { icon } from '../icons.js';
import { fieldHtml } from '../controls.js';
import { FIELD_META } from '../schema-meta.js';
import {
  ANIMATION_KEY, ANIMATION_PRESETS_KEY,
  ANIMATION_SURFACES, SURFACE_BY_ID, CONTROL_DEFS, CONTROL_KEYS,
  GLOBAL_CONTROL_DEFS, GLOBAL_CONTROL_KEYS,
  normalizeAnimation, resolveSurface, resolveAllSurfaces,
  animationCssForStorefront, animationDefaults,
  BUILTIN_PRESETS, validateAnimationPreset, animationPresetFile,
  resetSurfaceTo, restoreOriginalAnimation, diffAnimation,
  getAnimation, animationToPairs, animationDirty,
  loadSavedAnimationPresets, saveSavedAnimationPresets,
} from './animation-schema.js';

// The four animation controls that already exist as FIELD_META keys.
// They stay in the Animation Studio (not duplicated elsewhere) and are
// rendered with the shared fieldHtml so they behave like every other
// setting; the per-surface controls below supersede them for new work.
const LEGACY_ANIM_KEYS = ['productSlide', 'beansCinematic', 'shockwaveGlowLevel', 'shockwaveGlowDuration'];

export function renderAnimation(app) {
  const store = app.store;
  const legacy = FIELD_META
    .filter((f) => LEGACY_ANIM_KEYS.includes(f.k))
    .map((f) => fieldHtml(f, store.value(f.src, f.k), store.isDirty(f.src, f.k)))
    .join('');
  return `<div id="dh-anim-root"><div class="dh-section-head">
      <div><h2>Animations</h2><p class="dh-section-desc">Cinematic entrances, staggered reveals, hover lift, Beans pop-outs and cart transitions — one independent setting per surface. Changes are drafts until you save; the preview below plays them live and never touches the live store.</p></div>
      <div class="dh-section-tools">
        <span class="dh-anim-dirty" id="dh-anim-dirty" role="status"></span>
        <button type="button" class="dh-btn dh-btn-secondary" data-anim-action="reset-animation">${icon('rotateCcw', 16)} Reset to saved</button>
        <button type="button" class="dh-btn dh-btn-secondary" data-anim-action="restore-original">${icon('history', 16)} Restore original</button>
      </div>
    </div>
    <div class="dh-note">${icon('info', 16)}<div><strong>GPU-friendly only.</strong> Every effect uses transform and opacity — no layout properties are ever animated. Nothing is hidden while waiting for an effect: if animation init fails, elements are simply visible. The View Cart button is never entrance-animated (it stays exactly where the header puts it).</div></div>

    <section class="dh-card" aria-label="Global animation settings">
      <h3>${icon('sliders', 18)} Global settings</h3>
      <p class="dh-muted">The master switch and the safety rules that apply to every surface.</p>
      <div class="dh-anim-global" id="dh-anim-global"></div>
    </section>

    <section class="dh-card" aria-label="Animation surfaces">
      <h3>${icon('layers', 18)} Surfaces</h3>
      <p class="dh-muted">Pick a surface to edit its animation. A badge shows how many controls differ from the saved values; “Off” means that surface does not animate.</p>
      <div class="dh-anim-surfaces" id="dh-anim-surfaces"></div>
      <div id="dh-anim-surface-block"></div>
    </section>

    <section class="dh-card" aria-label="Live preview">
      <h3>${icon('eye', 18)} Live preview <span class="dh-tag">Draft only</span></h3>
      <p class="dh-muted">Real storefront samples with your draft animations. Nothing here is published, and no analytics, cart or signup events are sent. Replay restarts every animation — in this preview and, if it is open, in the Live Design Studio pane too.</p>
      <div class="dh-anim-preview-tools">
        <div class="dh-typo-seg" role="group" aria-label="Preview viewport">
          <button type="button" data-anim-viewport="desktop" aria-pressed="true">Desktop</button>
          <button type="button" data-anim-viewport="mobile" aria-pressed="false">Mobile</button>
        </div>
        <button type="button" class="dh-btn dh-btn-secondary" data-anim-action="toggle-reduced">${icon('eye', 16)} Simulate reduced motion</button>
        <button type="button" class="dh-btn" data-anim-action="replay">${icon('refreshCw', 16)} Replay animations</button>
      </div>
      <div class="dh-anim-preview" id="dh-anim-preview"></div>
    </section>

    <section class="dh-card" aria-label="Animation presets">
      <h3>${icon('archive', 18)} Animation presets</h3>
      <p class="dh-muted">Save the current animation set as a named preset, apply one back to the draft, or export it as a file. Presets hold animation only — never whole-store settings.</p>
      <div class="dh-anim-presets" id="dh-anim-presets"></div>
      <div class="dh-anim-preset-save">
        <input type="text" class="dh-input" data-anim-preset-name placeholder="Preset name — e.g. Holiday Cinematic" autocomplete="off">
        <button type="button" class="dh-btn" data-anim-action="save-preset">${icon('save', 16)} Save current as preset</button>
        <button type="button" class="dh-btn dh-btn-secondary" data-anim-action="export-preset">${icon('download', 16)} Export current</button>
        <button type="button" class="dh-btn dh-btn-secondary" data-anim-action="import-preset">${icon('upload', 16)} Import preset…</button>
        <input type="file" data-anim-import-file accept="application/json,.json" hidden>
      </div>
    </section>

    <section class="dh-card" aria-label="Existing animation settings">
      <h3>${icon('sliders', 18)} Existing animation settings</h3>
      <p class="dh-muted">The animation controls that already exist. The per-surface controls above are the new home for this work — these stay here so nothing is lost in the move.</p>
      ${legacy}
    </section>
  </div>`;
}

// ---- Controller ---------------------------------------------------------------
// Mount signature mirrors the Typography/Appearance Studios:
// mountAnimation(app, content). The app shell destroys the mount on every
// re-render / navigation (see admin/src/app.js animationMount).
export function mountAnimation(app, contentEl) {
  const root = contentEl.querySelector ? (contentEl.querySelector('#dh-anim-root') || contentEl) : contentEl;
  const ctl = createController(root, app);
  ctl.boot();
  return ctl;
}

function createController(contentEl, app) {
  const store = app.store;
  const $ = (sel) => contentEl.querySelector(sel);
  const $$ = (sel) => [...contentEl.querySelectorAll(sel)];

  const ctl = {
    destroyed: false,
    selectedSurface: 'productCards',
    viewport: 'desktop',
    simulateReduced: false,
    fromEditor: false,
    _unsubscribe: null,

    state() {
      return normalizeAnimation(store.value('storefront', 'animation'));
    },
    publishedState() {
      return normalizeAnimation(store.publishedValue('storefront', 'animation'));
    },
    destroy() {
      ctl.destroyed = true;
      if (ctl._unsubscribe) ctl._unsubscribe();
    },
    boot() {
      ctl._unsubscribe = store.onChange(onStoreChange);
      renderGlobal();
      renderSurfaces();
      renderSurfaceBlock();
      renderPresets();
      renderPreview();
      updateDirtyUI();
      wireEvents();
    },
  };

  function clone(v) {
    return v === undefined ? undefined : JSON.parse(JSON.stringify(v));
  }

  // ---- toasts + confirm -------------------------------------------------------
  function toast(message, kind = '') {
    const box = document.getElementById('dh-toasts');
    if (!box) return;
    const el = document.createElement('div');
    el.className = 'dh-toast' + (kind ? ' dh-toast-' + kind : '');
    el.textContent = message;
    box.appendChild(el);
    setTimeout(() => el.remove(), 4500);
  }

  function confirmDlg(title, body, confirmLabel = 'Confirm') {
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

  // ---- store writes ------------------------------------------------------------
  function setGlobal(key, value) {
    ctl.fromEditor = true;
    store.set('storefront', `animation.global.${key}`, value);
  }

  function setSurface(key, value) {
    ctl.fromEditor = true;
    store.set('storefront', `animation.surfaces.${ctl.selectedSurface}.${key}`, value);
  }

  function setManyAnimation(nextState) {
    ctl.fromEditor = false; // full replace: re-render the editors too
    store.setMany(animationToPairs(nextState));
  }

  // ---- control rendering -------------------------------------------------------
  function controlRow(scope, key, value, def) {
    const id = `dh-anim-${scope}-${key}`;
    let control = '';
    if (def.type === 'toggle') {
      control = `<button type="button" class="dh-switch" role="switch" aria-checked="${value ? 'true' : 'false'}" aria-label="${esc(def.label)}" data-anim-control="${key}" data-anim-scope="${scope}" data-anim-value="${value ? 'true' : 'false'}"><span class="dh-switch-knob"></span></button>`;
    } else if (def.type === 'select') {
      const opts = def.options.map((o) => `<option value="${o}"${String(value) === o ? ' selected' : ''}>${esc(o)}</option>`).join('');
      control = `<select id="${id}" class="dh-input dh-select" data-anim-control="${key}" data-anim-scope="${scope}">${opts}</select>`;
    } else {
      // slider + number (ms / percent / plain number)
      const display = def.unit === '×' ? `${Number(value).toFixed(2)}×` : def.unit === '%' ? `${value}%` : `${value}${def.unit || ''}`;
      control = `<span class="dh-slider-wrap"><input type="range" class="dh-slider" min="${def.min}" max="${def.max}" step="${def.step}" value="${value}" data-anim-control="${key}" data-anim-scope="${scope}" aria-label="${esc(def.label)}"><input type="number" class="dh-input dh-number" min="${def.min}" max="${def.max}" step="${def.step}" value="${value}" data-anim-control="${key}" data-anim-scope="${scope}" aria-label="${esc(def.label)} value"><output class="dh-slider-out">${display}</output></span>`;
    }
    return `<div class="dh-anim-control" data-control-key="${key}">
      <div class="dh-anim-control-head"><label class="dh-field-label" for="${id}">${esc(def.label)}</label></div>
      <div class="dh-field-control">${control}</div>
      ${def.desc ? `<p class="dh-field-desc">${esc(def.desc)}</p>` : ''}
    </div>`;
  }

  function renderGlobal() {
    const host = $('#dh-anim-global');
    if (!host) return;
    const state = ctl.state();
    host.innerHTML = GLOBAL_CONTROL_KEYS.map((k) => controlRow('global', k, state.global[k], GLOBAL_CONTROL_DEFS[k])).join('');
  }

  // ---- surface list + editor -----------------------------------------------------
  function surfaceDiffCount(surfaceId) {
    const state = ctl.state();
    const published = ctl.publishedState();
    const a = state.surfaces[surfaceId];
    const b = published.surfaces[surfaceId];
    let n = 0;
    for (const k of [...CONTROL_KEYS, 'reduced']) {
      if (JSON.stringify(a[k]) !== JSON.stringify(b[k])) n += 1;
    }
    return n;
  }

  function renderSurfaces() {
    const host = $('#dh-anim-surfaces');
    if (!host) return;
    const state = ctl.state();
    host.innerHTML = ANIMATION_SURFACES.map((s) => {
      const surf = state.surfaces[s.id];
      const diff = surfaceDiffCount(s.id);
      const badge = !surf.enabled
        ? '<span class="dh-anim-off">Off</span>'
        : diff ? `<span class="dh-tag">${diff} unsaved</span>` : '<span class="dh-anim-on-badge">On</span>';
      const summary = surf.enabled
        ? `${surf.style}${surf.style === 'slide' ? ` ${surf.direction}` : ''} · ${Math.round(surf.duration / surf.speed)}ms · ${surf.intensity}%`
        : 'No animation';
      return `<button type="button" class="dh-anim-surface${ctl.selectedSurface === s.id ? ' dh-anim-surface-active' : ''}" data-anim-surface="${s.id}">
        <span class="dh-anim-surface-name">${esc(s.label)}</span>
        <span class="dh-anim-surface-summary">${esc(summary)}</span>
        <span class="dh-anim-surface-badges">${badge}</span>
      </button>`;
    }).join('');
  }

  function renderSurfaceBlock() {
    const host = $('#dh-anim-surface-block');
    if (!host) return;
    const surf = SURFACE_BY_ID.get(ctl.selectedSurface);
    const state = ctl.state();
    const cur = state.surfaces[ctl.selectedSurface];
    const reducedDef = { label: 'Reduced-motion behavior', type: 'select', options: ['inherit', 'off', 'fade'], desc: 'What this surface does for reduced-motion shoppers: inherit the global mode, turn off, or keep a gentle fade.' };
    const rows = CONTROL_KEYS.map((k) => controlRow('surface', k, cur[k], CONTROL_DEFS[k])).join('')
      + controlRow('surface', 'reduced', cur.reduced, reducedDef);
    host.innerHTML = `<div class="dh-anim-surface-editor">
      <h4>${esc(surf.label)} — ${esc(surf.desc)}</h4>
      <div class="dh-anim-editor-grid">${rows}</div>
      <div class="dh-actions-row">
        <button type="button" class="dh-btn dh-btn-secondary" data-anim-action="reset-surface">${icon('rotateCcw', 16)} Reset this surface to saved</button>
        <button type="button" class="dh-btn dh-btn-secondary" data-anim-action="toggle-surface">${icon('zap', 16)} ${cur.enabled ? 'Turn this surface off' : 'Turn this surface on'}</button>
      </div>
    </div>`;
  }

  // ---- live preview --------------------------------------------------------------
  // Samples carry data-dh-anim="<surface>" so the generated CSS animates
  // them exactly as the storefront will. The View Cart button sample
  // deliberately has NO data-dh-anim attribute — it must never animate.
  function renderPreview() {
    const host = $('#dh-anim-preview');
    if (!host) return;
    const state = ctl.state();
    const env = { reducedMotion: ctl.simulateReduced, mobile: ctl.viewport === 'mobile' };
    const css = animationCssForStorefront(state, { scope: '#dh-anim-preview', env });
    const resolved = resolveAllSurfaces(state, env);
    host.style.maxWidth = ctl.viewport === 'mobile' ? '390px' : 'none';
    host.classList.toggle('dh-anim-reduced', ctl.simulateReduced);
    host.innerHTML = `
      <style id="dh-anim-preview-css">${css}</style>
      <div class="dh-anim-pv-banner" data-dh-anim="banner">
        <div class="dh-anim-pv-banner-copy">
          <strong>MERRY &amp; BRIGHT SALE</strong>
          <span>Half the price. All the drama.</span>
        </div>
        <div class="dh-anim-pv-countdown"><span class="dh-b-ctile">03</span><span class="dh-b-ctile">11</span><span class="dh-b-ctile">10</span><span class="dh-b-ctile">35</span></div>
      </div>
      <div class="dh-anim-pv-row">
        <div class="dh-anim-pv-nav" data-dh-anim="navigation">Shop · Collections · About · FAQ</div>
        <button type="button" class="dh-anim-pv-cart-btn" id="dh-view-cart" aria-label="View Cart (never animated)">${icon('shoppingBag', 16)} View Cart <span class="dh-anim-pv-cart-count">2</span></button>
      </div>
      <div class="dh-anim-pv-grid" data-dh-anim="collections">
        ${[0, 1, 2].map((i) => `<div class="dh-anim-pv-card" data-dh-anim="productCards" data-dh-anim-index="${i}">
          <div class="dh-anim-pv-card-img">Beans</div>
          <div class="dh-anim-pv-card-title">Escape Artist Husky Tee</div>
          <div class="dh-anim-pv-card-price">$24.99</div>
          <button type="button" class="dh-anim-pv-btn" data-dh-anim="buttons">ADD TO CART</button>
        </div>`).join('')}
      </div>
      <div class="dh-anim-pv-row">
        <div class="dh-anim-pv-beans" data-dh-anim="beans">
          <span class="dh-anim-pv-beans-face" aria-hidden="true">Beans</span>
          <span class="dh-b-bubble">Fine. Buy two. I need more treats.</span>
        </div>
        <div class="dh-anim-pv-popup" data-dh-anim="popups">
          <strong>Something catch your eye?</strong>
          <span>Explore our latest husky tees.</span>
          <button type="button" class="dh-anim-pv-btn" data-dh-anim="buttons">Browse new arrivals</button>
        </div>
      </div>
      <div class="dh-anim-pv-extra" data-dh-anim="extraPages">
        <strong>FREQUENTLY ASKED QUESTIONS</strong>
        <span>What is DramaHusky? Funny husky apparel from LavenderDragonDesign.</span>
      </div>
      <div class="dh-anim-pv-cart" data-dh-anim="cart">
        <strong>Your cart</strong>
        <span>2 items — slides in from the right, fades out on close.</span>
      </div>
      <p class="dh-muted">Enabled surfaces in this preview: ${Object.values(resolved).filter((r) => r.enabled).map((r) => r.surface).join(', ') || 'none'}${ctl.simulateReduced ? ' · reduced-motion simulation ON' : ''}.</p>`;
    // Gate the entrance: add .dh-anim-on only after the samples are in
    // the DOM, so nothing flashes in unstyled and nothing is hidden if
    // this render ever fails mid-way.
    const addGate = () => { if (!ctl.destroyed) host.classList.add('dh-anim-on'); };
    if (typeof window !== 'undefined' && typeof window.requestAnimationFrame === 'function') {
      window.requestAnimationFrame(addGate);
    } else {
      addGate();
    }
  }

  // Restart every animation: remove the gate, force a reflow, re-add it,
  // and dispatch dh:replay-animations so JS-driven sequences restart.
  // Also forwards the replay to the Live Design Studio pane if it is
  // open in this admin page.
  function replayAnimations() {
    const host = $('#dh-anim-preview');
    if (host) {
      host.classList.remove('dh-anim-on');
      void host.offsetHeight; // force reflow — the restart itself
      host.classList.add('dh-anim-on');
      try { host.dispatchEvent(new window.CustomEvent('dh:replay-animations')); } catch { /* jsdom */ }
    }
    try {
      const frame = document.querySelector('.dh-lp-iframe');
      if (frame && frame.contentWindow) {
        frame.contentWindow.postMessage({ type: 'dh-preview:replay' }, window.location.origin);
      }
    } catch { /* preview pane not open — harmless no-op */ }
    toast('Animations replayed.', 'ok');
  }

  // ---- presets ---------------------------------------------------------------------
  function savedPresets() {
    return loadSavedAnimationPresets(typeof window !== 'undefined' ? window.localStorage : null);
  }

  function storePresets(list) {
    saveSavedAnimationPresets(typeof window !== 'undefined' ? window.localStorage : null, list);
  }

  function renderPresets() {
    const host = $('#dh-anim-presets');
    if (!host) return;
    const saved = savedPresets();
    const cards = [
      ...BUILTIN_PRESETS.map((p) => presetCard(p.id, p.name, p.desc, true)),
      ...saved.map((p) => presetCard(p.id, p.name, `Saved ${p.createdAt ? new Date(p.createdAt).toLocaleDateString() : ''}`, false)),
    ];
    host.innerHTML = cards.join('') || '<p class="dh-muted">No presets yet.</p>';
  }

  function presetCard(id, name, desc, builtin) {
    return `<div class="dh-anim-preset">
      <div><strong>${esc(name)}</strong><p class="dh-muted">${esc(desc)}</p></div>
      <div class="dh-actions-row">
        <button type="button" class="dh-btn dh-btn-secondary" data-anim-preset-apply="${esc(id)}">Apply</button>
        ${builtin ? '' : `<button type="button" class="dh-btn dh-btn-secondary" data-anim-preset-duplicate="${esc(id)}">Duplicate</button>
        <button type="button" class="dh-btn dh-btn-secondary" data-anim-preset-delete="${esc(id)}">Delete</button>`}
      </div>
    </div>`;
  }

  function applyPresetState(nextState, label) {
    setManyAnimation(nextState);
    toast(`Applied preset “${label}” to the draft (unsaved).`, 'ok');
  }

  // ---- dirty badge + full refresh ------------------------------------------------
  function refreshAll({ editor = true } = {}) {
    if (ctl.destroyed) return;
    const state = ctl.state();
    const published = ctl.publishedState();
    const changed = diffAnimation(published, state);
    const badge = $('#dh-anim-dirty');
    if (badge) {
      badge.textContent = changed.length ? `Unsaved animation (${changed.length} change${changed.length === 1 ? '' : 's'})` : 'Animation saved';
      badge.classList.toggle('dh-anim-dirty-on', changed.length > 0);
    }
    renderSurfaces();
    if (editor) {
      renderGlobal();
      renderSurfaceBlock();
    }
    renderPreview();
    renderPresets();
  }

  function updateDirtyUI() {
    const navItem = document.querySelector('[data-nav="animations"]');
    if (navItem) navItem.classList.toggle('dh-dirty', animationDirty(store));
    const badge = document.getElementById('dh-dirty-badge');
    if (badge) badge.classList.toggle('dh-show', store.dirty);
    const bar = document.getElementById('dh-savebar');
    if (bar) bar.classList.toggle('dh-show', store.dirty);
    const undo = document.getElementById('dh-undo');
    const redo = document.getElementById('dh-redo');
    if (undo) undo.disabled = !store.canUndo;
    if (redo) redo.disabled = !store.canRedo;
  }

  function onStoreChange() {
    if (ctl.destroyed) return;
    updateDirtyUI();
    if (ctl.fromEditor) {
      ctl.fromEditor = false;
      refreshAll({ editor: false });
      return;
    }
    refreshAll({ editor: true });
  }

  // ---- events ----------------------------------------------------------------------
  function wireEvents() {
    contentEl.addEventListener('click', async (e) => {
      const surfaceBtn = e.target.closest('[data-anim-surface]');
      if (surfaceBtn) {
        ctl.selectedSurface = surfaceBtn.getAttribute('data-anim-surface');
        renderSurfaces();
        renderSurfaceBlock();
        return;
      }
      // Toggle switches (global + surface).
      const switchEl = e.target.closest('.dh-switch[data-anim-control]');
      if (switchEl) {
        const scope = switchEl.getAttribute('data-anim-scope');
        const key = switchEl.getAttribute('data-anim-control');
        const next = switchEl.getAttribute('aria-checked') !== 'true';
        if (scope === 'global') setGlobal(key, next);
        else setSurface(key, next);
        refreshAll({ editor: true });
        return;
      }
      const actionEl = e.target.closest('[data-anim-action]');
      if (actionEl) {
        const action = actionEl.getAttribute('data-anim-action');
        if (action === 'replay') { replayAnimations(); return; }
        if (action === 'toggle-reduced') {
          ctl.simulateReduced = !ctl.simulateReduced;
          actionEl.classList.toggle('dh-btn-primary', ctl.simulateReduced);
          renderPreview();
          toast(ctl.simulateReduced ? 'Reduced-motion simulation on — animations follow the reduced mode.' : 'Reduced-motion simulation off.');
          return;
        }
        if (action === 'reset-surface') {
          const next = resetSurfaceTo(ctl.state(), ctl.publishedState(), ctl.selectedSurface);
          setManyAnimation(next);
          toast('Surface reset to its saved values (unsaved).');
          return;
        }
        if (action === 'toggle-surface') {
          setSurface('enabled', !ctl.state().surfaces[ctl.selectedSurface].enabled);
          refreshAll({ editor: true });
          return;
        }
        if (action === 'reset-animation') {
          const next = ctl.publishedState();
          setManyAnimation(next);
          toast('Animation reset to the saved values (unsaved).');
          return;
        }
        if (action === 'restore-original') {
          const ok = await confirmDlg('Restore original animation?', 'This replaces every animation setting in the draft with the original store defaults. Nothing is saved until you save.');
          if (!ok) return;
          setManyAnimation(restoreOriginalAnimation());
          toast('Original animation restored to the draft (unsaved).');
          return;
        }
        if (action === 'save-preset') {
          const nameInput = contentEl.querySelector('[data-anim-preset-name]');
          const name = (nameInput?.value || '').trim();
          if (!name) { toast('Give the preset a name first.', 'error'); return; }
          const list = savedPresets();
          const id = `saved-${Date.now().toString(36)}`;
          list.push({ id, name, createdAt: new Date().toISOString(), animation: normalizeAnimation(ctl.state()) });
          storePresets(list);
          if (nameInput) nameInput.value = '';
          renderPresets();
          toast(`Saved preset “${name}”.`, 'ok');
          return;
        }
        if (action === 'export-preset') {
          const name = (contentEl.querySelector('[data-anim-preset-name]')?.value || '').trim() || 'animation-preset';
          download(`${name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.json`, animationPresetFile(name, ctl.state()));
          return;
        }
        if (action === 'import-preset') {
          contentEl.querySelector('[data-anim-import-file]')?.click();
          return;
        }
        return;
      }
      const applyBtn = e.target.closest('[data-anim-preset-apply]');
      if (applyBtn) {
        const id = applyBtn.getAttribute('data-anim-preset-apply');
        const builtin = BUILTIN_PRESETS.find((p) => p.id === id);
        if (builtin) { applyPresetState(normalizeAnimation(builtin.animation), builtin.name); return; }
        const saved = savedPresets().find((p) => p.id === id);
        if (saved) applyPresetState(normalizeAnimation(saved.animation), saved.name);
        return;
      }
      const dupBtn = e.target.closest('[data-anim-preset-duplicate]');
      if (dupBtn) {
        const id = dupBtn.getAttribute('data-anim-preset-duplicate');
        const saved = savedPresets().find((p) => p.id === id);
        if (!saved) return;
        const list = savedPresets();
        list.push({ ...clone(saved), id: `saved-${Date.now().toString(36)}`, name: `${saved.name} (copy)`, createdAt: new Date().toISOString() });
        storePresets(list);
        renderPresets();
        toast(`Duplicated preset “${saved.name}”.`, 'ok');
        return;
      }
      const delBtn = e.target.closest('[data-anim-preset-delete]');
      if (delBtn) {
        const id = delBtn.getAttribute('data-anim-preset-delete');
        const saved = savedPresets().find((p) => p.id === id);
        if (!saved) return;
        const ok = await confirmDlg('Delete preset?', `Delete the preset “${saved.name}”? This cannot be undone.`, 'Delete');
        if (!ok) return;
        storePresets(savedPresets().filter((p) => p.id !== id));
        renderPresets();
        toast(`Deleted preset “${saved.name}”.`, 'ok');
        return;
      }
    });

    // Selects + sliders + numbers (input + change both fire for sliders).
    contentEl.addEventListener('input', (e) => {
      const el = e.target.closest('[data-anim-control]');
      if (!el || el.classList.contains('dh-switch')) return;
      const scope = el.getAttribute('data-anim-scope');
      const key = el.getAttribute('data-anim-control');
      const def = scope === 'global' ? GLOBAL_CONTROL_DEFS[key] : CONTROL_DEFS[key] || { type: 'select' };
      let value;
      if (def.type === 'select') value = el.value;
      else value = Number(el.value);
      if (scope === 'global') setGlobal(key, value);
      else setSurface(key, value);
      // Keep the paired slider/number in sync without a full re-render.
      const row = el.closest('.dh-anim-control');
      if (row) {
        const out = row.querySelector('output');
        if (out) {
          out.textContent = def.unit === '×' ? `${Number(value).toFixed(2)}×` : def.unit === '%' ? `${value}%` : `${value}${def.unit || ''}`;
        }
        row.querySelectorAll('input[type="range"], input[type="number"]').forEach((input) => {
          if (input !== el) input.value = value;
        });
      }
    });
    contentEl.addEventListener('change', (e) => {
      const el = e.target.closest('[data-anim-control]');
      if (!el || el.classList.contains('dh-switch')) return;
      // Change (not input) is the commit point for selects: re-render
      // the surface list summaries + preview once.
      refreshAll({ editor: false });
    });

    // Viewport switch.
    contentEl.addEventListener('click', (e) => {
      const vp = e.target.closest('[data-anim-viewport]');
      if (!vp) return;
      ctl.viewport = vp.getAttribute('data-anim-viewport');
      $$('[data-anim-viewport]').forEach((b) => b.setAttribute('aria-pressed', String(b === vp)));
      renderPreview();
    });

    // Preset file import.
    const fileInput = contentEl.querySelector('[data-anim-import-file]');
    if (fileInput) {
      fileInput.addEventListener('change', async () => {
        const file = fileInput.files?.[0];
        fileInput.value = '';
        if (!file) return;
        try {
          const data = JSON.parse(await file.text());
          const result = validateAnimationPreset(data);
          if (!result.ok) {
            toast('Preset rejected: ' + result.errors.join(' '), 'error');
            return;
          }
          applyPresetState(result.animation, result.name);
        } catch (err) {
          toast('Could not read that preset file: ' + (err?.message || err), 'error');
        }
      });
    }
  }

  return ctl;
}
