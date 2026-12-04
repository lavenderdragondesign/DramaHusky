// admin/src/dashboard.js — the Dashboard page.
//
// Real data only, from three sources the admin already talks to:
//   * serve-time meta (worker name, admin build, safe mode, KV bound)
//   * the loaded configs (enhancements on/off, active campaign)
//   * the marketing worker (/stats lifetime totals, /subscribe diagnostics)
// A source that cannot be reached is shown as unavailable — never as zero
// or as a made-up number. The countdown math is computed live from the
// saved deadline.

import { esc } from '../../shared/security.js';
import { icon } from './icons.js';
import { resolveBanner3d } from '../../shared/banner-presets.js';

export const ENGAGEMENT_KINDS = [
  ['view', 'Views'],
  ['favorite_add', 'Favorites added'],
  ['favorite_remove', 'Favorites removed'],
  ['share', 'Shares opened'],
  ['cart_click', 'Add-to-cart clicks'],
  ['exit_view', 'Exit popup views'],
  ['exit_click', 'Exit popup clicks'],
  ['exit_dismiss', 'Exit popup dismissals'],
  ['referral', 'Referrals'],
  ['signup', 'Email signups'],
];

function fmtRemaining(deadline) {
  if (!deadline) return null;
  const ms = new Date(deadline).getTime() - Date.now();
  if (Number.isNaN(ms)) return 'Invalid deadline';
  if (ms <= 0) return 'Ended';
  const days = Math.floor(ms / 86400000);
  const hrs = Math.floor((ms % 86400000) / 3600000);
  const min = Math.floor((ms % 3600000) / 60000);
  if (days > 0) return `${days}d ${hrs}h ${min}m left`;
  if (hrs > 0) return `${hrs}h ${min}m left`;
  return `${min}m left`;
}

function statusPill(ok, onText, offText) {
  return ok
    ? `<span class="dh-pill dh-pill-on">${esc(onText)}</span>`
    : `<span class="dh-pill dh-pill-off">${esc(offText)}</span>`;
}

