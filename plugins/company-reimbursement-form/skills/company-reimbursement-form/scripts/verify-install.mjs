import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { listOpenWeeks } from "./small-expense-state.mjs";

function optionalArgument(flag) {
  const index = process.argv.indexOf(flag);
  if (index < 0) return undefined;
  if (!process.argv[index + 1]) throw new Error(`Missing ${flag}`);
  return process.argv[index + 1];
}

async function readJsonReport(filePath, label) {
  if (!filePath) return { supplied: false, exists: false };
  try {
    return { supplied: true, exists: true, value: JSON.parse(await fs.readFile(filePath, "utf8")) };
  } catch (error) {
    return { supplied: true, exists: false, error: `${label} could not be read: ${error.message}` };
  }
}

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const requiredFiles = [
  "SKILL.md",
  "INSTALL.md",
  "assets/reimbursement-form-template.xlsx",
  "references/filling-guide.md",
  "scripts/fill_reimbursement_form.mjs",
  "scripts/send_small_expense_reminder.mjs",
  "scripts/register-small-expense-reminder.ps1",
  "scripts/mark_small_expense_week_processed.mjs",
  "config/reminder.example.json",
];
const missing = [];
for (const relativePath of requiredFiles) {
  try {
    await fs.access(path.join(root, relativePath));
  } catch {
    missing.push(relativePath);
  }
}

let artifactRuntime = false;
try {
  await import("@oai/artifact-tool");
  artifactRuntime = true;
} catch {
  // This dependency is bundled with the Codex spreadsheet runtime, not installed from npm.
}

const statePath = optionalArgument("--state");
const configPath = optionalArgument("--config");
const stateFile = await readJsonReport(statePath, "State file");
const configFile = await readJsonReport(configPath, "Reminder config");
const config = configFile.value;
const configErrors = [];
if (configFile.supplied && configFile.exists) {
  if (config.channel !== "feishu") configErrors.push("channel must be feishu");
  if (!/^ou_[a-zA-Z0-9]+$/.test(String(config.openId ?? ""))) configErrors.push("openId must be a Feishu open_id");
  if (!["bot", "user"].includes(config.identity)) configErrors.push("identity must be bot or user");
  if (!Number.isInteger(Number(config.reminderWeekday)) || Number(config.reminderWeekday) < 1 || Number(config.reminderWeekday) > 7) configErrors.push("reminderWeekday must be 1 through 7");
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(String(config.reminderTime ?? ""))) configErrors.push("reminderTime must use HH:mm");
  if (!String(config.taskName ?? "").trim()) configErrors.push("taskName is required");
}
const pendingOpenWeeks = stateFile.exists ? listOpenWeeks(stateFile.value).map(({ weekStart }) => weekStart) : [];
const reminderConfig = {
  supplied: configFile.supplied,
  exists: configFile.exists,
  path: configPath,
  valid: configFile.exists && configErrors.length === 0,
  errors: configFile.exists ? configErrors : configFile.error ? [configFile.error] : [],
};
const scheduledTask = {
  taskName: reminderConfig.valid ? config.taskName : null,
  configured: reminderConfig.valid,
  verification: reminderConfig.valid
    ? "Run register-small-expense-reminder.ps1 to verify the Windows task action, weekly trigger, and NextRunTime."
    : "Provide a valid --config file before registering a Windows reminder task.",
};

const report = {
  ok: missing.length === 0,
  node: process.version,
  skillRoot: root,
  requiredFiles: { missing },
  artifactRuntime,
  scheduledTask,
  reminderConfig,
  pendingOpenWeeks,
  nextStep: missing.length > 0
    ? "Installation incomplete: missing required files. Re-extract the skill folder and preserve its directory structure."
    : artifactRuntime
      ? "Start a new Codex task and use the default reimbursement prompt."
      : "Core skill installation is complete. Run automated scripts only from a Codex workspace with the bundled spreadsheet runtime available.",
};
console.log(JSON.stringify(report, null, 2));
process.exitCode = report.ok ? 0 : 1;
