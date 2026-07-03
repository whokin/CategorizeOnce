# ADR 0003 — Tolerant (dominant-type) column detection for sorting, not strict all-or-nothing

## Status

Accepted

## Context

Sorting a CSV column correctly requires knowing its type: `"1,200.00"` must sort
numerically (not lexically before `"99"`), and `01/02/2025` must sort as a date
(not as text). All cell values arrive as strings, and columns are whatever the
user's bank exported, so the type must be inferred.

The initially-proposed rule was **strict all-or-nothing**: a column is numeric/
date only if *every* non-empty value parses; one stray value forces a fallback
to text sort. That rule is robust against mis-typing, but real bank columns
routinely contain a stray `pending`, `N/A`, or `—`, which would defeat detection
entirely and leave an obviously-a-date column sorting as text.

## Decision

Use **dominant-type detection**: a column is treated as numeric or date if the
*majority* of its non-empty values parse under that type. Values that don't parse
under the chosen type are **sunk to the bottom** of the sort and **counted**, with
the count surfaced in the UI. Every detected type is **overridable** per column
via a "Sort as" menu (Text / Number / Date + format), which also provides an entry
point when auto-detection guesses wrong or fails outright.

For dates, detection tries a curated list of common formats; genuinely ambiguous
cases (US `MM/DD` vs EU `DD/MM`) are flagged for the user to resolve rather than
guessed.

## Rationale

- Strict all-or-nothing is too brittle for messy real-world columns — one junk
  value silently downgrades a whole column to text sort.
- Robustness is preserved differently: detection never *hides* its uncertainty.
  Unparseable stragglers are visibly sunk and counted, and the user can always
  override, so a wrong guess is correctable rather than silent.
- Reverses the earlier all-or-nothing position taken during design discussion;
  recorded here precisely because the reversal is surprising in isolation.

## Consequences

- "Sunk to the bottom" applies to *unparseable* values; genuinely *empty* cells
  follow natural ordering instead (empty floats to the top when sorting
  ascending — required by ADR 0002's queue-surfacing behavior). This empty-vs-
  unparseable asymmetry is deliberate.
- The UI must distinguish attention states (ambiguous format, parse failures)
  with a persistent badge, while keeping ordinary type controls behind
  progressive disclosure (hover/focus-revealed).
- A curated date-format list is maintained; exotic formats outside it require a
  manual override and are not auto-detected.
