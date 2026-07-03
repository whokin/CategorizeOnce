/*
 * Copyright 2025 Junlin Shang
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *     http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */

/*
 * Column type detection + comparators for the categorize transaction table.
 *
 * Design decisions recorded in docs/adr/0003-tolerant-column-type-detection.md:
 *   - Detection is DOMINANT-TYPE (tolerant), not strict all-or-nothing: a column
 *     is numeric/date if the MAJORITY of non-empty values parse. Stragglers sink
 *     and are counted; every guess is overridable.
 *   - Blank-ordering: an EMPTY cell uses natural order (ascending floats it to the
 *     top — surfaces the uncategorized queue, see ADR 0002). An UNPARSEABLE value
 *     always sinks to the bottom regardless of direction.
 */

// ---------------------------------------------------------------------------
// Numbers
// ---------------------------------------------------------------------------
export function coerceNumber(raw) {
  if (raw == null) return NaN;
  let s = String(raw).trim();
  if (s === "") return NaN;
  let neg = false;
  if (/^\(.*\)$/.test(s)) {
    neg = true;
    s = s.slice(1, -1);
  }
  s = s.replace(/[$€£\s,]/g, "");
  const n = Number(s);
  return neg ? -n : n;
}

export function numOrNull(v) {
  const n = coerceNumber(v);
  return Number.isFinite(n) ? n : null;
}

// ---------------------------------------------------------------------------
// Curated date formats (Level-1 list — see ADR 0003)
// ---------------------------------------------------------------------------
const MONTHS = {
  jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6,
  jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12,
};

function valid(y, mo, d) {
  if (mo < 1 || mo > 12 || d < 1 || d > 31) return null;
  return { y, mo, d };
}

export const DATE_FORMATS = [
  { id: "MDY", label: "Month/Day/Year (US)", hint: "01/02/2025" },
  { id: "DMY", label: "Day/Month/Year (EU)", hint: "01/02/2025" },
  { id: "ISO", label: "Year-Month-Day (ISO)", hint: "2025-01-31" },
  { id: "YMD_DOT", label: "Year.Month.Day", hint: "2025.01.31" },
  { id: "COMPACT", label: "YYYYMMDD", hint: "20250131" },
  { id: "DMMMY", label: "Day-Mon-Year", hint: "15-Jan-25" },
  { id: "MMMDY", label: "Mon Day, Year", hint: "Jan 15, 2025" },
];

export const FORMAT_LABEL = Object.fromEntries(
  DATE_FORMATS.map((f) => [f.id, f.label]),
);

export function parseDate(formatId, raw) {
  if (raw == null) return null;
  const s = String(raw).trim();
  if (s === "") return null;
  let m;
  switch (formatId) {
    case "MDY":
      m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
      return m ? valid(+m[3], +m[1], +m[2]) : null;
    case "DMY":
      m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
      return m ? valid(+m[3], +m[2], +m[1]) : null;
    case "ISO":
      m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
      return m ? valid(+m[1], +m[2], +m[3]) : null;
    case "YMD_DOT":
      m = s.match(/^(\d{4})\.(\d{1,2})\.(\d{1,2})$/);
      return m ? valid(+m[1], +m[2], +m[3]) : null;
    case "COMPACT":
      m = s.match(/^(\d{4})(\d{2})(\d{2})$/);
      return m ? valid(+m[1], +m[2], +m[3]) : null;
    case "DMMMY":
      m = s.match(/^(\d{1,2})-([A-Za-z]{3})-(\d{2})$/);
      return m && MONTHS[m[2].toLowerCase()]
        ? valid(2000 + +m[3], MONTHS[m[2].toLowerCase()], +m[1])
        : null;
    case "MMMDY":
      m = s.match(/^([A-Za-z]{3})\s+(\d{1,2}),\s*(\d{4})$/);
      return m && MONTHS[m[1].toLowerCase()]
        ? valid(+m[3], MONTHS[m[1].toLowerCase()], +m[2])
        : null;
    default:
      return null;
  }
}

export function epochOf(p) {
  return new Date(p.y, p.mo - 1, p.d).getTime();
}

