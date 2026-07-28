/** Create fill_reimbursement_form.mjs input from one open weekly small-expense pool. */
import fs from "node:fs/promises";
import path from "node:path";

function argument(flag) {
  const index = process.argv.indexOf(flag);
  if (index < 0 || !process.argv[index + 1]) throw new Error(`Missing ${flag}`);
  return process.argv[index + 1];
}

const statePath = argument("--state");
const weekStart = argument("--week-start");
const reimbursementDate = argument("--reimbursement-date");
const outputPath = argument("--output");
const claimant = argument("--claimant");
const state = JSON.parse(await fs.readFile(statePath, "utf8"));
const week = state.weeks?.[weekStart];
if (!week || week.status === "processed" || !Array.isArray(week.items) || week.items.length === 0) {
  throw new Error(`No open small-expense pool for week ${weekStart}.`);
}
const payload = {
  claimant,
  reimbursementDate,
  expenses: week.items.map((item) => ({
    date: item.occurrenceDate,
    reason: item.title,
    amount: Number(item.amountCents ?? Math.round(Number(item.amount) * 100)) / 100,
    remark: "",
    receiptPath: item.receiptPath || undefined,
  })),
};
await fs.mkdir(path.dirname(outputPath), { recursive: true });
await fs.writeFile(outputPath, `${JSON.stringify(payload, null, 2)}\n`, "utf8");
console.log(JSON.stringify({ weekStart, itemCount: payload.expenses.length, total: payload.expenses.reduce((sum, item) => sum + Math.round(item.amount * 100), 0) / 100 }, null, 2));
