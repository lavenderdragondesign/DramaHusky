// admin/src/sections/typography.js — Typography Studio section (v1.2).
//
// The admin section for the full Google Fonts catalog: search/filter/
// favorites/recent/compare, a virtualized font picker that renders each
// family name in its own typeface on demand, global / section / element
// overrides with inheritance (element > section > global > original),
// saved typography presets, apply-to-all, restore original, and a live
// preview of real storefront samples driven by the draft.
//
// STORE INTEGRATION
//   Every edit goes through app.store.set('storefront', 'typography.…')
//   so undo/redo, the dirty badge and the save bar all work exactly like
//   every other setting. The section subscribes to store changes to
//   refresh the preview and summaries (undo/redo included).
//   The section never publishes: edits are drafts until the admin's
//   explicit Save, and the in-section preview is local DOM — no
//   analytics, cart, signup or marketing events ever leave it.
//   Saves round-trip through the server: `typography` is a merged key
//   in shared/config-schema.js, so normalize() keeps it (the temporary
//   save-wrapper + localStorage mirror were removed by the merge).
//
// FONT LOADING DISCIPLINE
//   Picker rows and preview samples load fonts through the bounded
//   queue in font-catalog.js (max 3 concurrent). Only families actually
//   applied to a target are in the storefront delivery set
//   (collectSelectedFonts); preview-only families are never delivered.

import { esc } from '../../../shared/security.js';
import { icon } from '../icons.js';
import { fieldHtml } from '../controls.js';
import { FIELD_META } from '../schema-meta.js';
import {
  TYPOGRAPHY_TARGETS, TYPOGRAPHY_SECTIONS, TARGET_BY_ID, CONTROL_DEFS, CONTROL_KEYS,
  normalizeTypography, resolveTypography, resolveAllTypography, overrideSummary,
  collectSelectedFonts, buildFontCss2Url, fontStackFor,
  styleForResolved, applyFamilyToAll, clearOverridesAt, resetLevelTo,
  restoreOriginalTypography, diffTypography, baseSizesFromConfig,
  BUILTIN_PRESETS, validateTypographyPreset, typographyPresetFile,
  TYPOGRAPHY_KEY, TYPOGRAPHY_PRESETS_KEY,
  TYPOGRAPHY_FAVORITES_KEY, TYPOGRAPHY_RECENT_KEY,
  getTypography, typographyToPairs, typographyDirty,
  loadSavedTypographyPresets, saveSavedTypographyPresets,
} from './typography-schema.js';
import { loadFontCatalog, searchFamilies, createFontLoader } from './font-catalog.js';

const LS_FAVORITES = TYPOGRAPHY_FAVORITES_KEY;
const LS_RECENT = TYPOGRAPHY_RECENT_KEY;
const MAX_RECENT = 12;
const MAX_COMPARE = 3;
const ROW_HEIGHT = 46;
const PICKER_PAGE = 24;

function lsGet(key, fallback) {
  try {
    const raw = window.localStorage.getItem(key);
    if (raw == null) return fallback;
    return JSON.parse(raw);
  } catch { return fallback; }
}

function lsSet(key, value) {
  try { window.localStorage.setItem(key, JSON.stringify(value)); } catch { /* private mode */ }
}

function clone(v) {
  return v === undefined ? undefined : JSON.parse(JSON.stringify(v));
}

// ---- Static section HTML -----------------------------------------------------

const LEGACY_SIZE_KEYS = ['neonHeadingSize', 'neonTitleSize', 'neonBodySize', 'neonLinkSize', 'campaignFontSize', 'spotlightHeadingSize'];

export function renderTypography(app) {
  const store = app.store;
  const legacy = FIELD_META
    .filter((f) => LEGACY_SIZE_KEYS.includes(f.k))
    .map((f) => fieldHtml(f, store.value(f.src, f.k), store.isDirty(f.src, f.k)))
    .join('');
  return `<div id="dh-typo-root"><div class="dh-section-head">
      <div><h2>Typography</h2><p class="dh-section-desc">The full Google Fonts catalog, with a global storefront font, section overrides and per-element overrides. Changes are drafts until you save — the preview below updates live and never touches the live store.</p></div>
      <div class="dh-section-tools">
        <span class="dh-typo-dirty" id="dh-typo-dirty" role="status"></span>
        <button type="button" class="dh-btn dh-btn-secondary" data-typo-action="reset-typography">${icon('rotateCcw', 16)} Reset to saved</button>
        <button type="button" class="dh-btn dh-btn-secondary" data-typo-action="restore-original">${icon('history', 16)} Restore original</button>
      </div>
    </div>
    <div class="dh-note">${icon('info', 16)}<div><strong>Inheritance:</strong> element &gt; section &gt; global &gt; original. A blank control inherits from the level below it. “Original” is the store as it looks today — the system font stack plus the sizes in “Existing size settings” below.</div></div>
    <div class="dh-typo-status dh-muted" id="dh-typo-catalog-status">Loading the font catalog…</div>

    <section class="dh-card" aria-label="Global storefront font">
      <h3>${icon('type', 18)} Global storefront font</h3>
      <p class="dh-muted">The default font for the whole store. Sections and elements override it only where you set one.</p>
      <div class="dh-typo-scope" data-scope="global">
        <div class="dh-typo-family-row">
          <button type="button" class="dh-btn dh-btn-secondary" data-typo-action="pick-font" data-scope="global">${icon('search', 16)} <span data-typo-family-label>Choose a font…</span></button>
          <button type="button" class="dh-btn dh-btn-ghost" data-typo-action="clear-family" data-scope="global">Use original</button>
          <span class="dh-muted" data-typo-family-meta></span>
        </div>
        <div class="dh-typo-editor" data-typo-editor="global"></div>
      </div>
    </section>

    <section class="dh-card" aria-label="Targets">
      <h3>${icon('layers', 18)} Targets — sections &amp; elements</h3>
      <p class="dh-muted">Pick a target to edit its overrides. A badge shows where an override lives; “Inherited” means the target takes its value from the level below.</p>
      <div class="dh-typo-targets" id="dh-typo-targets"></div>
      <div id="dh-typo-scope-block"></div>
    </section>

    <section class="dh-card" aria-label="Live preview">
      <h3>${icon('eye', 18)} Live preview <span class="dh-tag">Draft only</span></h3>
      <p class="dh-muted">Real storefront samples with your draft typography. Nothing here is published, and no analytics, cart or signup events are sent.</p>
      <div class="dh-typo-preview-tools">
        <div class="dh-typo-seg" role="group" aria-label="Preview viewport">
          <button type="button" data-typo-viewport="desktop" aria-pressed="true">Desktop</button>
          <button type="button" data-typo-viewport="tablet" aria-pressed="false">Tablet</button>
          <button type="button" data-typo-viewport="mobile" aria-pressed="false">Mobile</button>
        </div>
        <button type="button" class="dh-btn dh-btn-secondary" data-typo-action="toggle-preview-theme">Dark preview</button>
        <label class="dh-typo-sample-label">Sample text
          <input type="text" class="dh-input" data-typo-sample-text placeholder="Type to replace the headline and title samples…" autocomplete="off">
        </label>
      </div>
      <div class="dh-typo-preview" id="dh-typo-preview" data-theme="light"></div>
    </section>

    <section class="dh-card" aria-label="Typography presets">
      <h3>${icon('archive', 18)} Typography presets</h3>
      <p class="dh-muted">Save the current typography as a named preset, apply one back to the draft, or export it as a file. Presets hold typography only — never whole-store settings.</p>
      <div class="dh-typo-presets" id="dh-typo-presets"></div>
      <div class="dh-typo-preset-save">
        <input type="text" class="dh-input" data-typo-preset-name placeholder="Preset name — e.g. Summer Bold" autocomplete="off">
        <button type="button" class="dh-btn" data-typo-action="save-preset">${icon('save', 16)} Save current as preset</button>
        <button type="button" class="dh-btn dh-btn-secondary" data-typo-action="export-preset">${icon('download', 16)} Export current</button>
        <button type="button" class="dh-btn dh-btn-secondary" data-typo-action="import-preset">${icon('upload', 16)} Import preset…</button>
        <input type="file" data-typo-import-file accept="application/json,.json" hidden>
      </div>
    </section>

    <section class="dh-card" aria-label="Apply to all">
      <h3>${icon('copy', 18)} Apply to all &amp; overrides</h3>
      <p class="dh-muted">Apply one target's font to everything: the global font is set and every section and element family override is cleared, so the result is uniform. This is one undoable draft change — nothing is saved until you save.</p>
      <div class="dh-typo-apply">
        <select class="dh-input dh-select" data-typo-apply-source aria-label="Copy the font from"></select>
        <button type="button" class="dh-btn dh-btn-secondary" data-typo-action="apply-to-all">Apply this font to all</button>
        <button type="button" class="dh-btn dh-btn-secondary" data-typo-action="clear-all-overrides">Clear all overrides</button>
      </div>
    </section>

    <section class="dh-card" aria-label="Storefront delivery">
      <h3>${icon('zap', 18)} Fonts delivered to shoppers</h3>
      <p class="dh-muted">Only the families actually used by a target are delivered, with only the weights that target needs — optimized WOFF2, <code>font-display: swap</code>, metric-compatible fallbacks. Fonts you only previewed in the picker are never sent to shoppers.</p>
      <div id="dh-typo-delivery"></div>
    </section>

    <section class="dh-card" aria-label="Existing size settings">
      <h3>${icon('sliders', 18)} Existing size settings</h3>
      <p class="dh-muted">The size controls that already exist. Typography Studio sizes inherit from these when nothing is set — change them here and every “original” size follows.</p>
      ${legacy}
    </section>

    <div class="dh-typo-picker" id="dh-typo-picker" hidden></div></div>`;
}

