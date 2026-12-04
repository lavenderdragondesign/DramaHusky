// marketing/src/seo/schema.js
// SEO Studio (P1.5) — SCAFFOLD ONLY in P0.
//
// This module defines the isolated storage contract so P0 work never
// collides with it. No crawler, scanner, editor or audit-job code lives here
// yet; the full scanner / editors / audit engine land in P1.5 (see
// seo/README.md).
//
// Isolation rules (ARCHITECTURE.md / MUSE_REQUIREMENTS.md §V1.8):
//  - SEO tables are SEPARATE from the `engagement` table. The audit engine
//    must NEVER write to engagement history, and engagement ingestion must
//    never touch SEO tables.
//  - Modes: Monitor is the DEFAULT (read-only). Assist adds recommendations
//    + preview/apply. Autopilot is OFF by default and may only run
//    explicitly enabled low-risk deterministic rules. Canonical, redirects,
//    indexing, robots and sitemap replacement are excluded from automatic
//    changes by default.
//  - No paid SEO/AI services, no mandatory external APIs.

export const SEO_MODES = {
  MONITOR: 'monitor',
  ASSIST: 'assist',
  AUTOPILOT: 'autopilot',
};

// Isolated D1 table names (all prefixed `seo_` — never `engagement`).
export const SEO_TABLES = {
  overrides: 'seo_overrides', // per-product/page metadata overrides + history
  audits: 'seo_audits', // audit runs: schedule, status, progress, budget
  issues: 'seo_issues', // findings: rule, severity, URL, detail, status
  crawlState: 'seo_crawl_state', // incremental crawl progress / frontier
  history: 'seo_history', // applied changes + rollback records
};

// Isolated KV keys (MARKETING KV namespace, `seo:` prefix).
export const SEO_KV_KEYS = {
  config: 'seo:config',
  lastAudit: 'seo:last-audit',
};

// Safe defaults: Monitor mode, Autopilot OFF, no scheduled audits yet.
export const SEO_DEFAULTS = {
  mode: SEO_MODES.MONITOR,
  autopilot: false,
  schedule: 'manual', // manual | daily | weekly | custom (P1.5)
  // Independently toggled Autopilot rules (all OFF until P1.5 enables them
  // explicitly; canonical/redirect/indexing/robots/sitemap rules are never
  // in this list).
  rules: {
    missingDescriptions: false,
    missingSocialDescriptions: false,
    duplicateCustomMetadataRepair: false,
    titleDescriptionTemplates: false,
    missingAlt: false,
    invalidCustomMetadataRepair: false,
  },
};

export function normalizeSeoConfig(input) {
  const c = { ...SEO_DEFAULTS, rules: { ...SEO_DEFAULTS.rules } };
  if (!input || typeof input !== 'object') return c;
  if (Object.values(SEO_MODES).includes(input.mode)) c.mode = input.mode;
  if (typeof input.autopilot === 'boolean') c.autopilot = input.autopilot;
  if (typeof input.schedule === 'string') c.schedule = input.schedule;
  if (input.rules && typeof input.rules === 'object') {
    for (const k of Object.keys(SEO_DEFAULTS.rules)) {
      if (typeof input.rules[k] === 'boolean') c.rules[k] = input.rules[k];
    }
  }
  // Autopilot can never be on while the mode is Monitor.
  if (c.mode === SEO_MODES.MONITOR) c.autopilot = false;
  return c;
}
