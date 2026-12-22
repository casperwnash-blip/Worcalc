import test from 'node:test';
import assert from 'node:assert/strict';
import worker from '../src/worker/index.js';

const request = (path, options = {}) => new Request(`https://workcalc.example${path}`, options);

function limiter(success = true) {
  const keys = [];
  return { keys, async limit(input) { keys.push(input.key); return { success }; } };
}

test('health endpoint exposes deployment capabilities and security headers', async () => {
  const response = await worker.fetch(request('/api/health'), {
    WORKCALC_VERSION: 'test-version',
    WRITE_LIMITER: limiter(), SHARE_READ_LIMITER: limiter(), AI_LIMITER: limiter()
  });
  assert.equal(response.status, 200);
  const body = await response.json();
  assert.equal(body.version, 'test-version');
  assert.equal(body.rateLimitsConfigured, true);
  assert.equal(body.databaseConfigured, false);
  assert.equal(response.headers.get('x-content-type-options'), 'nosniff');
  assert.match(response.headers.get('content-security-policy'), /frame-ancestors 'none'/);
});

test('config endpoint keeps local-first mode available without optional services', async () => {
  const response = await worker.fetch(request('/api/config'), {});
  const body = await response.json();
  assert.equal(response.status, 200);
  assert.equal(body.features.localFirst, true);
  assert.equal(body.features.encryptedCloudVault, false);
  assert.equal(body.features.aiAssistant, false);
});

test('config endpoint advertises AI only when both the AI and rate-limit bindings exist', async () => {
  const ai = { async run() { return { response: '{"message":"ok","route":"tools","extracted":{}}' }; } };
  const enabled = await worker.fetch(request('/api/config'), { AI: ai, AI_LIMITER: limiter(true) });
  assert.equal((await enabled.json()).features.aiAssistant, true);
  const missingLimiter = await worker.fetch(request('/api/config'), { AI: ai });
  assert.equal((await missingLimiter.json()).features.aiAssistant, false);
});

test('cross-origin writes are rejected', async () => {
  const response = await worker.fetch(request('/api/v1/shares', {
    method: 'POST',
    headers: { origin: 'https://attacker.example', 'content-type': 'application/json' },
    body: JSON.stringify({ title: 'Test', summary: 'Test' })
  }), { WRITE_LIMITER: limiter() });
  assert.equal(response.status, 403);
});

test('write endpoints fail closed when the rate-limit binding is missing', async () => {
  const response = await worker.fetch(request('/api/v1/vaults', {
    method: 'POST',
    headers: { authorization: `Bearer ${'a'.repeat(43)}`, 'content-type': 'application/json' },
    body: JSON.stringify({ vaultId: 'b'.repeat(24), payload: { version: 1, iv: 'c'.repeat(16), ciphertext: 'd'.repeat(32) } })
  }), {});
  assert.equal(response.status, 503);
  assert.match((await response.json()).error, /rate-limit binding/i);
});

test('rate-limited write endpoints return 429 before database access', async () => {
  const writeLimiter = limiter(false);
  const response = await worker.fetch(request('/api/v1/shares', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ title: 'Test', summary: 'Test' })
  }), { WRITE_LIMITER: writeLimiter });
  assert.equal(response.status, 429);
  assert.equal(writeLimiter.keys.length, 1);
});

test('database-backed endpoints report an explicit setup error without D1', async () => {
  const response = await worker.fetch(request('/api/v1/shares', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ title: 'Test', summary: 'Test' })
  }), { WRITE_LIMITER: limiter(true) });
  assert.equal(response.status, 503);
  assert.match((await response.json()).error, /D1 database binding/i);
});

test('share URLs are routed through a non-indexable redirect', async () => {
  const response = await worker.fetch(request('/share/abcdefghijklmnop'), {});
  assert.equal(response.status, 302);
  assert.equal(response.headers.get('location'), 'https://workcalc.example/?share=abcdefghijklmnop');
  assert.equal(response.headers.get('x-robots-tag'), 'noindex, nofollow');
});

