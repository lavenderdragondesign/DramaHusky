// admin/src/search.js — searchable settings index.
//
// Searches across setting labels, descriptions, key names, group names and
// section labels. Results are ranked (label match > key match > description
// match) and capped at 30. A result jumps to its section and highlights
// the field.

import { FIELD_META } from './schema-meta.js';
import { SECTIONS } from './nav.js';

export function searchSettings(query) {
  const q = String(query || '').trim().toLowerCase();
  if (!q) return [];
  const scored = [];
  for (const f of FIELD_META) {
    const section = SECTIONS[f.sec];
    const hay = [f.label, f.desc, f.k, f.g, section ? section.label : '', f.kw || ''].join(' ').toLowerCase();
    if (!hay.includes(q)) continue;
    let score = 0;
    if (f.label.toLowerCase().includes(q)) score += 3;
    if (f.k.toLowerCase().includes(q)) score += 2;
    if (f.desc.toLowerCase().includes(q)) score += 1;
    scored.push({ field: f, section, score });
  }
  scored.sort((a, b) => b.score - a.score || a.field.label.localeCompare(b.field.label));
  return scored.slice(0, 30);
}
