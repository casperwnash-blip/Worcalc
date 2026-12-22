# WorkCalc — Product direction

## The promise

**WorkCalc is a decision-consequence engine for time, money and work.** It helps people see what a choice costs, what it changes, what assumptions drive the result, and what they can do next. It is not an AI chatbot wrapped around calculators.

## The signature experience: a Consequence Map

A user describes a real decision or goal. WorkCalc turns it into a transparent model with:

1. **Known facts** — values the user stated or already saved in their optional personal baseline.
2. **Missing facts** — only the essential questions needed to make a defensible calculation.
3. **Scenarios** — two or more editable paths using the same assumptions.
4. **Consequences** — cash impact, time impact, capacity impact and relevant constraints shown separately.
5. **Sensitivity** — which assumption changes the outcome most, and how much it would need to change.
6. **Decision receipt** — a revisitable record of inputs, formula, outputs, caveats and the user's own next step.

Do not collapse unlike outcomes into an unexplained universal score. Let users choose their priorities and show the trade-offs. Label estimates and uncertainty.

## Current signature experience (WorkCalc 3.2)

The first Consequence Map implementation is now in the application. It compares two named paths against the same starting point using signed first-year cash and time-freed changes. It includes live plotting, starter labels (which do not invent assumptions), optional user-selected time valuation, a mathematically derived break-even point for opposing cash/time impacts, local persistence, copy, reset and decision receipts. The personal weighting is explicitly described as a preference lens, not an objective score or recommendation.

The next iterations should deepen this experience with editable assumptions history, additional modeled dimensions only when they can be grounded, and safe links into existing tools. Do not expand the model into an opaque life score.

## The product loop

**Ask → clarify → model → compare → decide → revisit.** Every capability should strengthen this loop.

- Ask: natural language is an interface to the deterministic engine, not a source of truth.
- Clarify: show extracted fields and ask for missing essentials; never silently infer.
- Model: use versioned, testable formulas with visible assumptions.
- Compare: scenarios share a baseline so differences are meaningful.
- Decide: provide a clear, non-prescriptive summary and optional next actions.
- Revisit: receipts can be reopened and updated when assumptions change.

## Prioritized roadmap

### P0 — Trust and usability

- Complete the AI binding and unavailable-state path; preserve the explicit per-question consent boundary.
- Raise typography, input sizing and touch targets, especially on mobile.
- Make every result show its assumptions, units, method and whether it is an estimate.
- Add end-to-end checks for core journeys at phone and desktop widths.

**Acceptance:** no fake AI success; no hidden AI transmission; deterministic results match unit tests; key mobile controls are comfortably tappable; core flows have no uncaught browser errors.

### P1 — Deepen the Consequence Map

- Expand from the current two-path cash/time model to carefully selected additional dimensions, such as capacity, only where inputs and formulas can be explained.
- Reuse one optional personal baseline across salary, schedule, commute and time-price calculations.
- Let a saved path feed another calculator with visible provenance.
- Add assumption history and sensitivity controls without hiding the original inputs.

**Acceptance:** users can edit every assumption, inspect the formula, compare scenarios consistently, see where linked values came from and save a complete decision receipt.

### P2 — Connected models

- Let a saved model feed another model with explicit provenance (for example, a job scenario feeding a purchase-time estimate).
- Add recurring-pattern and deadline simulations with visible capacity constraints.
- Allow a receipt to be reopened and recalculated without losing its original snapshot.

**Acceptance:** linked values show where they came from; edits never silently overwrite the source scenario; all connected calculations remain deterministic.

### P3 — Decision memory and optional intelligence

- Build a local-first timeline of decisions, assumptions and outcomes.
- Let users compare what they expected with what actually happened.
- Use AI only to clarify intent, extract stated facts and explain already-computed outputs.

**Acceptance:** user data stays local unless they explicitly enable a cloud feature; the user can export/delete their workspace; AI cannot change formulas or claim certainty the data does not support.

## What not to build yet

- A generic chatbot, autonomous life coach or opaque recommendation score.
- Accounts, teams, billing or a social feed before the core single-person decision loop is excellent.
- More calculators that do not connect to the Consequence Map.
- Cloud sync or AI defaults that silently send personal information.

## Architectural guardrails

- Keep math in pure deterministic modules and expand tests before UI wiring.
- Treat AI output as untrusted proposed input; validate it against allow-lists and show it for correction.
- Keep optional cloud services optional and capability-detected.
- Preserve local-first storage and client-side vault encryption.
- Explain uncertainty, legal/tax limits and model assumptions next to the relevant result.