export function renderDashboard(app) {
  const { store, meta } = app;
  const sf = store.draft.storefront || {};
  const mk = store.draft.marketing || {};
  const banner = resolveBanner3d(sf);

  const hasCampaign = Boolean(
    (sf.banner && (sf.message || sf.campaignTitle)) ||
    (sf.countdown && sf.deadline) ||
    sf.campaignTitle,
  );
  const campaignBody = hasCampaign
    ? `<dl class="dh-kv">
        <div><dt>Headline</dt><dd>${esc(banner.headline || '—')}</dd></div>
        <div><dt>Subtitle</dt><dd>${esc(banner.subtitle || '—')}</dd></div>
        <div><dt>Discount</dt><dd>${esc([banner.discount, banner.discountLabel].filter(Boolean).join(' ') || '—')}</dd></div>
        <div><dt>Banner</dt><dd>${sf.banner ? 'On' : 'Off'}</dd></div>
        <div><dt>Countdown</dt><dd>${sf.countdown ? 'On' : 'Off'}</dd></div>
        <div><dt>Deadline</dt><dd>${esc(sf.deadline || '—')}${sf.deadline ? ` · ${esc(fmtRemaining(sf.deadline) || '')}` : ''}</dd></div>
        <div><dt>Preset</dt><dd>${esc(sf.banner3dPreset || '—')}${sf.banner3dEnabled === false ? ' (flat banner — 3D off)' : ''}</dd></div>
      </dl>`
    : '<p class="dh-muted">No active campaign. Turn on the announcement banner or set a campaign headline in <a href="#/campaigns">Campaigns</a>.</p>';

  const stats = app.statsData;
  const statsBody = !app.statsLoaded
    ? '<p class="dh-muted">Checking the marketing worker…</p>'
    : !stats
      ? `<p class="dh-muted">Marketing stats unavailable${app.statsError ? ` — ${esc(app.statsError)}` : ''}. The storefront is unaffected.</p>`
      : `<dl class="dh-kv">${ENGAGEMENT_KINDS.map(([kind, label]) => {
        const row = (stats.totals || []).find((t) => t.kind === kind);
        return `<div><dt>${esc(label)}</dt><dd>${row ? row.count : 0}</dd></div>`;
      }).join('')}</dl><p class="dh-muted">Lifetime totals (UTC days). Favorite counts are net add-minus-remove events, not unique people; a share count means the share dialog was opened, not a confirmed post.</p>`;

  const klaviyo = app.klaviyoData;
  const klaviyoBody = !app.klaviyoLoaded
    ? '<p class="dh-muted">Checking Klaviyo…</p>'
    : !klaviyo
      ? `<p class="dh-muted">Klaviyo status unavailable${app.klaviyoError ? ` — ${esc(app.klaviyoError)}` : ''}.</p>`
      : `<dl class="dh-kv">
          <div><dt>API key</dt><dd>${klaviyo.configured ? 'Set' : 'Missing'}</dd></div>
          <div><dt>List</dt><dd>${klaviyo.listConfigured ? 'Set' : 'Missing'}</dd></div>
          <div><dt>Revision</dt><dd>${esc(String(klaviyo.revision ?? '—'))}</dd></div>
          <div><dt>Last success</dt><dd>${esc(klaviyo.lastSuccessAt || 'never')}</dd></div>
          <div><dt>Last error</dt><dd>${esc(klaviyo.lastError || 'none')}</dd></div>
        </dl>`;

  return `<div class="dh-section-head">
      <div><h2>Dashboard</h2><p class="dh-section-desc">Live status of the store. Everything here is read from the running workers and your saved settings — nothing is estimated or invented.</p></div>
    </div>
    <div class="dh-dash-grid">
      <section class="dh-card" aria-label="Storefront worker">
        <h3>${icon('zap', 18)} Storefront worker</h3>
        <dl class="dh-kv">
          <div><dt>Worker</dt><dd>${esc(meta.workerName || '—')}</dd></div>
          <div><dt>Admin build</dt><dd>${esc(meta.studioVersion || '—')}${meta.buildStamp ? ` · ${esc(meta.buildStamp)}` : ''}</dd></div>
          <div><dt>Config schema</dt><dd>v${esc(String(meta.configVersion ?? '—'))}</dd></div>
          <div><dt>Enhancements</dt><dd>${statusPill(sf.enabled === true, 'On', 'Off')}</dd></div>
          <div><dt>Safe mode</dt><dd>${statusPill(meta.safeMode !== true, 'Off', 'ON — enhancements bypassed')}</dd></div>
          <div><dt>Settings KV</dt><dd>${meta.kvBound ? 'Bound' : 'Missing — settings cannot load'}</dd></div>
          <div><dt>Settings loaded</dt><dd>${sf ? `${Object.keys(sf).length} storefront keys` : '—'}</dd></div>
        </dl>
        ${store.loadErrors.storefront ? `<p class="dh-error">${esc(store.loadErrors.storefront)}</p>` : ''}
      </section>
      <section class="dh-card" aria-label="Marketing worker">
        <h3>${icon('marketing', 18)} Marketing worker</h3>
        <dl class="dh-kv">
          <div><dt>Status</dt><dd>${app.marketingOk ? statusPill(true, 'Reachable', '') : statusPill(false, '', 'Unreachable')}</dd></div>
          <div><dt>Marketing features</dt><dd>${mk.enabled ? 'On' : 'Off'}</dd></div>
          <div><dt>Analytics</dt><dd>${mk.analytics ? 'On' : 'Off'}</dd></div>
          <div><dt>Settings loaded</dt><dd>${mk ? `${Object.keys(mk).length} marketing keys` : '—'}</dd></div>
        </dl>
        ${store.loadErrors.marketing ? `<p class="dh-error">${esc(store.loadErrors.marketing)}</p>` : ''}
        <h4>Klaviyo</h4>
        ${klaviyoBody}
      </section>
      <section class="dh-card" aria-label="Active campaign">
        <h3>${icon('megaphone', 18)} Active campaign</h3>
        ${campaignBody}
        <p><a class="dh-btn dh-btn-secondary" href="#/campaigns">Edit campaign</a></p>
      </section>
      <section class="dh-card" aria-label="Engagement">
        <h3>${icon('barChart', 18)} Engagement</h3>
        ${statsBody}
        <p><a class="dh-btn dh-btn-secondary" href="#/analytics">Open Analytics</a></p>
      </section>
    </div>
    <section class="dh-card" aria-label="Quick actions">
      <h3>${icon('zap', 18)} Quick actions</h3>
      <div class="dh-actions-row">
        <a class="dh-btn dh-btn-primary" href="/" target="_blank" rel="noopener">${icon('externalLink', 16)} Open storefront</a>
        <a class="dh-btn dh-btn-secondary" href="#/live-design">${icon('design', 16)} Live Design Studio</a>
        <button type="button" class="dh-btn dh-btn-secondary" data-action="download-backup">${icon('download', 16)} Download backup</button>
        <button type="button" class="dh-btn dh-btn-secondary" data-action="export-preset">${icon('upload', 16)} Export preset</button>
        <a class="dh-btn dh-btn-secondary" href="/ldd-marketing" target="_blank" rel="noopener">${icon('marketing', 16)} Legacy marketing admin</a>
        <a class="dh-btn dh-btn-secondary" href="#/system">${icon('database', 16)} System &amp; Backups</a>
      </div>
    </section>`;
}
