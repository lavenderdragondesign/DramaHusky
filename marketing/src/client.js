// marketing/src/client.js
// Storefront client script, served at /ldd-marketing/client.js.
//
// The router serializes this function (`.toString()`) and invokes it with
// the marketing config (products stripped), exactly like the original.
// The function MUST stay fully self-contained: no imports, no module-scope
// references — only browser globals and its `c` argument.
//
// What changed vs the original client (MARKETING ULTRA v1.3.6):
//  - View tracking no longer polls on a 1s setInterval and no longer keeps a
//    `seen` set. Views fire on load + on history navigation (pushState /
//    replaceState patched + popstate). A revisit to a product page now counts
//    as a new view; the old seen-set suppressed repeat views per page load.
//  - Events are BATCHED: a queue flushes via navigator.sendBeacon where
//    available (fallback: fetch + keepalive), on a 1s debounce and
//    immediately on visibilitychange (hidden) / pagehide. Each event carries
//    a client-generated idempotency `key` so a retried flush cannot
//    double-count server-side. This replaces one fetch per event.
//  - Counters' VISUAL rendering moved to the storefront (workstream A).
//    This client does NOT inject title/size CSS, does NOT render counters
//    into the DOM, does NOT rescan every 2s and does NOT observe the DOM.
//    It only records events and exposes a data API (window.__dhMarketing)
//    the storefront reads counts from.
//  - window.__lddTrack is kept as a compatibility alias for the storefront's
//    favorites/share clients, which call it directly.
//
// What is preserved verbatim from the original:
//  - Allowed paths: /, /products/*, /collections/* (single segment each).
//  - Referral tracking via utm_source / document.referrer (same-origin
//    referrer is ignored); cart_click on buttons whose text is exactly
//    "Add to Cart" (case-insensitive); exit-intent popup on mouseout with
//    clientY <= 0; exit history localStorage key `lddm-exit-history-v1`
//    with exitMax/exitDays caps and sessionStorage `lddm-exit` once-per-
//    session guard; email popup after `delay` seconds with sessionStorage
//    `lddm-email` guard; popup markup/styles/copy; Beans image
//    /__ldd/beans.gif (PNG on reduced motion); exit event kinds
//    exit_view / exit_click / exit_dismiss; signup tracked after a
//    successful /subscribe.

