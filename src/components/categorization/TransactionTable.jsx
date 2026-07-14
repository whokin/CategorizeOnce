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

import CategoryCombobox from "./CategoryCombobox";
import Notification from "../Notification";
import { useState, useEffect, useMemo, useRef } from "react";
import {
  Disclosure,
  DisclosureButton,
  DisclosurePanel,
} from "@headlessui/react";
import { MinusIcon, PlusIcon } from "@heroicons/react/24/outline";
import {
  DATE_FORMATS,
  FORMAT_LABEL,
  previewWith,
  formatStats,
  detectAuto,
  effectiveType,
  describe,
  colIssue,
  compareRows,
} from "../../utils/columnSort";

const defaultCategories = [
  "Income::Payroll",
  "Income::E-transfer received",
  "Income::Interest earned",
  "Income::Refund",
  "Transfer::Credit card payment",
  "Transfer::Internal transfer",
  "Housing::Mortgage",
  "Housing::Utilities",
  "Housing::Strata | house maintenance",
  "Housing::Property taxes",
  "Housing::Internet",
  "Housing::Home insurance",
  "Transportation::Car maintenance & repairs",
  "Transportation::Public transit",
  "Transportation::Fuel + parking",
  "Transportation::Car insurance",
  "Transportation::Ridesharing",
  "Food::Groceries",
  "Food::Restaurants | drinks",
  "Personal::Medical/healthcare/dental",
  "Personal::Haircuts",
  "Personal::Cell phones",
  "Personal::Childcare",
  "Personal::Bank fees",
  "Personal::Gym/health membership",
  "Personal::Laundry/dry cleaning",
  "Personal::Clothing",
  "Personal::Shopping",
  "Personal::Education",
  "Entertainment::Vacations",
  "Entertainment::Sports | recreational activities",
  "Entertainment::Hobbies | interests",
  "Entertainment::Netflix + other subscriptions",
  "Giving::Tithing",
  "Giving::Gifts",
  "Giving::Donations",
  "Investments::TFSA contributions",
  "Investments::RRSP contributions",
  "Investments::Non-registered",
  "Investments::Other investments",
  "Other::RESP contributions",
];

const UNCAT = " uncat"; // sentinel for the "(Uncategorized)" filter option

const MIN_COL_WIDTH = 80;
const DEFAULT_COL_WIDTH = 150;
const DEFAULT_CATEGORY_COL_WIDTH = 220;

function measureTextWidth(text, font) {
  measureTextWidth._ctx =
    measureTextWidth._ctx || document.createElement("canvas").getContext("2d");
  measureTextWidth._ctx.font = font;
  return measureTextWidth._ctx.measureText(text ?? "").width;
}

// Resize handle rendered at the right edge of a <th>. Drag to resize, double-
// click to auto-fit the column to its widest current value.
function ColumnResizeHandle({ col, active, onResizeStart, onAutoFit }) {
  return (
    <div
      onMouseDown={(e) => onResizeStart(col, e.clientX)}
      onDoubleClick={() => onAutoFit(col)}
      title="Drag to resize · double-click to auto-fit"
      className={`absolute top-0 right-0 h-full w-2 cursor-col-resize ${
        active ? "bg-indigo-400" : "bg-transparent hover:bg-indigo-300"
      }`}
    />
  );
}

// Truncates its text content and reports full text + position on hover so
// the caller can show a tooltip, but only when the text is actually clipped.
function TruncatedText({ text, onShow, onHide }) {
  const ref = useRef(null);
  function handleEnter() {
    const el = ref.current;
    if (el && el.scrollWidth > el.clientWidth) {
      onShow(text, el.getBoundingClientRect());
    }
  }
  return (
    <div
      ref={ref}
      onMouseEnter={handleEnter}
      onMouseLeave={onHide}
      className="overflow-hidden text-ellipsis whitespace-nowrap"
    >
      {text}
    </div>
  );
}

// Same idea as TruncatedText, but measures the <input> inside a
// CategoryCombobox rather than a plain text node.
function TruncatedCategoryCell({ value, onShow, onHide, children }) {
  const ref = useRef(null);
  function handleEnter() {
    const input = ref.current?.querySelector("input");
    if (value && input && input.scrollWidth > input.clientWidth) {
      onShow(value, input.getBoundingClientRect());
    }
  }
  return (
    <div ref={ref} onMouseEnter={handleEnter} onMouseLeave={onHide}>
      {children}
    </div>
  );
}

