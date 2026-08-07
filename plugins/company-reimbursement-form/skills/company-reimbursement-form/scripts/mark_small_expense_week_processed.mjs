/** Mark a weekly pool as processed only after a reimbursement workbook exported successfully. */
import fs from "node:fs/promises";
import path from "node:path";

function argument(flag) {
  const index = process.argv.indexOf(flag);
  if (index < 0 || !process.argv[index + 1]) throw new Error(`Missing ${flag}`);
  return process.argv[index + 1];
}

function argumentsFor(flag) {
  const values = [];
  for (let index = 0; index < process.argv.length; index += 1) {
    if (process.argv[index] !== flag) continue;
    if (!process.argv[index + 1]) throw new Error(`Missing ${flag}`);
    values.push(process.argv[index + 1]);
  }
  if (values.length === 0) throw new Error(`Missing ${flag}`);
  return values;
}

const statePath = argument("--state");
const weekStarts = argumentsFor("--week-start");
const outputPath = argument("--output");
let outputStats;
try {
  outputStats = await fs.stat(outputPath);
} catch (error) {
  if (error?.code !== "ENOENT") throw error;
  throw new Error(`Claimed workbook does not exist: ${outputPath}`);
}
if (!outputStats.isFile() || path.extname(outputPath).toLowerCase() !== ".xlsx") {
  throw new Error(`Claimed workbook must be a regular .xlsx file: ${outputPath}`);
}
const state = JSON.parse(await fs.readFile(statePath, "utf8"));
const weeks = weekStarts.map((weekStart) => ({ weekStart, week: state.weeks?.[weekStart] }));
for (const { weekStart, week } of weeks) {
  if (week?.status !== "open" || !Array.isArray(week.items) || week.items.length === 0) {
    throw new Error(`No open non-empty pool for week ${weekStart}.`);
  }
}
const processedAt = new Date().toISOString();
for (const { week } of weeks) {
  week.status = "processed";
  week.processedOutput = outputPath;
  week.processedAt = processedAt;
}
await fs.writeFile(statePath, `${JSON.stringify(state, null, 2)}\n`, "utf8");
console.log(JSON.stringify({ weekStarts, status: "processed", processedOutput: outputPath }, null, 2));