test('static requests are delegated to the assets binding', async () => {
  const response = await worker.fetch(request('/'), {
    ASSETS: { async fetch() { return new Response('WorkCalc static shell', { headers: { 'content-type': 'text/plain' } }); } }
  });
  assert.equal(response.status, 200);
  assert.equal(await response.text(), 'WorkCalc static shell');
  assert.equal(response.headers.get('x-frame-options'), 'DENY');
});


test('assistant fails honestly when the optional AI binding is absent', async () => {
  const response = await worker.fetch(request('/api/v1/assistant', {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ question: 'Compare two job offers.' })
  }), { AI_LIMITER: limiter(true) });
  assert.equal(response.status, 503);
  assert.match((await response.json()).error, /AI binding is not enabled/i);
});

test('optional AI assistant constrains model output to known routes and safe explicit fields', async () => {
  let receivedModel = '';
  const response = await worker.fetch(request('/api/v1/assistant', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ question: 'I need a loan calculator for 25,000 at 4.5 percent.' })
  }), {
    AI_LIMITER: limiter(true),
    WORKCALC_AI_MODEL: 'test-model',
    AI: { async run(model) {
      receivedModel = model;
      return { response: JSON.stringify({
        message: 'Opening the loan calculator.',
        route: 'calc/loan',
        extracted: { principal: '25000', rate: 4.5, period: 'month', currency: 'EGP', isAdmin: true, years: '9999999999999999', formula: 'alert(1)' }
      }) };
    } }
  });
  assert.equal(response.status, 200);
  assert.equal(receivedModel, 'test-model');
  const body = await response.json();
  assert.equal(body.route, 'calc/loan');
  assert.deepEqual(body.extracted, { principal: 25000, rate: 4.5, period: 'month', currency: 'EGP' });
});

test('optional AI assistant accepts the Consequence Map route', async () => {
  const response = await worker.fetch(request('/api/v1/assistant', {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ question: 'Should I choose between two paths?' })
  }), { AI_LIMITER: limiter(true), AI: { async run() { return { response: JSON.stringify({ message: 'Let us map the trade-offs.', route: 'consequence-map', extracted: {} }) }; } } });
  assert.equal(response.status, 200);
  assert.equal((await response.json()).route, 'consequence-map');
});

test('optional AI assistant safely falls back when the model returns invalid JSON', async () => {
  const response = await worker.fetch(request('/api/v1/assistant', {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ question: 'Help me calculate something.' })
  }), { AI_LIMITER: limiter(true), AI: { async run() { return { response: 'not-json' }; } } });
  assert.equal(response.status, 502);
  assert.match((await response.json()).error, /could not be interpreted/i);
});

class MemoryD1 {
  constructor() { this.vaults = new Map(); this.shares = new Map(); }
  prepare(sql) {
    return { bind: (...values) => ({
      run: async () => this.run(sql, values),
      first: async () => this.first(sql, values)
    }) };
  }
  async run(sql, v) {
    if (sql.startsWith('INSERT INTO encrypted_vaults')) {
      if (this.vaults.has(v[0])) throw new Error('duplicate key');
      this.vaults.set(v[0], { vault_id: v[0], token_hash: v[1], payload: v[2], revision: 1, created_at: v[3], updated_at: v[4] });
      return { meta: { changes: 1 } };
    }
    if (sql.startsWith('UPDATE encrypted_vaults')) {
      const row = this.vaults.get(v[2]);
      if (!row || row.revision !== v[3]) return { meta: { changes: 0 } };
      row.payload = v[0]; row.updated_at = v[1]; row.revision++;
      return { meta: { changes: 1 } };
    }
    if (sql.startsWith('DELETE FROM encrypted_vaults')) return { meta: { changes: this.vaults.delete(v[0]) ? 1 : 0 } };
    if (sql.startsWith('INSERT INTO public_shares')) {
      this.shares.set(v[0], { slug: v[0], payload: v[1], created_at: v[2], expires_at: v[3], view_count: 0 });
      return { meta: { changes: 1 } };
    }
    if (sql.startsWith('UPDATE public_shares')) {
      const row = this.shares.get(v[0]); if (row) row.view_count++;
      return { meta: { changes: row ? 1 : 0 } };
    }
    if (sql.startsWith('DELETE FROM public_shares')) return { meta: { changes: this.shares.delete(v[0]) ? 1 : 0 } };
    return { meta: { changes: 0 } };
  }
  async first(sql, v) {
    if (sql.startsWith('SELECT vault_id')) { const row = this.vaults.get(v[0]); return row ? { ...row } : null; }
    if (sql.startsWith('SELECT payload, expires_at')) { const row = this.shares.get(v[0]); return row ? { ...row } : null; }
    return null;
  }
}

