# SEO Studio — P1.5 scaffold (P0)

This directory holds the SEO Studio storage contract only (`schema.js`):
isolated D1 table names (`seo_*`), isolated KV keys (`seo:*`), Monitor-mode
default, Autopilot OFF.

## What is NOT here yet (lands in P1.5)

- Technical crawler (bounded, same-origin public pages only, SSRF-safe,
  excludes checkout/payment/account/auth/admin/private pages)
- Individual + bulk SEO editors (title, description, OG, X card, alt,
  keyword notes, inheritance, original restore, history/undo)
- Search/social preview renderers
- Structured-data (Product/Offer/BreadcrumbList/Organization/WebSite)
  generation — never fabricate reviews, ratings, inventory or prices
- Internal-linking + keyword manager, sitemap/robots monitor, redirect
  manager, feed audit
- Scheduled audit engine (manual/daily/weekly/custom cron, bounded
  incremental batches, persisted progress, pause/resume/cancel)

## Rules the P1.5 build must keep

- SEO storage is isolated from the `engagement` table. Never write to
  engagement history; never overwrite it.
- Deploy in Monitor mode first. Autopilot stays OFF unless explicitly
  enabled, and only for low-risk deterministic rules.
- Canonical, redirects, indexing, robots and sitemap replacement are
  excluded from automatic changes by default.
- Actual data only: no invented rankings, clicks, impressions or volumes.
- Storefront applies validated cached overrides on allowed public routes
  only, via HTMLRewriter; fail open to the original HTML.
