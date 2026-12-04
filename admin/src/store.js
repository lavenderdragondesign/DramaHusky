// admin/src/store.js — settings store for the DramaHusky Studio admin.
//
// Loads the real configs through the existing contracts:
//   GET/PUT /ldd-control/settings   (storefront, Bearer ADMIN_TOKEN,
//                                    origin check on PUT, 50 KB cap)
//   GET/PUT /ldd-marketing/settings (marketing, Bearer, origin check,
//                                    1 MB cap)
// Draft state is kept separate from the published (last-saved) config:
// nothing reaches the server until an explicit save. Undo/redo is a
// snapshot stack over the draft. Resets and restore-original only touch
// the draft; saving publishes them.
//
// The store never invents values: a failed load leaves that source marked
// unavailable (with the error), and save refuses a countdown whose
// deadline is in the past — the original admin's rule.

import { storefrontDefaults, marketingDefaults } from '../../shared/config-schema.js';
import { cartDefaults } from '../../shared/cart-schema.js';
import { FIELD_META, FIELD_BY_KEY, SETTINGS_SECTIONS } from './schema-meta.js';
import { APPEARANCE_KEY, validateAppearanceObject } from './sections/appearance-schema.js';
import { TYPOGRAPHY_KEY, validateTypographyObject } from './sections/typography-schema.js';
import { CAMPAIGN_KEY, validateCampaignObject } from './sections/campaign-schema.js';
import { ANIMATION_KEY, validateAnimationObject } from './sections/animation-schema.js';

export const STOREFRONT_SETTINGS_URL = '/ldd-control/settings';
export const MARKETING_SETTINGS_URL = '/ldd-marketing/settings';
export const MAX_STOREFRONT_BYTES = 50000;
export const MAX_MARKETING_BYTES = 1000000;
const UNDO_LIMIT = 50;
const SNAPSHOT_COALESCE_MS = 1000;

export function clone(v) {
  return v === undefined ? undefined : JSON.parse(JSON.stringify(v));
}

export function getPath(obj, path) {
  let cur = obj;
  for (const part of path.split('.')) {
    if (cur == null || typeof cur !== 'object') return undefined;
    cur = cur[part];
  }
  return cur;
}

export function setPath(obj, path, value) {
  const parts = path.split('.');
  let cur = obj;
  for (let i = 0; i < parts.length - 1; i++) {
    if (cur[parts[i]] == null || typeof cur[parts[i]] !== 'object') cur[parts[i]] = {};
    cur = cur[parts[i]];
  }
  cur[parts[parts.length - 1]] = value;
}

const sameJson = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// Defaults for one source ('storefront' includes the cart namespace).
export function defaultsFor(source) {
  if (source === 'storefront') return { ...clone(storefrontDefaults), cart: clone(cartDefaults) };
  if (source === 'marketing') return clone(marketingDefaults);
  throw new Error('Unknown source: ' + source);
}

// The value a key should reset to when restoring the original.
export function originalValue(source, keyPath) {
  return getPath(defaultsFor(source), keyPath);
}

export class SettingsStore {
  constructor(fetchImpl) {
    this.fetch = fetchImpl || fetch.bind(window);
    this.published = { storefront: null, marketing: null };
    this.draft = { storefront: null, marketing: null };
    this.loadErrors = { storefront: null, marketing: null };
    // A source that failed to load must never be saved over — the draft
    // would be defaults, not the live config.
    this.loadOk = { storefront: false, marketing: false };
    this.undoStack = [];
    this.redoStack = [];
    this._lastSnapshotAt = 0;
    this._lastSnapshotKey = '';
    this.listeners = new Set();
  }

  onChange(fn) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  _emit() {
    for (const fn of this.listeners) fn();
  }

  get loaded() {
    return this.published.storefront !== null && this.published.marketing !== null;
  }

  async load(token) {
    const headers = { authorization: 'Bearer ' + token };
    const [sf, mk] = await Promise.allSettled([
      this.fetch(STOREFRONT_SETTINGS_URL, { headers }).then(async (r) => {
        if (!r.ok) throw new Error('Storefront settings: HTTP ' + r.status);
        return r.json();
      }),
      this.fetch(MARKETING_SETTINGS_URL, { headers }).then(async (r) => {
        if (!r.ok) throw new Error('Marketing settings: HTTP ' + r.status);
        return r.json();
      }),
    ]);
    if (sf.status === 'fulfilled') {
      this.published.storefront = sf.value;
      this.draft.storefront = clone(sf.value);
      this.loadErrors.storefront = null;
      this.loadOk.storefront = true;
    } else {
      this.published.storefront = defaultsFor('storefront');
      this.draft.storefront = clone(this.published.storefront);
      this.loadErrors.storefront = sf.reason?.message || String(sf.reason);
      this.loadOk.storefront = false;
    }
    if (mk.status === 'fulfilled') {
      this.published.marketing = mk.value;
      this.draft.marketing = clone(mk.value);
      this.loadErrors.marketing = null;
      this.loadOk.marketing = true;
    } else {
      this.published.marketing = defaultsFor('marketing');
      this.draft.marketing = clone(this.published.marketing);
      this.loadErrors.marketing = mk.reason?.message || String(mk.reason);
      this.loadOk.marketing = false;
    }
    this.undoStack = [];
    this.redoStack = [];
    this._emit();
    return { storefrontOk: sf.status === 'fulfilled', marketingOk: mk.status === 'fulfilled' };
  }

