// marketing/src/klaviyo.js
// POST /ldd-marketing/subscribe (+ GET diagnostics on the same path).
//
// Original contract, preserved:
//  - Requires config.email on + same origin, else 403 {error:'Unavailable'}.
//  - Requires KLAVIYO_PRIVATE_KEY + KLAVIYO_LIST_ID, else 503
//    {error:'Email service not configured'}.
//  - Body cap 2000 chars -> 413. consent must be true, email must match
//    /^\S+@\S+\.\S+$/ and be <= 254 chars, honeypot `website` must be empty
//    -> else 400 {error:'Valid email and consent required'}.
//  - SHA-256 hex of the lowercased email; KV `signup:<hash>` (24h TTL)
//    dedupes repeat signups BEFORE calling Klaviyo; an existing key returns
//    {ok:true} without a second API call.
//  - Klaviyo call: POST profile-subscription-bulk-create-jobs, header
//    `Authorization: Klaviyo-API-Key <key>`, revision KLAVIYO_REVISION or
//    '2025-10-15'. Non-ok response -> 502 {error:'Signup service unavailable'}.
//  - On success the dedupe key is written, then {ok:true}.
//
// Security: the private key is server-side only. It is never logged, never
// returned in any response, and never written to KV. Diagnostics (GET
// /subscribe, Bearer ADMIN_TOKEN) report only connection status and the last
// error MESSAGE / status — no secrets, no email addresses.

import { json } from './util.js';

export const KLAVIYO_API_URL = 'https://a.klaviyo.com/api/profile-subscription-bulk-create-jobs/';
export const KLAVIYO_DEFAULT_REVISION = '2025-10-15';
export const DIAGNOSTICS_KEY = 'klaviyo:diagnostics';
export const SIGNUP_TTL_SECONDS = 86400; // 24h
export const MAX_SUBSCRIBE_BYTES = 2000;
export const EMAIL_RE = /^\S+@\S+\.\S+$/;

export async function sha256Hex(text) {
  const digest = await crypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode(text),
  );
  return Array.from(new Uint8Array(digest))
    .map((x) => x.toString(16).padStart(2, '0'))
    .join('');
}

function buildSubscribePayload(email, listId) {
  return {
    data: {
      type: 'profile-subscription-bulk-create-job',
      attributes: {
        profiles: {
          data: [
            {
              type: 'profile',
              attributes: {
                email,
                subscriptions: { email: { marketing: { consent: 'SUBSCRIBED' } } },
              },
            },
          ],
        },
      },
      relationships: { list: { data: { type: 'list', id: listId } } },
    },
  };
}

// Diagnostics state kept in KV (no secrets, no emails). Shape:
// { lastAttemptAt, lastSuccessAt, lastError, lastStatus }
export async function getDiagnostics(env) {
  let stored = {};
  try {
    stored = (await env.MARKETING.get(DIAGNOSTICS_KEY, 'json')) || {};
  } catch {
    stored = {};
  }
  return {
    configured: !!env.KLAVIYO_PRIVATE_KEY,
    listConfigured: !!env.KLAVIYO_LIST_ID,
    revision: env.KLAVIYO_REVISION || KLAVIYO_DEFAULT_REVISION,
    lastAttemptAt: stored.lastAttemptAt || null,
    lastSuccessAt: stored.lastSuccessAt || null,
    lastError: stored.lastError || null,
    lastStatus: stored.lastStatus || null,
  };
}

async function recordDiagnostics(env, patch) {
  try {
    const prev = (await env.MARKETING.get(DIAGNOSTICS_KEY, 'json')) || {};
    await env.MARKETING.put(
      DIAGNOSTICS_KEY,
      JSON.stringify({ ...prev, ...patch }),
    );
  } catch {
    // Diagnostics must never break a signup.
  }
}

// GET /ldd-marketing/subscribe — admin diagnostics (Bearer-gated in index.js).
export async function handleSubscribeDiagnostics(env) {
  return json(await getDiagnostics(env));
}

export async function handleSubscribe(request, env, config, url) {
  if (!config.email || request.headers.get('origin') !== url.origin)
    return json({ error: 'Unavailable' }, 403);
  if (!env.KLAVIYO_PRIVATE_KEY || !env.KLAVIYO_LIST_ID)
    return json({ error: 'Email service not configured' }, 503);

  const raw = await request.text();
  if (raw.length > MAX_SUBSCRIBE_BYTES) return json({ error: 'Too large' }, 413);
  const d = JSON.parse(raw); // throws -> router catch -> 503 (as original)
  const email = String(d.email || '').trim().toLowerCase();
  if (
    d.consent !== true ||
    !EMAIL_RE.test(email) ||
    email.length > 254 ||
    d.website
  )
    return json({ error: 'Valid email and consent required' }, 400);

  const hash = await sha256Hex(email);
  if (await env.MARKETING.get('signup:' + hash)) return json({ ok: true });

  const attemptedAt = new Date().toISOString();
  let res;
  try {
    res = await fetch(KLAVIYO_API_URL, {
      method: 'POST',
      headers: {
        Authorization: 'Klaviyo-API-Key ' + env.KLAVIYO_PRIVATE_KEY,
        revision: env.KLAVIYO_REVISION || KLAVIYO_DEFAULT_REVISION,
        'content-type': 'application/json',
        accept: 'application/json',
      },
      body: JSON.stringify(buildSubscribePayload(email, env.KLAVIYO_LIST_ID)),
    });
  } catch (e) {
    // Klaviyo unreachable: fail gracefully, record the failure, no retry storm.
    await recordDiagnostics(env, {
      lastAttemptAt: attemptedAt,
      lastError: 'fetch failed: ' + (e?.message || 'network error'),
      lastStatus: null,
    });
    return json({ error: 'Signup service unavailable' }, 502);
  }
  if (!res.ok) {
    await recordDiagnostics(env, {
      lastAttemptAt: attemptedAt,
      lastError: 'Klaviyo HTTP ' + res.status,
      lastStatus: res.status,
    });
    return json({ error: 'Signup service unavailable' }, 502);
  }
  await env.MARKETING.put('signup:' + hash, '1', {
    expirationTtl: SIGNUP_TTL_SECONDS,
  });
  await recordDiagnostics(env, {
    lastAttemptAt: attemptedAt,
    lastSuccessAt: attemptedAt,
    lastError: null,
    lastStatus: res.status,
  });
  return json({ ok: true });
}
