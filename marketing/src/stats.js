// marketing/src/stats.js
// /stats aggregations + /counts + CSV export.
//
// /stats preserves the original response shape:
//   { totals: [{kind, count}], products: [{product, kind, platform, count}] }
// with the original `days` semantics (0 = lifetime; days=1 = today UTC;
// capped at 365; window starts (days-1) days ago).
// Extensions (all optional, backward-compatible):
//   ?product=/products/<slug>  filter both queries to one product
//   ?kind=<kind>               filter the products query to one kind
//   ?byDay=1                   add byDay: [{day, kind, count}] (trends)
//   ?format=csv                return the products rows as text/csv instead
//
// /counts preserves the original contract exactly: GET only, requires
// enabled + analytics + publicCounters + safe-mode off + D1; up to 40
// `p` params; kinds view/favorite_add/favorite_remove/share; favorite is
// the NET value max(0, favorite_add - favorite_remove); only the keys the
// showViews/showShares/showFavorites toggles allow are returned.

import { json, utcDay } from './util.js';
import { EVENT_KINDS } from './events.js';

const COUNT_PATH_RE = /^\/products\/[a-zA-Z0-9._%~-]{1,250}\/?$/;
const COUNT_KINDS = ['view', 'favorite_add', 'favorite_remove', 'share'];
const MAX_COUNT_PRODUCTS = 40;
const MAX_STATS_ROWS = 200;

function sinceDate(days) {
  const n = Number(days) || 0;
  const since = n ? Date.now() - (Math.min(n, 365) - 1) * 86400000 : 0;
  return new Date(since).toISOString().slice(0, 10);
}

// Minimal CSV: quote fields containing , " or newline; CRLF rows.
export function toCsv(rows, columns) {
  const q = (v) => {
    const s = String(v ?? '');
    return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  };
  const lines = [columns.join(',')];
  for (const r of rows) lines.push(columns.map((c) => q(r[c])).join(','));
  return lines.join('\r\n') + '\r\n';
}

export async function handleStats(env, url) {
  if (!env.ANALYTICS) return json({ error: 'D1 binding missing' }, 503);
  const days = url.searchParams.get('days');
  const since = sinceDate(days);
  const product = url.searchParams.get('product');
  const kind = url.searchParams.get('kind');
  const validProduct =
    typeof product === 'string' && COUNT_PATH_RE.test(product)
      ? product.replace(/\/$/, '')
      : null;
  const validKind = EVENT_KINDS.includes(kind) ? kind : null;

  const totals = await env.ANALYTICS.prepare(
    'SELECT kind, SUM(n) AS count FROM engagement WHERE day>=? GROUP BY kind',
  )
    .bind(since)
    .all();

  let productsSql =
    'SELECT product,kind,platform,SUM(n) AS count FROM engagement WHERE day>=?';
  const productArgs = [since];
  if (validProduct) {
    productsSql += ' AND product=?';
    productArgs.push(validProduct);
  }
  if (validKind) {
    productsSql += ' AND kind=?';
    productArgs.push(validKind);
  }
  productsSql += ' GROUP BY product,kind,platform ORDER BY count DESC LIMIT 200';
  const products = await env.ANALYTICS.prepare(productsSql)
    .bind(...productArgs)
    .all();

  const out = { totals: totals.results, products: products.results };

  if (url.searchParams.get('byDay') === '1') {
    const byDay = await env.ANALYTICS.prepare(
      'SELECT day, kind, SUM(n) AS count FROM engagement WHERE day>=? ' +
        'GROUP BY day, kind ORDER BY day ASC LIMIT 1000',
    )
      .bind(since)
      .all();
    out.byDay = byDay.results;
  }

  if (url.searchParams.get('format') === 'csv') {
    const csv = toCsv(products.results, ['product', 'kind', 'platform', 'count']);
    return new Response(csv, {
      headers: {
        'content-type': 'text/csv;charset=utf-8',
        'content-disposition': 'attachment; filename="dramahusky-engagement.csv"',
        'cache-control': 'no-store',
      },
    });
  }

  return json(out);
}

export async function handleCounts(env, config, url) {
  const safeMode = env.MARKETING_SAFE_MODE === '1';
  if (
    !config.enabled ||
    !config.analytics ||
    !config.publicCounters ||
    safeMode ||
    !env.ANALYTICS
  )
    return json({}, 503);

  const paths = [
    ...new Set(
      url.searchParams
        .getAll('p')
        .filter((x) => COUNT_PATH_RE.test(x))
        .map((x) => x.replace(/\/$/, '')),
    ),
  ].slice(0, MAX_COUNT_PRODUCTS);
  if (!paths.length) return json({});

  const rows = await env.ANALYTICS.prepare(
    'SELECT product,kind,SUM(n) AS n FROM engagement WHERE product IN (' +
      paths.map(() => '?').join(',') +
      ') AND kind IN (?,?,?,?) GROUP BY product,kind',
  )
    .bind(...paths, ...COUNT_KINDS)
    .all();

  const out = Object.fromEntries(
    paths.map((x) => [x, { view: 0, share: 0, favorite_add: 0, favorite_remove: 0 }]),
  );
  for (const row of rows.results) out[row.product][row.kind] = Number(row.n) || 0;
  for (const x of paths) {
    const a = out[x];
    out[x] = {
      ...(config.showViews ? { view: a.view } : {}),
      ...(config.showShares ? { share: a.share } : {}),
      ...(config.showFavorites
        ? { favorite: Math.max(0, a.favorite_add - a.favorite_remove) }
        : {}),
    };
  }
  return json(out);
}