  value(source, keyPath) {
    return getPath(this.draft[source], keyPath);
  }

  publishedValue(source, keyPath) {
    return getPath(this.published[source], keyPath);
  }

  isDirty(source, keyPath) {
    return !sameJson(this.value(source, keyPath), this.publishedValue(source, keyPath));
  }

  dirtySources() {
    const out = [];
    for (const s of ['storefront', 'marketing']) {
      if (!sameJson(this.draft[s], this.published[s])) out.push(s);
    }
    return out;
  }

  get dirty() {
    return this.dirtySources().length > 0;
  }

  dirtySections() {
    const out = new Set();
    for (const f of FIELD_META) {
      if (this.isDirty(f.src, f.k)) out.add(f.sec);
    }
    return out;
  }

  _snapshot(key) {
    const now = Date.now();
    if (key === this._lastSnapshotKey && now - this._lastSnapshotAt < SNAPSHOT_COALESCE_MS) return;
    this.undoStack.push(clone(this.draft));
    if (this.undoStack.length > UNDO_LIMIT) this.undoStack.shift();
    this.redoStack = [];
    this._lastSnapshotAt = now;
    this._lastSnapshotKey = key;
  }

  set(source, keyPath, value) {
    this._snapshot(source + ':' + keyPath);
    setPath(this.draft[source], keyPath, value);
    this._emit();
  }

  // Set several values with a single undo snapshot (presets, imports).
  setMany(pairs) {
    if (!pairs.length) return;
    this._snapshot('set-many:' + pairs[0][0] + ':' + pairs[0][1]);
    for (const [source, keyPath, value] of pairs) setPath(this.draft[source], keyPath, value);
    this._emit();
  }

  get canUndo() {
    return this.undoStack.length > 0;
  }

  get canRedo() {
    return this.redoStack.length > 0;
  }

  undo() {
    if (!this.canUndo) return false;
    this.redoStack.push(clone(this.draft));
    this.draft = this.undoStack.pop();
    this._emit();
    return true;
  }

  redo() {
    if (!this.canRedo) return false;
    this.undoStack.push(clone(this.draft));
    this.draft = this.redoStack.pop();
    this._emit();
    return true;
  }

  // Draft keys of one section := published (last-saved) values.
  resetSection(sectionId) {
    this._snapshot('reset:' + sectionId);
    for (const f of FIELD_META.filter((x) => x.sec === sectionId)) {
      setPath(this.draft[f.src], f.k, clone(this.publishedValue(f.src, f.k)));
    }
    this._emit();
  }

  // Draft keys of one section (or ALL sections when null) := original defaults.
  restoreOriginal(sectionId = null) {
    this._snapshot('restore:' + (sectionId || 'all'));
    const fields = sectionId ? FIELD_META.filter((x) => x.sec === sectionId) : FIELD_META;
    for (const f of fields) {
      setPath(this.draft[f.src], f.k, clone(originalValue(f.src, f.k)));
    }
    this._emit();
  }

  // Original-admin rule: a countdown with a past deadline is refused.
  validateBeforeSave() {
    const errors = [];
    const c = this.draft.storefront;
    if (c?.countdown && c.deadline) {
      const d = new Date(c.deadline);
      if (Number.isNaN(d.getTime())) errors.push('Sale deadline is not a valid date/time.');
      else if (d.getTime() <= Date.now()) errors.push('Sale deadline is in the past — the countdown will not save until the deadline is in the future.');
    }
    for (const f of FIELD_META.filter((x) => x.c === 'json')) {
      const v = this.value(f.src, f.k);
      if (typeof v === 'string' && v.trim() !== '') {
        try { JSON.parse(v); } catch { errors.push(`${f.label} is not valid JSON.`); }
      }
    }
    return errors;
  }

