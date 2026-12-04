// storefront/src/config.js — KV SETTINGS load/save.
// Keys: `config` (live) + `config:backup` (last-known-good), per ARCHITECTURE.md.
// Versioned in-memory cache; safe mode bypasses enhancement (never the config
// itself — admin still needs to read settings to turn safe mode off).

import { normalize, storefrontDefaults } from '../../shared/config-schema.js';
import { normalizeCart } from '../../shared/cart-schema.js';

export const CONFIG_KEY = 'config';
export const CONFIG_BACKUP_KEY = 'config:backup';

let cached = null;
let cachedAt = 0;
let cachedVersion = 0;
const CACHE_TTL_MS = 60_000;

export function isSafeMode(env) { return env?.LDD_SAFE_MODE === '1'; }

export function clearConfigCache() { cached = null; cachedAt = 0; }

export function configVersion() { return cachedVersion; }

// Load + normalize. On KV failure, fall back to the in-memory cache, then to
// the last-known-good backup, then to defaults with enabled=false (original
// line 2 catch behaviour: `catch { c.enabled = false }`).
export async function loadConfig(env) {
  if (cached && Date.now() - cachedAt < CACHE_TTL_MS) return cached;
  let raw = null;
  try { raw = env?.SETTINGS ? await env.SETTINGS.get(CONFIG_KEY, 'json') : null; } catch { raw = null; }
  let c;
  if (raw == null) {
    try {
      const backup = env?.SETTINGS ? await env.SETTINGS.get(CONFIG_BACKUP_KEY, 'json') : null;
      c = backup != null ? normalize(backup) : { ...storefrontDefaults, enabled: false };
    } catch { c = { ...storefrontDefaults, enabled: false }; }
  } else {
    c = normalize(raw);
  }
  c.cart = normalizeCart(c);
  cached = c; cachedAt = Date.now(); cachedVersion += 1;
  return c;
}

export async function saveConfig(env, input) {
  const c = normalize(input);
  c.cart = normalizeCart(input);
  if (!env?.SETTINGS) throw new Error('KV binding missing');
  // Keep the previous live config as last-known-good before overwriting.
  try {
    const prev = await env.SETTINGS.get(CONFIG_KEY);
    if (prev) await env.SETTINGS.put(CONFIG_BACKUP_KEY, prev);
  } catch { /* backup failure must not block the save */ }
  await env.SETTINGS.put(CONFIG_KEY, JSON.stringify(c));
  cached = c; cachedAt = Date.now(); cachedVersion += 1;
  return c;
}

export async function restoreBackup(env) {
  if (!env?.SETTINGS) throw new Error('KV binding missing');
  const backup = await env.SETTINGS.get(CONFIG_BACKUP_KEY, 'json');
  if (backup == null) throw new Error('No backup config');
  const c = normalize(backup);
  c.cart = normalizeCart(backup);
  await env.SETTINGS.put(CONFIG_KEY, JSON.stringify(c));
  cached = c; cachedAt = Date.now(); cachedVersion += 1;
  return c;
}
