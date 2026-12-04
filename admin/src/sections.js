// admin/src/sections.js — renderers for the non-settings sections.
//
// Placeholders are honest stubs: the studio name, what will live there,
// and a link to the related settings that already exist. Klaviyo,
// Analytics and Assets show real data from existing endpoints/constants;
// nothing here invents a metric or sends anything.

import { esc } from '../../shared/security.js';
import { icon } from './icons.js';
import { BEANS_GIF_URL, BEANS_PNG_URL, SIZE_CHART_URLS } from '../../storefront/src/assets.js';
import { renderSettingsSection } from './controls.js';
import { ENGAGEMENT_KINDS } from './dashboard.js';

export function renderPlaceholder(section) {
  const bullets = (section.bullets || []).map((b) => `<li>${esc(b)}</li>`).join('');
  const related = (section.related || [])
    .map((r) => `<a class="dh-btn dh-btn-secondary" href="#/${r.section}">${esc(r.label)}</a>`)
    .join('');
  return `<div class="dh-section-head">
      <div><h2>${esc(section.label)}</h2><p class="dh-section-desc">${esc(section.desc)}</p></div>
    </div>
    <div class="dh-card dh-placeholder">
      <p class="dh-placeholder-icon">${icon(section.icon, 40)}</p>
      <h3>Coming soon — ${esc(section.coming || 'a later phase')}</h3>
      ${bullets ? `<ul>${bullets}</ul>` : ''}
      ${related ? `<div class="dh-actions-row">${related}</div>` : ''}
      <p class="dh-muted">This section is a placeholder with its real name and navigation. The studio that fills it is built by a later workstream; nothing here is a mock of the finished feature.</p>
    </div>`;
}

export function renderKlaviyo(app) {
  const k = app.klaviyoData;
  const body = !app.klaviyoLoaded
    ? '<p class="dh-muted">Checking Klaviyo…</p>'
    : !k
      ? `<p class="dh-muted">Klaviyo status unavailable${app.klaviyoError ? ` — ${esc(app.klaviyoError)}` : ''}. The storefront is unaffected.</p>`
      : `<dl class="dh-kv">
          <div><dt>API key</dt><dd>${k.configured ? 'Set' : 'Missing — signups cannot reach Klaviyo'}</dd></div>
          <div><dt>List</dt><dd>${k.listConfigured ? 'Set' : 'Missing'}</dd></div>
          <div><dt>Revision</dt><dd>${esc(String(k.revision ?? '—'))}</dd></div>
          <div><dt>Last success</dt><dd>${esc(k.lastSuccessAt || 'never')}</dd></div>
          <div><dt>Last error</dt><dd>${esc(k.lastError || 'none')}</dd></div>
        </dl>
        <p><button type="button" class="dh-btn dh-btn-secondary" data-action="refresh-klaviyo">${icon('refreshCw', 16)} Refresh status</button></p>`;
  return `<div class="dh-section-head">
      <div><h2>Klaviyo</h2><p class="dh-section-desc">Email signup connection status and diagnostics. This admin never sends campaigns, activates flows, or changes lists.</p></div>
    </div>
    <div class="dh-note">${icon('info', 16)}<div>Live status comes from <code>GET /ldd-marketing/subscribe</code>. No secrets are ever shown. If the key or list is missing, signups are recorded locally only when the worker can reach Klaviyo — check the marketing worker bindings.</div></div>
    <section class="dh-card" aria-label="Klaviyo connection"><h3>${icon('mail', 18)} Connection</h3>${body}</section>
    <section class="dh-card" aria-label="Email signup popup"><h3>${icon('mail', 18)} Signup popup settings</h3>
      <p class="dh-muted">The popup itself is configured in Marketing. Its headline, message, delay and privacy link live there — not duplicated here.</p>
      <p><a class="dh-btn dh-btn-secondary" href="#/marketing">Open Marketing settings</a></p>
    </section>`;
}

export function renderAnalytics(app) {
  const stats = app.statsData;
  const days = app.statsDays || 0;
  const body = !app.statsLoaded
    ? '<p class="dh-muted">Checking the marketing worker…</p>'
    : !stats
      ? `<p class="dh-muted">Marketing stats unavailable${app.statsError ? ` — ${esc(app.statsError)}` : ''}. The storefront is unaffected.</p>`
      : `<table class="dh-table"><thead><tr><th>Event</th><th>Count</th></tr></thead><tbody>
          ${ENGAGEMENT_KINDS.map(([kind, label]) => {
            const row = (stats.totals || []).find((t) => t.kind === kind);
            return `<tr><td>${esc(label)}</td><td>${row ? row.count : 0}</td></tr>`;
          }).join('')}
        </tbody></table>
        <p class="dh-muted">Favorite counts are net add-minus-remove events, not unique people. A share count means the share dialog was opened, not a confirmed post. ${stats.products && stats.products.length ? `Top activity: ${esc(stats.products.slice(0, 5).map((p) => `${p.product} — ${p.kind} ×${p.count}`).join('; '))}.` : 'No per-product activity recorded yet.'}</p>`;
  return `<div class="dh-section-head">
      <div><h2>Analytics</h2><p class="dh-section-desc">Real engagement totals from the marketing worker (D1). No seeded or estimated numbers — unavailable data is shown as unavailable, not zero.</p></div>
      <div class="dh-section-tools">
        <label class="dh-field-label" for="dh-stats-days">Range</label>
        <select id="dh-stats-days" class="dh-input dh-select" data-action="stats-days">
          <option value="0"${days === 0 ? ' selected' : ''}>Lifetime</option>
          <option value="1"${days === 1 ? ' selected' : ''}>Today (UTC)</option>
          <option value="7"${days === 7 ? ' selected' : ''}>7 days</option>
          <option value="30"${days === 30 ? ' selected' : ''}>30 days</option>
        </select>
      </div>
    </div>
    <section class="dh-card" aria-label="Engagement totals"><h3>${icon('barChart', 18)} Engagement totals</h3>${body}</section>`;
}

