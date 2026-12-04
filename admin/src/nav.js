// admin/src/nav.js — navigation model for the unified DramaHusky Studio admin.
//
// 16 sections in 5 expandable groups (MUSE_REQUIREMENTS §4 + master prompt
// §8). `kind` decides how a section renders:
//   'dashboard'  — real dashboard (dashboard.js)
//   'settings'   — real settings controls from schema-meta.js; `studio`
//                  names the visual studio that will own this area in P1-B
//   'placeholder'— navigable stub; the studio that fills it is named in
//                  `studio` and described in `coming`
//   'analytics'  — real totals from /ldd-marketing/stats (no invented data)
//   'klaviyo'    — real connection status from /ldd-marketing/subscribe
//   'assets'     — real asset list (versioned URLs from storefront assets.js)
//   'system'     — settings + tools (backups, presets, restore-original)

export const SECTIONS = {
  dashboard: {
    id: 'dashboard', label: 'Dashboard', icon: 'dashboard', kind: 'dashboard',
    desc: 'Worker health, deployed versions, the active campaign, and quick actions. Everything here is live data — nothing is made up.',
  },
  'live-design': {
    id: 'live-design', label: 'Live Design Studio', icon: 'design', kind: 'placeholder', studio: 'live-design',
    desc: 'A resizable split-pane preview of the real storefront with click-to-edit, draft changes, and explicit publish.',
    coming: 'P1-B — Live Design Studio (full-site preview, click-to-edit, draft/publish).',
    bullets: [
      'Desktop / tablet / mobile viewport presets and fullscreen',
      'Homepage, collections, product detail, recommendations and extra pages',
      'Click-to-edit mapping, instant draft updates, animation replay',
      'Original / published / draft comparison, undo/redo, explicit publish',
      'Preview is isolated — no analytics, cart, signup or marketing events',
    ],
    related: [{ label: 'Appearance settings', section: 'appearance' }, { label: 'Typography settings', section: 'typography' }],
  },
  appearance: {
    id: 'appearance', label: 'Appearance', icon: 'appearance', kind: 'settings', settingsSection: 'appearance', studio: 'appearance',
    desc: 'Colors, button style, image shapes, and the site theme. Changes are drafts until you save.',
    coming: 'P1-B — Appearance Studio adds the visual editor: shape selectors, surface presets, gradients, and a live preview of every component.',
  },
  typography: {
    id: 'typography', label: 'Typography', icon: 'type', kind: 'settings', settingsSection: 'typography', studio: 'typography',
    desc: 'Text sizes for headings, titles, body copy, links, and the campaign headline.',
    coming: 'P1-B — Typography Studio adds the full Google Fonts catalog (search, compare, favorites), section and component overrides, and a live preview.',
  },
  animations: {
    id: 'animations', label: 'Animations', icon: 'sparkles', kind: 'settings', settingsSection: 'animations', studio: 'animations',
    desc: 'Entrance and glow effects that exist today. Every effect respects reduced-motion settings in the browser.',
    coming: 'P1-B — Animation Studio adds graphical controls for effect, direction, duration, easing, intensity and stagger, with previews.',
  },
  campaigns: {
    id: 'campaigns', label: 'Campaigns', icon: 'megaphone', kind: 'settings', settingsSection: 'campaigns', studio: 'campaigns',
    desc: 'The announcement banner, sale countdown, campaign copy, and Shockwave sale badges. Saving a countdown with a past deadline is refused.',
    coming: 'P1-B — Campaign Studio adds the visual banner editor, seasonal presets, and the immersive 2.5D/3D Beans banner.',
  },
  beans: {
    id: 'beans', label: 'Beans', icon: 'beans', kind: 'settings', settingsSection: 'beans', studio: 'beans',
    desc: 'The Beans mascot: size, position, idle behavior, and what he says.',
    coming: 'P1-B — Beans artwork controls (layered art, reactions, speech-bubble styling) join this section.',
  },
  shopping: {
    id: 'shopping', label: 'Shopping Experience', icon: 'shoppingBag', kind: 'settings', settingsSection: 'shopping',
    desc: 'How shoppers browse and buy: sticky purchase bar, spotlight, search, grid, badges, dark mode, the View Cart button, and the extra pages.',
  },
  'favorites-sharing': {
    id: 'favorites-sharing', label: 'Favorites and Sharing', icon: 'heart', kind: 'settings', settingsSection: 'favorites',
    desc: 'Favorites, the share panel, and the public listing counters (views, favorites, shares). Counts are real recorded events — never seeded.',
  },
  marketing: {
    id: 'marketing', label: 'Marketing', icon: 'marketing', kind: 'settings', settingsSection: 'marketing',
    desc: 'Popups, engagement tracking, and the organic catalog feed. The marketing worker runs separately — if it fails, shopping keeps working.',
  },
  klaviyo: {
    id: 'klaviyo', label: 'Klaviyo', icon: 'mail', kind: 'klaviyo',
    desc: 'Email signup connection status and diagnostics. The admin never sends campaigns or activates flows.',
  },
  seo: {
    id: 'seo', label: 'SEO Studio', icon: 'search', kind: 'placeholder', studio: 'seo',
    desc: 'Rule-based SEO health, metadata editing, search previews, and scheduled audits — no paid SEO services, no external APIs.',
    coming: 'P1.5 — SEO Studio (Monitor mode by default; Autopilot stays off unless explicitly enabled).',
    bullets: [
      'Internal health score, coverage, missing/duplicate metadata, broken links',
      'Individual and bulk SEO editors with history and rollback',
      'Google-style desktop/mobile search previews and social previews',
      'Technical crawler, sitemap/robots monitor, redirect manager, feed audit',
    ],
    related: [{ label: 'Marketing settings', section: 'marketing' }],
  },
  analytics: {
    id: 'analytics', label: 'Analytics', icon: 'barChart', kind: 'analytics',
    desc: 'Real engagement totals from the marketing worker (D1). Favorite counts are net add-minus-remove events, not unique people.',
  },
  assets: {
    id: 'assets', label: 'Assets', icon: 'image', kind: 'assets',
    desc: 'The versioned brand assets this build serves: Beans artwork and the size-chart images.',
  },
  performance: {
    id: 'performance', label: 'Performance', icon: 'gauge', kind: 'settings', settingsSection: 'performance',
    desc: 'Speed / Balanced / Ultra presets and the individual performance toggles behind them. Safe defaults; nothing here touches checkout.',
  },
  system: {
    id: 'system', label: 'System and Backups', icon: 'database', kind: 'system',
    desc: 'Master switch, safe mode, configuration backups, presets, and restore-original. The worker keeps the previous live config as last-known-good on every save.',
  },
};

export const NAV_GROUPS = [
  { id: 'overview', label: 'Overview', sections: ['dashboard'] },
  { id: 'design', label: 'Design Studio', sections: ['live-design', 'appearance', 'typography', 'animations', 'campaigns', 'beans'] },
  { id: 'store', label: 'Store', sections: ['shopping', 'favorites-sharing'] },
  { id: 'growth', label: 'Growth', sections: ['marketing', 'klaviyo', 'seo', 'analytics'] },
  { id: 'manage', label: 'Manage', sections: ['assets', 'performance', 'system'] },
];

export const SECTION_IDS = NAV_GROUPS.flatMap((g) => g.sections);

export function sectionById(id) {
  return SECTIONS[id] || null;
}

export function groupOfSection(id) {
  return NAV_GROUPS.find((g) => g.sections.includes(id)) || null;
}