// ---- Controller ---------------------------------------------------------------

// Mount signature mirrors the Appearance Studio: mountTypography(app,
// content). The app shell destroys the mount on every re-render /
// navigation (see admin/src/app.js typographyMount).
export function mountTypography(app, contentEl) {
  const root = contentEl.querySelector ? (contentEl.querySelector('#dh-typo-root') || contentEl) : contentEl;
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
    catalog: null,
    catalogOrigin: 'bundled',
    catalogError: null,
    loader: createFontLoader({ maxConcurrent: 3 }),
    favorites: new Set(lsGet(LS_FAVORITES, [])),
    recent: lsGet(LS_RECENT, []),
    selectedTarget: 'promo-headline',
    selectedSection: 'campaign',
    editScope: 'element', // level the scope block edits: 'element' | 'section'
    viewport: 'desktop',
    previewDark: false,
    sampleText: '',
    compare: [],
    picker: null, // { scope, query, category, subset, variable, tab, filtered, scrollTop }
    fromEditor: false,
    countdownTimer: 0,
    countdownDeadline: Date.now() + 2 * 24 * 3600 * 1000 + 11 * 3600 * 1000,

    state() {
      return normalizeTypography(store.value('storefront', 'typography'));
    },
    publishedState() {
      return normalizeTypography(store.publishedValue('storefront', 'typography'));
    },
    baseSizes() {
      return baseSizesFromConfig(store.draft?.storefront || {});
    },
    scopePath(scope) {
      if (scope === 'global') return 'global';
      if (scope === 'element') return `elements.${ctl.selectedTarget}`;
      return `sections.${ctl.selectedSection}`;
    },
    scopeState(scope) {
      const s = ctl.state();
      if (scope === 'global') return s.global;
      if (scope === 'element') return s.elements[ctl.selectedTarget];
      return s.sections[ctl.selectedSection];
    },
  };

  // ---- localStorage-backed lists ---------------------------------------------
  function saveFavorites() { lsSet(LS_FAVORITES, [...ctl.favorites]); }
  function markRecent(family) {
    ctl.recent = [family, ...ctl.recent.filter((f) => f !== family)].slice(0, MAX_RECENT);
    lsSet(LS_RECENT, ctl.recent);
  }
  function toggleFavorite(family) {
    if (ctl.favorites.has(family)) ctl.favorites.delete(family);
    else ctl.favorites.add(family);
    saveFavorites();
    if (ctl.picker) renderPickerList();
  }

  // ---- toasts (use the app's toast area when present) ------------------------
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
  function setControl(scope, key, value) {
    ctl.fromEditor = true;
    store.set('storefront', `typography.${ctl.scopePath(scope)}.${key}`, value);
  }

  function setManyTypography(nextState) {
    ctl.fromEditor = false; // full replace: re-render the editors too
    store.setMany(typographyToPairs(nextState));
  }

  // ---- catalog -------------------------------------------------------------------
  async function loadCatalog() {
    const statusEl = $('#dh-typo-catalog-status');
    if (!statusEl) return;
    try {
      const res = await loadFontCatalog({ storage: typeof window !== 'undefined' ? window.localStorage : null });
      if (ctl.destroyed) return;
      ctl.catalog = res;
      ctl.catalogOrigin = res.origin;
      ctl.catalogError = res.refreshError;
      const when = res.generatedAt ? new Date(res.generatedAt).toLocaleDateString() : 'unknown date';
      const originLabel = res.origin === 'refreshed'
        ? 'refreshed from Google Fonts just now'
        : res.origin === 'cache'
          ? 'last-good copy from the previous refresh'
          : 'bundled snapshot';
      statusEl.textContent = `${res.families.length.toLocaleString()} Google Fonts families (${res.families.filter((f) => f.variable).length} variable) · ${originLabel} · snapshot ${when}.`
        + (res.refreshError ? ` Refresh failed — ${res.refreshError} Keeping the last-good catalog.` : '');
    } catch (e) {
      if (ctl.destroyed) return;
      ctl.catalogError = e?.message || String(e);
      statusEl.textContent = `Could not load the font catalog (${ctl.catalogError}). The picker is unavailable; your saved typography is unaffected.`;
    }
  }

  // ---- editor rendering ---------------------------------------------------------
  // One control row. `scope` is 'global' | 'section' | 'element'.
  // `value` is the level's own value (null = inherit); `effective` is the
  // resolved value with `from` telling which level supplied it.
  function controlRow(scope, key, value, effective) {
    const def = CONTROL_DEFS[key];
    const id = `dh-typo-${scope}-${key}`;
    const inherited = value === null || value === undefined;
    const inheritNote = inherited
      ? `<span class="dh-typo-inherit">inherits ${effective.from === 'original' ? 'original' : `from ${effective.from}`} — ${effective.display}</span>`
      : '';
    const inheritBtn = scope === 'global'
      ? ''
      : `<button type="button" class="dh-btn dh-btn-ghost dh-typo-inherit-btn" data-typo-inherit="${key}" data-scope="${scope}" ${inherited ? 'disabled' : ''}>Inherit</button>`;
    let control = '';
    const cur = inherited ? effective.value : value;
    if (key === 'family') {
      control = `<span class="dh-typo-family-current" style="font-family:${esc(fontStackFor(cur, effective.category || 'sans-serif'))}">${esc(cur || 'Original (system font)')}</span>`;
    } else if (key === 'weight') {
      control = weightControl(scope, key, cur, value);
    } else if (key === 'style' || key === 'align' || key === 'transform' || key === 'shadow' || key === 'outline' || key === 'gradient') {
      const opts = CONTROL_DEFS[key].options.map((o) => `<option value="${o}"${String(cur) === o ? ' selected' : ''}>${esc(o)}</option>`).join('');
      control = `<select id="${id}" class="dh-input dh-select" data-typo-control="${key}" data-scope="${scope}">${opts}</select>`;
    } else if (key === 'color') {
      const v = typeof cur === 'string' && /^#[0-9a-f]{6}$/i.test(cur) ? cur : '#C084FC';
      control = `<span class="dh-color-wrap"><input type="color" class="dh-color" value="${v}" data-typo-control="${key}" data-scope="${scope}" aria-label="Color picker"><input type="text" class="dh-input dh-hex" value="${inherited ? '' : (value || '')}" maxlength="7" spellcheck="false" placeholder="inherit" data-typo-control="${key}" data-scope="${scope}" aria-label="Hex value"></span>`;
    } else {
      // numeric: slider + number
      const step = def.step;
      const display = key === 'tracking' ? `${Number(cur).toFixed(2)}em` : key === 'lineHeight' ? Number(cur).toFixed(2) : `${cur}px`;
      control = `<span class="dh-slider-wrap"><input type="range" class="dh-slider" min="${def.min}" max="${def.max}" step="${step}" value="${cur}" data-typo-control="${key}" data-scope="${scope}" aria-label="${esc(def.label)}"><input type="number" class="dh-input dh-number" min="${def.min}" max="${def.max}" step="${step}" value="${cur}" data-typo-control="${key}" data-scope="${scope}" aria-label="${esc(def.label)} value"><output class="dh-slider-out">${display}</output></span>`;
    }
    return `<div class="dh-typo-control" data-control-key="${key}">
      <div class="dh-typo-control-head"><label class="dh-field-label" for="${id}">${esc(def.label)}</label>${inheritNote}${inheritBtn}</div>
      <div class="dh-field-control">${control}</div>
    </div>`;
  }

  // Weight control: a variable font gets a continuous wght slider; a
  // static font gets only its real weights; with no family, 100–900.
  function weightControl(scope, key, cur, value) {
    const state = ctl.state();
    const scopeVal = ctl.scopeState(scope);
    const family = scopeVal.family || (scope === 'element' ? state.sections[TARGET_BY_ID.get(ctl.selectedTarget).section]?.family : null) || state.global.family;
    const entry = family && ctl.catalog ? ctl.catalog.byName.get(family) : null;
    const id = `dh-typo-${scope}-${key}`;
    if (entry && entry.variable) {
      const wght = (entry.axes || []).find((a) => a.tag === 'wght');
      const min = wght ? Math.round(wght.min) : 100;
      const max = wght ? Math.round(wght.max) : 900;
      return `<span class="dh-slider-wrap"><input type="range" class="dh-slider" min="${min}" max="${max}" step="1" value="${cur}" data-typo-control="${key}" data-scope="${scope}" aria-label="Variable weight"><input type="number" class="dh-input dh-number" min="${min}" max="${max}" step="1" value="${cur}" data-typo-control="${key}" data-scope="${scope}" aria-label="Variable weight value"><output class="dh-slider-out">${cur} · variable</output></span>`;
    }
    const weights = entry && entry.weights.length ? entry.weights : [100, 200, 300, 400, 500, 600, 700, 800, 900];
    const opts = weights.map((w) => `<option value="${w}"${Number(cur) === w ? ' selected' : ''}>${w}</option>`).join('');
    return `<select id="${id}" class="dh-input dh-select" data-typo-control="${key}" data-scope="${scope}">${opts}</select>`;
  }

  function effectiveDisplay(key, resolved, category) {
    const v = resolved[key];
    if (key === 'family') return v ? `${v}` : 'Original (system font)';
    if (key === 'sizeDesktop') return `${v}px`;
    if (key === 'sizeMobile') return `${v}px`;
    if (key === 'color') return v || 'theme color';
    if (key === 'tracking') return `${Number(v).toFixed(2)}em`;
    if (key === 'lineHeight') return Number(v).toFixed(2);
    return String(v);
  }

  // The scope block edits ONE level at a time: the selected element or
  // its section. The select switches levels; the editor host below it
  // always renders the level the select names.
  function renderScopeBlock() {
    const host = $('#dh-typo-scope-block');
    if (!host) return;
    const target = TARGET_BY_ID.get(ctl.selectedTarget);
    const section = TYPOGRAPHY_SECTIONS.find((s) => s.id === target.section);
    const scope = ctl.editScope; // 'element' | 'section'
    const title = scope === 'element' ? `Element overrides — ${target.label}` : `Section overrides — ${section.label}`;
    host.innerHTML = `<div class="dh-typo-scope">
      <h4>${esc(title)}</h4>
      <div class="dh-typo-scope-switch">
        <label class="dh-field-label" for="dh-typo-edit-scope">Editing</label>
        <select id="dh-typo-edit-scope" class="dh-input dh-select" data-typo-edit-scope>
          <option value="element"${scope === 'element' ? ' selected' : ''}>Element — ${esc(target.label)}</option>
          <option value="section"${scope === 'section' ? ' selected' : ''}>Section — ${esc(section.label)} (all ${esc(section.label.toLowerCase())} targets)</option>
        </select>
      </div>
      <div class="dh-typo-family-row">
        <button type="button" class="dh-btn dh-btn-secondary" data-typo-action="pick-font" data-scope="${scope}">${icon('search', 16)} <span data-typo-family-label>Choose a font…</span></button>
        <button type="button" class="dh-btn dh-btn-ghost" data-typo-action="clear-family" data-scope="${scope}">Inherit</button>
        <span class="dh-muted" data-typo-family-meta></span>
      </div>
      <div class="dh-typo-editor" data-typo-editor="current"></div>
      <div class="dh-actions-row">
        <button type="button" class="dh-btn dh-btn-secondary" data-typo-action="reset-level" data-scope="${scope}">${icon('rotateCcw', 16)} Reset this level to saved</button>
        <button type="button" class="dh-btn dh-btn-secondary" data-typo-action="clear-level" data-scope="${scope}">${icon('x', 16)} Clear this level's overrides</button>
      </div>
    </div>`;
    renderEditor(scope);
    renderFamilyLabels();
  }

  function renderEditor(scope) {
    // scope is the LEVEL: 'global' | 'section' | 'element'. The global
    // editor has its own host; section/element share the scope-block host.
    const host = contentEl.querySelector(scope === 'global' ? '[data-typo-editor="global"]' : '[data-typo-editor="current"]');
    if (!host) return;
    const state = ctl.state();
    const base = ctl.baseSizes();
    if (scope === 'global') {
      const level = state.global;
      host.innerHTML = CONTROL_KEYS.map((k) => {
        const value = level[k];
        const effective = { value: value === null ? originalGlobalFallback(k) : value, from: value === null ? 'original' : 'global', display: '' };
        effective.display = effectiveDisplay(k, { ...effective, [k]: effective.value }, 'sans-serif');
        return controlRow(scope, k, value, effective);
      }).join('');
      return;
    }
    const targetId = ctl.selectedTarget;
    const target = TARGET_BY_ID.get(targetId);
    const resolved = resolveTypography(targetId, state, base);
    const level = scope === 'element' ? state.elements[targetId] : state.sections[target.section];
    host.innerHTML = CONTROL_KEYS.map((k) => {
      const entry = ctl.catalog && resolved.family ? ctl.catalog.byName.get(resolved.family) : null;
      const effective = { value: resolved[k], from: resolved.inheritedFrom[k], display: effectiveDisplay(k, resolved), category: entry?.category };
      return controlRow(scope, k, level[k], effective);
    }).join('');
  }

  function originalGlobalFallback(key) {
    switch (key) {
      case 'family': return null;
      case 'weight': return 400;
      case 'style': return 'normal';
      case 'sizeDesktop': return 16;
      case 'sizeMobile': return 15;
      case 'lineHeight': return 1.5;
      case 'tracking': return 0;
      case 'align': return 'left';
      case 'transform': return 'none';
      case 'color': return null;
      case 'shadow': return 'none';
      case 'outline': return 'none';
      case 'gradient': return 'none';
      default: return null;
    }
  }

  function renderFamilyLabels() {
    const state = ctl.state();
    // Global family row (static HTML).
    const globalLabel = contentEl.querySelector('[data-typo-action="pick-font"][data-scope="global"] [data-typo-family-label]');
    const globalMeta = contentEl.querySelector('[data-typo-action="pick-font"][data-scope="global"]')?.parentElement?.querySelector('[data-typo-family-meta]');
    setFamilyLabel(globalLabel, globalMeta, state.global.family, 'Original system font');
    // Scope-block family row (rebuilt by renderScopeBlock).
    const scope = ctl.editScope;
    const scopeLabel = contentEl.querySelector(`#dh-typo-scope-block [data-typo-family-label]`);
    const scopeMeta = contentEl.querySelector(`#dh-typo-scope-block [data-typo-family-meta]`);
    const scopeFamily = scope === 'element'
      ? state.elements[ctl.selectedTarget]?.family
      : state.sections[ctl.selectedSection]?.family;
    setFamilyLabel(scopeLabel, scopeMeta, scopeFamily, 'Inherits from the level below');
  }

  function setFamilyLabel(label, meta, family, emptyMeta) {
    if (label) label.textContent = family || 'Choose a font…';
    if (meta) {
      const entry = family && ctl.catalog ? ctl.catalog.byName.get(family) : null;
      meta.textContent = family
        ? `${family}${entry ? ` · ${entry.category}${entry.variable ? ' · variable' : ''} · ${entry.weights.length} weights` : ''}`
        : emptyMeta;
    }
  }

  // ---- target list ------------------------------------------------------------
  function renderTargets() {
    const host = $('#dh-typo-targets');
    if (!host) return;
    const state = ctl.state();
    const base = ctl.baseSizes();
    const resolvedAll = resolveAllTypography(state, base);
    host.innerHTML = TYPOGRAPHY_SECTIONS.map((sec) => {
      const targets = TYPOGRAPHY_TARGETS.filter((t) => t.section === sec.id);
      if (!targets.length) return '';
      const rows = targets.map((t) => {
        const r = resolvedAll[t.id];
        const sum = overrideSummary(t.id, state);
        const entry = ctl.catalog && r.family ? ctl.catalog.byName.get(r.family) : null;
        const badges = [];
        if (sum.element.length) badges.push(`<span class="dh-tag">Element: ${sum.element.length}</span>`);
        else if (sum.section.length) badges.push(`<span class="dh-tag">Section: ${sum.section.length}</span>`);
        else badges.push('<span class="dh-typo-inherited">Inherited</span>');
        const famStyle = r.family ? ` style="font-family:${esc(fontStackFor(r.family, entry?.category || 'sans-serif'))}"` : '';
        return `<button type="button" class="dh-typo-target${ctl.selectedTarget === t.id ? ' dh-typo-target-active' : ''}" data-typo-target="${t.id}">
          <span class="dh-typo-target-name"${famStyle}>${esc(t.label)}</span>
          <span class="dh-typo-target-summary">${esc(r.family || 'Original')} · ${r.sizeDesktop}px / ${r.sizeMobile}px · ${r.weight}</span>
          <span class="dh-typo-target-badges">${badges.join('')}</span>
        </button>`;
      }).join('');
      return `<div class="dh-typo-target-group"><h4>${esc(sec.label)}</h4><div class="dh-typo-target-list">${rows}</div></div>`;
    }).join('');
  }

  // ---- live preview --------------------------------------------------------------
  function styleAttr(resolved, category) {
    const s = styleForResolved(resolved, { viewport: ctl.viewport === 'mobile' ? 'mobile' : 'desktop', category });
    return Object.entries(s).map(([k, v]) => {
      const cssKey = k.replace(/[A-Z]/g, (m) => '-' + m.toLowerCase());
      return `${cssKey}:${v}`;
    }).join(';');
  }

  function sampleFor(targetId, resolvedAll) {
    const t = TARGET_BY_ID.get(targetId);
    const r = resolvedAll[targetId];
    const entry = ctl.catalog && r.family ? ctl.catalog.byName.get(r.family) : null;
    const text = (targetId === 'promo-headline' || targetId === 'product-title') && ctl.sampleText
      ? ctl.sampleText
      : t.sample;
    const style = styleAttr(r, entry?.category);
    const fromNote = `<span class="dh-typo-sample-from">${esc(t.label)} — ${esc(r.family || 'Original')} ${r.sizeDesktop}/${r.sizeMobile}px · ${r.weight}${r.inheritedFrom.family === 'element' ? ' · element' : r.inheritedFrom.family === 'section' ? ' · section' : r.inheritedFrom.family === 'global' ? ' · global' : ' · original'}</span>`;
    return `<div class="dh-typo-sample" data-sample="${targetId}"><div class="dh-typo-sample-text" style="${esc(style)}">${esc(text)}</div>${fromNote}</div>`;
  }

  function countdownDigits() {
    const left = Math.max(0, ctl.countdownDeadline - Date.now());
    const d = Math.floor(left / 86400000);
    const h = Math.floor((left % 86400000) / 3600000);
    const m = Math.floor((left % 3600000) / 60000);
    const s = Math.floor((left % 60000) / 1000);
    return { d, h, m, s };
  }

  function renderPreview() {
    const host = $('#dh-typo-preview');
    if (!host) return;
    const state = ctl.state();
    const base = ctl.baseSizes();
    const resolvedAll = resolveAllTypography(state, base);
    const dark = ctl.previewDark;
    host.dataset.theme = dark ? 'dark' : 'light';
    host.style.maxWidth = ctl.viewport === 'mobile' ? '390px' : ctl.viewport === 'tablet' ? '768px' : 'none';
    const cd = countdownDigits();
    const tile = (value, label, targetId) => {
      const r = resolvedAll[targetId];
      const entry = ctl.catalog && r.family ? ctl.catalog.byName.get(r.family) : null;
      return `<span class="dh-typo-cd-tile"><span class="dh-typo-cd-digit" style="${esc(styleAttr(r, entry?.category))}">${value}</span><span class="dh-typo-cd-label" style="${esc(styleAttr(resolvedAll['countdown-labels'], entry?.category))}">${label}</span></span>`;
    };
    const promoHeadline = sampleFor('promo-headline', resolvedAll);
    const promoSubtitle = sampleFor('promo-subtitle', resolvedAll);
    const discount = sampleFor('discount-tile', resolvedAll);
    const bubble = sampleFor('beans-bubble', resolvedAll);
    host.innerHTML = `
      <div class="dh-typo-preview-banner">
        <div class="dh-typo-preview-banner-copy">${promoHeadline}${promoSubtitle}</div>
        <div class="dh-typo-preview-banner-side">${discount}
          <div class="dh-typo-countdown" aria-label="Sale countdown preview">
            <span class="dh-typo-cd-caption">SALE ENDS IN</span>
            <span class="dh-typo-cd-tiles">${tile(String(cd.d).padStart(2, '0'), 'DAYS', 'countdown-digits')}${tile(String(cd.h).padStart(2, '0'), 'HRS', 'countdown-digits')}${tile(String(cd.m).padStart(2, '0'), 'MIN', 'countdown-digits')}${tile(String(cd.s).padStart(2, '0'), 'SEC', 'countdown-digits')}</span>
          </div>
        </div>
        <div class="dh-typo-preview-bubble">${bubble}</div>
      </div>
      <div class="dh-typo-preview-grid">
        <div class="dh-typo-product-card">
          <div class="dh-typo-product-img">Beans</div>
          ${sampleFor('product-title', resolvedAll)}
          ${sampleFor('product-description', resolvedAll)}
          ${sampleFor('product-price', resolvedAll)}
          ${sampleFor('badges', resolvedAll)}
          ${sampleFor('listing-stats', resolvedAll)}
          <span class="dh-typo-sample"><span class="dh-typo-sample-text" style="${esc(styleAttr(resolvedAll.buttons, ctl.catalog?.byName.get(resolvedAll.buttons.family)?.category))}">ADD TO CART</span><span class="dh-typo-sample-from">Buttons — ${esc(resolvedAll.buttons.family || 'Original')}</span></span>
        </div>
        <div class="dh-typo-preview-col">
          ${sampleFor('navigation', resolvedAll)}
          ${sampleFor('popups', resolvedAll)}
          ${sampleFor('footer', resolvedAll)}
          ${sampleFor('extra-pages', resolvedAll)}
          ${sampleFor('admin-ui', resolvedAll)}
        </div>
      </div>`;
    // Load the fonts this preview actually uses (bounded queue).
    const used = collectSelectedFonts(state, base, ctl.catalog);
    for (const f of used) void ctl.loader.load(f.family);
  }

  // ---- delivery panel ------------------------------------------------------------
  function renderDelivery() {
    const host = $('#dh-typo-delivery');
    if (!host) return;
    const state = ctl.state();
    const base = ctl.baseSizes();
    const used = collectSelectedFonts(state, base, ctl.catalog);
    if (!used.length) {
      host.innerHTML = '<p class="dh-muted">No Google Fonts selected — the store uses its original system fonts. Pick a font above to see the delivery list.</p>';
      return;
    }
    const url = buildFontCss2Url(used);
    host.innerHTML = `<table class="dh-table"><thead><tr><th>Family</th><th>Weights</th><th>Style</th><th>Variable</th></tr></thead><tbody>
      ${used.map((f) => `<tr><td>${esc(f.family)}</td><td>${f.weights.join(', ')}</td><td>${f.italics ? 'normal + italic' : 'normal'}</td><td>${f.axes?.some((a) => a.tag === 'wght') ? 'wght axis' : 'static'}</td></tr>`).join('')}
    </tbody></table>
    <p class="dh-muted">One stylesheet, <code>font-display: swap</code>, WOFF2 via Google Fonts css2:</p>
    <p class="dh-muted" style="overflow-wrap:anywhere"><code>${esc(url)}</code></p>`;
  }

  // ---- presets ---------------------------------------------------------------------
  function savedPresets() {
    return loadSavedTypographyPresets(typeof window !== 'undefined' ? window.localStorage : null);
  }

  function storePresets(list) {
    saveSavedTypographyPresets(typeof window !== 'undefined' ? window.localStorage : null, list);
  }

  function renderPresets() {
    const host = $('#dh-typo-presets');
    if (!host) return;
    const saved = savedPresets();
    const cards = [
      ...BUILTIN_PRESETS.map((p) => presetCard(p.id, p.name, p.desc, true)),
      ...saved.map((p) => presetCard(p.id, p.name, `Saved ${p.createdAt ? new Date(p.createdAt).toLocaleDateString() : ''}`, false)),
    ];
    host.innerHTML = cards.join('') || '<p class="dh-muted">No presets yet.</p>';
  }

  function presetCard(id, name, desc, builtin) {
    return `<div class="dh-typo-preset">
      <div><strong>${esc(name)}</strong><p class="dh-muted">${esc(desc)}</p></div>
      <div class="dh-actions-row">
        <button type="button" class="dh-btn dh-btn-secondary" data-typo-preset-apply="${esc(id)}">Apply</button>
        ${builtin ? '' : `<button type="button" class="dh-btn dh-btn-secondary" data-typo-preset-duplicate="${esc(id)}">Duplicate</button>
        <button type="button" class="dh-btn dh-btn-secondary" data-typo-preset-delete="${esc(id)}">Delete</button>`}
      </div>
    </div>`;
  }

  function applyPresetState(nextState, label) {
    setManyTypography(nextState);
    toast(`Applied preset “${label}” to the draft (unsaved).`, 'ok');
  }

  // ---- font picker -------------------------------------------------------------------
  function openPicker(scope) {
    if (!ctl.catalog) {
      toast('The font catalog is still loading — try again in a moment.', 'error');
      return;
    }
    ctl.picker = {
      scope,
      query: '',
      category: '',
      subset: '',
      variable: '',
      tab: 'all',
      filtered: searchFamilies(ctl.catalog, {}),
      compareOpen: false,
    };
    renderPicker();
  }

  function closePicker() {
    ctl.picker = null;
    const host = $('#dh-typo-picker');
    if (host) { host.hidden = true; host.innerHTML = ''; }
  }

  function pickerFilters() {
    const p = ctl.picker;
    const filters = {
      query: p.query,
      category: p.category || undefined,
      subset: p.subset || undefined,
      variable: p.variable === 'variable' ? true : p.variable === 'static' ? false : null,
      favorites: ctl.favorites,
      favoritesOnly: p.tab === 'favorites',
      recent: ctl.recent,
      recentOnly: p.tab === 'recent',
    };
    return searchFamilies(ctl.catalog, filters);
  }

  function renderPicker() {
    const host = $('#dh-typo-picker');
    if (!host || !ctl.picker) return;
    const p = ctl.picker;
    const scopeLabel = p.scope === 'global' ? 'Global storefront font' : p.scope === 'element' ? `Element: ${TARGET_BY_ID.get(ctl.selectedTarget).label}` : `Section: ${ctl.selectedSection}`;
    host.hidden = false;
    host.innerHTML = `<div class="dh-typo-picker-backdrop" data-typo-picker-backdrop>
      <div class="dh-typo-picker-panel" role="dialog" aria-modal="true" aria-label="Choose a font">
        <div class="dh-typo-picker-head">
          <h3>Choose a font <span class="dh-muted">— ${esc(scopeLabel)}</span></h3>
          <button type="button" class="dh-btn dh-btn-ghost" data-typo-picker-close aria-label="Close font picker">${icon('x', 18)}</button>
        </div>
        <div class="dh-typo-picker-tabs" role="tablist">
          ${[['all', 'All fonts'], ['favorites', `Favorites (${ctl.favorites.size})`], ['recent', 'Recent']].map(([id, label]) => `<button type="button" role="tab" aria-selected="${p.tab === id}" data-typo-picker-tab="${id}" class="${p.tab === id ? 'dh-typo-tab-active' : ''}">${esc(label)}</button>`).join('')}
          <span class="dh-typo-picker-count">${p.filtered.length.toLocaleString()} families</span>
        </div>
        <div class="dh-typo-picker-filters">
          <input type="text" class="dh-input" data-typo-picker-search placeholder="Search fonts — try “zilla”, “playfair”, “mono”…" value="${esc(p.query)}" autocomplete="off">
          <select class="dh-input dh-select" data-typo-picker-category aria-label="Category">
            <option value="">All categories</option>
            ${ctl.catalog.categories.map((c) => `<option value="${c}"${p.category === c ? ' selected' : ''}>${esc(c)}</option>`).join('')}
          </select>
          <select class="dh-input dh-select" data-typo-picker-subset aria-label="Language">
            <option value="">All languages</option>
            ${['latin', 'latin-ext', 'cyrillic', 'greek', 'arabic', 'hebrew', 'vietnamese', 'thai', 'devanagari', 'japanese', 'korean', 'chinese-simplified'].map((s) => `<option value="${s}"${p.subset === s ? ' selected' : ''}>${esc(s)}</option>`).join('')}
          </select>
          <select class="dh-input dh-select" data-typo-picker-variable aria-label="Variable or static">
            <option value="">Variable + static</option>
            <option value="variable"${p.variable === 'variable' ? ' selected' : ''}>Variable only</option>
            <option value="static"${p.variable === 'static' ? ' selected' : ''}>Static only</option>
          </select>
        </div>
        <div class="dh-typo-picker-compare" data-typo-compare-tray></div>
        <div class="dh-typo-picker-list" data-typo-picker-list tabindex="0" aria-label="Font list"></div>
        <div class="dh-typo-picker-foot">
          <span class="dh-muted">Rows load their typeface only when visible — the catalog is never preloaded. Select up to ${MAX_COMPARE} fonts to compare.</span>
          <button type="button" class="dh-btn dh-btn-secondary" data-typo-picker-compare ${ctl.compare.length < 2 ? 'disabled' : ''}>Compare ${ctl.compare.length ? `(${ctl.compare.length})` : ''}</button>
        </div>
        <div class="dh-typo-compare-panel" data-typo-compare-panel hidden></div>
      </div></div>`;
    const searchInput = host.querySelector('[data-typo-picker-search]');
    if (searchInput) searchInput.focus();
    renderPickerList();
    renderCompareTray();
  }

  // Virtualized list: only the visible window (+overscan) is in the DOM.
  function renderPickerList() {
    const host = $('#dh-typo-picker');
    if (!host || !ctl.picker) return;
    const listEl = host.querySelector('[data-typo-picker-list]');
    if (!listEl) return;
    const p = ctl.picker;
    const total = p.filtered.length;
    const scrollTop = listEl.scrollTop || 0;
    const start = Math.max(0, Math.floor(scrollTop / ROW_HEIGHT) - 4);
    const end = Math.min(total, start + PICKER_PAGE);
    const rows = [];
    for (let i = start; i < end; i += 1) {
      const f = p.filtered[i];
      const fav = ctl.favorites.has(f.family);
      const inCompare = ctl.compare.includes(f.family);
      rows.push(`<div class="dh-typo-font-row" data-typo-font-row="${i}" data-family="${esc(f.family)}" style="top:${i * ROW_HEIGHT}px">
        <span class="dh-typo-font-name" data-typo-font-name="${esc(f.family)}">${esc(f.family)}</span>
        <span class="dh-typo-font-meta">${esc(f.category)}${f.variable ? ' · variable' : ''} · ${f.weights.length} weights</span>
        <span class="dh-typo-font-actions">
          <button type="button" class="dh-icon-btn" data-typo-fav="${esc(f.family)}" aria-label="${fav ? 'Remove from favorites' : 'Add to favorites'}" title="${fav ? 'Remove from favorites' : 'Add to favorites'}">${icon(fav ? 'heart' : 'heart', 16)}</button>
          <button type="button" class="dh-btn dh-btn-secondary dh-typo-compare-btn" data-typo-compare="${esc(f.family)}" ${!inCompare && ctl.compare.length >= MAX_COMPARE ? 'disabled' : ''}>${inCompare ? '✓ Compared' : 'Compare'}</button>
          <button type="button" class="dh-btn" data-typo-select-font="${esc(f.family)}">Use this font</button>
        </span>
      </div>`);
    }
    listEl.innerHTML = `<div class="dh-typo-picker-spacer" style="height:${total * ROW_HEIGHT}px">${rows.join('')}</div>`;
    // Load the visible rows' typefaces on demand (bounded queue).
    const cssEscape = (typeof CSS !== 'undefined' && CSS.escape)
      ? CSS.escape
      : (s) => String(s).replace(/["\\]/g, '\\$&');
    for (let i = start; i < end; i += 1) {
      const f = p.filtered[i];
      const nameEl = listEl.querySelector(`[data-typo-font-name="${cssEscape(f.family)}"]`);
      void ctl.loader.load(f.family).then((status) => {
        if (status === 'loaded' && nameEl && nameEl.isConnected) {
          nameEl.style.fontFamily = fontStackFor(f.family, f.category);
        }
      });
    }
  }

  function renderCompareTray() {
    const host = $('#dh-typo-picker');
    if (!host || !ctl.picker) return;
    const tray = host.querySelector('[data-typo-compare-tray]');
    if (!tray) return;
    if (!ctl.compare.length) {
      tray.innerHTML = '';
      return;
    }
    tray.innerHTML = `<span class="dh-muted">Comparing:</span> ${ctl.compare.map((f) => `<span class="dh-typo-compare-chip">${esc(f)} <button type="button" data-typo-compare-remove="${esc(f)}" aria-label="Remove ${esc(f)} from comparison">×</button></span>`).join('')}`;
    const btn = host.querySelector('[data-typo-picker-compare]');
    if (btn) btn.disabled = ctl.compare.length < 2;
  }

  function renderComparePanel() {
    const host = $('#dh-typo-picker');
    if (!host || !ctl.picker) return;
    const panel = host.querySelector('[data-typo-compare-panel]');
    if (!panel) return;
    if (ctl.compare.length < 2) { panel.hidden = true; panel.innerHTML = ''; return; }
    const state = ctl.state();
    const base = ctl.baseSizes();
    const targetId = ctl.picker.scope === 'element' ? ctl.selectedTarget : 'promo-headline';
    const resolved = resolveTypography(targetId, state, base);
    const sample = ctl.sampleText || TARGET_BY_ID.get(targetId).sample;
    panel.hidden = false;
    panel.innerHTML = `<h4>Side-by-side — ${esc(TARGET_BY_ID.get(targetId).label)} at ${resolved.sizeDesktop}px / ${resolved.weight}</h4>
      <div class="dh-typo-compare-grid">
        ${ctl.compare.map((family) => {
          const entry = ctl.catalog.byName.get(family);
          void ctl.loader.load(family);
          return `<div class="dh-typo-compare-cell">
            <div class="dh-typo-compare-sample" style="font-family:${esc(fontStackFor(family, entry?.category || 'sans-serif'))};font-size:${resolved.sizeDesktop}px;font-weight:${resolved.weight};line-height:${resolved.lineHeight}">${esc(sample)}</div>
            <div class="dh-typo-compare-name">${esc(family)}${entry?.variable ? ' · variable' : ''}</div>
            <button type="button" class="dh-btn dh-btn-secondary" data-typo-select-font="${esc(family)}">Use this font</button>
          </div>`;
        }).join('')}
      </div>`;
  }

  function selectFont(family) {
    const scope = ctl.picker ? ctl.picker.scope : 'global';
    setControl(scope, 'family', family);
    markRecent(family);
    closePicker();
    if (scope === 'global') renderEditor('global');
    else renderScopeBlock();
    refreshAll({ editor: false });
    toast(`“${family}” applied to ${scope === 'global' ? 'the global font' : scope === 'element' ? TARGET_BY_ID.get(ctl.selectedTarget).label : 'the section'} (unsaved).`, 'ok');
  }

  // ---- dirty badge + full refresh ------------------------------------------------
  function refreshAll({ editor = true } = {}) {
    if (ctl.destroyed) return;
    const state = ctl.state();
    const published = ctl.publishedState();
    const changed = diffTypography(published, state);
    const badge = $('#dh-typo-dirty');
    if (badge) {
      badge.textContent = changed.length ? `Unsaved typography (${changed.length} change${changed.length === 1 ? '' : 's'})` : 'Typography saved';
      badge.classList.toggle('dh-typo-dirty-on', changed.length > 0);
    }
    renderTargets();
    renderFamilyLabels();
    if (editor) {
      renderEditor('global');
      renderScopeBlock();
    }
    renderPreview();
    renderDelivery();
    renderPresets();
  }

  // ---- events ----------------------------------------------------------------------
  // Nav dot + topbar dirty state for Typography (store.dirtySections only
  // knows FIELD_META — same gap the Appearance Studio fills locally).
  function updateDirtyUI() {
    const navItem = document.querySelector('[data-nav="typography"]');
    if (navItem) navItem.classList.toggle('dh-dirty', typographyDirty(store));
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
    // Edits made through this section's own controls already updated the
    // preview on input; the store subscription covers undo/redo, preset
    // applies, resets and saves (which re-render the editors too).
    if (ctl.destroyed) return;
    updateDirtyUI();
    if (ctl.fromEditor) {
      ctl.fromEditor = false;
      refreshAll({ editor: false });
      return;
    }
    refreshAll({ editor: true });
  }

  function wireEvents() {
    const unsubscribe = store.onChange(onStoreChange);
    ctl._unsubscribe = unsubscribe;

    contentEl.addEventListener('click', async (e) => {
      const targetBtn = e.target.closest('[data-typo-target]');
      if (targetBtn) {
        ctl.selectedTarget = targetBtn.getAttribute('data-typo-target');
        ctl.selectedSection = TARGET_BY_ID.get(ctl.selectedTarget).section;
        ctl.editScope = 'element';
        renderTargets();
        renderScopeBlock();
        return;
      }
      const inheritBtn = e.target.closest('[data-typo-inherit]');
      if (inheritBtn) {
        const scope = inheritBtn.getAttribute('data-scope');
        const key = inheritBtn.getAttribute('data-typo-inherit');
        setControl(scope, key, null);
        refreshAll({ editor: true });
        return;
      }
      const actionEl = e.target.closest('[data-typo-action]');
      if (actionEl) {
        const action = actionEl.getAttribute('data-typo-action');
        const scope = actionEl.getAttribute('data-scope') || 'global';
        if (action === 'pick-font') { openPicker(scope); return; }
        if (action === 'clear-family') {
          setControl(scope, 'family', null);
          if (scope === 'global') renderEditor('global');
          else renderScopeBlock();
          refreshAll({ editor: false });
          toast(scope === 'global' ? 'Global font set back to original (unsaved).' : 'Font inherits from the level below (unsaved).');
          return;
        }
        if (action === 'reset-level') {
          const level = scope;
          const id = level === 'element' ? ctl.selectedTarget : ctl.selectedSection;
          const next = resetLevelTo(ctl.state(), ctl.publishedState(), level, id);
          setManyTypography(next);
          toast('Level reset to its saved values (unsaved).');
          return;
        }
        if (action === 'clear-level') {
          const level = scope;
          const id = level === 'element' ? ctl.selectedTarget : ctl.selectedSection;
          const next = clearOverridesAt(ctl.state(), level, id);
          setManyTypography(next);
          toast('Level overrides cleared — it inherits again (unsaved).');
          return;
        }
        if (action === 'reset-typography') {
          setManyTypography(ctl.publishedState());
          toast('Typography reset to saved values (unsaved).');
          return;
        }
        if (action === 'restore-original') {
          const ok = await confirmDlg('Restore original typography?', 'Every typography setting returns to the original store look in the draft. Save to publish.', 'Restore original');
          if (ok) {
            setManyTypography(restoreOriginalTypography());
            toast('Typography restored to original (unsaved).');
          }
          return;
        }
        if (action === 'toggle-preview-theme') {
          ctl.previewDark = !ctl.previewDark;
          actionEl.textContent = ctl.previewDark ? 'Light preview' : 'Dark preview';
          renderPreview();
          return;
        }
        if (action === 'save-preset') {
          const input = contentEl.querySelector('[data-typo-preset-name]');
          const name = (input?.value || '').trim();
          if (!name) { toast('Give the preset a name first.', 'error'); return; }
          const list = savedPresets();
          list.push({ id: `preset-${Date.now().toString(36)}`, name, createdAt: new Date().toISOString(), typography: ctl.state() });
          storePresets(list);
          if (input) input.value = '';
          renderPresets();
          toast(`Preset “${name}” saved.`, 'ok');
          return;
        }
        if (action === 'export-preset') {
          const name = (contentEl.querySelector('[data-typo-preset-name]')?.value || 'dramahusky-typography').trim();
          if (download(`dramahusky-typography-${name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.json`, typographyPresetFile(name, ctl.state()))) {
            toast('Typography preset exported.', 'ok');
          }
          return;
        }
        if (action === 'import-preset') {
          contentEl.querySelector('[data-typo-import-file]')?.click();
          return;
        }
        if (action === 'apply-to-all') {
          const sourceId = contentEl.querySelector('[data-typo-apply-source]')?.value;
          const source = resolveTypography(sourceId, ctl.state(), ctl.baseSizes());
          if (!source.family) { toast('That target has no font of its own — pick a target with a font, or set the global font first.', 'error'); return; }
          const ok = await confirmDlg('Apply this font to all?', `“${source.family}” becomes the global font and every section and element family override is cleared. Other controls (sizes, weights, colors) are untouched.`, 'Apply to all');
          if (!ok) return;
          const next = applyFamilyToAll(ctl.state(), source.family);
          setManyTypography(next);
          toast(`“${source.family}” applied to all targets (unsaved).`, 'ok');
          return;
        }
        if (action === 'clear-all-overrides') {
          const ok = await confirmDlg('Clear all overrides?', 'Every section and element override is cleared. The global font stays. Targets inherit from the global font.', 'Clear all');
          if (!ok) return;
          setManyTypography(clearOverridesAt(ctl.state(), 'all'));
          toast('All overrides cleared (unsaved).');
          return;
        }
        return;
      }
      const viewportBtn = e.target.closest('[data-typo-viewport]');
      if (viewportBtn) {
        ctl.viewport = viewportBtn.getAttribute('data-typo-viewport');
        $$('[data-typo-viewport]').forEach((b) => b.setAttribute('aria-pressed', String(b === viewportBtn)));
        renderPreview();
        return;
      }
      const presetApply = e.target.closest('[data-typo-preset-apply]');
      if (presetApply) {
        const id = presetApply.getAttribute('data-typo-preset-apply');
        const builtin = BUILTIN_PRESETS.find((p) => p.id === id);
        if (builtin) { applyPresetState(clone(builtin.typography), builtin.name); return; }
        const saved = savedPresets().find((p) => p.id === id);
        if (saved) applyPresetState(saved.typography, saved.name);
        return;
      }
      const presetDup = e.target.closest('[data-typo-preset-duplicate]');
      if (presetDup) {
        const id = presetDup.getAttribute('data-typo-preset-duplicate');
        const saved = savedPresets().find((p) => p.id === id);
        if (!saved) return;
        const list = savedPresets();
        list.push({ ...clone(saved), id: `preset-${Date.now().toString(36)}`, name: `${saved.name} (copy)`, createdAt: new Date().toISOString() });
        storePresets(list);
        renderPresets();
        toast(`Duplicated “${saved.name}”.`, 'ok');
        return;
      }
      const presetDel = e.target.closest('[data-typo-preset-delete]');
      if (presetDel) {
        const id = presetDel.getAttribute('data-typo-preset-delete');
        const saved = savedPresets().find((p) => p.id === id);
        if (!saved) return;
        const ok = await confirmDlg('Delete preset?', `“${saved.name}” will be deleted.`, 'Delete');
        if (!ok) return;
        storePresets(savedPresets().filter((p) => p.id !== id));
        renderPresets();
        toast(`Deleted preset “${saved.name}”.`);
        return;
      }
      // --- picker buttons (inside the picker panel) ---
      if (e.target.closest('[data-typo-picker-close]')) { closePicker(); return; }
      if (e.target.closest('[data-typo-picker-backdrop]') && e.target.hasAttribute('data-typo-picker-backdrop')) { closePicker(); return; }
      const tabBtn = e.target.closest('[data-typo-picker-tab]');
      if (tabBtn) {
        ctl.picker.tab = tabBtn.getAttribute('data-typo-picker-tab');
        ctl.picker.filtered = pickerFilters();
        renderPicker();
        return;
      }
      const favBtn = e.target.closest('[data-typo-fav]');
      if (favBtn) { toggleFavorite(favBtn.getAttribute('data-typo-fav')); return; }
      const cmpBtn = e.target.closest('[data-typo-compare]');
      if (cmpBtn) {
        const f = cmpBtn.getAttribute('data-typo-compare');
        if (ctl.compare.includes(f)) ctl.compare = ctl.compare.filter((x) => x !== f);
        else if (ctl.compare.length < MAX_COMPARE) ctl.compare.push(f);
        renderPickerList();
        renderCompareTray();
        return;
      }
      const cmpRemove = e.target.closest('[data-typo-compare-remove]');
      if (cmpRemove) {
        ctl.compare = ctl.compare.filter((x) => x !== cmpRemove.getAttribute('data-typo-compare-remove'));
        renderPickerList();
        renderCompareTray();
        renderComparePanel();
        return;
      }
      const cmpOpen = e.target.closest('[data-typo-picker-compare]');
      if (cmpOpen) { renderComparePanel(); return; }
      const selectBtn = e.target.closest('[data-typo-select-font]');
      if (selectBtn) { selectFont(selectBtn.getAttribute('data-typo-select-font')); return; }
    });

    contentEl.addEventListener('input', (e) => {
      const sampleInput = e.target.closest('[data-typo-sample-text]');
      if (sampleInput) {
        ctl.sampleText = sampleInput.value;
        renderPreview();
        return;
      }
      const searchInput = e.target.closest('[data-typo-picker-search]');
      if (searchInput && ctl.picker) {
        ctl.picker.query = searchInput.value;
        ctl.picker.filtered = pickerFilters();
        const count = contentEl.querySelector('.dh-typo-picker-count');
        if (count) count.textContent = `${ctl.picker.filtered.length.toLocaleString()} families`;
        renderPickerList();
        return;
      }
      const el = e.target.closest('[data-typo-control]');
      if (!el) return;
      const scope = el.getAttribute('data-scope');
      const key = el.getAttribute('data-typo-control');
      const def = CONTROL_DEFS[key];
      let value;
      if (key === 'color') {
        if (el.classList.contains('dh-hex')) {
          if (!/^#[0-9a-f]{6}$/i.test(el.value)) return;
          value = el.value.toUpperCase();
        } else {
          value = el.value.toUpperCase();
          const hex = el.parentElement?.querySelector('.dh-hex');
          if (hex) hex.value = value;
        }
      } else if (el.type === 'range' || el.type === 'number') {
        const n = Number(el.value);
        if (!Number.isFinite(n)) return;
        value = key === 'weight' ? Math.round(n) : n;
        const wrap = el.closest('.dh-slider-wrap');
        const out = wrap?.querySelector('.dh-slider-out');
        if (out) out.textContent = key === 'tracking' ? `${n.toFixed(2)}em` : key === 'lineHeight' ? n.toFixed(2) : `${n}px`;
        const other = wrap?.querySelector(el.type === 'range' ? 'input[type="number"]' : 'input[type="range"]');
        if (other) other.value = el.value;
      } else {
        value = el.value;
      }
      // Coerce numeric controls to numbers.
      if (def.type === 'px' || def.type === 'number' || def.type === 'em' || def.type === 'weight') value = Number(value);
      setControl(scope, key, value);
      // Live preview + summaries follow immediately; the editor itself is
      // not re-rendered on keystroke (that would steal focus).
      refreshAll({ editor: false });
    });

    contentEl.addEventListener('change', (e) => {
      const scopeSel = e.target.closest('[data-typo-edit-scope]');
      if (scopeSel) {
        ctl.editScope = scopeSel.value === 'section' ? 'section' : 'element';
        renderScopeBlock();
        return;
      }
      const el = e.target.closest('[data-typo-control]');
      if (el && (el.tagName === 'SELECT' || el.type === 'color')) {
        const scope = el.getAttribute('data-scope');
        const key = el.getAttribute('data-typo-control');
        let value = el.value;
        if (key === 'weight') value = Number(value);
        if (key === 'color') value = value.toUpperCase();
        setControl(scope, key, value);
        refreshAll({ editor: false });
        return;
      }
      const catSel = e.target.closest('[data-typo-picker-category]');
      if (catSel && ctl.picker) { ctl.picker.category = catSel.value; ctl.picker.filtered = pickerFilters(); renderPickerList(); return; }
      const subSel = e.target.closest('[data-typo-picker-subset]');
      if (subSel && ctl.picker) { ctl.picker.subset = subSel.value; ctl.picker.filtered = pickerFilters(); renderPickerList(); return; }
      const varSel = e.target.closest('[data-typo-picker-variable]');
      if (varSel && ctl.picker) { ctl.picker.variable = varSel.value; ctl.picker.filtered = pickerFilters(); renderPickerList(); return; }
      const applySource = e.target.closest('[data-typo-apply-source]');
      if (applySource) return;
      const importFile = e.target.closest('[data-typo-import-file]');
      if (importFile && importFile.files && importFile.files[0]) {
        const file = importFile.files[0];
        file.text().then((text) => {
          let data;
          try { data = JSON.parse(text); } catch { toast('Import rejected: file is not valid JSON.', 'error'); return; }
          const result = validateTypographyPreset(data);
          if (!result.ok) { toast('Import rejected: ' + result.errors.join(' '), 'error'); return; }
          applyPresetState(result.typography, result.name);
        }).catch((err) => toast('Could not read that file: ' + (err?.message || err), 'error'));
        importFile.value = '';
      }
    });

    // Virtualized picker list scrolls (delegated: the list is re-created).
    contentEl.addEventListener('scroll', (e) => {
      if (e.target && e.target.hasAttribute && e.target.hasAttribute('data-typo-picker-list')) {
        renderPickerList();
      }
    }, true);

    ctl._onKeydown = (e) => {
      if (e.key === 'Escape' && ctl.picker) closePicker();
    };
    document.addEventListener('keydown', ctl._onKeydown);
  }

  // ---- boot / destroy ------------------------------------------------------------
  ctl.boot = () => {
    // Apply-to-all source select.
    const applySel = contentEl.querySelector('[data-typo-apply-source]');
    if (applySel) {
      applySel.innerHTML = TYPOGRAPHY_TARGETS.map((t) => `<option value="${t.id}">${esc(t.label)}</option>`).join('');
      applySel.value = ctl.selectedTarget;
    }
    wireEvents();
    void loadCatalog().then(() => {
      if (ctl.destroyed) return;
      refreshAll({ editor: true });
    });
    refreshAll({ editor: true });
    ctl.countdownTimer = setInterval(() => {
      if (ctl.destroyed) return;
      // Re-render only the countdown digits (cheap: full preview refresh
      // would reload font queues every second).
      const host = $('#dh-typo-preview');
      if (!host) return;
      const cd = countdownDigits();
      const digits = host.querySelectorAll('.dh-typo-cd-digit');
      const vals = [cd.d, cd.h, cd.m, cd.s].map((v) => String(v).padStart(2, '0'));
      digits.forEach((el, i) => { if (el.textContent !== vals[i]) el.textContent = vals[i]; });
    }, 1000);
  };

  ctl.destroy = () => {
    ctl.destroyed = true;
    if (ctl.countdownTimer) clearInterval(ctl.countdownTimer);
    if (ctl._unsubscribe) ctl._unsubscribe();
    if (ctl._onKeydown) document.removeEventListener('keydown', ctl._onKeydown);
    closePicker();
  };

  return ctl;
}

