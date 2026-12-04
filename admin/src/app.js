// admin/src/app.js — DramaHusky Studio SPA bootstrap.
//
// Boot flow (same auth model as the original admin: the token lives in a
// JS variable only, never in storage; the page itself is unauthenticated
// and only the data endpoints are Bearer-gated):
//   1. Login form -> token -> SettingsStore.load(token) (both workers)
//   2. Shell renders: collapsible sidebar, grouped nav, header with
//      breadcrumbs / search / undo / redo / save, content, save bar
//   3. Hash routing (#/section) — every section is 1 click from the nav
//   4. All field edits go through the store (draft + undo/redo + dirty
//      tracking); nothing is saved until an explicit save
//
// Exposes window.DramaHuskyStudio = { boot } (the shell calls boot()).

import { SettingsStore } from './store.js';
import { SECTIONS, NAV_GROUPS, SECTION_IDS, groupOfSection } from './nav.js';
import { icon } from './icons.js';
import { renderSettingsSection, coerceValue, fieldRowId } from './controls.js';
import { renderDashboard } from './dashboard.js';
import { renderPlaceholder, renderKlaviyo, renderAnalytics, renderAssets, renderSystem } from './sections.js';
import { renderTypography, mountTypography } from './sections/typography.js';
import { typographyDirty } from './sections/typography-schema.js';
import { renderAppearance, mountAppearance } from './sections/appearance.js';
import { appearanceDirty } from './sections/appearance-schema.js';
import { renderCampaign, mountCampaign } from './sections/campaign.js';
import { campaignDirty } from './sections/campaign-schema.js';
import { renderAnimation, mountAnimation } from './sections/animation.js';
import { animationDirty } from './sections/animation-schema.js';
import { searchSettings } from './search.js';
import { BEANS_PNG_URL } from '../../storefront/src/assets.js';
import { STUDIO_NAME, STUDIO_VERSION } from './index.js';
import { perfModes } from '../../shared/tokens.js';

const LS_COLLAPSED = 'dh-admin-collapsed';
const LS_GROUPS = 'dh-admin-groups-open';

function lsGet(key) {
  try { return window.localStorage.getItem(key); } catch { return null; }
}
function lsSet(key, value) {
  try { window.localStorage.setItem(key, value); } catch { /* private mode */ }
}

