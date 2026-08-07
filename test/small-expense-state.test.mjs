import assert from "node:assert/strict";
import test from "node:test";

import {
  assertWeekIntegrity,
  listOpenItems,
  listOpenWeeks,
} from "../plugins/company-reimbursement-form/skills/company-reimbursement-form/scripts/small-expense-state.mjs";

test("returns every non-empty open week and sorts oldest first", () => {
  const weeks = listOpenWeeks({ weeks: {
    "2026-08-03": { status: "open", items: [{ occurrenceDate: "2026-08-05", amountCents: 1600, sourceId: "vpn#1" }] },
    "2026-07-27": { status: "open", items: [{ occurrenceDate: "2026-08-01", amountCents: 3800, sourceId: "codex#1" }] },
    "2026-07-20": { status: "processed", items: [{ occurrenceDate: "2026-07-21", amountCents: 3401, sourceId: "old#1" }] },
  } });

  assert.deepEqual(weeks.map(({ weekStart, itemCount, totalCents }) => ({ weekStart, itemCount, totalCents })), [
    { weekStart: "2026-07-27", itemCount: 1, totalCents: 3800 },
    { weekStart: "2026-08-03", itemCount: 1, totalCents: 1600 },
  ]);
});

test("lists open-week items by occurrence date and source id", () => {
  const items = listOpenItems({ weeks: {
    "2026-08-03": { status: "open", items: [
      { occurrenceDate: "2026-08-05", amountCents: 100, sourceId: "z#1" },
      { occurrenceDate: "2026-08-04", amountCents: 200, sourceId: "b#1" },
      { occurrenceDate: "2026-08-05", amountCents: 300, sourceId: "a#1" },
    ] },
  } });

  assert.deepEqual(items.map(({ occurrenceDate, sourceId }) => ({ occurrenceDate, sourceId })), [
    { occurrenceDate: "2026-08-04", sourceId: "b#1" },
    { occurrenceDate: "2026-08-05", sourceId: "a#1" },
    { occurrenceDate: "2026-08-05", sourceId: "z#1" },
  ]);
});

test("rejects an expense stored under a week other than its occurrence-date Monday", () => {
  assert.throws(() => assertWeekIntegrity({ weeks: {
    "2026-08-03": { status: "open", items: [{ occurrenceDate: "2026-07-29", amountCents: 600, sourceId: "battery#1" }] },
  } }), /2026-07-29.*2026-07-27/);
});
