// marketing/src/events.js
// Event ingestion for POST /ldd-marketing/event.
//
// METRIC SEMANTICS (preserved from the original — do not relabel):
//  - `favorite` counts are NET event actions: favorite_add minus
//    favorite_remove. They are NOT unique people, NOT verified favorites.
//    A user who favorites, unfavorites and re-favorites adds +1 net.
//  - `share` counts a recorded share CLICK / share intent (the share dialog
//    or button was opened). It is NOT a confirmed post on any platform.
//  - `view` counts recorded product-page views (one per navigation to a
//    product page in the new client; the original counted one per product
//    per page load via a `seen` set).
//  - `referral` records the utm_source / referrer seen on landing.
//  - `signup` is recorded by the client only after /subscribe returns ok.
//  - `cart_click`, `exit_view` / `exit_click` / `exit_dismiss` are raw
//    interaction counts.
//
// NEW IN P0 (not in the original — the original did plain upsert n+1 with no
// dedupe, so retries and double-sends inflated counts):
//  - Server-side idempotency. A client may send an Idempotency-Key header
//    (single events via fetch) or a `key` field inside the event object
//    (batched events via navigator.sendBeacon, which cannot set headers).
//    The key is stored in KV as `idem:<key>` with a 24h TTL holding the
//    original {status, body}. A repeat key returns the original result
//    WITHOUT re-running the D1 upsert, so it cannot double-count.
//    Keys are validated (8-128 chars, [A-Za-z0-9_-]); invalid keys are
//    ignored, not rejected — the event is still recorded.
//  - Batched ingestion: the body may be {events: [...]} (max 20 events).
//    Each event is validated independently; invalid ones are skipped and
//    reported. Single-event bodies keep the exact original contract.
//
// D1 upsert (original SQL, unchanged):
//   INSERT INTO engagement(day,product,kind,platform,n) VALUES(?,?,?,?,1)
//   ON CONFLICT(day,product,kind,platform) DO UPDATE SET n=n+1

import { json, isBot, sameOrigin, utcDay } from './util.js';

// The 10 original event kinds. NOTE: the P0 brief lists exit_show /
// exit_close / exit_cta — those names do NOT exist in the original source.
// The original client records exit_view / exit_click / exit_dismiss and the
// original /event + admin stats use the same three. Preserved verbatim.
export const EVENT_KINDS = [
  'view',
  'share',
  'favorite_add',
  'favorite_remove',
  'cart_click',
  'exit_view',
  'exit_click',
  'exit_dismiss',
  'referral',
  'signup',
];

export const PLATFORMS = ['facebook', 'pinterest', 'x', 'instagram', 'link', 'other', 'direct'];

// Product path validation (original): a product path or the site root ''.
// The stored value strips a trailing slash; '' becomes '/'.
export const PRODUCT_RE = /^\/(?:products\/[a-zA-Z0-9._%~-]{1,250}\/?|)$/;

export const IDEM_TTL_SECONDS = 86400; // 24h
export const IDEM_KEY_RE = /^[A-Za-z0-9][A-Za-z0-9_-]{7,127}$/;
export const MAX_BATCH_EVENTS = 20;
// Original single-event body cap (raw.length > 1000 -> 413). Batches get a
// higher cap so a batch of small events fits: 20 x ~1000 chars.
export const MAX_EVENT_BYTES = 1000;
export const MAX_BATCH_BYTES = 20000;

export function normalizePlatform(p) {
  return PLATFORMS.includes(p) ? p : 'other';
}

function cleanProduct(p) {
  return p.replace(/\/$/, '') || '/';
}

