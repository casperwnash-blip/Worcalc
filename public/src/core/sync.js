const encoder = new TextEncoder();
const decoder = new TextDecoder();

function base64url(bytes) {
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}
function fromBase64url(text) {
  const normalized = text.replace(/-/g, '+').replace(/_/g, '/');
  const binary = atob(normalized + '='.repeat((4 - normalized.length % 4) % 4));
  return Uint8Array.from(binary, (char) => char.charCodeAt(0));
}
function randomToken(bytes) { return base64url(crypto.getRandomValues(new Uint8Array(bytes))); }

async function deriveEncryptionKey(secret, vaultId) {
  const raw = fromBase64url(secret);
  const keyMaterial = await crypto.subtle.importKey('raw', raw, 'HKDF', false, ['deriveKey']);
  return crypto.subtle.deriveKey(
    { name: 'HKDF', hash: 'SHA-256', salt: encoder.encode(`workcalc:vault:v1:${vaultId}`), info: encoder.encode('WorkCalc AES-GCM-256 encrypted workspace') },
    keyMaterial,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

async function encryptSnapshot(state, secret, vaultId) {
  const snapshot = { ...state, cloud: null };
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveEncryptionKey(secret, vaultId);
  const encrypted = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, encoder.encode(JSON.stringify(snapshot)));
  return { version: 1, iv: base64url(iv), ciphertext: base64url(new Uint8Array(encrypted)) };
}

async function decryptSnapshot(payload, secret, vaultId) {
  if (!payload || payload.version !== 1) throw new Error('Unsupported encrypted vault format.');
  const key = await deriveEncryptionKey(secret, vaultId);
  const bytes = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: fromBase64url(payload.iv) }, key, fromBase64url(payload.ciphertext));
  const state = JSON.parse(decoder.decode(bytes));
  if (!state || state.product === 'WorkCalc' && state.formatVersion !== 3) throw new Error('Vault data format is not recognized.');
  return state;
}

async function request(path, options = {}) {
  const response = await fetch(path, { ...options, headers: { ...(options.headers || {}), 'content-type': 'application/json' } });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || `Cloud request failed (${response.status}).`);
  return data;
}

export async function createCloudVault(state) {
  if (!crypto?.subtle || !crypto.getRandomValues) throw new Error('This browser does not support the cryptography required for encrypted sync.');
  const vaultId = randomToken(18);
  const secret = randomToken(32);
  const payload = await encryptSnapshot(state, secret, vaultId);
  const result = await request('/api/v1/vaults', { method: 'POST', headers: { authorization: `Bearer ${secret}` }, body: JSON.stringify({ vaultId, payload }) });
  return { ...state, cloud: { vaultId, secret, revision: result.revision, updatedAt: result.updatedAt, enabled: true } };
}

export async function pushCloudVault(state) {
  if (!state.cloud?.vaultId || !state.cloud?.secret) throw new Error('No encrypted vault is connected.');
  const headers = { authorization: `Bearer ${state.cloud.secret}` };
  const remote = await request(`/api/v1/vaults/${encodeURIComponent(state.cloud.vaultId)}`, { headers });
  if (remote.revision !== state.cloud.revision) throw new Error(`Cloud conflict: the remote vault is at revision ${remote.revision}, while this device last saw ${state.cloud.revision}. Pull the latest copy before pushing.`);
  const payload = await encryptSnapshot(state, state.cloud.secret, state.cloud.vaultId);
  const pushed = await request(`/api/v1/vaults/${encodeURIComponent(state.cloud.vaultId)}`, {
    method: 'PUT', headers,
    body: JSON.stringify({ revision: remote.revision, payload })
  });
  return { ...state, cloud: { ...state.cloud, revision: pushed.revision, updatedAt: pushed.updatedAt } };
}

export async function pullCloudVault(state) {
  if (!state.cloud?.vaultId || !state.cloud?.secret) throw new Error('No encrypted vault is connected.');
  const remote = await request(`/api/v1/vaults/${encodeURIComponent(state.cloud.vaultId)}`, { headers: { authorization: `Bearer ${state.cloud.secret}` } });
  const snapshot = await decryptSnapshot(remote.payload, state.cloud.secret, state.cloud.vaultId);
  return {
    ...snapshot,
    cloud: { ...state.cloud, revision: remote.revision, updatedAt: remote.updatedAt, enabled: true }
  };
}

export async function deleteCloudVault(state) {
  if (!state.cloud?.vaultId || !state.cloud?.secret) return { ...state, cloud: null };
  await request(`/api/v1/vaults/${encodeURIComponent(state.cloud.vaultId)}`, { method: 'DELETE', headers: { authorization: `Bearer ${state.cloud.secret}` } });
  return { ...state, cloud: null };
}

export function exportRecoveryKey(cloud) {
  if (!cloud?.vaultId || !cloud?.secret) throw new Error('No vault recovery key exists on this device.');
  const contents = JSON.stringify({ product: 'WorkCalc', type: 'encrypted-vault-recovery', formatVersion: 1, vaultId: cloud.vaultId, secret: cloud.secret, exportedAt: new Date().toISOString() }, null, 2);
  const blob = new Blob([contents], { type: 'application/json' });
  const url = URL.createObjectURL(blob); const anchor = document.createElement('a');
  anchor.href = url; anchor.download = 'workcalc-vault-recovery-key.json'; document.body.append(anchor); anchor.click(); anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function importRecoveryKeyFile(file) {
  const data = JSON.parse(await file.text());
  if (data.product !== 'WorkCalc' || data.type !== 'encrypted-vault-recovery' || data.formatVersion !== 1 || typeof data.vaultId !== 'string' || typeof data.secret !== 'string') {
    throw new Error('This is not a valid WorkCalc vault recovery file.');
  }
  return { vaultId: data.vaultId, secret: data.secret, revision: 0, updatedAt: null, enabled: true };
}

export async function createPublicShare(receipt) {
  const facts = (receipt.rows || []).slice(0, 16).map(([label, value]) => ({ label: String(label), value: String(value) }));
  return request('/api/v1/shares', { method: 'POST', body: JSON.stringify({ title: receipt.title, summary: receipt.summary, type: receipt.type || 'decision', facts, expiresInDays: 7 }) });
}

export async function getPublicShare(slug) {
  return request(`/api/v1/shares/${encodeURIComponent(slug)}`);
}

export async function askCloudAI(question) {
  return request('/api/v1/assistant', { method: 'POST', body: JSON.stringify({ question }) });
}
