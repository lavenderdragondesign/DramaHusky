// admin/src/controls.js — field control renderers + settings-section renderer.
//
// Every control is consistent: same label/description/help layout, same
// toggle/slider/dropdown/color styling. Controls write through the
// SettingsStore via delegated events in app.js (data-source / data-key).
// Values are coerced to the draft value's type so a number never becomes
// a string on save (the server's normalize would drop it).

import { esc } from '../../shared/security.js';
import { icon } from './icons.js';
import { groupedFieldsForSection } from './schema-meta.js';
import { perfModes } from '../../shared/tokens.js';

export function fieldRowId(source, keyPath) {
  return `field-${source}-${keyPath.replace(/[^a-zA-Z0-9]+/g, '-')}`;
}

// Coerce a raw control value to the type the draft already holds.
export function coerceValue(meta, raw, current) {
  if (meta.c === 'toggle') return raw === true || raw === 'true';
  if (meta.c === 'slider' || meta.c === 'number') {
    const n = Number(raw);
    return Number.isFinite(n) ? n : current;
  }
  if (meta.c === 'select') {
    // Selects always read back strings; numeric options (e.g. font
    // weight 700) must go back in as numbers or the server drops them.
    return typeof current === 'number' ? Number(raw) : String(raw ?? '');
  }
  return String(raw ?? '');
}

// Display value for a control. JSON fields may hold an object (marketing
// products) or a string (theme snapshot).
export function displayValue(meta, value) {
  if (meta.c === 'json') {
    if (typeof value === 'string') return value;
    return JSON.stringify(value ?? [], null, 2);
  }
  return value;
}

function controlHtml(meta, value) {
  const id = fieldRowId(meta.src, meta.k);
  const name = `${meta.src}:${meta.k}`;
  switch (meta.c) {
    case 'toggle':
      return `<button type="button" class="dh-switch" role="switch" aria-checked="${value ? 'true' : 'false'}" aria-label="${esc(meta.label)}" data-control data-source="${meta.src}" data-key="${meta.k}"><span class="dh-switch-knob"></span></button>`;
    case 'slider': {
      const step = meta.step ?? 1;
      return `<div class="dh-slider-wrap"><input type="range" id="${id}" class="dh-slider" min="${meta.min}" max="${meta.max}" step="${step}" value="${value}" data-control data-source="${meta.src}" data-key="${meta.k}" aria-label="${esc(meta.label)}"><output class="dh-slider-out" for="${id}">${value}</output></div>`;
    }
    case 'number':
      return `<input type="number" id="${id}" class="dh-input dh-number" min="${meta.min}" max="${meta.max}" step="${meta.step ?? 1}" value="${value}" data-control data-source="${meta.src}" data-key="${meta.k}" aria-label="${esc(meta.label)}">`;
    case 'textarea':
      return `<textarea id="${id}" class="dh-input dh-textarea" rows="8" data-control data-source="${meta.src}" data-key="${meta.k}" aria-label="${esc(meta.label)}">${esc(value ?? '')}</textarea>`;
    case 'json':
      return `<textarea id="${id}" class="dh-input dh-textarea dh-json" rows="8" spellcheck="false" data-control data-source="${meta.src}" data-key="${meta.k}" aria-label="${esc(meta.label)}">${esc(displayValue(meta, value))}</textarea><p class="dh-field-note">JSON — invalid JSON is flagged and will block saving.</p>`;
    case 'color': {
      const v = typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value) ? value : '#000000';
      return `<span class="dh-color-wrap"><input type="color" class="dh-color" value="${v}" data-control data-source="${meta.src}" data-key="${meta.k}" aria-label="${esc(meta.label)} color picker"><input type="text" class="dh-input dh-hex" value="${v}" maxlength="7" spellcheck="false" data-control data-source="${meta.src}" data-key="${meta.k}" data-hex-for="${id}" aria-label="${esc(meta.label)} hex value"></span>`;
    }
    case 'select': {
      const opts = meta.opts.map(([v, label]) => `<option value="${esc(String(v))}"${String(value) === String(v) ? ' selected' : ''}>${esc(label)}</option>`).join('');
      return `<select id="${id}" class="dh-input dh-select" data-control data-source="${meta.src}" data-key="${meta.k}" aria-label="${esc(meta.label)}">${opts}</select>`;
    }
    case 'text':
    default: {
      const list = meta.suggest ? ` list="${id}-list"` : '';
      const datalist = meta.suggest
        ? `<datalist id="${id}-list">${meta.suggest.map((s) => `<option value="${esc(s)}">`).join('')}</datalist>`
        : '';
      return `<input type="text" id="${id}" class="dh-input" value="${esc(value ?? '')}"${meta.ph ? ` placeholder="${esc(meta.ph)}"` : ''}${list} data-control data-source="${meta.src}" data-key="${meta.k}" aria-label="${esc(meta.label)}">${datalist}`;
    }
  }
}

