# WorkCalc 3.2 — final quality pass

## What changed

- Added **Consequence Map**, a real interactive decision workspace, not a static concept screen.
- Added deterministic cash/time annualization, two-path plotting, personal exchange-rate sensitivity, and a break-even point when cash and time impacts oppose one another.
- Added editable path names, starter patterns that only change labels, live results, local persistence, copy, reset and decision receipts.
- Added the route to desktop and mobile navigation, the home signature CTA, local natural-language routing and the optional Workers AI route allow-list.
- Added a dedicated pure calculation module (`public/src/core/decision.js`) and persisted it through the existing local-first state and backup format.
- Added the calculation module to the PWA offline cache and bumped the cache version.
- Updated product strategy and model documentation.
- Preserved all 22 original calculators, the job-offer What-If Studio, local-first storage, existing optional AI/D1 boundaries and existing receipt behavior.

## Verification performed

- `npm test`: **57 passing, 0 failing**.
- `npm run check`: passed for all application and Worker JavaScript modules.
- Consequence Map interaction smoke test: live cash/time recalculation, break-even threshold, personal weighting, synchronized and dynamically expanding time controls, visible numeric clamping, local persistence and decision-receipt saving all passed.
- Application route smoke test: 13 routes rendered through the app's navigation handler, including Home, Consequence Map, all primary workspaces, profile, About and a calculator route.
- CSS parsing: 342 top-level rules, zero syntax errors. PWA cache check: all 13 precached assets exist.
- Unit tests cover annualization, separated cash/time dimensions, break-even math, equal paths, safe normalization and local prompt routing.
- Worker tests verify the AI route allow-list accepts `consequence-map`.
- PWA asset tests verify the new calculation module is pre-cached for offline use.
- `wrangler.jsonc` remains parseable JSON and includes the configured AI binding and model setting.

## Not verified here

- A full visual browser run was blocked by the execution environment's browser navigation policy. Route and interaction behavior were exercised with Node-based DOM/event harnesses, but I cannot honestly claim screenshot-level Android/desktop verification or physical-device testing.
- The live Cloudflare Worker, account-level Workers AI availability, remote D1 state, and production logs were not accessible from this environment.
- Wrangler was not installed in this working container, so a Wrangler dry-run bundle was not performed. No deployment or GitHub push was performed.

## Consequence Map model

- Positive cash = more money retained or received; negative cash = money paid or lost.
- Positive weekly hours = time freed; negative hours = extra time committed.
- First-year cash = one-time change + (monthly change × 12).
- First-year time freed = weekly change × 52.
- Optional personal balance = first-year cash + (first-year time freed × a time value selected by the user).
- Break-even time value is shown only when one option improves cash while the other improves time.

The time value is not inferred from salary and is zero by default. The map keeps cash and time separate unless the user explicitly chooses a personal exchange rate. It does not make or claim to make the user's decision.

## Deployment boundary

This is a prepared project update only. Review the ZIP, then use the existing Cloudflare deployment process when you decide to deploy. The AI binding is present in `wrangler.jsonc`, but it only works if Workers AI is enabled for the account and the account's rate-limit bindings are active. AI usage may be billable. D1 remains optional and unconfigured.