test('encrypted vault lifecycle creates, authenticates, revision-checks, updates and deletes', async () => {
  const DB = new MemoryD1(); const secret = 'a'.repeat(43); const vaultId = 'b'.repeat(24);
  const payload = { version: 1, iv: 'c'.repeat(16), ciphertext: 'd'.repeat(32) };
  const env = { DB, WRITE_LIMITER: limiter(true), SHARE_READ_LIMITER: limiter(true) };
  const created = await worker.fetch(request('/api/v1/vaults', {
    method: 'POST', headers: { authorization: `Bearer ${secret}`, 'content-type': 'application/json' },
    body: JSON.stringify({ vaultId, payload })
  }), env);
  assert.equal(created.status, 201);
  assert.equal((await created.json()).revision, 1);

  const unauthorized = await worker.fetch(request(`/api/v1/vaults/${vaultId}`, {
    headers: { authorization: `Bearer ${'z'.repeat(43)}` }
  }), env);
  assert.equal(unauthorized.status, 401);

  const fetched = await worker.fetch(request(`/api/v1/vaults/${vaultId}`, {
    headers: { authorization: `Bearer ${secret}` }
  }), env);
  assert.equal(fetched.status, 200);
  assert.deepEqual((await fetched.json()).payload, payload);

  const conflict = await worker.fetch(request(`/api/v1/vaults/${vaultId}`, {
    method: 'PUT', headers: { authorization: `Bearer ${secret}`, 'content-type': 'application/json' },
    body: JSON.stringify({ revision: 0, payload })
  }), env);
  assert.equal(conflict.status, 409);

  const updated = await worker.fetch(request(`/api/v1/vaults/${vaultId}`, {
    method: 'PUT', headers: { authorization: `Bearer ${secret}`, 'content-type': 'application/json' },
    body: JSON.stringify({ revision: 1, payload: { ...payload, ciphertext: 'e'.repeat(32) } })
  }), env);
  assert.equal(updated.status, 200);
  assert.equal((await updated.json()).revision, 2);

  const deleted = await worker.fetch(request(`/api/v1/vaults/${vaultId}`, {
    method: 'DELETE', headers: { authorization: `Bearer ${secret}` }
  }), env);
  assert.equal(deleted.status, 200);
  assert.equal(DB.vaults.has(vaultId), false);
});

test('public receipts are sanitized, retrievable and counted', async () => {
  const DB = new MemoryD1(); const env = { DB, WRITE_LIMITER: limiter(true), SHARE_READ_LIMITER: limiter(true) };
  const created = await worker.fetch(request('/api/v1/shares', {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ title: '  Job comparison  ', summary: 'Offer B is higher by 12%', expiresInDays: 7, facts: [
      { label: 'Offer A', value: '$2,000' }, { label: '<script>', value: 'not markup' }
    ] })
  }), env);
  assert.equal(created.status, 201);
  const link = await created.json();
  const slug = link.url.split('/').pop();
  assert.match(slug, /^[A-Za-z0-9_-]{20}$/);
  const fetched = await worker.fetch(request(`/api/v1/shares/${slug}`), env);
  assert.equal(fetched.status, 200);
  const body = await fetched.json();
  assert.equal(body.payload.title, 'Job comparison');
  assert.equal(body.payload.facts.length, 2);
  assert.equal(body.viewCount, 1);
  assert.ok(Date.parse(body.expiresAt) > Date.now());
});


test('shared receipt landing page carries noindex headers after redirect', async () => {
  const response = await worker.fetch(request('/?share=abcdefghijklmnop'), {
    ASSETS: { async fetch() { return new Response('<html>share</html>', { headers: { 'content-type': 'text/html' } }); } }
  });
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('x-robots-tag'), 'noindex, nofollow');
  assert.equal(response.headers.get('content-security-policy') !== null, true);
});