export function fieldHtml(meta, value, isDirty) {
  const adv = meta.lv === 'advanced' ? ' data-level="advanced"' : '';
  return `<div class="dh-field${isDirty ? ' dh-dirty' : ''}" data-field data-source="${meta.src}" data-key="${meta.k}"${adv}>
    <div class="dh-field-head">
      <label class="dh-field-label" for="${fieldRowId(meta.src, meta.k)}">${esc(meta.label)}${meta.lv === 'advanced' ? ' <span class="dh-tag">Advanced</span>' : ''}<span class="dh-dot" title="Unsaved change" aria-label="Unsaved change"></span></label>
      <div class="dh-field-control">${controlHtml(meta, value)}</div>
    </div>
    <p class="dh-field-desc">${esc(meta.desc)}</p>
  </div>`;
}

// Render one settings section: intro, studio note, toolbar (advanced
// toggle, section reset, restore original), grouped fields, perf presets.
export function renderSettingsSection(section, store, opts = {}) {
  const showAdvanced = !!opts.showAdvanced;
  const groups = groupedFieldsForSection(section.settingsSection);
  const groupHtml = groups.map(([name, fields]) => {
    const rows = fields.map((f) => fieldHtml(f, store.value(f.src, f.k), store.isDirty(f.src, f.k))).join('');
    return `<section class="dh-group" aria-label="${esc(name)}"><h3>${esc(name)}</h3>${rows}</section>`;
  }).join('');
  const perfPresets = section.settingsSection === 'performance'
    ? `<section class="dh-group" aria-label="Performance presets"><h3>Presets</h3><p class="dh-field-desc">A preset fills in the toggles below. Nothing is saved until you save.</p><div class="dh-preset-row">${Object.entries(perfModes).map(([mode]) => `<button type="button" class="dh-btn dh-btn-secondary" data-action="perf-mode" data-mode="${mode}">${esc(mode[0].toUpperCase() + mode.slice(1))}</button>`).join('')}</div></section>`
    : '';
  const studioNote = section.coming
    ? `<div class="dh-note">${icon('info', 16)}<div><strong>Visual studio coming:</strong> ${esc(section.coming)}</div></div>`
    : '';
  return `<div class="dh-section-head">
      <div><h2>${esc(section.label)}</h2><p class="dh-section-desc">${esc(section.desc)}</p></div>
      <div class="dh-section-tools">
        <label class="dh-adv-toggle"><input type="checkbox" data-action="toggle-advanced" ${showAdvanced ? 'checked' : ''}> Show advanced</label>
        <button type="button" class="dh-btn dh-btn-secondary" data-action="reset-section" data-section="${section.id}">${icon('rotateCcw', 16)} Reset section</button>
        <button type="button" class="dh-btn dh-btn-secondary" data-action="restore-section" data-section="${section.id}">${icon('history', 16)} Restore original</button>
      </div>
    </div>
    ${studioNote}
    <div class="dh-settings${showAdvanced ? ' dh-show-advanced' : ''}">${perfPresets}${groupHtml}</div>`;
}