export function previewWith(raw, formatId) {
  const p = parseDate(formatId, raw);
  if (!p) return null;
  return new Date(epochOf(p)).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

// How many non-empty values a given format can read.
export function formatStats(rows, col, formatId) {
  const vals = rows.map((r) => r[col]).filter((v) => v !== "" && v != null);
  let ok = 0;
  for (const v of vals) if (parseDate(formatId, v)) ok++;
  return { ok, fail: vals.length - ok, total: vals.length };
}

// ---------------------------------------------------------------------------
// Detection (dominant-type, tolerant)
// ---------------------------------------------------------------------------
const DETECT_THRESHOLD = 0.5;

export function detectAuto(rows, col) {
  const vals = rows.map((r) => r[col]).filter((v) => v !== "" && v != null);
  if (vals.length === 0) return { type: "text" };

  let best = null;
  let bestOk = -1;
  for (const f of DATE_FORMATS) {
    const { ok } = formatStats(rows, col, f.id);
    if (ok > bestOk) {
      bestOk = ok;
      best = f.id;
    }
  }

  if (bestOk / vals.length >= DETECT_THRESHOLD) {
    const mdy = formatStats(rows, col, "MDY").ok;
    const dmy = formatStats(rows, col, "DMY").ok;
    if ((best === "MDY" || best === "DMY") && mdy === dmy && mdy === bestOk)
      return { type: "date-ambiguous" };
    return { type: "date", dateFormat: best };
  }

  const numericOk = vals.filter((v) => Number.isFinite(coerceNumber(v))).length;
  if (numericOk / vals.length >= DETECT_THRESHOLD) return { type: "number" };
  return { type: "text" };
}

// override.type "auto" (or absent) -> use detected type.
export function effectiveType(col, overrides, autoMap) {
  const ov = overrides[col];
  if (!ov || ov.type === "auto") return autoMap[col];
  return ov;
}

export function describe(eff) {
  if (eff.type === "date") return `Date · ${FORMAT_LABEL[eff.dateFormat]}`;
  if (eff.type === "date-ambiguous") return "Date · ambiguous order";
  if (eff.type === "number") return "Number";
  return "Text";
}

// What (if anything) needs a persistent attention badge on this column.
export function colIssue(rows, col, eff) {
  if (eff.type === "date-ambiguous") return { kind: "ambiguous" };
  if (eff.type === "date" && eff.dateFormat) {
    const s = formatStats(rows, col, eff.dateFormat);
    if (s.fail > 0) return { kind: "unparsed", fail: s.fail, total: s.total };
  }
  if (eff.type === "number") {
    const vals = rows.map((r) => r[col]).filter((v) => v !== "" && v != null);
    const fail = vals.filter((v) => numOrNull(v) === null).length;
    if (fail > 0) return { kind: "unparsed", fail, total: vals.length };
  }
  return null;
}

// ---------------------------------------------------------------------------
// Comparators
// ---------------------------------------------------------------------------
// classify(raw) -> {state:"empty"} | {state:"error"} | {state:"ok", key:number}
function cmpTyped(av, bv, factor, classify) {
  const ca = classify(av);
  const cb = classify(bv);
  if (ca.state === "error" || cb.state === "error") {
    if (ca.state === "error" && cb.state === "error") return 0;
    return ca.state === "error" ? 1 : -1; // errors always last
  }
  const rank = (c) => (c.state === "empty" ? 0 : 1); // empty is "smallest"
  if (rank(ca) !== rank(cb)) return (rank(ca) - rank(cb)) * factor;
  if (ca.state === "empty") return 0;
  return (ca.key - cb.key) * factor;
}

export function compareRows(a, b, col, eff, factor) {
  const av = a[col] ?? "";
  const bv = b[col] ?? "";
  if (eff.type === "date" && eff.dateFormat) {
    return cmpTyped(av, bv, factor, (raw) => {
      if (raw === "") return { state: "empty" };
      const p = parseDate(eff.dateFormat, raw);
      return p ? { state: "ok", key: epochOf(p) } : { state: "error" };
    });
  }
  if (eff.type === "number") {
    return cmpTyped(av, bv, factor, (raw) => {
      if (raw === "") return { state: "empty" };
      const n = numOrNull(raw);
      return n === null ? { state: "error" } : { state: "ok", key: n };
    });
  }
  // text + date-ambiguous: localeCompare puts "" first ascending (floats to top)
  return String(av).localeCompare(String(bv)) * factor;
}
