// storefront/src/clients/beans.js — Beans dock (mascot) + extra nav + footer credit.
// Ported from the main client() in STOREFRONT_ORIGINAL.js lines 5830–5957
// (dock/shadow host, Beans mascot, extra pages nav, footer credit, image
// shape/glow, Source Code Pro font handling). The other client() features
// live in their own modules: banner.js, welcome.js, back-top.js, search.js,
// favorites.js, share.js, grid.js, perf.js.
//
// Behaviour preserved:
// - Shadow host #ldd-v2 (open shadow DOM), hidden until ready.
// - Beans GIF <-> PNG swap: animated GIF while visible, static PNG when the
//   page is hidden or perfBeans + reduced motion (wake() timer).
// - Idle timer (beansIdleSeconds, 15–180) + speech bubble
//   (beansBubbleSeconds, 2–30) cycling config.quotes.
// - beansLeft / beansBottom / beansSize positioning; beansMobile gate.
// - Extra nav #ldd-extra-pages (FAQ/Shipping/Blog) injected into the header.
// - Footer credit: "Customizations made with ♥ by Andrea" appended after
//   the copyright line.
// - Image shape radius map: circle 50%, rounded 24px, square 0,
//   teardrop 50% 50% 50% 8%; imageGlow box-shadow with config.accent.
// - Source Code Pro: preconnect (perfFonts) + stylesheet + .ldd-source-code
//   font rule when sourceCodeFont is on.
// - Legacy keys deleted on load: ldd-shop-recent, ldd-shop-v2-recent,
//   ldd-shop-v1-recent. (ldd-history write is DEAD — not ported.)

