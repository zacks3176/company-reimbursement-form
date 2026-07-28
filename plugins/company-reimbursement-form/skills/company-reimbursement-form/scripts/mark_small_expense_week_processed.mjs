/** Mark a weekly pool as processed only after a reimbursement workbook exported successfully. */
import fs from "node:fs/promises";

function argument(flag) {
  const index = process.argv.indexOf(flag);
  if (index < 0 || !process.argv[index + 1]) throw new Error(`Missing ${flag}`);
  return process.argv[index + 1];
}

const statePath = argument("--state");
const weekStart = argument("--week-start");
const outputPath = argument("--output");
const state = JSON.parse(await fs.readFile(statePath, "utf8"));
const week = state.weeks?.[weekStart];
if (!week || !Array.isArray(week.items) || week.items.length === 0) throw new Error(`No pool for week ${weekStart}.`);
week.status = "processed";
week.processedOutput = outputPath;
week.processedAt = new Date().toISOString();
await fs.writeFile(statePath, `${JSON.stringify(state, null, 2)}\n`, "utf8");
console.log(JSON.stringify({ weekStart, status: week.status, processedOutput: outputPath }, null, 2));
