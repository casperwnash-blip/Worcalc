# WorkCalc 3.2 — Your Personal Reality Engine

WorkCalc is no longer a single-file calculator page. This repository is a structured, Cloudflare-ready web application that connects money, time, work and study into one local-first workspace.

**Product promise:** calculate precisely, simulate trade-offs, and make the assumptions visible. The signature Consequence Map plots a decision across first-year cash and time freed, then lets the user test a personal exchange rate without presenting an opaque universal score.

## What's inside

- **22 deterministic calculators** covering salary, overtime, hourly pay, percentages, loans, savings, shifts, timesheets, leave, date differences, deadlines, meeting cost, project estimates, productivity, GPA, grades, final exams, study time, margin, VAT, discounts and unit conversion.
- **Consequence Map** — compare two possible paths across first-year cash and time freed, visualize the trade-off, and explore a user-selected time value and break-even point.
- **Time Price Tag** — translate a purchase into work time using a personal compensation and commute baseline.
- **What-If Studio** — compare job offers by gross pay, entered recurring expenses, hours and commute, not salary alone.
- **24-Hour Reality** — map a day, identify overlaps and see unallocated time.
- **Meeting Cost Meter** — a live cost meter with annualized impact and person-hours.
- **Deadline Architect** — calculate the pace required to finish a workload by a due date and expose capacity gaps.
- **Reality Chain** — connect purchase time, recurring meetings, commute and annual work commitment.
- **Decision receipts** — save, copy, export or explicitly publish a read-only summary.
- **Local-first storage** — no account is required; the browser stores your profile and receipts.
- **Optional encrypted cloud vault** — browser-side AES-256-GCM encryption before data reaches Cloudflare D1.
- **Optional Workers AI interpretation** — an opt-in model can classify a natural-language question, extract only allow-listed explicit inputs and suggest a tool. The model does not perform the arithmetic; the local calculation engine does.
- **Formula Forge** — safely create, validate and reuse custom calculators with named numeric inputs and a small arithmetic expression language; no `eval()` or arbitrary JavaScript.
- **AI-assisted form filling** — when explicitly enabled, the model can route a question and populate only supported fields that the user explicitly stated; the calculator still computes the result locally.
- **PWA/offline shell**, responsive mobile navigation, theme support, keyboard shortcuts and CSV/JSON export.

## Quick start

Requirements: Node.js 20 or newer and an active Cloudflare account only for deployment.

```bash
npm install
npm run dev
```

Open the local URL printed by Wrangler. The core calculators and local workspace run without D1, Workers AI, third-party APIs or secrets.

Run the deterministic formula tests:

```bash
npm test
npm run check
```

## Deploy to Cloudflare Workers

This project uses Cloudflare Workers Static Assets, with the Worker handling `/api/*` and the static application served from `public/`.

1. Install dependencies and authenticate:

   ```bash
   npm install
   npx wrangler login
   ```

2. Preview the deployment locally:

   ```bash
   npm run dev
   ```

3. Deploy the working local-first application:

   ```bash
   npm run deploy
   ```

   The site works without cloud services. The API health endpoint reports which optional services are configured: `/api/health`. The Worker also has a daily 03:00 UTC Cron Trigger that removes expired public receipts when D1 is enabled.

4. Add encrypted cloud sync and expiring public receipt links (optional):

   ```bash
   npm run db:create
   ```

   Cloudflare prints a database ID. Add this binding to the root `wrangler.jsonc` file (keep the JSON commas valid):

   ```jsonc
   "d1_databases": [
     {
       "binding": "DB",
       "database_name": "workcalc-db",
       "database_id": "PASTE_THE_DATABASE_ID_HERE"
     }
   ]
   ```

   Apply the schema and deploy again:

   ```bash
   npm run db:migrate:remote
   npm run deploy
   ```

   The migration creates `encrypted_vaults` and `public_shares`. The Worker stores only the ciphertext and a hash of the vault recovery secret. The recovery secret is never sent in a URL and is not stored by D1.

5. Optional Workers AI interpretation: this package includes the top-level `"ai": { "binding": "AI" }` binding in `wrangler.jsonc`. Keep it to enable AI availability on deployment, or remove it to keep the deployment local-routing-only. The default model is set in `vars.WORKCALC_AI_MODEL` as `@cf/qwen/qwen3.8-27b`. Workers AI is usage-metered and requires service availability on the Cloudflare account. The browser has an explicit cloud-AI opt-in setting; question text is sent only while the user has enabled it, and the preference remains enabled until turned off. Workers AI calls during local development can also access the account and incur usage, so do not test casually.