export function marketingClient(c) {
  if (
    !/^\/(?:$|products(?:\/[^/]+)?\/?$|collections(?:\/[^/]+)?\/?$)/.test(
      location.pathname,
    ) ||
    window.__dhMarketing
  )
    return;

  var active = false;

  function allowed() {
    return /^\/(?:$|products(?:\/[^/]+)?\/?$|collections(?:\/[^/]+)?\/?$)/.test(
      location.pathname,
    );
  }

  // True while a native dialog / cart drawer / modal is visibly open.
  // Popups must never fight the cart, checkout or search modal.
  function blocked() {
    return !!Array.from(
      document.querySelectorAll(
        'dialog[open],[role=dialog],[aria-modal=true],[data-cart],[class*=cart-drawer i]',
      ),
    ).find(function (n) {
      return (
        n.getClientRects().length &&
        getComputedStyle(n).visibility !== 'hidden'
      );
    });
  }

  function product() {
    return /^\/products\/[^/]+\/?$/.test(location.pathname)
      ? location.pathname
      : '/';
  }

  // ---- Batched event queue (replaces one fetch per event) ----
  var queue = [];
  var flushTimer = null;

  function newKey() {
    try {
      if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
    } catch (e) {}
    return (
      'dh-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10)
    );
  }

  function flush() {
    if (!queue.length) return;
    if (flushTimer) {
      clearTimeout(flushTimer);
      flushTimer = null;
    }
    var batch = queue;
    queue = [];
    var body =
      batch.length === 1 ? JSON.stringify(batch[0]) : JSON.stringify({ events: batch });
    var sent = false;
    try {
      if (navigator.sendBeacon) {
        sent = navigator.sendBeacon(
          '/ldd-marketing/event',
          new Blob([body], { type: 'application/json' }),
        );
      }
    } catch (e) {
      sent = false;
    }
    if (!sent) {
      fetch('/ldd-marketing/event', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: body,
        keepalive: true,
      })
        .then(function (r) {
          if (r.ok) window.dispatchEvent(new Event('ldd-count-update'));
        })
        .catch(function () {
          // Non-critical analytics: a failed flush is dropped, never retried
          // in a loop (a retry would risk double-counting without a key —
          // keys are per-event, so a future flush of the same event is safe,
          // but we do not requeue here to keep behaviour predictable).
        });
    } else {
      // Beacon queued for delivery; let the storefront refresh its counts.
      window.dispatchEvent(new Event('ldd-count-update'));
    }
  }

  function scheduleFlush() {
    if (flushTimer) return;
    flushTimer = setTimeout(function () {
      flushTimer = null;
      flush();
    }, 1000);
  }

  document.addEventListener('visibilitychange', function () {
    if (document.hidden) flush();
  });
  window.addEventListener('pagehide', flush);

  function track(kind, p, platform) {
    if (!c.analytics || !allowed()) return;
    queue.push({
      kind: kind,
      product: p || product(),
      platform: platform || 'other',
      key: newKey(),
    });
    scheduleFlush();
  }

  // ---- Counts data API (storefront renders the visuals) ----
  var countsCache = {};
  var countsFetchedAt = 0;
  var countsKey = '';
  function getCounts(paths) {
    var list = (paths || []).slice(0, 40);
    var key = list.join('|');
    var now = Date.now();
    if (key === countsKey && now - countsFetchedAt < 15000) {
      return Promise.resolve(countsCache);
    }
    var q = new URLSearchParams();
    list.forEach(function (p) {
      q.append('p', p);
    });
    return fetch('/ldd-marketing/counts?' + q)
      .then(function (r) {
        if (!r.ok) throw new Error('counts unavailable');
        return r.json();
      })
      .then(function (data) {
        countsCache = data;
        countsKey = key;
        countsFetchedAt = Date.now();
        return data;
      })
      .catch(function () {
        return countsCache;
      });
  }

  window.__dhMarketing = {
    version: '1.8.0',
    track: track,
    getCounts: getCounts,
    flush: flush,
    get lastCounts() {
      return countsCache;
    },
  };
  // Compatibility alias: the storefront favorites/share clients call this.
  window.__lddTrack = track;

  if (c.analytics) {
    // View tracking: initial load + history navigation. No polling, no
    // `seen` set — every navigation to a product page records a view.
    var lastPath = location.pathname;
    var initialProduct = product();
    if (initialProduct !== '/') track('view', initialProduct);
    var checkView = function () {
      if (location.pathname === lastPath) return;
      lastPath = location.pathname;
      var p = product();
      if (p !== '/') track('view', p);
    };
    try {
      var _pushState = history.pushState.bind(history);
      history.pushState = function () {
        _pushState.apply(history, arguments);
        checkView();
      };
      var _replaceState = history.replaceState.bind(history);
      history.replaceState = function () {
        _replaceState.apply(history, arguments);
        checkView();
      };
    } catch (e) {}
    window.addEventListener('popstate', checkView);

    // Referral: once per page load, from utm_source or the referrer.
    // A same-origin referrer is not a referral.
    if (document.referrer || new URLSearchParams(location.search).has('utm_source')) {
      var source =
        new URLSearchParams(location.search).get('utm_source') || 'other';
      try {
        if (
          !new URLSearchParams(location.search).has('utm_source') &&
          new URL(document.referrer).origin === location.origin
        )
          source = '';
      } catch (e) {}
      if (source) track('referral', product(), source.toLowerCase());
    }

    // Add to Cart clicks (capture phase, exact button text match).
    document.addEventListener(
      'click',
      function (e) {
        var b = e.target.closest && e.target.closest('button');
        if (b && /^add to cart$/i.test(b.textContent.trim()) && product() !== '/')
          track('cart_click');
      },
      true,
    );
  }

  // ---- Exit-intent popup (unchanged behaviour; keys preserved) ----
  function showExit() {
    if (active || blocked() || !allowed() || document.hidden) return;
    var now = Date.now(),
      key = 'lddm-exit-history-v1',
      history;
    try {
      if (sessionStorage.getItem('lddm-exit')) return;
      history = JSON.parse(localStorage.getItem(key) || '[]');
      if (!Array.isArray(history)) return;
      history = history.filter(function (t) {
        return typeof t === 'number' && t <= now && t > now - c.exitDays * 86400000;
      });
      if (history.length >= c.exitMax) return;
      localStorage.setItem(key, JSON.stringify(history.concat([now])));
      sessionStorage.setItem('lddm-exit', '1');
    } catch (e) {
      return;
    }
    active = true;
    var host = document.createElement('div');
    host.style.cssText =
      'position:fixed;right:16px;bottom:24px;width:min(370px,calc(100vw - 32px));z-index:2147482000;pointer-events:none';
    var shadow = host.attachShadow({ mode: 'open' });
    shadow.innerHTML =
      '<style>*{box-sizing:border-box}section{pointer-events:auto;display:flex;align-items:center;gap:12px;background:#21172d;color:#fff;border:1px solid #8050ad;border-radius:14px;padding:14px;box-shadow:0 5px 22px #0005;font:14px system-ui;position:relative;transition:transform .25s,opacity .25s;transform:translateX(110%);opacity:0}section.open{transform:none;opacity:1}img{object-fit:contain;flex-shrink:0}div{min-width:0;flex:1;padding-right:14px}strong{display:block;color:#e9d5ff;font-size:15px}p{margin:6px 0 10px;line-height:1.4}a{display:inline-block;background:#7029a4;color:white;padding:8px 12px;border-radius:7px;text-decoration:none;font-weight:600}button{position:absolute;right:5px;top:5px;border:0;background:none;color:#c6ff00;font-size:22px;cursor:pointer;line-height:1;padding:5px}@media(prefers-reduced-motion:reduce){section{transition:none}}</style>' +
      '<section aria-label="New arrivals"><img alt="Beans"><div><strong></strong><p></p><a></a></div><button aria-label="Dismiss">×</button></section>';
    var panel = shadow.querySelector('section'),
      img = shadow.querySelector('img'),
      link = shadow.querySelector('a');
    img.width = c.beansSize;
    img.src = matchMedia('(prefers-reduced-motion: reduce)').matches
      ? '/__ldd/beans.png'
      : '/__ldd/beans.gif';
    img.onerror = function () {
      if (!img.src.endsWith('/beans.png')) img.src = '/__ldd/beans.png';
      else img.hidden = true;
    };
    shadow.querySelector('strong').textContent = c.headline;
    shadow.querySelector('p').textContent = c.message;
    link.href = c.target;
    link.textContent = c.cta;
    var dock = document.querySelector('#ldd-v2')?.shadowRoot?.querySelector('.dock'),
      previous = dock?.style.getPropertyValue('visibility'),
      priority = dock?.style.getPropertyPriority('visibility');
    if (dock) dock.style.setProperty('visibility', 'hidden', 'important');
    var done = false;
    function close(immediate) {
      if (done) return;
      done = true;
      clearTimeout(timeout);
      clearInterval(watch);
      document.removeEventListener('keydown', keyHandler);
      panel.classList.remove('open');
      if (dock) {
        if (previous) dock.style.setProperty('visibility', previous, priority);
        else dock.style.removeProperty('visibility');
      }
      if (immediate) {
        host.remove();
        active = false;
      } else
        setTimeout(function () {
          host.remove();
          active = false;
        }, 260);
    }
    function keyHandler(e) {
      if (e.key === 'Escape') close();
    }
    shadow.querySelector('button').onclick = function () {
      track('exit_dismiss');
      close();
    };
    link.onclick = function () {
      track('exit_click');
      close();
    };
    document.body.append(host);
    track('exit_view');
    requestAnimationFrame(function () {
      requestAnimationFrame(function () {
        if (!done) panel.classList.add('open');
      });
    });
    var timeout = setTimeout(close, c.exitSeconds * 1000),
      watch = setInterval(function () {
        if (blocked() || !allowed()) close(true);
      }, 150);
    document.addEventListener('keydown', keyHandler);
  }

  // ---- Email popup (unchanged behaviour) ----
  function show(kind) {
    if (kind === 'exit') return showExit();
    if (active || blocked() || sessionStorage.getItem('lddm-' + kind)) return;
    active = true;
    sessionStorage.setItem('lddm-' + kind, '1');
    var host = document.createElement('div');
    host.style.cssText =
      'position:fixed;inset:0;z-index:2147483000;display:grid;place-items:center;background:#0009';
    var s = host.attachShadow({ mode: 'open' });
    s.innerHTML =
      '<style>*{box-sizing:border-box}section{width:min(92vw,440px);background:#21132e;color:white;padding:28px;border-radius:20px;text-align:center;font:16px system-ui;position:relative}h2{color:#c084fc}button,a.cta{display:block;background:#c6ff00;color:#171717;padding:13px;border:0;border-radius:9px;font-weight:bold;text-decoration:none;width:100%;cursor:pointer}button.close{position:absolute;right:8px;top:8px;width:auto;background:none;color:white}input[type=email]{width:100%;padding:12px;margin:10px 0}label{display:block;text-align:left;margin:12px 0}a{color:#c084fc}</style>' +
      '<section role="dialog" aria-modal="true" aria-label="DramaHusky promotion"><button class="close" aria-label="Close">✕</button><img src="/__ldd/beans.png" width="95" alt="Beans"><h2></h2><p></p><div id="action"></div></section>';
    var close = function () {
        clearInterval(timer);
        host.remove();
        active = false;
        document.removeEventListener('keydown', key);
      },
      key = function (e) {
        if (e.key === 'Escape') close();
      };
    s.querySelector('.close').onclick = close;
    s.querySelector('h2').textContent = kind === 'exit' ? c.headline : c.emailHeadline;
    s.querySelector('p').textContent = kind === 'exit' ? c.message : c.emailMessage;
    var a = s.querySelector('#action');
    if (kind === 'exit') {
      var link = document.createElement('a');
      link.className = 'cta';
      link.href = c.target;
      link.textContent = c.cta;
      a.append(link);
    } else {
      a.innerHTML =
        '<form><input type="email" required placeholder="Email address" aria-label="Email address"><label><input type="checkbox" required> I agree to receive marketing emails.</label><a>Privacy policy</a><button>JOIN THE PACK</button><p role="status"></p></form>';
      a.querySelector('a').href = c.privacy;
      a.querySelector('form').onsubmit = function (e) {
        e.preventDefault();
        var b = a.querySelector('button'),
          status = a.querySelector('[role=status]');
        b.disabled = true;
        fetch('/ldd-marketing/subscribe', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            email: a.querySelector('input').value,
            consent: a.querySelector('[type=checkbox]').checked,
          }),
        })
          .then(function (r) {
            if (!r.ok) throw new Error();
            track('signup');
            status.textContent = 'Thanks! Check your inbox for any confirmation.';
            setTimeout(close, 3000);
          })
          .catch(function () {
            status.textContent = 'Signup unavailable. Please try again.';
            b.disabled = false;
          });
      };
    }
    document.body.append(host);
    s.querySelector('.close').focus();
    document.addEventListener('keydown', key);
    var timer = setInterval(function () {
      if (blocked()) close();
    }, 300);
  }

  if (c.exit)
    document.addEventListener('mouseout', function (e) {
      if (!e.relatedTarget && e.clientY <= 0) show('exit');
    });
  if (c.email) setTimeout(function () {
    show('email');
  }, c.delay * 1000);
}
