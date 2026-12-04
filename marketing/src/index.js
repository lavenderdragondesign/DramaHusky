// marketing/src/index.js
// Marketing Worker fetch router — DramaHusky Studio v1.8 (P0).
//
// Routes under /ldd-marketing (same contracts as MARKETING_ORIGINAL.js):
//   GET  /ldd-marketing               admin page (unauthenticated page;
//                                     data endpoints are Bearer-gated)
//   GET  /ldd-marketing/settings      config (Bearer ADMIN_TOKEN)
//   PUT  /ldd-marketing/settings      save config (Bearer + same origin,
//                                     1 MB cap)
//   GET  /ldd-marketing/stats         D1 aggregations (Bearer ADMIN_TOKEN)
//   GET  /ldd-marketing/counts        public counters data (gated: enabled
//                                     + analytics + publicCounters + safe
//                                     mode off + D1 present)
//   POST /ldd-marketing/event         engagement ingestion (10 kinds,
//                                     bot filter, origin check, NEW server-
//                                     side idempotency — see events.js)
//   GET  /ldd-marketing/client.js     storefront client script (empty when
//                                     safe mode or disabled)
//   GET  /ldd-marketing/subscribe     Klaviyo diagnostics (Bearer)
//   POST /ldd-marketing/subscribe     email signup (Klaviyo)
//   GET  /ldd-marketing/feed.xml      RSS catalog feed (config.organic)
//   GET  /ldd-marketing/discover      HTML catalog gallery (config.organic)
//
// Order of checks mirrors the original: admin -> settings -> stats ->
// counts -> event -> client.js -> disabled/safe-mode gate -> subscribe ->
// feed.xml -> discover -> 404. Any unexpected throw becomes
// 503 {error:'Service unavailable'} (original catch-all).
//
// MARKETING_SAFE_MODE='1' bypasses enhancements: /client.js serves an empty
// script and all post-gate routes return 503 {error:'Disabled'}.
// Marketing failure must never block shopping — the storefront treats a
// failed /client.js or /counts as "no marketing".

import { json, html, isAuthorized, sameOrigin } from './util.js';
import { loadConfig, saveConfig, MAX_CONFIG_BYTES } from './config.js';
import { handleEvent } from './events.js';
import { handleStats, handleCounts } from './stats.js';
import { handleSubscribe, handleSubscribeDiagnostics } from './klaviyo.js';
import { handleFeed, handleDiscover } from './feeds.js';
import { adminPage } from './admin.js';
import { marketingClient } from './client.js';

const ROOT = '/ldd-marketing';

export default {
  async fetch(request, env, ctx) {
    try {
      const url = new URL(request.url);
      const p = url.pathname;
      const auth = isAuthorized(request, env);
      const config = await loadConfig(env);
      const safeMode = env.MARKETING_SAFE_MODE === '1';

      if (p === ROOT || p === ROOT + '/') return html(adminPage);

      if (p === ROOT + '/settings') {
        if (!auth) return json({ error: 'Unauthorized' }, 401);
        if (request.method === 'GET') return json(config);
        if (request.method === 'PUT' && sameOrigin(request, url)) {
          const raw = await request.text();
          if (raw.length > MAX_CONFIG_BYTES) return json({ error: 'Too large' }, 413);
          const next = await saveConfig(env, JSON.parse(raw));
          return json(next);
        }
        return json({}, 405);
      }

      if (p === ROOT + '/stats') {
        if (!auth) return json({ error: 'Unauthorized' }, 401);
        return handleStats(env, url);
      }

      if (p === ROOT + '/counts' && request.method === 'GET') {
        return handleCounts(env, config, url);
      }

      if (p === ROOT + '/event' && request.method === 'POST') {
        return handleEvent(request, env, config, url);
      }

      if (p === ROOT + '/client.js') {
        const script =
          safeMode || !config.enabled
            ? ''
            : `(${marketingClient.toString()})(${JSON.stringify({
                ...config,
                products: [],
              }).replace(/</g, '\\u003c')})`;
        return new Response(script, {
          headers: {
            'content-type': 'application/javascript',
            'cache-control': 'no-store',
            'x-content-type-options': 'nosniff',
          },
        });
      }

      // Disabled / safe-mode gate (original position: after client.js).
      if (safeMode || !config.enabled) return json({ error: 'Disabled' }, 503);

      if (p === ROOT + '/subscribe') {
        // GET is a P0 addition: Klaviyo diagnostics for the admin page.
        if (request.method === 'GET') {
          if (!auth) return json({ error: 'Unauthorized' }, 401);
          return handleSubscribeDiagnostics(env);
        }
        if (request.method === 'POST') {
          return handleSubscribe(request, env, config, url);
        }
        // Any other method falls through to the 404 below (as original).
      } else if (config.organic && p === ROOT + '/feed.xml') {
        return handleFeed(config, url);
      } else if (config.organic && p === ROOT + '/discover') {
        return handleDiscover(config);
      }

      return json({ error: 'Not found' }, 404);
    } catch {
      return json({ error: 'Service unavailable' }, 503);
    }
  },
};
