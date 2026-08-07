/** Create fill_reimbursement_form.mjs input from one open weekly small-expense pool. */
import fs from "node:fs/promises";
import path from "node:path";
import { listOpenItems } from "./small-expense-state.mjs";

function argument(flag) {
  const index = process.argv.indexOf(flag);
  if (index < 0 || !process.argv[index + 1]) throw new Error(`Missing ${flag}`);
  return process.argv[index + 1];
}

function optionalArgument(flag) {
  const index = process.argv.indexOf(flag);
  return index < 0 ? undefined : argument(flag);
}

const statePath = argument("--state");
const allOpen = process.argv.includes("--all-open");
const weekStart = optionalArgument("--week-start");
if (allOpen && weekStart) throw new Error("--all-open and --week-start are mutually exclusive.");
if (!allOpen && !weekStart) throw new Error("Missing --week-start (or use --all-open).");
const reimbursementDate = argument("--reimbursement-date");
const outputPath = argument("--output");
const claimant = argument("--claimant");
const state = JSON.parse(await fs.readFile(statePath, "utf8"));
const items = allOpen ? listOpenItems(state) : state.weeks?.[weekStart]?.items;
const week = weekStart ? state.weeks?.[weekStart] : undefined;
if ((weekStart && (!week || week.status !== "open")) || !Array.isArray(items) || items.length === 0) {
  throw new Error(`No open small-expense pool for week ${weekStart}.`);
}
const payload = {
  claimant,
  reimbursementDate,
  expenses: items.map((item) => ({
    date: item.occurrenceDate,
    reason: item.title,
    amount: Number(item.amountCents ?? Math.round(Number(item.amount) * 100)) / 100,
    remark: "",
    receiptPath: item.receiptPath || undefined,
  })),
};
await fs.mkdir(path.dirname(outputPath), { recursive: true });
await fs.writeFile(outputPath, `${JSON.stringify(payload, null, 2)}\n`, "utf8");
console.log(JSON.stringify({ weekStart: allOpen ? undefined : weekStart, allOpen, itemCount: payload.expenses.length, total: payload.expenses.reduce((sum, item) => sum + Math.round(item.amount * 100), 0) / 100 }, null, 2));
