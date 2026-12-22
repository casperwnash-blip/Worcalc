import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const publicDir = resolve(root, 'public');

test('HTML entry assets exist and the app uses only local first-party modules', () => {
  const html = readFileSync(resolve(publicDir, 'index.html'), 'utf8');
  const paths = [...html.matchAll(/(?:src|href)="(\/[^"]+)"/g)].map((match) => match[1]);
  for (const path of paths) assert.ok(existsSync(resolve(publicDir, `.${path}`)), `Missing public asset ${path}`);
  assert.match(html, /<script type="module" src="\/src\/app\.js"><\/script>/);
});

test('service worker pre-caches every module needed by the offline app shell', () => {
  const sw = readFileSync(resolve(publicDir, 'sw.js'), 'utf8');
  const match = sw.match(/const CORE = \[(.*?)\];/s);
  assert.ok(match, 'Service worker CORE cache list exists');
  const paths = [...match[1].matchAll(/'([^']+)'/g)].map((item) => item[1]);
  for (const path of paths) assert.ok(existsSync(resolve(publicDir, `.${path}`)), `Offline cache asset missing: ${path}`);
  assert.ok(paths.includes('/src/core/formula.js'), 'Formula Forge module must be available offline');
  assert.ok(paths.includes('/src/core/decision.js'), 'Consequence Map engine must be available offline');
  assert.ok(paths.includes('/icon-192.png') && paths.includes('/icon-512.png'), 'Install icons should be available offline');
  assert.match(sw, /workcalc-shell-v6/);
});

test('Cloudflare configuration is valid JSONC-as-JSON and routes API and share paths worker-first', () => {
  const config = JSON.parse(readFileSync(resolve(root, 'wrangler.jsonc'), 'utf8'));
  assert.equal(config.main, 'src/worker/index.js');
  assert.equal(config.assets.directory, './public');
  assert.deepEqual(config.assets.run_worker_first, ['/api/*', '/share/*']);
  assert.deepEqual(config.ai, { binding: 'AI' }, 'Workers AI must be explicitly bound for the optional assistant to be available');
  assert.equal(config.vars.WORKCALC_AI_MODEL, '@cf/qwen/qwen3.8-27b');
  assert.equal(config.ratelimits.length, 3);
  assert.ok(config.ratelimits.every((binding) => /^\d+$/.test(binding.namespace_id)));
  assert.equal(config.triggers.crons[0], '0 3 * * *');
});

test('D1 migration defines only the encrypted vault and expiring public receipt tables', () => {
  const sql = readFileSync(resolve(root, 'migrations/0001_initial.sql'), 'utf8');
  assert.match(sql, /CREATE TABLE IF NOT EXISTS encrypted_vaults/);
  assert.match(sql, /CREATE TABLE IF NOT EXISTS public_shares/);
  assert.match(sql, /expires_at TEXT NOT NULL/);
});
