# Security and privacy notes

## Current controls

- Same-origin API; cross-origin state-changing requests are rejected.
- No secrets, API tokens or database IDs in source control.
- Response security headers: CSP, frame denial, MIME sniffing protection, referrer policy, permissions policy, COOP and CORP.
- JSON content-type validation and request-size limits.
- Vault credentials travel in an Authorization bearer header, never in a URL.
- D1 stores a SHA-256 hash of the vault secret and client-encrypted payload only.
- AES-GCM uses a fresh 96-bit IV for each encryption; a key is derived with HKDF-SHA-256 from a random 256-bit secret and vault-specific salt/info.
- Revision checks prevent accidental last-write-wins overwrites across devices.
- Public shares contain a restricted set of plain-text fields, are read-only and expire.
- User-provided text is escaped before being inserted into application templates.
- AI questions are opt-in and are not persisted by this application. The model's output is parsed as JSON, routes are allow-listed, and only finite numeric values from a fixed field allow-list are returned to the browser.
- Formula Forge uses a bounded tokenizer and arithmetic parser. It does not call `eval`, `Function`, or execute user-supplied JavaScript.

## Important limits

- Local browser storage is not a secure enclave. Malware, browser extensions, local device compromise or an XSS vulnerability could expose local state and the vault secret.
- Anyone who obtains a recovery file can access the corresponding cloud vault. Store it offline or in a secure password manager.
- Cloudflare can observe request metadata and encrypted payload sizes. It cannot decrypt the vault payload without the user's secret.
- Public receipt links are bearer links: anyone with the URL can read the shared receipt until expiry.
- Anonymous rate-limit keys use the connecting IP as coarse abuse friction; shared networks may cause unrelated people to share a limit. Cloudflare's Worker rate-limit counters are approximate and per location.
- The app does not yet include accounts, team roles, billing, account recovery, advanced abuse detection or a formal third-party security audit.
- D1 binding and Workers AI binding are optional and are disabled unless explicitly configured.

## Before a commercial public launch

- Add Cloudflare Rate Limiting rules for share creation, vault creation and AI requests.
- Configure a strict production CSP and test all routes under it.
- Add a privacy policy, terms, data retention contact and abuse-report process.
- Add backups and restore drills for D1.
- Review browser storage and recovery UX with security specialists.
- Conduct dependency and application security audits before enabling accounts or team data.
