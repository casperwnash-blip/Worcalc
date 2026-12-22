# Start here — deploy WorkCalc to Cloudflare

This is a Cloudflare Workers project, not a Pages drag-and-drop static folder. The Worker serves the website and its API from one origin. Follow these steps from the extracted `WorkCalc-Cloudflare` folder.

## 1. Requirements

- Node.js 20 or newer
- A Cloudflare account
- A terminal (Windows PowerShell, macOS Terminal or Linux shell)

## 2. Install and preview

```bash
npm install
npx wrangler login
npm run dev
```

Open the local URL shown by Wrangler. The core application works without creating a database or enabling AI.

Run the project's checks before deployment:

```bash
npm test
npm run check
```

## 3. Deploy the local-first application

```bash
npm run deploy
```

Wrangler prints the deployed `workers.dev` URL. Open it and check:

- `/api/health` — reports which optional services are configured.
- `/api/config` — reports which features the interface can enable.

## 4. Enable encrypted sync and public receipt links (optional)

Create a D1 database:

```bash
npm run db:create
```

Copy the database ID printed by Cloudflare. In `wrangler.jsonc`, add this top-level property, replacing the placeholder with your real ID:

```jsonc
"d1_databases": [
  {
    "binding": "DB",
    "database_name": "workcalc-db",
    "database_id": "YOUR_REAL_DATABASE_ID"
  }
]
```

Then apply the schema and redeploy:

```bash
npm run db:migrate:remote
npm run deploy
```

Cloud sync and receipt publishing will become available after `/api/config` reports them enabled. Keep the vault recovery file somewhere private and separate from your browser. Losing it means losing access to the encrypted cloud vault.

## 5. Optional AI question interpretation

This package includes the Wrangler binding `"ai": { "binding": "AI" }`. Cloud AI becomes available after deployment only if Workers AI is enabled for your Cloudflare account and the Worker reports it through `/api/config`. If you do not want this optional service, remove the `ai` block from `wrangler.jsonc` before deploying.

The AI checkbox is an explicit opt-in setting and remains enabled until you turn it off. While it is enabled, submitted questions are sent to Workers AI for routing and input extraction; with it disabled, questions stay on local routing. WorkCalc still performs all arithmetic locally.

Workers AI is usage-metered and may incur charges. Review your account's current plan and the model's pricing before deploying or using the binding. The configured model is `@cf/qwen/qwen3.8-27b`.

## 6. Connect a custom domain (optional)

In Cloudflare Dashboard, open **Workers & Pages → your WorkCalc Worker → Settings → Domains & Routes** and attach your domain. The site and API are designed to share the same origin.

## Important safeguards

- The three rate-limit namespace IDs in `wrangler.jsonc` must be unique in your Cloudflare account. Replace them with unused integer strings if Wrangler reports a collision.
- Cloudflare Worker rate-limit counters are approximate and location-scoped. They are abuse friction, not strict global quotas.
- D1 sync is encrypted in the browser before upload. Cloudflare stores ciphertext, not the plaintext workspace.
- Public receipt links intentionally disclose the selected receipt fields to anyone with the link until expiry. Review them before publishing.
- Currency selection changes display formatting only; it does not fetch exchange rates or convert amounts.
- Payroll, tax and loan results have stated assumptions and should not be treated as professional advice.

For the complete feature list, architecture, endpoint reference and privacy model, see `README.md`, `docs/PRODUCT.md` and `docs/SECURITY.md`.