6. Attach a custom domain in **Cloudflare Dashboard → Workers & Pages → your Worker → Settings → Domains & Routes**. The application is same-origin by design, so no separate API host or CORS configuration is needed. The three rate-limit namespace IDs in `wrangler.jsonc` must be unique within your Cloudflare account; if deployment reports a collision, replace them with three unused integer strings.

## Data and privacy model

### Local mode

Profile, settings, day plan, scenarios and receipts are stored in browser `localStorage`. They do not leave the device. Export a JSON backup before clearing browser data or changing devices.

### Encrypted cloud vault

The browser generates a random vault ID and 256-bit recovery secret. It derives an AES-256-GCM key with HKDF and encrypts the local workspace before upload. The Worker stores the encrypted payload and SHA-256 hash of the bearer secret. The Worker does not have the key and cannot decrypt the workspace.

**Recovery matters:** if the browser is lost and the user has not exported the recovery file, the encrypted cloud vault cannot be recovered. Store the recovery file separately and securely. Anyone with both the vault ID and secret can decrypt the vault.

Sync uses a revision check. If another device has updated the vault, WorkCalc refuses to overwrite it silently and asks the user to pull the latest version first.

### Public receipt links

Publishing is a separate action. A shared receipt is read-only and contains only the title, summary and selected result facts. Links expire after 1–30 days (the UI currently publishes for 7 days). Do not publish private salary, health, identity or other sensitive information.

### Optional AI interpretation

Without the opt-in checkbox, the WorkCalc command parser runs locally. With consent and a configured AI binding, only the submitted question is sent to Workers AI for routing and extraction. The AI is not allowed to provide calculation answers; WorkCalc computes all values deterministically. No assistant prompts are persisted by this app.

## Consequence Map model

The Consequence Map compares changes relative to the same starting point. Positive cash means more money retained or received; negative cash means an outflow. Positive weekly hours mean time freed; negative hours mean extra time committed. First-year cash is one-time change plus 12 monthly changes; first-year time is weekly hours multiplied by 52. These dimensions remain separate by default. The optional preference-weighted view adds first-year cash to first-year time multiplied by a value per hour explicitly chosen by the user. That value is a personal preference, not a salary estimate, market rate or recommendation. When options trade cash for time, the interface shows the break-even value per recovered hour.

The model is deterministic and runs locally. It is stored in the browser workspace and included in the JSON backup.

## Calculation integrity

The math layer is in `public/src/core/math.js`. UI rendering is separate from formulas. Every calculator exposes its method and important assumptions. Some outputs are intentionally estimates: loan payments omit fees, payroll rules vary by jurisdiction, and tax/VAT arithmetic is not legal or tax advice. Currency selection is formatting only; **the app does not claim to perform foreign-exchange conversion**.

## Project structure

```text
WorkCalc-Cloudflare/
├── public/
│   ├── index.html
│   ├── styles.css
│   ├── manifest.webmanifest
│   ├── sw.js
│   ├── icon.svg
│   ├── icon-192.png
│   ├── icon-512.png
│   ├── og-workcalc.png
│   └── src/
│       ├── app.js
│       └── core/
│           ├── catalog.js
│           ├── math.js
│           ├── decision.js
│           ├── store.js
│           ├── sync.js
│           └── formula.js
├── src/worker/index.js
├── migrations/0001_initial.sql
├── tests/assets.test.js
├── tests/catalog.test.js
├── tests/math.test.js
├── tests/worker.test.js
├── tests/formula.test.js
├── tests/store.test.js
├── docs/
└── wrangler.jsonc
```

## Product direction

See [`docs/PRODUCT-STRATEGY.md`](docs/PRODUCT-STRATEGY.md) for the Consequence Map vision, product loop, roadmap and architectural guardrails.

## Operations

- Health and capability discovery: `GET /api/health`, `GET /api/config`.
- Encrypted workspace: `POST /api/v1/vaults`, `GET|PUT|DELETE /api/v1/vaults/:id`.
- Published receipt: `POST /api/v1/shares`, `GET /api/v1/shares/:slug`.
- Optional AI interpretation: `POST /api/v1/assistant`.
- Expired public shares are rejected immediately and cleaned up automatically by the daily Cron Trigger in `wrangler.jsonc`. Cloudflare's Workers Rate Limiting API is enabled by default for write routes, public receipt reads and AI requests. These counters are approximate and per Cloudflare location; they are abuse friction, not a substitute for strict global limits or WAF rules.

## Important deployment note

This package is deployable, but it is not already deployed to your Cloudflare account. You must authenticate and run the deployment commands, and create/bind D1 if you want cloud sync and public links. No account credentials, API tokens or database IDs are embedded in this repository.
