// tests/unit/size-chart-route.mjs — route test for /assets/size-chart/*.
// Run from the repo root AFTER building the storefront bundle:
//   cd storefront && npm run build && node ../tests/unit/size-chart-route.mjs
// No dependencies; plain node. Exercises the real built worker (dist/worker.js)
// with a stubbed origin fetch, so no network and no live state are touched.
// Covers: GET 302 to the versioned GitHub-raw URL (both files), HEAD 200 +
// headers, unknown filename 404 (allowlist, no open redirect), safe-mode
// parity with the Beans aliases (still served), Beans alias unchanged, and
// non-GET falling through to the origin passthrough.
import worker from '../../storefront/dist/worker.js';
import { SIZE_CHART_URLS } from '../../storefront/src/assets.js';

const ORIGIN = 'https://dramahusky.com';
let failures = 0;
let originCalls = 0;

// Stub origin fetch: the passthrough gate must reach it, nothing else may.
const realFetch = globalThis.fetch;
globalThis.fetch = async (input) => {
  originCalls += 1;
  return new Response('origin-passthrough', { status: 200, headers: { 'content-type': 'text/html' } });
};

function check(name, cond, extra = '') {
  if (cond) console.log(`PASS ${name}`);
  else { failures += 1; console.log(`FAIL ${name}${extra ? ` — ${extra}` : ''}`); }
}

async function req(path, { method = 'GET', env = {} } = {}) {
  return worker.fetch(new Request(ORIGIN + path, { method }), env, {});
}

const inUrl = '/assets/size-chart/gildan-5000-in.webp';
const cmUrl = '/assets/size-chart/gildan-5000-cm.webp';

// 1. GET in -> 302 to the versioned raw URL.
let r = await req(inUrl);
check('GET in -> 302', r.status === 302, `got ${r.status}`);
check('GET in -> Location is versioned raw URL', r.headers.get('location') === SIZE_CHART_URLS.in, `got ${r.headers.get('location')}`);

// 2. GET cm -> 302 to the versioned raw URL.
r = await req(cmUrl);
check('GET cm -> 302', r.status === 302, `got ${r.status}`);
check('GET cm -> Location is versioned raw URL', r.headers.get('location') === SIZE_CHART_URLS.cm, `got ${r.headers.get('location')}`);

// 3. HEAD in -> 200, webp headers, empty body.
r = await req(inUrl, { method: 'HEAD' });
check('HEAD in -> 200', r.status === 200, `got ${r.status}`);
check('HEAD in -> content-type image/webp', r.headers.get('content-type') === 'image/webp', `got ${r.headers.get('content-type')}`);
check('HEAD in -> cache-control public, max-age=86400', r.headers.get('cache-control') === 'public, max-age=86400', `got ${r.headers.get('cache-control')}`);
check('HEAD in -> nosniff', r.headers.get('x-content-type-options') === 'nosniff', `got ${r.headers.get('x-content-type-options')}`);
check('HEAD in -> empty body', (await r.text()) === '');

// 4. Unknown filename under the prefix -> 404, not a redirect.
r = await req('/assets/size-chart/evil.webp');
check('GET unknown filename -> 404', r.status === 404, `got ${r.status}`);
check('GET unknown filename -> no Location', r.headers.get('location') === null);
r = await req('/assets/size-chart/');
check('GET bare prefix -> 404', r.status === 404, `got ${r.status}`);
r = await req('/assets/size-chart/gildan-5000-in.png');
check('GET wrong extension -> 404', r.status === 404, `got ${r.status}`);

// 5. Query strings do not affect routing.
r = await req(inUrl + '?v=1');
check('GET in with query -> 302', r.status === 302, `got ${r.status}`);

// 6. Safe mode: asset still served (Beans parity — safe mode only bypasses
// enhancement, and the dialog is never injected in safe mode anyway).
const before = originCalls;
r = await req(inUrl, { env: { LDD_SAFE_MODE: '1' } });
check('GET in in safe mode -> 302', r.status === 302, `got ${r.status}`);
check('safe-mode request did not hit origin', originCalls === before);

// 7. Beans alias unchanged by this change.
r = await req('/__ldd/beans.gif');
check('GET Beans gif -> 302', r.status === 302, `got ${r.status}`);
check('GET Beans gif -> Location is Beans raw URL', (r.headers.get('location') || '').endsWith('/beans.gif'), `got ${r.headers.get('location')}`);

// 8. Non-GET falls through to the origin passthrough (not intercepted).
const callsBeforePost = originCalls;
r = await req(inUrl, { method: 'POST' });
check('POST size-chart -> passthrough to origin', r.status === 200 && (await r.text()) === 'origin-passthrough', `got ${r.status}`);
check('POST reached origin fetch', originCalls === callsBeforePost + 1);

globalThis.fetch = realFetch;
console.log(failures === 0 ? `\nALL PASS (${originCalls} origin calls, all expected)` : `\n${failures} FAILURES`);
process.exit(failures === 0 ? 0 : 1);
