# ADR 0002 — Surface the uncategorized queue via sort + highlight, not a hide/filter toggle

## Status

Accepted

## Context

On `/categorize`, the user's core job is finding and categorizing
[Uncategorized Transactions](../../CONTEXT.md). Imports are typically historical,
so the list is mostly already-categorized rows (auto-applied mapping rules) with
a smaller set of blanks to work through. Several mechanisms could surface that
working queue:

- **Option A — "Show only uncategorized" toggle/filter** that hides categorized
  rows. Considered in two sub-flavours: *live* (a row vanishes the instant it's
  categorized) and *snapshot* (rows stay until the filter is re-applied).
- **Option B — Sort + highlight.** Keep all rows visible; highlight uncategorized
  rows; rely on sorting by Category (ascending) to cluster the blanks at the top.

## Decision

Option B. Uncategorized rows get a persistent amber row highlight, the toolbar
shows a live count, and sorting any column is the primary navigation tool. Sort
is **live/reactive** — categorizing a row immediately re-sorts it into place
(a top blank slides down into the categorized group). No dedicated "hide
categorized" control exists. A category filter exists separately
for *review* ("show me everything tagged Groceries"), not for queue burn-down.

## Rationale

- The user explicitly wants to keep historical rows visible for review, so
  hiding categorized rows by default is wrong for this app.
- A live hide-toggle makes the row you just categorized vanish, the list jump,
  and your place lost. The snapshot variant fixes that but adds a stateful
  "frozen view" concept that is its own source of confusion.
- Sort + highlight needs no new mode: blanks cluster at the top on Category-asc
  (see the blank-ordering rule in ADR 0003), the highlight keeps them scannable
  even unsorted, and a categorized row visibly "leaves the pile" as it slides
  down — progress feedback rather than disorientation.

## Consequences

- "Sort by Category ascending" is load-bearing: empty `CO_category` must sort to
  the top, which drives the blank-ordering rule recorded in ADR 0003.
- The toolbar is state-aware: count + guidance while work remains, a done-state
  at zero.
- Reviewing by category value is handled by the separate category filter, which
  filters *live* (a row leaves the filtered view once it no longer matches).
