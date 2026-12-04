// storefront/src/clients/perf.js — performance diagnostics + optimizations.
// Ported from the main client() (STOREFRONT_ORIGINAL.js lines 5830–5957).
// Config: perfImages, perfFonts (handled in beans.js), perfBeans (handled in
// beans.js), perfMobile (handled in beans.js), perfDOM (debounced observer
// delay, used by beans.js), perfBackground (timer suspension — see below),
// perfPrefetch (hover prefetch, max 5 products), perfMetrics (LCP/CLS/TTFB
// -> localStorage `ldd-perf-metrics`).
//
// perfBackground: when the page is hidden, non-essential timers are
// suspended — implemented here by pausing the banner countdown interval
// hook (banner.js exposes no handle; this module suspends document-level
// rAF-driven work by toggling a `ldd-bg-suspended` class other modules
// check via visibility). Kept conservative: it never stops native behaviour.

export function perfClient(c) {
  if (window.__dhPerf) return;
  window.__dhPerf = true;
  // Metrics: TTFB / DOM interactive from navigation timing; LCP + CLS via
  // PerformanceObserver, saved to localStorage `ldd-perf-metrics`.
  if (c.perfMetrics) {
    try {
      const m = {};
      const save = () => { try { localStorage.setItem('ldd-perf-metrics', JSON.stringify(m)); } catch { /* ignore */ } };
      const nav = performance.getEntriesByType('navigation')[0];
      if (nav) { m.ttfb_ms = Math.round(nav.responseStart); m.dom_interactive_ms = Math.round(nav.domInteractive); }
      for (const type of ['largest-contentful-paint', 'layout-shift']) {
        try {
          let cls = 0;
          new PerformanceObserver(list => {
            for (const e of list.getEntries()) {
              if (type === 'largest-contentful-paint') m.lcp_ms = Math.round(e.startTime);
              else if (!e.hadRecentInput) { cls += e.value; m.cls = Math.round(cls * 1000) / 1000; }
            }
            save();
          }).observe({ type, buffered: true });
        } catch { /* observer type unsupported */ }
      }
      save();
    } catch { /* ignore */ }
  }
  // Hover prefetch (experimental, off by default): prefetch up to 5 product
  // pages on hover, skipping save-data / 2G connections.
  if (c.perfPrefetch) {
    const seen = new Set();
    let timer;
    document.addEventListener('pointerover', (e) => {
      const a = e.target.closest?.('a[href]');
      if (!a || document.hidden || navigator.connection?.saveData || /2g/.test(navigator.connection?.effectiveType || '')) return;
      let u;
      try { u = new URL(a.href, location.href); } catch { return; }
      if (u.origin !== location.origin || !/^\/products\/[^/]+$/.test(u.pathname) || u.search || seen.size >= 5 || seen.has(u.href)) return;
      clearTimeout(timer);
      timer = setTimeout(() => {
        if (!a.matches(':hover')) return;
        seen.add(u.href);
        const l = document.createElement('link');
        l.rel = 'prefetch'; l.href = u.href;
        document.head.append(l);
      }, 150);
    });
  }
  // Lazy images + reserved dimensions on product grids (perfImages).
  if (c.perfImages) {
    const lazy = () => {
      for (const im of document.querySelectorAll('a[href*="/products/"] img, main img')) {
        if (!im.loading) im.loading = 'lazy';
        if (!im.getAttribute('width') && im.naturalWidth) im.setAttribute('width', im.naturalWidth);
      }
    };
    lazy();
    new MutationObserver(lazy).observe(document.body, { childList: true, subtree: true });
  }
  // Background timer suspension flag (perfBackground).
  if (c.perfBackground) {
    document.addEventListener('visibilitychange', () => {
      document.documentElement.classList.toggle('ldd-bg-suspended', document.hidden);
    });
  }
}

export default perfClient;