function FunnelIcon({ className }) {
  return (
    <svg
      viewBox="0 0 20 20"
      fill="currentColor"
      className={className}
      aria-hidden="true"
    >
      <path
        fillRule="evenodd"
        d="M2.628 1.601C5.028 1.206 7.49 1 10 1s4.973.206 7.372.601a.75.75 0 0 1 .628.74v2.288a2.25 2.25 0 0 1-.659 1.59l-4.682 4.683a2.25 2.25 0 0 0-.659 1.59v3.037c0 .684-.31 1.33-.844 1.757l-1.937 1.55A.75.75 0 0 1 7.5 18.25v-5.757a2.25 2.25 0 0 0-.659-1.591L2.16 6.22A2.25 2.25 0 0 1 1.5 4.63V2.34a.75.75 0 0 1 .628-.74Z"
        clipRule="evenodd"
      />
    </svg>
  );
}

// Per-column "Sort as" menu. Rendered with fixed positioning so it escapes the
// table's overflow-x-auto container (see prototype-sort.NOTES.md gotcha).
function SortAsMenu({ col, rows, auto, override, onSort, onOverride, onClose, fixedStyle }) {
  const eff = override && override.type !== "auto" ? override : auto;
  const [tab, setTab] = useState(
    eff.type === "number" ? "number" : eff.type.startsWith("date") ? "date" : "text",
  );
  const sample = rows.map((r) => r[col]).find((v) => v !== "" && v != null) ?? "—";
  const isOverridden = override && override.type !== "auto";

  return (
    <>
      <div className="fixed inset-0 z-30" onClick={onClose} />
      <div
        style={fixedStyle}
        className="fixed z-40 w-80 rounded-lg border border-gray-200 bg-white p-3 text-left font-normal shadow-xl dark:border-white/15 dark:bg-gray-800"
      >
        <div className="mb-2 text-xs text-gray-500 dark:text-gray-400">
          {isOverridden ? "Set by you" : "Auto-detected"}:{" "}
          <span className="font-semibold text-gray-800 dark:text-gray-200">
            {describe(eff)}
          </span>
          {auto.type === "text" && !isOverridden && (
            <div className="mt-1 text-amber-600 dark:text-amber-400">
              Couldn’t recognize this column — sorting as plain text.
            </div>
          )}
          {auto.type === "date-ambiguous" && !isOverridden && (
            <div className="mt-1 text-amber-600 dark:text-amber-400">
              Looks like a date but the order is ambiguous — pick one below.
            </div>
          )}
        </div>

        <div className="mb-2 flex gap-2">
          <button
            type="button"
            className="flex-1 rounded-md bg-indigo-600 px-2 py-1.5 text-xs font-semibold text-white hover:bg-indigo-500"
            onClick={() => onSort(col, "asc")}
          >
            Sort ↑ asc
          </button>
          <button
            type="button"
            className="flex-1 rounded-md bg-indigo-600 px-2 py-1.5 text-xs font-semibold text-white hover:bg-indigo-500"
            onClick={() => onSort(col, "desc")}
          >
            Sort ↓ desc
          </button>
        </div>

        <div className="mb-1 text-[11px] font-medium tracking-wide text-gray-400 uppercase">
          Interpret as
        </div>
        <div className="mb-2 flex gap-1">
          {["text", "number", "date"].map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => {
                setTab(t);
                if (t !== "date") onOverride(col, { type: t });
              }}
              className={`flex-1 rounded-md border px-2 py-1 text-xs capitalize ${
                tab === t
                  ? "border-indigo-400 bg-indigo-50 font-semibold text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300"
                  : "border-gray-200 text-gray-600 dark:border-white/15 dark:text-gray-300"
              }`}
            >
              {t}
            </button>
          ))}
        </div>

        {tab === "date" && (
          <div className="max-h-56 overflow-y-auto rounded-md border border-gray-100 dark:border-white/10">
            {DATE_FORMATS.map((f) => {
              const preview = previewWith(sample, f.id);
              const stats = formatStats(rows, col, f.id);
              const selected = eff.type === "date" && eff.dateFormat === f.id;
              return (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => onOverride(col, { type: "date", dateFormat: f.id }, "asc")}
                  className={`block w-full border-b border-gray-100 px-2.5 py-1.5 text-left last:border-0 hover:bg-indigo-50 dark:border-white/10 dark:hover:bg-white/5 ${
                    selected ? "bg-indigo-50 dark:bg-indigo-950/50" : ""
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-gray-800 dark:text-gray-200">
                      {f.label}
                    </span>
                    {stats.fail === 0 ? (
                      <span className="rounded bg-emerald-100 px-1 text-[9px] text-emerald-700 dark:bg-emerald-900 dark:text-emerald-300">
                        all {stats.total} ✓
                      </span>
                    ) : stats.ok === 0 ? (
                      <span className="rounded bg-gray-100 px-1 text-[9px] text-gray-500 dark:bg-gray-700">
                        none match
                      </span>
                    ) : (
                      <span className="rounded bg-amber-100 px-1 text-[9px] text-amber-700 dark:bg-amber-900 dark:text-amber-300">
                        {stats.fail} can’t read
                      </span>
                    )}
                  </div>
                  <div className="text-[11px] text-gray-500">
                    {sample} →{" "}
                    {preview ?? <span className="text-gray-400">can’t read</span>}
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </>
  );
}

// Category filter dropdown. Fixed-positioned for the same overflow reason.
function CatFilterPanel({
  fixedStyle,
  selectedCats,
  toggleCat,
  setSelectedCats,
  catOptions,
  catSearch,
  setCatSearch,
  onClose,
}) {
  return (
    <>
      <div className="fixed inset-0 z-30" onClick={onClose} />
      <div
        style={fixedStyle}
        className="fixed z-40 w-72 rounded-lg border border-gray-200 bg-white p-2 text-left font-normal shadow-xl dark:border-white/15 dark:bg-gray-800"
      >
        <div className="mb-2 flex items-center gap-2">
          <input
            autoFocus
            value={catSearch}
            onChange={(e) => setCatSearch(e.target.value)}
            placeholder="Search categories…"
            className="w-full rounded-md border border-gray-300 px-2 py-1 text-sm dark:border-white/15 dark:bg-gray-900"
          />
          {selectedCats.length > 0 && (
            <button
              type="button"
              onClick={() => setSelectedCats([])}
              className="shrink-0 text-xs text-indigo-600 hover:underline"
            >
              Clear
            </button>
          )}
        </div>
        <div className="max-h-64 overflow-y-auto">
          <label className="flex cursor-pointer items-center gap-2 rounded px-2 py-1 text-sm hover:bg-gray-50 dark:hover:bg-white/5">
            <input
              type="checkbox"
              checked={selectedCats.includes(UNCAT)}
              onChange={() => toggleCat(UNCAT)}
            />
            <span className="italic text-amber-700 dark:text-amber-400">
              (Uncategorized)
            </span>
          </label>
          {catOptions.map((c) => (
            <label
              key={c}
              className="flex cursor-pointer items-center gap-2 rounded px-2 py-1 text-sm hover:bg-gray-50 dark:hover:bg-white/5"
            >
              <input
                type="checkbox"
                checked={selectedCats.includes(c)}
                onChange={() => toggleCat(c)}
              />
              <span className="text-gray-700 dark:text-gray-200">{c}</span>
            </label>
          ))}
          {catOptions.length === 0 && (
            <div className="px-2 py-1 text-xs text-gray-400">
              No matching categories
            </div>
          )}
        </div>
      </div>
    </>
  );
}

export default function TransactionTable({
  csvData,
  csvColumns,
  identifier,
  mappingRules,
  previousStep,
  nextStep,
  setCsvData,
}) {
  const [categories, setCategories] = useState(defaultCategories);
  const [showNotification, setShowNotification] = useState(false);

  // sort / type-override / filter view state
  const [sort, setSort] = useState(null); // { key, dir }
  const [overrides, setOverrides] = useState({}); // col -> {type,...}
  const [openMenu, setOpenMenu] = useState(null); // { col, top, left }
  const [selectedCats, setSelectedCats] = useState([]); // [] = show all
  const [catFilterOpen, setCatFilterOpen] = useState(false);
  const [filterAnchor, setFilterAnchor] = useState(null); // { top, right }
  const [catSearch, setCatSearch] = useState("");

  // column width state — keyed by column name, plus "CO_category" for the
  // trailing Category column
  const [colWidths, setColWidths] = useState(() => {
    const w = {};
    for (const c of csvColumns || []) w[c] = DEFAULT_COL_WIDTH;
    w.CO_category = DEFAULT_CATEGORY_COL_WIDTH;
    return w;
  });
  const [dragging, setDragging] = useState(null); // { col, startX, startWidth }
  const [tooltip, setTooltip] = useState(null); // { text, top, left }

  useEffect(
    function backfillColumnWidths() {
      setColWidths((w) => {
        let changed = false;
        const next = { ...w };
        for (const c of csvColumns || []) {
          if (next[c] == null) {
            next[c] = DEFAULT_COL_WIDTH;
            changed = true;
          }
        }
        if (next.CO_category == null) {
          next.CO_category = DEFAULT_CATEGORY_COL_WIDTH;
          changed = true;
        }
        return changed ? next : w;
      });
    },
    [csvColumns],
  );

  useEffect(
    function handleColumnDrag() {
      if (!dragging) return;
      function onMove(e) {
        const delta = e.clientX - dragging.startX;
        setColWidths((w) => ({
          ...w,
          [dragging.col]: Math.max(MIN_COL_WIDTH, dragging.startWidth + delta),
        }));
      }
      function onUp() {
        setDragging(null);
      }
      window.addEventListener("mousemove", onMove);
      window.addEventListener("mouseup", onUp);
      return () => {
        window.removeEventListener("mousemove", onMove);
        window.removeEventListener("mouseup", onUp);
      };
    },
    [dragging],
  );

  useEffect(
    function applyMappingRules() {
      if (identifier && mappingRules) {
        const categorizedData = csvData.map((transaction) => {
          return {
            ...transaction,
            CO_category: mappingRules[transaction[identifier]] || "",
          };
        });
        setCsvData(categorizedData);
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [identifier, mappingRules],
  );
  useEffect(
    function populateCategoriesFromLocalStorage() {
      if (
        typeof mappingRules == "object" &&
        Object.keys(mappingRules).length > 0
      ) {
        const uniqueCategories = new Set(Object.values(mappingRules));
        setCategories([...uniqueCategories]);
      }
    },
    [mappingRules],
  );

  function handleCategoryChange(expense_id, newCategory) {
    setCsvData((curCsvData) => {
      return curCsvData.map((transaction) => {
        return {
          ...transaction,
          CO_category:
            transaction["CO_id"] === expense_id
              ? newCategory
              : transaction.CO_category,
        };
      });
    });
  }

  function handleSubmitCategorization() {
    const allCategorized = csvData.every(
      (transaction) => transaction["CO_category"],
    );
    if (!allCategorized) {
      setShowNotification(true);
      return;
    }
    nextStep();
  }

  // ---- derived view state -------------------------------------------------
  const columns = csvColumns || [];
  const allCols = useMemo(
    () => [...columns, "CO_category"],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [csvColumns],
  );

  const autoMap = useMemo(() => {
    const m = {};
    for (const c of columns) m[c] = detectAuto(csvData || [], c);
    return m;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [csvData, csvColumns]);

  const effMap = useMemo(() => {
    const m = {};
    for (const c of columns) m[c] = effectiveType(c, overrides, autoMap);
    return m;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [overrides, autoMap, csvColumns]);

  const uncategorizedCount = (csvData || []).filter(
    (r) => !r.CO_category,
  ).length;

  const allCats = useMemo(
    () =>
      [...new Set((csvData || []).map((r) => r.CO_category).filter(Boolean))].sort(),
    [csvData],
  );
  const catOptions = useMemo(
    () =>
      allCats.filter((c) => c.toLowerCase().includes(catSearch.toLowerCase())),
    [allCats, catSearch],
  );

  const visible = useMemo(() => {
    if (selectedCats.length === 0) return csvData || [];
    return (csvData || []).filter((r) =>
      selectedCats.includes(r.CO_category === "" ? UNCAT : r.CO_category),
    );
  }, [csvData, selectedCats]);

  const sorted = useMemo(() => {
    if (!sort) return visible;
    const eff =
      sort.key === "CO_category" ? { type: "text" } : effMap[sort.key];
    const factor = sort.dir === "asc" ? 1 : -1;
    return [...visible].sort((a, b) => compareRows(a, b, sort.key, eff, factor));
  }, [visible, sort, effMap]);

  const activeFail = useMemo(() => {
    if (!sort || sort.key === "CO_category") return null;
    const eff = effMap[sort.key];
    if (!eff || eff.type !== "date" || !eff.dateFormat) return null;
    const s = formatStats(csvData || [], sort.key, eff.dateFormat);
    return s.fail > 0 ? { col: sort.key, ...s } : null;
  }, [sort, effMap, csvData]);

  // ---- handlers -----------------------------------------------------------
  function toggleSort(col) {
    setSort((s) =>
      s?.key === col
        ? { key: col, dir: s.dir === "asc" ? "desc" : "asc" }
        : { key: col, dir: "asc" },
    );
  }
  function openSortMenu(col, e) {
    if (openMenu?.col === col) {
      setOpenMenu(null);
      return;
    }
    const r = e.currentTarget.getBoundingClientRect();
    setOpenMenu({ col, top: r.bottom + 4, left: r.left });
  }
  function applySort(col, dir) {
    setSort({ key: col, dir });
    setOpenMenu(null);
  }
  function applyOverride(col, ov, sortDir) {
    setOverrides((o) => ({ ...o, [col]: ov }));
    if (sortDir) setSort({ key: col, dir: sortDir });
    setOpenMenu(null);
  }
  function toggleCat(val) {
    setSelectedCats((s) =>
      s.includes(val) ? s.filter((x) => x !== val) : [...s, val],
    );
  }
  function openFilter(e) {
    if (catFilterOpen) {
      setCatFilterOpen(false);
      return;
    }
    const r = e.currentTarget.getBoundingClientRect();
    setFilterAnchor({ top: r.bottom + 4, right: window.innerWidth - r.right });
    setCatFilterOpen(true);
  }
  function startColumnResize(col, startX) {
    setDragging({ col, startX, startWidth: colWidths[col] ?? DEFAULT_COL_WIDTH });
  }
  function autoFitColumn(col) {
    const headerFont = "600 14px ui-sans-serif, system-ui, sans-serif";
    const cellFont = "400 14px ui-sans-serif, system-ui, sans-serif";
    let max = measureTextWidth(col === "CO_category" ? "Category" : col, headerFont);
    for (const row of csvData || []) {
      const val = col === "CO_category" ? row.CO_category : row[col];
      max = Math.max(max, measureTextWidth(String(val ?? ""), cellFont));
    }
    const buffer = col === "CO_category" ? 64 : 32; // combobox chrome needs more room
    setColWidths((w) => ({
      ...w,
      [col]: Math.min(480, Math.max(MIN_COL_WIDTH, Math.ceil(max) + buffer)),
    }));
  }
  function showTooltip(text, rect) {
    setTooltip({ text, top: rect.bottom + 6, left: rect.left });
  }
  function hideTooltip() {
    setTooltip(null);
  }

  if (!csvColumns || !csvData) {
    return <div>No data available</div>;
  }

  return (
    <>
      {/* Pro tip */}
      <Disclosure as="div" className="mb-6">
        <dt>
          <DisclosureButton className="group flex w-full items-start justify-start text-left text-indigo-600 dark:text-white">
            <span className="mr-2 flex h-7 items-center">
              <PlusIcon
                aria-hidden="true"
                className="size-6 group-data-open:hidden"
              />
              <MinusIcon
                aria-hidden="true"
                className="size-6 group-not-data-open:hidden"
              />
            </span>
            <span className="text-base/7 font-semibold">
              How to create sub-categories and track more than your expenses
            </span>
          </DisclosureButton>
        </dt>
        <DisclosurePanel as="dd" className="mt-2 mb-4 pr-12">
          <p className="text-base/7 text-gray-600 dark:text-gray-400">
            You can use double colons to create sub-categories, e.g.{" "}
            <code className="rounded bg-indigo-100 px-2 py-1 text-indigo-600 dark:text-indigo-400">
              Income::Salary
            </code>
            ,{" "}
            <code className="rounded bg-indigo-100 px-2 py-1 text-indigo-600 dark:text-indigo-400">
              Expense::Grocery
            </code>
            ,{" "}
            <code className="rounded bg-indigo-100 px-2 py-1 text-indigo-600 dark:text-indigo-400">
              Saving::Travel Fund
            </code>
            . When you export the result, they will be broken into separate
            columns.
          </p>
        </DisclosurePanel>
      </Disclosure>

      {/* Status toolbar */}
      <div className="mb-3 flex items-center gap-2 text-sm">
        {uncategorizedCount > 0 ? (
          <>
            <span className="inline-block size-3 rounded-sm bg-amber-200 dark:bg-amber-800" />
            <span className="text-gray-600 dark:text-gray-400">
              <strong className="text-amber-700 dark:text-amber-400">
                {uncategorizedCount}
              </strong>{" "}
              uncategorized — sort by{" "}
              <strong>Category</strong> to float them to the top.
            </span>
          </>
        ) : (
          <span className="font-medium text-emerald-700 dark:text-emerald-400">
            ✓ All {csvData.length} transactions categorized.
          </span>
        )}
      </div>

      {selectedCats.length > 0 && (
        <div className="mb-3 text-xs text-gray-500 dark:text-gray-400">
          Showing <strong>{sorted.length}</strong> of {csvData.length} —{" "}
          <button
            type="button"
            onClick={() => setSelectedCats([])}
            className="text-indigo-600 hover:underline"
          >
            clear filter
          </button>
        </div>
      )}

      {activeFail && (
        <div className="mb-3 rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-800 dark:border-amber-700 dark:bg-amber-950/40 dark:text-amber-300">
          <strong>{activeFail.col}</strong>: {activeFail.fail} of{" "}
          {activeFail.total} value(s) couldn’t be read as{" "}
          {FORMAT_LABEL[effMap[activeFail.col].dateFormat]} and were sent to the
          bottom.
        </div>
      )}

      {/* Transaction Table */}
      <div className="flow-root">
        <div className="-mx-4 -my-2 overflow-x-auto sm:-mx-6 lg:-mx-8">
          <div className="min-w-full px-6 align-middle sm:inline-block lg:px-8">
            <table
              className="relative divide-y divide-gray-300 dark:divide-white/15"
              style={{
                tableLayout: "fixed",
                width: allCols.reduce(
                  (sum, c) => sum + (colWidths[c] ?? DEFAULT_COL_WIDTH),
                  0,
                ),
              }}
            >
              <colgroup>
                {allCols.map((c) => (
                  <col key={c} style={{ width: colWidths[c] ?? DEFAULT_COL_WIDTH }} />
                ))}
              </colgroup>
              <thead>
                <tr>
                  {columns.map((col) => {
                    const eff = effMap[col];
                    const issue = colIssue(csvData, col, eff);
                    const caretAlwaysVisible = !!issue || openMenu?.col === col;
                    return (
                      <th
                        scope="col"
                        key={col}
                        className="group relative overflow-hidden px-3 py-3.5 text-left text-sm font-semibold text-ellipsis whitespace-nowrap text-gray-900 select-none dark:text-white"
                      >
                        <span className="inline-flex items-center">
                          <button
                            type="button"
                            className="inline-flex items-center hover:text-indigo-600"
                            onClick={() => toggleSort(col)}
                          >
                            {col}
                            {issue && (
                              <span className="ml-1 rounded bg-amber-100 px-1 text-[9px] font-normal text-amber-700 dark:bg-amber-900 dark:text-amber-300">
                                {issue.kind === "ambiguous"
                                  ? "pick format"
                                  : `${issue.fail} can’t read`}
                              </span>
                            )}
                            {sort?.key === col ? (
                              <span className="ml-1 text-xs font-bold text-indigo-600 dark:text-indigo-400">
                                {sort.dir === "asc" ? "↑" : "↓"}
                              </span>
                            ) : (
                              <span className="ml-1 text-xs opacity-25">↕</span>
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={(e) => openSortMenu(col, e)}
                            className={`ml-1 rounded px-1 text-xs transition-opacity focus:opacity-100 focus:outline-none ${
                              caretAlwaysVisible
                                ? "opacity-100"
                                : "opacity-0 group-hover:opacity-100 group-focus-within:opacity-100"
                            } ${
                              issue?.kind === "ambiguous"
                                ? "text-amber-600"
                                : "text-gray-400 hover:text-indigo-600"
                            }`}
                            title="Sort as…"
                          >
                            ▾
                          </button>
                        </span>
                        <ColumnResizeHandle
                          col={col}
                          active={dragging?.col === col}
                          onResizeStart={startColumnResize}
                          onAutoFit={autoFitColumn}
                        />
                      </th>
                    );
                  })}
                  <th className="group relative overflow-hidden px-3 py-3.5 text-left text-sm font-semibold text-gray-900 select-none dark:text-white">
                    <span className="inline-flex items-center">
                      <button
                        type="button"
                        className="inline-flex items-center hover:text-indigo-600"
                        onClick={() => toggleSort("CO_category")}
                        title="Sort ascending to float uncategorized to the top"
                      >
                        Category
                        {sort?.key === "CO_category" ? (
                          <span className="ml-1 text-xs font-bold text-indigo-600 dark:text-indigo-400">
                            {sort.dir === "asc" ? "↑" : "↓"}
                          </span>
                        ) : (
                          <span className="ml-1 text-xs opacity-25">↕</span>
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={openFilter}
                        title="Filter by category"
                        className={`ml-1 rounded p-0.5 ${
                          selectedCats.length
                            ? "text-indigo-600 dark:text-indigo-400"
                            : "text-gray-400 hover:text-indigo-600"
                        }`}
                      >
                        <FunnelIcon className="size-3.5" />
                      </button>
                    </span>
                    <ColumnResizeHandle
                      col="CO_category"
                      active={dragging?.col === "CO_category"}
                      onResizeStart={startColumnResize}
                      onAutoFit={autoFitColumn}
                    />
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-200 dark:divide-white/10">
                {sorted.map((row) => {
                  const uncategorized = !row["CO_category"];
                  return (
                    <tr
                      key={row["CO_id"]}
                      className={
                        uncategorized
                          ? "bg-amber-50 dark:bg-amber-950/30"
                          : undefined
                      }
                    >
                      {columns.map((col_name) => (
                        <td
                          key={col_name}
                          className="px-3 py-4 text-sm text-gray-500 dark:text-gray-400"
                        >
                          <TruncatedText
                            text={row[col_name]}
                            onShow={showTooltip}
                            onHide={hideTooltip}
                          />
                        </td>
                      ))}
                      <td className="px-3 py-4 text-sm text-gray-500 dark:text-gray-400">
                        <TruncatedCategoryCell
                          value={row["CO_category"]}
                          onShow={showTooltip}
                          onHide={hideTooltip}
                        >
                          <CategoryCombobox
                            categories={categories}
                            prefilledCategory={row["CO_category"]}
                            setCategories={setCategories}
                            onCategoryChange={(category) =>
                              handleCategoryChange(row["CO_id"], category)
                            }
                          />
                        </TruncatedCategoryCell>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Button Group */}
      <div className="mt-6 flex items-center justify-end gap-x-6">
        <button
          type="button"
          className="text-sm/6 font-semibold text-gray-900 dark:text-white"
          onClick={previousStep}
        >
          Back
        </button>
        <button
          className="rounded-md bg-indigo-600 px-3 py-2 text-sm font-semibold text-white shadow-xs hover:bg-indigo-500 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 dark:bg-indigo-500 dark:shadow-none dark:focus-visible:outline-indigo-500"
          onClick={handleSubmitCategorization}
        >
          Done
        </button>
      </div>

      {/* Popovers (fixed-positioned, rendered outside the table flow) */}
      {openMenu && (
        <SortAsMenu
          col={openMenu.col}
          rows={csvData}
          auto={autoMap[openMenu.col]}
          override={overrides[openMenu.col]}
          onSort={applySort}
          onOverride={applyOverride}
          onClose={() => setOpenMenu(null)}
          fixedStyle={{ top: openMenu.top, left: openMenu.left }}
        />
      )}
      {catFilterOpen && (
        <CatFilterPanel
          fixedStyle={
            filterAnchor
              ? { top: filterAnchor.top, right: filterAnchor.right }
              : undefined
          }
          selectedCats={selectedCats}
          toggleCat={toggleCat}
          setSelectedCats={setSelectedCats}
          catOptions={catOptions}
          catSearch={catSearch}
          setCatSearch={setCatSearch}
          onClose={() => setCatFilterOpen(false)}
        />
      )}
      {tooltip && (
        <div
          style={{ top: tooltip.top, left: tooltip.left }}
          className="fixed z-50 max-w-sm rounded-md bg-gray-900 px-2.5 py-1.5 text-xs text-white shadow-xl dark:bg-black"
        >
          {tooltip.text}
        </div>
      )}

      <Notification
        vibe="error"
        title="You have uncategorized transaction(s)"
        message="Please categorize all transactions before proceeding."
        showNotification={showNotification}
        setShowNotification={setShowNotification}
      />
    </>
  );
}
