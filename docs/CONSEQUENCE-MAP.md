# Consequence Map — model and interaction contract

## Purpose

The Consequence Map is WorkCalc's signature comparison surface. It gives two possible paths the same baseline and compares their modeled first-year impact across two separate dimensions: cash and time.

## Input contract

All entries are changes relative to the same starting point.

- One-time cash change: positive means money received or retained; negative means money paid or lost.
- Monthly cash change: positive means more money received or retained each month; negative means a recurring outflow or reduction.
- Weekly time change: positive means hours freed; negative means additional hours committed.
- Personal time value: an optional user-selected preference for one hour freed. Zero leaves money and time separate.

## Deterministic formulas

- First-year cash change = one-time cash change + (monthly cash change × 12).
- First-year time freed = weekly time change × 52.
- Preference-weighted balance = first-year cash change + (first-year time freed × user-selected time value).
- For a genuine cash/time trade-off, break-even time value = absolute cash difference ÷ absolute time difference.

The preference-weighted balance is not an objective score. It is not shown as a recommendation. The user chooses the exchange rate, and the product explains which way the comparison moves above or below the break-even point.

## UX contract

- Inputs update the map and comparison while the user types.
- A/B path names and all values remain editable.
- Starter patterns set labels only and do not invent numeric assumptions.
- The map has an explicit first-year window and accessible text alternative.
- The user can save a local decision receipt, copy a text summary, or reset the model.
- Values are part of the existing local-first workspace and included in the existing backup format.

## Limitations

The model does not know health, risk, quality, relationships, identity, uncertainty or meaning. These are not converted into hidden weights. The calculations compare only the fields supplied by the user, and 52 weeks / 12 months are simplifying annualization assumptions.
