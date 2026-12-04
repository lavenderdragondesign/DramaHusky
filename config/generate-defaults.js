// config/generate-defaults.js — generate config/*.defaults.json from
// shared/config-schema.js. Run: `node config/generate-defaults.js`
// (from the repo root). Never hand-edit the JSON files.

import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { storefrontDefaults, marketingDefaults, normalize, normalizeMarketing } from '../shared/config-schema.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const storefront = normalize({ ...storefrontDefaults });
const marketing = normalizeMarketing({ ...marketingDefaults });
writeFileSync(join(root, 'config', 'storefront.defaults.json'), JSON.stringify(storefront, null, 2) + '\n');
writeFileSync(join(root, 'config', 'marketing.defaults.json'), JSON.stringify(marketing, null, 2) + '\n');
console.log(`storefront: ${Object.keys(storefront).length} keys -> config/storefront.defaults.json`);
console.log(`marketing: ${Object.keys(marketing).length} keys -> config/marketing.defaults.json`);
