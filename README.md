# DramaHusky Studio v1.8

Rebuild of the DramaHusky storefront + marketing platform (Cloudflare Workers) with full feature parity, modular code, a unified DramaHusky Studio admin, and an API-free SEO Studio.

- Live site: https://dramahusky.com
- Branch: `studio-v1.8-dev` (development only — `main` is untouched until acceptance tests pass and Pete approves cutover)
- Original Workers are preserved byte-for-byte as immutable local backups in the project workspace; they are not committed here.
- No secrets, customer data, or private configuration in this repository. Credentials live in Cloudflare secrets.

## Layout

- `assets/` — beans, banners, fonts, icons, animations (versioned, public)
- `storefront/` — Storefront Worker: components, styles, scripts
- `marketing/` — Marketing Worker: engagement, campaigns, seo, feeds, scheduled-jobs
- `admin/` — DramaHusky Studio admin: design-studio, typography, appearance, animations, campaigns, live-preview, analytics, seo-studio
- `shared/` — shared schemas, components, design tokens
- `config/` — configuration (no secrets)
- `tests/` — parity, functional, performance, SEO and View Cart acceptance tests
- `docs/` — architecture, deployment, migration and rollback docs
