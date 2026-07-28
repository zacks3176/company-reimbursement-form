/**
 * Add user-confirmed small expenses to the persistent weekly pool.
 * Usage:
 * node update_small_expense_pool.mjs --state C:/Users/.../reimbursement-small-expenses.json --input approved.json
 *
 * approved.json:
 * { "approved": true, "expenses": [{"occurrenceDate":"2026-07-16","title":"办公用品","amount":49,
 *                  "sourceId":"order-screenshot.jpg#1","receiptPath":"C:/.../crop.jpg"}] }
 */
import fs from "node:fs/promises";
import path from "node:path";

function argument(flag) {
  const index = process.argv.indexOf(flag);
  if (index < 0 || !process.argv[index + 1]) throw new Error(`Missing ${flag}`);
  return process.argv[index + 1];
}

function mondayFor(dateText) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(dateText));
  if (!match) throw new Error(`Invalid occurrenceDate: ${dateText}`);
  const [, yearText, monthText, dayText] = match;
  const date = new Date(Date.UTC(Number(yearText), Number(monthText) - 1, Number(dayText)));
  if (date.getUTCFullYear() !== Number(yearText) || date.getUTCMonth() !== Number(monthText) - 1 || date.getUTCDate() !== Number(dayText)) {
    throw new Error(`Invalid occurrenceDate: ${dateText}`);
  }
  const weekday = date.getUTCDay() || 7;
  date.setUTCDate(date.getUTCDate() - weekday + 1);
  return date.toISOString().slice(0, 10);
}

function businessReason(value) {
  let result = String(value);
  let previous;
  do {
    previous = result;
    result = result.replace(/\([^()]*\)|（[^（）]*）/g, "");
  } while (result !== previous);
  return result.replace(/\s{2,}/g, " ").trim();
}

const statePath = argument("--state");
const inputPath = argument("--input");
const input = JSON.parse(await fs.readFile(inputPath, "utf8"));
if (input.approved !== true || !Array.isArray(input.expenses) || input.expenses.length === 0) {
  throw new Error("Provide approved: true and at least one confirmed expense.");
}

let state = { schemaVersion: 1, timeZone: "Asia/Shanghai", weeks: {} };
try {
  state = JSON.parse(await fs.readFile(statePath, "utf8"));
} catch (error) {
  if (error.code !== "ENOENT") throw error;
}
state.weeks ??= {};
const recordDirectory = path.join(path.dirname(statePath), "reimbursement-small-expense-records");

function defaultDraftWorkbookPath(weekStart) {
  return path.join(recordDirectory, `${weekStart}-small-expense-record.xlsx`);
}

function normalizeWeek(weekStart, week) {
  week.items ??= [];
  week.status ??= "open";
  week.reminderStatus ??= "pending";
  if (week.reminderStatus === "needs_schedule") week.reminderStatus = "pending";
  week.draftWorkbookPath ??= defaultDraftWorkbookPath(weekStart);
  return week;
}

const added = [];
const skipped = [];
for (const expense of input.expenses) {
  const rawAmount = Number(expense.amount);
  const amountCents = Math.round(rawAmount * 100);
  if (!expense.occurrenceDate || !expense.title || !Number.isFinite(rawAmount) || !expense.sourceId) {
    throw new Error("Every expense needs occurrenceDate, title, numeric amount, and sourceId.");
  }
  if (Math.abs(rawAmount * 100 - amountCents) > 1e-8 || amountCents <= 0) {
    throw new Error(`Amount must be a positive yuan value with at most two decimals: ${expense.amount}`);
  }
  if (amountCents >= 10000) {
    skipped.push({ sourceId: String(expense.sourceId), amount: amountCents / 100, reason: "not_small_expense" });
    continue;
  }
  const weekStart = mondayFor(expense.occurrenceDate);
  const week = normalizeWeek(weekStart, (state.weeks[weekStart] ??= {}));
  if (week.status === "processed") {
    throw new Error(`Week ${weekStart} is already processed; handle late items manually.`);
  }
  const sourceId = String(expense.sourceId);
  if (week.items.some((item) => item.sourceId === sourceId)) {
    skipped.push({ sourceId, amount: amountCents / 100, reason: "duplicate_source" });
    continue;
  }
  const title = businessReason(expense.title);
  if (!title) throw new Error("Expense title has no purchased-item name after removing parenthetical content.");
  const item = {
    occurrenceDate: expense.occurrenceDate,
    title,
    amount: amountCents / 100,
    amountCents,
    sourceId,
    receiptPath: expense.receiptPath ? String(expense.receiptPath) : null,
  };
  week.items.push(item);
  added.push({ weekStart, ...item });
}

for (const [weekStart, week] of Object.entries(state.weeks)) normalizeWeek(weekStart, week);

await fs.mkdir(path.dirname(statePath), { recursive: true });
await fs.writeFile(statePath, `${JSON.stringify(state, null, 2)}\n`, "utf8");
const weeks = Object.entries(state.weeks).map(([weekStart, week]) => ({
  weekStart,
  itemCount: week.items.length,
  total: week.items.reduce((sum, item) => sum + Number(item.amountCents ?? Math.round(Number(item.amount) * 100)), 0) / 100,
  status: week.status ?? "open",
  reminderStatus: week.reminderStatus,
  draftWorkbookPath: week.draftWorkbookPath,
}));
console.log(JSON.stringify({ added, skipped, weeks }, null, 2));
