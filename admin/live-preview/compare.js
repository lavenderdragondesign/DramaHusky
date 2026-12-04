// admin/live-preview/compare.js — original / published / draft comparison.
//
// Renders a diff table for the compare panel in the preview pane: one row
// per config key that differs between ANY of the three snapshots
// (original defaults, published config, draft). Values are shown side by
// side so the admin can see exactly what a publish would change and what
// the original looked like. Pure DOM, no framework; safe values only
// (textContent throughout — config values are never injected as HTML).

import { diffConfigs } from './draft-state.js';

function formatValue(v) {
  if (v === undefined) return '—';
  const s = typeof v === 'string' ? v : JSON.stringify(v);
  return s.length > 80 ? s.slice(0, 77) + '…' : s;
}

// All dotted paths that differ in any of the three snapshots.
export function compareRows({ original, published, draft }) {
  const paths = new Set();
  for (const d of [...diffConfigs(original, published), ...diffConfigs(published, draft), ...diffConfigs(original, draft)]) {
    paths.add(d.path);
  }
  const get = (obj, path) => path.split('.').reduce((cur, p) => (cur == null ? undefined : cur[p]), obj);
  return [...paths].sort().map((path) => ({
    path,
    original: get(original, path),
    published: get(published, path),
    draft: get(draft, path),
  }));
}

// Build (or rebuild) the compare table inside `container`. Returns the
// number of differing keys. When there are none, shows an all-equal note.
export function renderCompareTable(container, snapshots) {
  const rows = compareRows(snapshots);
  container.replaceChildren();
  if (!rows.length) {
    const p = document.createElement('p');
    p.className = 'dh-lp-compare-empty';
    p.textContent = 'Original, published and draft are identical — nothing to compare.';
    container.appendChild(p);
    return 0;
  }
  const table = document.createElement('table');
  table.className = 'dh-lp-compare-table';
  const head = document.createElement('tr');
  for (const h of ['Setting', 'Original', 'Published', 'Draft']) {
    const th = document.createElement('th');
    th.textContent = h;
    head.appendChild(th);
  }
  table.appendChild(head);
  for (const row of rows) {
    const tr = document.createElement('tr');
    const tdKey = document.createElement('td');
    tdKey.textContent = row.path;
    tr.appendChild(tdKey);
    for (const which of ['original', 'published', 'draft']) {
      const td = document.createElement('td');
      td.textContent = formatValue(row[which]);
      if (which === 'draft' && JSON.stringify(row.draft) !== JSON.stringify(row.published)) td.classList.add('dh-lp-diff');
      tr.appendChild(td);
    }
    table.appendChild(tr);
  }
  container.appendChild(table);
  return rows.length;
}