  async save(token) {
    const errors = this.validateBeforeSave();
    if (errors.length) return { ok: false, errors };
    const headers = { authorization: 'Bearer ' + token, 'content-type': 'application/json' };
    const results = {};
    for (const source of this.dirtySources()) {
      if (!this.loadOk[source]) {
        results[source] = { ok: false, error: `${source} settings never loaded — refusing to overwrite the live config.` };
        continue;
      }
      const url = source === 'storefront' ? STOREFRONT_SETTINGS_URL : MARKETING_SETTINGS_URL;
      const body = JSON.stringify(this.draft[source]);
      const cap = source === 'storefront' ? MAX_STOREFRONT_BYTES : MAX_MARKETING_BYTES;
      if (body.length > cap) {
        results[source] = { ok: false, error: `${source} settings exceed the ${cap}-byte server cap.` };
        continue;
      }
      try {
        const r = await this.fetch(url, { method: 'PUT', headers, body });
        const data = await r.json().catch(() => ({}));
        if (!r.ok) {
          results[source] = { ok: false, error: data.error || ('HTTP ' + r.status) };
        } else {
          // Server returns the normalized config — that is the new truth.
          this.published[source] = data;
          this.draft[source] = clone(data);
          results[source] = { ok: true };
        }
      } catch (e) {
        results[source] = { ok: false, error: e?.message || String(e) };
      }
    }
    this.undoStack = [];
    this.redoStack = [];
    this._emit();
    const failed = Object.entries(results).filter(([, v]) => !v.ok);
    return { ok: failed.length === 0, results, errors: failed.map(([s, v]) => `${s}: ${v.error}`) };
  }

  // ---- Presets + backups (file-based, validated JSON) -------------------
  exportObject(kind) {
    return {
      kind,
      app: 'DramaHusky Studio',
      version: 1,
      exportedAt: new Date().toISOString(),
      storefront: this.draft.storefront,
      marketing: this.draft.marketing,
    };
  }

  exportPresetText() {
    return JSON.stringify(this.exportObject('dramahusky-studio-preset'), null, 2);
  }

  backupText() {
    return JSON.stringify(this.exportObject('dramahusky-studio-backup'), null, 2);
  }

  // Validate an imported preset/backup. Returns { ok, errors, warnings,
  // storefront, marketing } — the parsed configs, or nulls when invalid.
  // Nothing is applied here; the caller applies via applyImport().
  static validateImport(text) {
    const errors = [];
    const warnings = [];
    let data;
    try {
      data = JSON.parse(text);
    } catch {
      return { ok: false, errors: ['File is not valid JSON.'], warnings, storefront: null, marketing: null };
    }
    if (!data || typeof data !== 'object' || Array.isArray(data)) {
      return { ok: false, errors: ['Preset must be a JSON object.'], warnings, storefront: null, marketing: null };
    }
    if (data.kind !== 'dramahusky-studio-preset' && data.kind !== 'dramahusky-studio-backup') {
      errors.push('Not a DramaHusky Studio preset/backup file (missing kind).');
    }
    const out = { storefront: null, marketing: null };
    for (const source of ['storefront', 'marketing']) {
      const cfg = data[source];
      if (cfg === undefined) continue;
      if (!cfg || typeof cfg !== 'object' || Array.isArray(cfg)) {
        errors.push(`${source} settings must be an object.`);
        continue;
      }
      const checked = validateSourceConfig(source, cfg, errors, warnings);
      out[source] = checked;
    }
    if (errors.length) return { ok: false, errors, warnings, storefront: null, marketing: null };
    return { ok: true, errors, warnings, ...out };
  }

  // Apply a validated import to the draft (does NOT save — user reviews,
  // then saves explicitly). Missing keys keep their current draft values.
  applyImport(validated) {
    this._snapshot('import');
    for (const source of ['storefront', 'marketing']) {
      const cfg = validated[source];
      if (!cfg) continue;
      for (const [key, value] of Object.entries(cfg)) {
        setPath(this.draft[source], key, clone(value));
      }
    }
    this._emit();
  }
}

// Keys the server manages (migration flags, orphan flags). They ride along
// in exports but are never edited in the UI; imports skip them silently.
const SERVER_MANAGED_KEYS = new Set([
  'v649ButtonsMigrated', 'v5ShapeMigrated', 'v51Migrated', 'v53Migrated',
  'holographic', 'aurora',
]);