export function renderAssets() {
  const rows = [
    { name: 'Beans mascot (animated GIF)', url: BEANS_GIF_URL, note: 'Official mascot art — the animated version used on the storefront and in the admin brand mark.' },
    { name: 'Beans mascot (PNG)', url: BEANS_PNG_URL, note: 'Official mascot art — the static version used for the favicon, login, and modals.' },
    { name: 'Size chart — inches', url: SIZE_CHART_URLS.in, note: 'Gildan 5000 size chart (WebP). Served from the studio-v1.8-dev branch until the v1.8 merge lands it on main.' },
    { name: 'Size chart — centimeters', url: SIZE_CHART_URLS.cm, note: 'Gildan 5000 size chart (WebP), metric version. Same branch note as above.' },
  ];
  return `<div class="dh-section-head">
      <div><h2>Assets</h2><p class="dh-section-desc">The versioned brand assets this build serves. No base64 assets live inside the worker code — these are the canonical URLs.</p></div>
    </div>
    <section class="dh-card" aria-label="Brand assets"><h3>${icon('image', 18)} Brand assets</h3>
      <table class="dh-table"><thead><tr><th>Asset</th><th>URL</th><th>Notes</th></tr></thead><tbody>
        ${rows.map((r) => `<tr><td>${esc(r.name)}</td><td><a href="${esc(r.url)}" target="_blank" rel="noopener">${esc(r.url)}</a></td><td>${esc(r.note)}</td></tr>`).join('')}
      </tbody></table>
      <p class="dh-muted">New artwork (banner layers, Beans variants) is added by the asset workstreams and appears here once its URL is versioned in the repo.</p>
    </section>`;
}

export function renderSystem(app) {
  const { store, meta } = app;
  const section = { id: 'system', label: 'System and Backups', desc: 'Master switch, safe mode, configuration backups, presets, and restore-original.', settingsSection: 'system' };
  return `${renderSettingsSection(section, store, { showAdvanced: !!app.showAdvanced.system })}
    <section class="dh-card" aria-label="Safe mode"><h3>${icon('shieldCheck', 18)} Safe mode</h3>
      <p>${meta.safeMode
        ? '<strong>Safe mode is ON</strong> — storefront enhancements are bypassed and shoppers see the native store. It is controlled by the <code>LDD_SAFE_MODE</code> Cloudflare variable, not by a setting on this page.'
        : 'Safe mode is off. It is controlled by the <code>LDD_SAFE_MODE</code> Cloudflare variable — turning it on bypasses all enhancements and fails open to the native store.'}</p>
      <dl class="dh-kv">
        <div><dt>Worker</dt><dd>${esc(meta.workerName || '—')}</dd></div>
        <div><dt>Admin build</dt><dd>${esc(meta.studioVersion || '—')}${meta.buildStamp ? ` · ${esc(meta.buildStamp)}` : ''}</dd></div>
        <div><dt>Settings KV</dt><dd>${meta.kvBound ? 'Bound' : 'Missing'}</dd></div>
      </dl>
    </section>
    <section class="dh-card" aria-label="Backups and presets"><h3>${icon('archive', 18)} Backups &amp; presets</h3>
      <p class="dh-muted">Every save keeps the previous live config as last-known-good on the server (<code>config:backup</code> in KV), so a bad save can be rolled back. For your own copies, download a backup file or export a preset — both are validated JSON you can import back here.</p>
      <div class="dh-actions-row">
        <button type="button" class="dh-btn dh-btn-primary" data-action="download-backup">${icon('download', 16)} Download backup</button>
        <button type="button" class="dh-btn dh-btn-secondary" data-action="export-preset">${icon('upload', 16)} Export preset</button>
        <button type="button" class="dh-btn dh-btn-secondary" data-action="import-preset">${icon('upload', 16)} Import preset…</button>
        <input type="file" id="dh-import-file" accept="application/json,.json" hidden>
      </div>
      <p class="dh-muted">Import validates the file first: unknown keys are skipped with a warning, wrong types and bad JSON are rejected, and nothing is applied until you review the changes and save.</p>
      <div class="dh-actions-row">
        <button type="button" class="dh-btn dh-btn-danger" data-action="restore-all">${icon('history', 16)} Restore original (all settings)</button>
      </div>
      <p class="dh-muted">Restore original resets every setting in the draft to its original default. It does not save — review the changes, then save to publish them.</p>
    </section>`;
}