// Validate one decoded event object. Returns {event} or {error}.
export function validateEvent(d) {
  if (!d || typeof d !== 'object') return { error: 'bad event' };
  if (!EVENT_KINDS.includes(d.kind)) return { error: 'bad kind' };
  if (typeof d.product !== 'string' || !PRODUCT_RE.test(d.product))
    return { error: 'bad product' };
  const key =
    typeof d.key === 'string' && IDEM_KEY_RE.test(d.key) ? d.key : null;
  return {
    event: {
      kind: d.kind,
      product: cleanProduct(d.product),
      platform: normalizePlatform(d.platform),
      key,
    },
  };
}

export async function getIdempotentResult(env, key) {
  if (!key) return null;
  try {
    const raw = await env.MARKETING.get('idem:' + key, 'json');
    if (raw && typeof raw.status === 'number' && raw.body !== undefined)
      return raw;
  } catch {
    // KV read failure must not block ingestion; treat as "not seen".
  }
  return null;
}

export async function storeIdempotentResult(env, key, status, body) {
  if (!key) return;
  try {
    await env.MARKETING.put('idem:' + key, JSON.stringify({ status, body }), {
      expirationTtl: IDEM_TTL_SECONDS,
    });
  } catch {
    // Dedupe storage is best-effort; the event was already counted.
  }
}

export async function recordEvent(env, event) {
  const day = utcDay();
  await env.ANALYTICS.prepare(
    'INSERT INTO engagement(day,product,kind,platform,n) VALUES(?,?,?,?,1) ' +
      'ON CONFLICT(day,product,kind,platform) DO UPDATE SET n=n+1',
  )
    .bind(day, event.product, event.kind, event.platform)
    .run();
}

// POST /ldd-marketing/event — full route handler.
// Request-level gates (original, in order): enabled/analytics/safe-mode/D1/
// origin -> 403 {}; bot UA -> 400 {}; body too large -> 413 {}.
export async function handleEvent(request, env, config, url) {
  const safeMode = env.MARKETING_SAFE_MODE === '1';
  if (
    !config.enabled ||
    !config.analytics ||
    safeMode ||
    !env.ANALYTICS ||
    !sameOrigin(request, url)
  )
    return json({}, 403);
  if (isBot(request)) return json({}, 400);

  const raw = await request.text();
  if (raw.length > MAX_BATCH_BYTES) return json({}, 413);
  const d = JSON.parse(raw); // throws -> router catch -> 503 (as original)
  const headerKey = request.headers.get('idempotency-key');
  const singleKey =
    typeof headerKey === 'string' && IDEM_KEY_RE.test(headerKey) ? headerKey : null;

  // --- Batched body: {events: [...]} (new in P0; sendBeacon clients) ---
  if (d && typeof d === 'object' && Array.isArray(d.events)) {
    const list = d.events.slice(0, MAX_BATCH_EVENTS);
    let accepted = 0;
    let duplicates = 0;
    let skipped = 0;
    for (const item of list) {
      const { event, error } = validateEvent(item);
      if (error) {
        skipped++;
        continue;
      }
      if (event.key) {
        const prior = await getIdempotentResult(env, event.key);
        if (prior) {
          duplicates++;
          continue;
        }
      }
      await recordEvent(env, event);
      accepted++;
      if (event.key)
        await storeIdempotentResult(env, event.key, 200, { ok: true });
    }
    if (accepted === 0 && skipped > 0 && duplicates === 0) return json({}, 400);
    return json({ ok: true, accepted, duplicates, skipped });
  }

  // --- Single event (original contract) ---
  if (raw.length > MAX_EVENT_BYTES) return json({}, 413);
  if (singleKey) {
    const prior = await getIdempotentResult(env, singleKey);
    if (prior) return json(prior.body, prior.status); // no double-count
  }
  const { event, error } = validateEvent(d);
  if (error) return json({}, 400);
  const key = singleKey || event.key;
  if (key && key !== singleKey) {
    const prior = await getIdempotentResult(env, key);
    if (prior) return json(prior.body, prior.status);
  }
  await recordEvent(env, event);
  if (key) await storeIdempotentResult(env, key, 200, { ok: true });
  return json({ ok: true });
}
