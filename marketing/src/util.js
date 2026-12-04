// marketing/src/util.js
// Thin re-export shim over shared/security.js (P0 integration dedupe).
// These were byte-compatible ports of the helpers in MARKETING_ORIGINAL.js;
// the implementations now live in shared/ and are re-exported here under
// the marketing module's exact names/signatures so existing imports
// (events.js, stats.js, klaviyo.js, feeds.js, index.js) are unchanged.
//
// Notes:
//  - `json` is shared jsonResponse (identical headers/status behaviour).
//  - `html` is shared htmlResponse; its content-type is
//    'text/html; charset=utf-8' where the marketing original had
//    'text/html;charset=utf-8' — whitespace-only difference, no behaviour
//    change (both are the same media type per RFC 9110).
//  - `sameOrigin(request, url)` keeps its 2-arg signature; the `url`
//    argument is accepted for compatibility but the origin is derived
//    from request.url (identical result — all callers pass the request URL).
// Do NOT add secrets or behaviour here.

import { originMatches } from '../../shared/security.js';

export {
  esc,
  isAuthorized,
  isBot,
  utcDay,
  jsonResponse as json,
  htmlResponse as html,
} from '../../shared/security.js';

export const sameOrigin = (request, _url) => originMatches(request);