export function beansClient(c) {
  if (window.__dhBeans) return;
  window.__dhBeans = true;
  try { for (const k of ['ldd-shop-recent', 'ldd-shop-v2-recent', 'ldd-shop-v1-recent']) localStorage.removeItem(k); } catch { /* ignore */ }
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const allowed = () => /^\/(?:$|products(?:\/[^/]+)?\/?$|collections(?:\/[^/]+)?\/?$|(?:about|contact)\/?$)/.test(location.pathname);
  const blocked = () => {
    if (!allowed()) return true;
    return [...document.querySelectorAll('[role="dialog"],dialog[open],[aria-modal="true"],[aria-label="Your Cart"],[data-testid="cart-drawer"]')].some(n => {
      const r = n.getBoundingClientRect(), s = getComputedStyle(n);
      return r.width > 0 && r.height > 0 && r.right > 0 && r.left < innerWidth && s.visibility !== 'hidden' && s.display !== 'none' && n.getAttribute('aria-hidden') !== 'true';
    });
  };
  // Fonts: preconnect + Source Code Pro (original lines 5838–5840).
  if (c.perfFonts) for (const href of ['https://fonts.googleapis.com', 'https://fonts.gstatic.com']) {
    const l = document.createElement('link'); l.rel = 'preconnect'; l.href = href;
    if (href.includes('gstatic')) l.crossOrigin = 'anonymous';
    document.head.append(l);
  }
  const fontLink = document.createElement('link');
  fontLink.rel = 'stylesheet';
  fontLink.href = 'https://fonts.googleapis.com/css2?family=Source+Code+Pro:wght@400;500;600;700&display=swap';
  document.head.append(fontLink);
  if (c.sourceCodeFont) {
    document.documentElement.classList.add('ldd-source-code');
    const fontCSS = document.createElement('style');
    fontCSS.textContent = `html.ldd-source-code body,html.ldd-source-code body :is(h1,h2,h3,h4,h5,h6,p,a,span,label,button,input,select,textarea,li,small,strong):not(svg *,[class*="icon"],[class*="icon"] *){font-family:'Source Code Pro',monospace!important}`;
    document.head.append(fontCSS);
  }
  // Image shape / glow (original line 5847).
  const imageCSS = document.createElement('style');
  const radius = { circle: '50%', rounded: '24px', square: '0', teardrop: '50% 50% 50% 8%' }[c.imageShape];
  imageCSS.textContent = 'img[data-ldd-v2-image]{' + (radius ? 'border-radius:' + radius + '!important;' : '') + (c.imageShape === 'circle' ? 'aspect-ratio:1/1!important;object-fit:cover!important;width:100%!important;height:auto!important;' : '') + (c.imageGlow ? 'box-shadow:0 0 18px ' + c.accent + '55!important;' : '') + '}';
  document.head.append(imageCSS);
  if (c.nativeIcons) document.documentElement.classList.add('ldd-native-icons');

  // Extra pages nav (original lines 5848–5850).
  const extraNav = document.createElement('span');
  extraNav.id = 'ldd-extra-pages';
  extraNav.setAttribute('aria-label', 'Store information');
  for (const [name, path] of [['FAQ', '/faq'], ['Shipping', '/shipping'], ['Blog', '/blog']]) {
    const a = document.createElement('a');
    a.textContent = name; a.href = path;
    if (location.pathname === path) a.setAttribute('aria-current', 'page');
    extraNav.append(a);
  }

  // Shadow host + dock.
  const host = document.createElement('div');
  host.id = 'ldd-v2';
  host.hidden = true;
  document.body.append(host);
  const root = host.attachShadow({ mode: 'open' });
  const style = document.createElement('style');
  style.textContent = `:host{font:14px system-ui;color:#f4efff;--a:${c.accent};--b:${c.secondary}}[hidden]{display:none!important}*{box-sizing:border-box}button{font:inherit;cursor:pointer}.dock{position:fixed;${c.beansLeft ? 'left' : 'right'}:16px;bottom:${c.beansBottom}px;z-index:800;width:min(320px,calc(100vw - 32px));display:flex;flex-direction:column;align-items:${c.beansLeft ? 'flex-start' : 'flex-end'};pointer-events:none}.dock>*{pointer-events:auto}.bubble{background:#faf7ff;color:#241733;padding:12px 16px;border:1px solid #b69ad9;border-radius:24px;max-width:260px;margin-bottom:8px;box-shadow:0 4px 16px rgba(0,0,0,.25)}.beans{width:${c.beansSize}px;max-width:45vw;height:auto;cursor:pointer;border:0;background:none;padding:0}.beans img{width:100%;height:auto;display:block}`;
  if (c.sourceCodeFont) style.textContent += `:host{font-family:'Source Code Pro',monospace}`;
  if (c.perfMobile) style.textContent += '@media(max-width:600px){.bubble{box-shadow:none;animation:none}}';
  root.append(style);

  const dock = document.createElement('div');
  dock.className = 'dock';
  const bubble = document.createElement('div');
  bubble.className = 'bubble';
  bubble.hidden = true;
  const beansBtn = document.createElement('button');
  beansBtn.className = 'beans';
  beansBtn.type = 'button';
  beansBtn.setAttribute('aria-label', 'Beans, the DramaHusky mascot');
  const im = document.createElement('img');
  im.alt = 'Beans the husky';
  im.src = '/__ldd/beans.gif';
  beansBtn.append(im);
  dock.append(bubble, beansBtn);
  root.append(dock);
  host.hidden = false;

  let timer, hideTimer, fadeTimer;
  function wake() {
    clearTimeout(timer);
    const src = (reduced || (c.perfBeans && document.hidden)) ? '/__ldd/beans.png' : '/__ldd/beans.gif';
    if (!im.src.endsWith(src)) im.src = src;
    timer = setTimeout(() => { im.src = '/__ldd/beans.png'; }, (c.beansIdleSeconds || 45) * 1000);
  }
  function speak(text) {
    if (blocked()) return;
    clearTimeout(hideTimer); clearTimeout(fadeTimer);
    bubble.textContent = text;
    bubble.hidden = false;
    hideTimer = setTimeout(() => { bubble.hidden = true; }, (c.beansBubbleSeconds || 7) * 1000);
  }
  beansBtn.addEventListener('click', () => { wake(); speak(c.quotes || 'I shed, therefore I am.'); });
  document.addEventListener('visibilitychange', wake);
  // Replay (Animation Studio): restart the idle timer so the dock's
  // animated art replays alongside the CSS entrances the animation
  // client restarts on the same event.
  document.addEventListener('dh:replay-animations', wake);
  // Mobile gate: hide the dock on small screens unless beansMobile is on.
  const mobile = () => matchMedia('(max-width:600px)').matches && !c.beansMobile;
  function sync() {
    const stop = blocked() || !c.beans || mobile();
    host.hidden = stop;
    extraNav.hidden = stop;
    if (!stop) wake();
  }
  // Place extra nav in the header (original effects()).
  function placeNav() {
    if (extraNav.isConnected) return;
    const header = document.querySelector('header,[role="banner"]');
    const scope = header || document.body;
    const nav = scope.querySelector('nav') || scope;
    nav.append(extraNav);
  }
  placeNav();
  footerCredit();
  function footerCredit() {
    const candidates = [...document.querySelectorAll('footer,[role="contentinfo"],p,div,small,span')];
    const copyright = candidates.filter(n => n.id !== 'ldd-custom-credit' && !n.closest('#ldd-v2') && /©|copyright/i.test(n.textContent) && /all rights reserved/i.test(n.textContent) && n.textContent.length < 180)
      .sort((a, b) => a.textContent.length - b.textContent.length)
      .find(n => !Array.from(n.children).some(ch => /all rights reserved/i.test(ch.textContent)));
    if (!copyright) return;
    if (document.getElementById('ldd-custom-credit')) return;
    const credit = document.createElement('p');
    credit.id = 'ldd-custom-credit';
    credit.textContent = 'Customizations made with ♥ by Andrea';
    copyright.after(credit);
  }
  let pending = false;
  function schedule() {
    if (!pending) {
      pending = true;
      (c.perfDOM ? fn => setTimeout(fn, 100) : requestAnimationFrame)(() => { pending = false; sync(); placeNav(); footerCredit(); });
    }
  }
  new MutationObserver(schedule).observe(document.body, { childList: true, subtree: true });
  addEventListener('popstate', schedule);
  sync();
  // Expose for welcome/banner modules sharing the dock state.
  window.__dhBeansState = { speak, wake, blocked, sync };
}

export default beansClient;