function escHtml(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

let booted = false;

export function boot(opts = {}) {
  if (booted) return;
  booted = true;

  const meta = (typeof window !== 'undefined' && window.__DH_ADMIN_META) || opts.meta || {};
  const mount = document.getElementById('dh-studio');
  const loginEl = document.getElementById('dh-login');
  if (!mount || !loginEl) return; // not the admin shell

  const app = {
    meta,
    store: new SettingsStore(),
    token: '',
    currentSection: 'dashboard',
    showAdvanced: {},
    collapsed: lsGet(LS_COLLAPSED) === '1',
    openGroups: new Set(JSON.parse(lsGet(LS_GROUPS) || 'null') || NAV_GROUPS.map((g) => g.id)),
    statsData: null,
    statsLoaded: false,
    statsError: null,
    statsDays: 0,
    klaviyoData: null,
    klaviyoLoaded: false,
    klaviyoError: null,
    marketingOk: false,
    pendingHighlight: null,
  };

  // ---- Toasts -----------------------------------------------------------
  function toast(message, kind = '') {
    const box = document.getElementById('dh-toasts');
    if (!box) return;
    const el = document.createElement('div');
    el.className = 'dh-toast' + (kind ? ' dh-toast-' + kind : '');
    el.textContent = message;
    box.appendChild(el);
    setTimeout(() => el.remove(), 4500);
  }

  // ---- Confirm modal ------------------------------------------------------
  function confirmDialog(title, body, confirmLabel = 'Confirm') {
    return new Promise((resolve) => {
      const back = document.createElement('div');
      back.className = 'dh-modal-backdrop';
      back.innerHTML = `<div class="dh-modal" role="dialog" aria-modal="true" aria-label="${escHtml(title)}">
        <h3>${escHtml(title)}</h3><p>${escHtml(body)}</p>
        <div class="dh-modal-actions">
          <button type="button" class="dh-btn dh-btn-secondary" data-close>Cancel</button>
          <button type="button" class="dh-btn dh-btn-danger" data-ok>${escHtml(confirmLabel)}</button>
        </div></div>`;
      const done = (v) => { back.remove(); resolve(v); };
      back.querySelector('[data-close]').onclick = () => done(false);
      back.querySelector('[data-ok]').onclick = () => done(true);
      back.addEventListener('click', (e) => { if (e.target === back) done(false); });
      document.body.appendChild(back);
      back.querySelector('[data-ok]').focus();
    });
  }

  // ---- File download ------------------------------------------------------
  function download(filename, text) {
    try {
      if (typeof URL === 'undefined' || typeof URL.createObjectURL !== 'function') {
        toast('Downloads are not available in this browser.', 'error');
        return false;
      }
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

  // ---- Shell --------------------------------------------------------------
  function navHtml() {
    return NAV_GROUPS.map((g) => {
      const open = app.openGroups.has(g.id);
      const items = g.sections.map((id) => {
        const s = SECTIONS[id];
        return `<a class="dh-nav-item${app.currentSection === id ? ' dh-active' : ''}" href="#/${id}" data-nav="${id}">${icon(s.icon, 18)}<span>${escHtml(s.label)}</span><span class="dh-dot" title="Unsaved changes in this section"></span></a>`;
      }).join('');
      return `<div class="dh-nav-group${open ? ' dh-open' : ''}" data-group="${g.id}">
        <button type="button" data-group-toggle="${g.id}" aria-expanded="${open}">${icon('chevronRight', 14)}<span>${escHtml(g.label)}</span></button>
        <div class="dh-nav-items">${items}</div>
      </div>`;
    }).join('');
  }

  function renderShell() {
    mount.innerHTML = `<div class="dh-shell${app.collapsed ? ' dh-collapsed' : ''}" id="dh-shell">
      <aside class="dh-sidebar" aria-label="Studio navigation">
        <a class="dh-brand" href="#/dashboard" data-nav="dashboard" aria-label="DramaHusky Studio — Dashboard">
          <img src="${BEANS_PNG_URL}" alt="Beans, the DramaHusky mascot">
          <span class="dh-brand-text"><strong>${escHtml(STUDIO_NAME)}</strong><small>Studio Admin</small></span>
        </a>
        <button type="button" class="dh-search-btn" data-action="open-search">${icon('search', 16)}<span>Search settings…</span><kbd>Ctrl K</kbd></button>
        <nav id="dh-nav">${navHtml()}</nav>
        <div class="dh-sidebar-foot">
          <div class="dh-meta">v${escHtml(STUDIO_VERSION)} · ${escHtml(meta.workerName || '')}</div>
          <button type="button" class="dh-btn dh-btn-ghost" data-action="lock">${icon('lock', 16)}<span>Lock</span></button>
        </div>
      </aside>
      <div class="dh-main">
        <header class="dh-topbar">
          <button type="button" class="dh-icon-btn" data-action="toggle-nav" aria-label="Toggle navigation">${icon('menu', 18)}</button>
          <button type="button" class="dh-icon-btn" data-action="toggle-collapse" aria-label="Collapse sidebar" title="Collapse sidebar">${icon('panelLeftClose', 18)}</button>
          <nav class="dh-crumbs" id="dh-crumbs" aria-label="Breadcrumb"></nav>
          <span class="dh-spacer"></span>
          <span class="dh-dirty-badge" id="dh-dirty-badge">${icon('alertTriangle', 14)} Unsaved changes</span>
          <button type="button" class="dh-icon-btn" id="dh-undo" data-action="undo" aria-label="Undo" title="Undo (Ctrl+Z)" disabled>${icon('undo', 18)}</button>
          <button type="button" class="dh-icon-btn" id="dh-redo" data-action="redo" aria-label="Redo" title="Redo (Ctrl+Shift+Z)" disabled>${icon('redo', 18)}</button>
          <button type="button" class="dh-btn" id="dh-save" data-action="save">${icon('save', 16)} Save changes</button>
        </header>
        <main class="dh-content" id="dh-content"></main>
      </div>
    </div>
    <div class="dh-savebar" id="dh-savebar" role="status">
      <span class="dh-savebar-text">You have unsaved changes.</span>
      <button type="button" class="dh-btn" data-action="save">${icon('save', 16)} Save changes</button>
      <button type="button" class="dh-btn dh-btn-secondary" data-action="discard">Discard</button>
    </div>
    <div class="dh-toasts" id="dh-toasts" aria-live="polite"></div>
    <div id="dh-overlay"></div>`;
  }

  function updateCrumbs() {
    const el = document.getElementById('dh-crumbs');
    if (!el) return;
    const s = SECTIONS[app.currentSection];
    const g = groupOfSection(app.currentSection);
    el.innerHTML = `Studio${g ? ` / ${escHtml(g.label)}` : ''} / <strong>${escHtml(s.label)}</strong>`;
  }

  function updateDirtyUI() {
    const { store } = app;
    const dirtySections = store.dirtySections();
    document.querySelectorAll('#dh-nav .dh-nav-item').forEach((el) => {
      const id = el.getAttribute('data-nav');
      const dirty = dirtySections.has(SECTIONS[id]?.settingsSection || id)
        || (id === 'appearance' && appearanceDirty(store))
        || (id === 'typography' && typographyDirty(store))
        || (id === 'campaigns' && campaignDirty(store))
        || (id === 'animations' && animationDirty(store));
      el.classList.toggle('dh-dirty', dirty);
      el.classList.toggle('dh-active', id === app.currentSection);
    });
    const badge = document.getElementById('dh-dirty-badge');
    if (badge) badge.classList.toggle('dh-show', store.dirty);
    const bar = document.getElementById('dh-savebar');
    if (bar) bar.classList.toggle('dh-show', store.dirty);
    const undo = document.getElementById('dh-undo');
    const redo = document.getElementById('dh-redo');
    if (undo) undo.disabled = !store.canUndo;
    if (redo) redo.disabled = !store.canRedo;
    document.querySelectorAll('#dh-content [data-field]').forEach((el) => {
      const src = el.getAttribute('data-source');
      const key = el.getAttribute('data-key');
      el.classList.toggle('dh-dirty', store.isDirty(src, key));
    });
  }

  // Appearance Studio mount handle — destroyed whenever the section
  // re-renders or the user navigates away (revokes the preview session).
  let appearanceMount = null;

  // Typography Studio mount handle — same lifecycle as Appearance.
  let typographyMount = null;

  // Campaign Studio mount handle — same lifecycle.
  let campaignMount = null;

  // Animation Studio mount handle — same lifecycle.
  let animationMount = null;

  function renderSection() {
    const content = document.getElementById('dh-content');
    if (!content) return;
    if (appearanceMount) {
      try { appearanceMount.destroy(); } catch { /* already gone */ }
      appearanceMount = null;
    }
    if (typographyMount) {
      try { typographyMount.destroy(); } catch { /* already gone */ }
      typographyMount = null;
    }
    if (campaignMount) {
      try { campaignMount.destroy(); } catch { /* already gone */ }
      campaignMount = null;
    }
    if (animationMount) {
      try { animationMount.destroy(); } catch { /* already gone */ }
      animationMount = null;
    }
    const section = SECTIONS[app.currentSection] || SECTIONS.dashboard;
    let html;
    if (section.kind === 'dashboard') html = renderDashboard(app);
    else if (section.kind === 'appearance') html = renderAppearance(app);
    else if (section.kind === 'typography') html = renderTypography(app);
    else if (section.kind === 'campaigns') html = renderCampaign(app);
    else if (section.kind === 'animation') html = renderAnimation(app);
    else if (section.kind === 'settings') html = renderSettingsSection(section, app.store, { showAdvanced: !!app.showAdvanced[section.id] });
    else if (section.kind === 'klaviyo') html = renderKlaviyo(app);
    else if (section.kind === 'analytics') html = renderAnalytics(app);
    else if (section.kind === 'assets') html = renderAssets();
    else if (section.kind === 'system') html = renderSystem(app);
    else html = renderPlaceholder(section);
    content.innerHTML = html;
    updateCrumbs();
    updateDirtyUI();
    if (section.kind === 'appearance') {
      try { appearanceMount = mountAppearance(app, content); } catch (e) {
        toast('Appearance Studio could not start: ' + (e?.message || e), 'error');
      }
    }
    if (section.kind === 'typography') {
      try { typographyMount = mountTypography(app, content); } catch (e) {
        toast('Typography Studio could not start: ' + (e?.message || e), 'error');
      }
    }
    if (section.kind === 'campaigns') {
      try { campaignMount = mountCampaign(app, content); } catch (e) {
        toast('Campaign Studio could not start: ' + (e?.message || e), 'error');
      }
    }
    if (section.kind === 'animation') {
      try { animationMount = mountAnimation(app, content); } catch (e) {
        toast('Animation Studio could not start: ' + (e?.message || e), 'error');
      }
    }
    if (app.pendingHighlight) {
      const { source, key } = app.pendingHighlight;
      app.pendingHighlight = null;
      const row = content.querySelector(`[data-field][data-source="${source}"][data-key="${key}"]`);
      if (row) {
        row.classList.add('dh-flash');
        try { row.scrollIntoView({ block: 'center' }); } catch { /* jsdom / old browsers */ }
        setTimeout(() => row.classList.remove('dh-flash'), 2500);
        const control = row.querySelector('[data-control]');
        if (control && control.focus) control.focus({ preventScroll: true });
      }
    }
  }

  function navigate(id) {
    if (!SECTIONS[id]) id = 'dashboard';
    if (id === app.currentSection) { renderSection(); return; }
    app.currentSection = id;
    if (window.location.hash !== '#/' + id) window.location.hash = '#/' + id;
    renderSection();
    document.getElementById('dh-shell')?.classList.remove('dh-nav-open');
  }

  // ---- Aux data (marketing stats + Klaviyo diagnostics) -------------------
  async function apiJson(url) {
    const r = await fetch(url, { headers: { authorization: 'Bearer ' + app.token } });
    const data = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(data.error || ('HTTP ' + r.status));
    return data;
  }

  async function fetchStats() {
    app.statsLoaded = false;
    try {
      app.statsData = await apiJson(`/ldd-marketing/stats?days=${app.statsDays}`);
      app.statsError = null;
    } catch (e) {
      app.statsData = null;
      app.statsError = e?.message || String(e);
    }
    app.statsLoaded = true;
    if (app.currentSection === 'dashboard' || app.currentSection === 'analytics') renderSection();
  }

  async function fetchKlaviyo() {
    app.klaviyoLoaded = false;
    try {
      app.klaviyoData = await apiJson('/ldd-marketing/subscribe');
      app.klaviyoError = null;
    } catch (e) {
      app.klaviyoData = null;
      app.klaviyoError = e?.message || String(e);
    }
    app.klaviyoLoaded = true;
    if (app.currentSection === 'dashboard' || app.currentSection === 'klaviyo') renderSection();
  }

  // ---- Save / undo / redo ---------------------------------------------------
  async function doSave() {
    const { store } = app;
    if (!store.dirty) { toast('Nothing to save.'); return; }
    const res = await store.save(app.token);
    if (res.ok) toast('Saved — storefront and marketing settings updated.', 'ok');
    else toast('Save failed: ' + (res.errors || ['Unknown error']).join(' '), 'error');
    renderSection();
  }

  async function discardChanges() {
    if (!app.store.dirty) return;
    const ok = await confirmDialog('Discard unsaved changes?', 'Every unsaved change in the draft will be lost.', 'Discard');
    if (!ok) return;
    app.store.draft = JSON.parse(JSON.stringify(app.store.published));
    app.store.undoStack = [];
    app.store.redoStack = [];
    renderSection();
    toast('Unsaved changes discarded.');
  }

  // ---- Search palette ---------------------------------------------------------
  function openSearch() {
    const overlay = document.getElementById('dh-overlay');
    overlay.innerHTML = `<div class="dh-palette-backdrop" data-palette-backdrop>
      <div class="dh-palette" role="dialog" aria-modal="true" aria-label="Search settings">
        <input type="text" id="dh-palette-input" placeholder="Search settings — try “beans”, “countdown”, “cart”… " autocomplete="off">
        <div class="dh-palette-results" id="dh-palette-results"></div>
      </div></div>`;
    const input = document.getElementById('dh-palette-input');
    const resultsEl = document.getElementById('dh-palette-results');
    let selected = 0;
    let current = [];
    const close = () => { overlay.innerHTML = ''; };
    const render = () => {
      const q = input.value;
      current = searchSettings(q);
      selected = 0;
      resultsEl.innerHTML = q.trim() === ''
        ? '<p class="dh-muted" style="padding:12px 16px">Type to search all 185 settings across both workers.</p>'
        : current.length === 0
          ? '<p class="dh-muted" style="padding:12px 16px">No settings match.</p>'
          : current.map((r, i) => `<button type="button" class="dh-palette-item${i === selected ? ' dh-selected' : ''}" data-idx="${i}"><strong>${escHtml(r.field.label)}</strong> <span style="color:var(--dh-muted)">· ${escHtml(r.section.label)}</span><small>${escHtml(r.field.desc)}</small></button>`).join('');
    };
    const choose = (i) => {
      const r = current[i];
      if (!r) return;
      close();
      app.pendingHighlight = { source: r.field.src, key: r.field.k };
      if (r.field.lv === 'advanced') app.showAdvanced[r.section.id] = true;
      navigate(r.section.id);
    };
    input.addEventListener('input', render);
    input.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowDown') { e.preventDefault(); selected = Math.min(selected + 1, current.length - 1); render(); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); selected = Math.max(selected - 1, 0); render(); }
      else if (e.key === 'Enter') { e.preventDefault(); choose(selected); }
      else if (e.key === 'Escape') { e.preventDefault(); close(); }
    });
    resultsEl.addEventListener('click', (e) => {
      const item = e.target.closest('[data-idx]');
      if (item) choose(Number(item.getAttribute('data-idx')));
    });
    overlay.querySelector('[data-palette-backdrop]').addEventListener('click', (e) => {
      if (e.target.hasAttribute('data-palette-backdrop')) close();
    });
    render();
    input.focus();
  }

  // ---- Delegated events ---------------------------------------------------------
  function wireEvents() {
    mount.addEventListener('click', async (e) => {
      const navLink = e.target.closest('[data-nav]');
      if (navLink) {
        e.preventDefault();
        navigate(navLink.getAttribute('data-nav'));
        return;
      }
      const groupBtn = e.target.closest('[data-group-toggle]');
      if (groupBtn) {
        const id = groupBtn.getAttribute('data-group-toggle');
        if (app.openGroups.has(id)) app.openGroups.delete(id); else app.openGroups.add(id);
        lsSet(LS_GROUPS, JSON.stringify([...app.openGroups]));
        document.getElementById('dh-nav').innerHTML = navHtml();
        updateDirtyUI();
        return;
      }
      const sw = e.target.closest('.dh-switch[data-control]');
      if (sw) {
        const src = sw.getAttribute('data-source');
        const key = sw.getAttribute('data-key');
        const next = sw.getAttribute('aria-checked') !== 'true';
        sw.setAttribute('aria-checked', String(next));
        app.store.set(src, key, next);
        updateDirtyUI();
        return;
      }
      const actionEl = e.target.closest('[data-action]');
      if (!actionEl) return;
      const action = actionEl.getAttribute('data-action');
      if (action === 'toggle-nav') {
        document.getElementById('dh-shell')?.classList.toggle('dh-nav-open');
      } else if (action === 'toggle-collapse') {
        app.collapsed = !app.collapsed;
        lsSet(LS_COLLAPSED, app.collapsed ? '1' : '0');
        document.getElementById('dh-shell')?.classList.toggle('dh-collapsed', app.collapsed);
      } else if (action === 'lock') {
        window.location.reload();
      } else if (action === 'save') {
        await doSave();
      } else if (action === 'discard') {
        await discardChanges();
      } else if (action === 'undo') {
        if (app.store.undo()) renderSection();
      } else if (action === 'redo') {
        if (app.store.redo()) renderSection();
      } else if (action === 'open-search') {
        openSearch();
      } else if (action === 'reset-section') {
        const id = actionEl.getAttribute('data-section');
        app.store.resetSection(SECTIONS[id].settingsSection);
        renderSection();
        toast('Section reset to its saved values.');
      } else if (action === 'restore-section') {
        const id = actionEl.getAttribute('data-section');
        const ok = await confirmDialog('Restore original for this section?', `“${SECTIONS[id].label}” returns to its original defaults in the draft. Save to publish.`, 'Restore original');
        if (ok) {
          app.store.restoreOriginal(SECTIONS[id].settingsSection);
          renderSection();
          toast('Section restored to original defaults (unsaved).');
        }
      } else if (action === 'restore-all') {
        const ok = await confirmDialog('Restore ALL original settings?', 'Every setting in the draft returns to its original default. Save to publish.', 'Restore all');
        if (ok) {
          app.store.restoreOriginal(null);
          renderSection();
          toast('All settings restored to original defaults (unsaved).');
        }
      } else if (action === 'toggle-advanced') {
        app.showAdvanced[app.currentSection] = actionEl.checked;
        renderSection();
      } else if (action === 'perf-mode') {
        const mode = actionEl.getAttribute('data-mode');
        const preset = perfModes[mode];
        if (preset) {
          app.store.setMany(Object.entries(preset).map(([k, v]) => ['storefront', k, v]));
          renderSection();
          toast(`Applied the ${mode} performance preset (unsaved).`);
        }
      } else if (action === 'export-preset') {
        if (download('dramahusky-studio-preset.json', app.store.exportPresetText())) toast('Preset exported.', 'ok');
      } else if (action === 'download-backup') {
        const stamp = new Date().toISOString().slice(0, 10);
        if (download(`dramahusky-studio-backup-${stamp}.json`, app.store.backupText())) toast('Backup downloaded.', 'ok');
      } else if (action === 'import-preset') {
        document.getElementById('dh-import-file')?.click();
      } else if (action === 'refresh-klaviyo') {
        await fetchKlaviyo();
      }
    });

    mount.addEventListener('input', (e) => {
      const el = e.target.closest('[data-control]');
      if (!el) return;
      const src = el.getAttribute('data-source');
      const key = el.getAttribute('data-key');
      const meta = { c: el.tagName === 'SELECT' ? 'select' : el.type === 'range' ? 'slider' : el.type === 'color' ? 'color' : el.type === 'number' ? 'number' : el.tagName === 'TEXTAREA' ? 'textarea' : 'text' };
      const current = app.store.value(src, key);
      if (el.type === 'range') {
        const out = el.parentElement?.querySelector('.dh-slider-out');
        if (out) out.textContent = el.value;
        app.store.set(src, key, coerceValue(meta, el.value, current));
      } else if (el.type === 'color') {
        const hex = el.parentElement?.querySelector('.dh-hex');
        if (hex) hex.value = el.value;
        app.store.set(src, key, el.value);
      } else if (el.classList.contains('dh-hex')) {
        if (/^#[0-9a-f]{6}$/i.test(el.value)) {
          const picker = el.parentElement?.querySelector('.dh-color');
          if (picker) picker.value = el.value;
          app.store.set(src, key, el.value);
        }
      } else if (el.tagName === 'TEXTAREA' || el.type === 'text') {
        // Live draft for text (undo snapshots coalesce); JSON validated on change.
        app.store.set(src, key, el.value);
      }
      updateDirtyUI();
    });

    mount.addEventListener('change', (e) => {
      const el = e.target.closest('[data-control]');
      if (el) {
        const src = el.getAttribute('data-source');
        const key = el.getAttribute('data-key');
        const current = app.store.value(src, key);
        if (el.tagName === 'SELECT') {
          app.store.set(src, key, coerceValue({ c: 'select' }, el.value, current));
        } else if (el.type === 'number') {
          app.store.set(src, key, coerceValue({ c: 'number' }, el.value, current));
        } else if (el.tagName === 'TEXTAREA' && el.classList.contains('dh-json')) {
          const raw = el.value.trim();
          if (raw !== '') {
            try {
              const parsed = JSON.parse(raw);
              el.classList.remove('dh-invalid');
              // Store the parsed value for object-shaped fields (products);
              // string-shaped fields (theme snapshot) keep the raw text.
              if (typeof current !== 'string') app.store.set(src, key, parsed);
              else app.store.set(src, key, el.value);
            } catch {
              el.classList.add('dh-invalid');
              toast('That JSON does not parse — fix it before saving.', 'error');
            }
          } else {
            el.classList.remove('dh-invalid');
            app.store.set(src, key, typeof current === 'string' ? '' : []);
          }
        } else if (el.tagName === 'TEXTAREA' || el.type === 'text') {
          app.store.set(src, key, el.value);
        }
        updateDirtyUI();
        return;
      }
      const statsDays = e.target.closest('[data-action="stats-days"]');
      if (statsDays) {
        app.statsDays = Number(statsDays.value);
        fetchStats();
        return;
      }
      const importFile = e.target.closest('#dh-import-file');
      if (importFile && importFile.files && importFile.files[0]) {
        const file = importFile.files[0];
        file.text().then((text) => {
          const result = SettingsStore.validateImport(text);
          if (!result.ok) {
            toast('Import rejected: ' + result.errors.join(' '), 'error');
            return;
          }
          app.store.applyImport(result);
          renderSection();
          const warns = result.warnings.length ? ` Warnings: ${result.warnings.join(' ')}` : '';
          toast('Preset imported into the draft — review, then save.' + warns, 'ok');
        }).catch((err) => toast('Could not read that file: ' + (err?.message || err), 'error'));
        importFile.value = '';
      }
    });

    document.addEventListener('keydown', (e) => {
      const inField = /^(INPUT|TEXTAREA|SELECT)$/.test(e.target?.tagName || '') || e.target?.isContentEditable;
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        doSave();
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        if (!loginEl.hidden) return;
        openSearch();
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z' && !inField) {
        e.preventDefault();
        if (e.shiftKey) { if (app.store.redo()) renderSection(); }
        else if (app.store.undo()) renderSection();
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'y' && !inField) {
        e.preventDefault();
        if (app.store.redo()) renderSection();
      } else if (e.key === '/' && !inField && loginEl.hidden) {
        e.preventDefault();
        openSearch();
      } else if (e.key === 'Escape') {
        document.getElementById('dh-overlay').innerHTML = '';
      }
    });

    window.addEventListener('hashchange', () => {
      const id = window.location.hash.replace(/^#\/?/, '') || 'dashboard';
      if (SECTIONS[id] && id !== app.currentSection) {
        app.currentSection = id;
        renderSection();
      }
    });

    window.addEventListener('beforeunload', (e) => {
      if (app.store.dirty) {
        e.preventDefault();
        e.returnValue = '';
      }
    });
  }

  // ---- Login ---------------------------------------------------------------
  async function unlock(token) {
    app.token = token;
    mount.hidden = false;
    mount.innerHTML = `<div class="dh-loading"><div><img src="${BEANS_PNG_URL}" alt="Beans"><p>Loading your studio…</p></div></div>`;
    const res = await app.store.load(token);
    app.marketingOk = res.marketingOk;
    const badToken = (app.store.loadErrors.storefront || '').includes('401')
      || (app.store.loadErrors.marketing || '').includes('401');
    if (badToken) {
      app.token = '';
      mount.hidden = true;
      mount.innerHTML = '';
      loginEl.hidden = false;
      const status = document.getElementById('dh-login-status');
      if (status) status.textContent = 'Wrong admin password — try again.';
      const input = document.getElementById('dh-token');
      if (input) { input.value = ''; input.focus(); }
      return;
    }
    loginEl.hidden = true;
    renderShell();
    wireEvents();
    const hashId = window.location.hash.replace(/^#\/?/, '');
    app.currentSection = SECTIONS[hashId] ? hashId : 'dashboard';
    renderSection();
    fetchStats();
    fetchKlaviyo();
    if (app.store.loadErrors.storefront || app.store.loadErrors.marketing) {
      toast('Some settings could not load — see the Dashboard. Those sections will not save until they load.', 'error');
    }
  }

  const form = document.getElementById('dh-login-form');
  if (form) {
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const input = document.getElementById('dh-token');
      const token = input?.value || '';
      const status = document.getElementById('dh-login-status');
      if (status) status.textContent = '';
      if (input) input.value = '';
      loginEl.hidden = true;
      unlock(token);
    });
  }
}

if (typeof window !== 'undefined') {
  window.DramaHuskyStudio = { boot };
}

export default { boot };