// Validate one source's imported config object. Handles the nested `cart`
// object by validating each leaf against the cart.* field metas.
function validateSourceConfig(source, cfg, errors, warnings) {
  const bodyLen = JSON.stringify(cfg).length;
  const cap = source === 'storefront' ? MAX_STOREFRONT_BYTES : MAX_MARKETING_BYTES;
  if (bodyLen > cap) errors.push(`${source} settings exceed the ${cap}-byte server cap.`);
  const checked = {};
  for (const [key, value] of Object.entries(cfg)) {
    if (SERVER_MANAGED_KEYS.has(key)) continue; // preserved by the server
    if (source === 'storefront' && key === APPEARANCE_KEY) {
      // Appearance Studio keys (admin/src/sections/appearance-schema.js).
      // Validated by their own schema; the server keeps them (schema
      // merge landed — shared/config-schema.js normalizes them).
      const result = validateAppearanceObject(value);
      if (!result.ok) {
        for (const err of result.errors) errors.push(`storefront.appearance: ${err}`);
        continue;
      }
      for (const w of result.warnings) warnings.push(`storefront.appearance: ${w}`);
      checked[APPEARANCE_KEY] = result.checked;
      continue;
    }
    if (source === 'storefront' && key === TYPOGRAPHY_KEY) {
      // Typography Studio keys (admin/src/sections/typography-schema.js).
      // Validated by their own schema; the server keeps them (schema
      // merge landed — shared/config-schema.js normalizes them).
      const result = validateTypographyObject(value);
      if (!result.ok) {
        for (const err of result.errors) errors.push(`storefront.typography: ${err}`);
        continue;
      }
      for (const w of result.warnings) warnings.push(`storefront.typography: ${w}`);
      checked[TYPOGRAPHY_KEY] = result.checked;
      continue;
    }
    if (source === 'storefront' && key === CAMPAIGN_KEY) {
      // Campaign Studio keys (admin/src/sections/campaign-schema.js).
      // Validated by their own schema; the server keeps them (schema
      // merge landed — shared/config-schema.js normalizes them).
      const result = validateCampaignObject(value);
      if (!result.ok) {
        for (const err of result.errors) errors.push(`storefront.campaign: ${err}`);
        continue;
      }
      for (const w of result.warnings) warnings.push(`storefront.campaign: ${w}`);
      checked[CAMPAIGN_KEY] = result.checked;
      continue;
    }
    if (source === 'storefront' && key === ANIMATION_KEY) {
      // Animation Studio keys (admin/src/sections/animation-schema.js).
      // Validated by their own schema; the server keeps them (schema
      // merge landed — shared/config-schema.js normalizes them).
      // validateAnimationObject returns checked:null on a non-object
      // input when !ok, so guard the assignment on ok.
      const result = validateAnimationObject(value);
      if (!result.ok) {
        for (const err of result.errors) errors.push(`storefront.animation: ${err}`);
        continue;
      }
      for (const w of result.warnings) warnings.push(`storefront.animation: ${w}`);
      checked[ANIMATION_KEY] = result.checked;
      continue;
    }
    if (source === 'storefront' && key === 'cart') {
      if (!value || typeof value !== 'object' || Array.isArray(value)) {
        errors.push('storefront.cart: expected an object.');
        continue;
      }
      const cartChecked = {};
      const walk = (obj, prefix) => {
        for (const [k, v] of Object.entries(obj)) {
          const path = prefix ? `${prefix}.${k}` : k;
          if (v && typeof v === 'object' && !Array.isArray(v)) { walk(v, path); continue; }
          const meta = FIELD_BY_KEY.get(`storefront:cart.${path}`);
          if (!meta) { warnings.push(`Unknown storefront key “cart.${path}” was skipped.`); continue; }
          const err = validateFieldValue(meta, v);
          if (err) { errors.push(`storefront.cart.${path}: ${err}`); continue; }
          setPath(cartChecked, path, v);
        }
      };
      walk(value, '');
      checked.cart = cartChecked;
      continue;
    }
    const meta = FIELD_BY_KEY.get(`${source}:${key}`);
    if (!meta) {
      warnings.push(`Unknown ${source} key “${key}” was skipped.`);
      continue;
    }
    const err = validateFieldValue(meta, value);
    if (err) { errors.push(`${source}.${key}: ${err}`); continue; }
    checked[key] = value;
  }
  return checked;
}
function validateFieldValue(meta, value) {
  if (meta.c === 'toggle' && typeof value !== 'boolean') return 'expected true/false.';
  if ((meta.c === 'slider' || meta.c === 'number') && typeof value !== 'number') return 'expected a number.';
  if ((meta.c === 'text' || meta.c === 'textarea') && typeof value !== 'string') return 'expected text.';
  // json fields hold either raw JSON text (theme snapshot) or parsed JSON
  // data (the marketing product catalog array).
  if (meta.c === 'json' && typeof value !== 'string' && (typeof value !== 'object' || value === null)) return 'expected JSON text or data.';
  if (meta.c === 'color' && (typeof value !== 'string' || !/^#[0-9a-f]{6}$/i.test(value))) return 'expected a #rrggbb color.';
  if (meta.c === 'select') {
    const allowed = meta.opts.map(([v]) => v);
    const ok = allowed.includes(String(value)) || allowed.includes(value);
    if (!ok) return `expected one of: ${allowed.join(', ')}.`;
  }
  if (meta.c === 'json' && typeof value === 'string' && value.trim() !== '') {
    try { JSON.parse(value); } catch { return 'not valid JSON.'; }
  }
  return null;
}

export { SETTINGS_SECTIONS };
