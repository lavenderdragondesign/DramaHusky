// shared/tokens.js — centralized design tokens (ARCHITECTURE.md).
// Accent/secondary/neon values come from storefront defaults (original line 3).

export const tokens = {
  color: {
    accent: '#9333ea',
    secondary: '#baff39',
    neonPrimary: '#C084FC',
    neonAccent: '#C6FF00',
    neonBody: '#E9D5FF',
    ink: '#24212b',
    inkSoft: '#626268',
    paper: '#ffffff',
    surface: '#f6f6f7',
    darkBg: '#101018',
    darkPanel: '#1d1b29',
    darkBorder: '#302b40',
    banner: '#241733',
    shockwaveDiscount: '#E0A0FF',
    shockwaveGlow: '#B65CFF',
    buttonPurple: '#7029A4',
    buttonLightText: '#6530A8',
  },
  radius: {
    none: 0,
    sm: 4,
    md: 8,
    lg: 12,
    xl: 16,
    pill: 999,
    circle: '50%',
    teardrop: '50% 50% 50% 8%',
  },
  // imageShape -> border-radius (original client() radius map).
  imageShapeRadius: { circle: '50%', rounded: '24px', square: '0', teardrop: '50% 50% 50% 8%', original: '' },
  shadow: {
    sm: '0 1px 3px rgba(0,0,0,.12)',
    md: '0 4px 14px rgba(0,0,0,.16)',
    lg: '0 8px 28px rgba(0,0,0,.22)',
    glow: '0 0 18px rgba(147,51,234,.35)',
    neon: '0 0 24px rgba(198,255,0,.45)',
  },
  spacing: { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 },
  type: {
    // px scale; neon heading/title/body/link sizes are config-driven (14–36 etc.)
    heading: 24,
    title: 22,
    body: 16,
    link: 16,
    small: 13,
    fontStack: "system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif",
    monoStack: "'Source Code Pro', monospace",
    googleFontsSourceCodePro: 'https://fonts.googleapis.com/css2?family=Source+Code+Pro:wght@400;500;600;700&display=swap',
  },
  breakpoints: { mobile: 600, tablet: 720, desktop: 1024, wide: 1600 },
  zIndex: { dock: 800, modal: 2147482000, header: 50 },
  // Perf modes (MUSE_REQUIREMENTS §7): speed / balanced / ultra.
  // speed = fewest effects, ultra = full effects. Defaults are the original
  // per-feature perf* toggles; modes are presets over them (P1 UI).
  perfModes: {
    speed: { perfImages: true, perfFonts: false, perfBeans: false, perfMobile: true, perfDOM: true, perfBackground: true, perfPrefetch: false, perfMetrics: false },
    balanced: { perfImages: true, perfFonts: true, perfBeans: true, perfMobile: true, perfDOM: true, perfBackground: true, perfPrefetch: false, perfMetrics: true },
    ultra: { perfImages: true, perfFonts: true, perfBeans: true, perfMobile: false, perfDOM: false, perfBackground: false, perfPrefetch: true, perfMetrics: true },
  },
  // Countdown tile labels (original banner/countdown).
  countdownLabels: ['DAYS', 'HRS', 'MIN', 'SEC'],
};

export const { color, radius, shadow, spacing, type, breakpoints, perfModes } = tokens;
export default tokens;
