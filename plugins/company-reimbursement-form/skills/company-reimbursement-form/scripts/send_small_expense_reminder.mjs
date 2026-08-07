/** Send one Thursday Feishu summary for the current open small-expense record. */
import fs from "node:fs/promises";
import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { listOpenWeeks } from "./small-expense-state.mjs";

function argument(flag) {
  const index = process.argv.indexOf(flag);
  if (index < 0 || !process.argv[index + 1]) throw new Error(`Missing ${flag}`);
  return process.argv[index + 1];
}

function shanghaiToday() {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Shanghai", year: "numeric", month: "2-digit", day: "2-digit",
  }).formatToParts(new Date());
  const value = (type) => parts.find((part) => part.type === type)?.value;
  return `${value("year")}-${value("month")}-${value("day")}`;
}

function weekdayNumber(date) {
  return date.getUTCDay() || 7;
}

function execute(command, args) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { shell: process.platform === "win32", stdio: ["ignore", "pipe", "pipe"] });
    let stdout = "";
    let stderr = "";
    child.stdout.on("data", (chunk) => { stdout += chunk; });
    child.stderr.on("data", (chunk) => { stderr += chunk; });
    child.on("error", reject);
    child.on("close", (code) => code === 0 ? resolve(stdout) : reject(new Error(stderr || `${command} exited ${code}`)));
  });
}

function stableJson(value) {
  if (Array.isArray(value)) return `[${value.map(stableJson).join(",")}]`;
  if (value && typeof value === "object") {
    return `{${Object.keys(value).sort().map((key) => `${JSON.stringify(key)}:${stableJson(value[key])}`).join(",")}}`;
  }
  return JSON.stringify(value);
}

function digest(value) {
  return createHash("sha256").update(stableJson(value)).digest("hex");
}

const statePath = argument("--state");
const configPath = argument("--config");
const dryRun = process.argv.includes("--dry-run");
const today = process.argv.includes("--today") ? argument("--today") : shanghaiToday();
const date = new Date(`${today}T00:00:00Z`);
if (Number.isNaN(date.valueOf())) throw new Error(`Invalid --today date: ${today}`);

const config = JSON.parse(await fs.readFile(configPath, "utf8"));
if (config.channel !== "feishu") throw new Error("This script sends Feishu reminders only; set config.channel to feishu.");
if (!/^ou_[a-zA-Z0-9]+$/.test(String(config.openId ?? ""))) throw new Error("Config needs a Feishu recipient open_id in openId.");
if (!["bot", "user"].includes(config.identity)) throw new Error("Config identity must be bot or user.");
const reminderWeekday = Number(config.reminderWeekday ?? 4);
if (!Number.isInteger(reminderWeekday) || reminderWeekday < 1 || reminderWeekday > 7) throw new Error("Config reminderWeekday must be an integer from 1 (Monday) to 7 (Sunday).");
if (weekdayNumber(date) !== reminderWeekday) {
  console.log(JSON.stringify({ sent: false, reason: "not_scheduled_day", today, reminderWeekday }, null, 2));
  process.exit(0);
}
let state;
try {
  state = JSON.parse(await fs.readFile(statePath, "utf8"));
} catch (error) {
  if (dryRun && error?.code === "ENOENT") {
    console.log(JSON.stringify({ sent: false, dryRun: true, reason: "no_state_or_no_open_items" }, null, 2));
    process.exit(0);
  }
  throw error;
}
const openWeeks = listOpenWeeks(state);
if (openWeeks.length === 0) {
  console.log(JSON.stringify({ sent: false, reason: "no_open_items" }, null, 2));
  process.exit(0);
}
if (openWeeks.every(({ weekStart }) => state.weeks[weekStart].remindedOn === today)) {
  console.log(JSON.stringify({ sent: false, reason: "already_notified", today }, null, 2));
  process.exit(0);
}
const itemCount = openWeeks.reduce((sum, week) => sum + week.itemCount, 0);
const totalCents = openWeeks.reduce((sum, week) => sum + week.totalCents, 0);
const total = totalCents / 100;
const oldestWeekStart = openWeeks[0].weekStart;
const messagePrefix = String(config.messagePrefix || "小额报销提醒").trim();
const message = `${messagePrefix}：有 ${openWeeks.length} 周未提交报销，共 ${itemCount} 笔，合计 ¥${(totalCents / 100).toFixed(2)}。最早为 ${openWeeks[0].weekStart} 当周。回复“导出报销表格”可合并导出。`;
const reminderSnapshot = {
  message,
  openWeeks: openWeeks.map(({ weekStart, items }) => ({
    weekStart,
    items: [...items].sort((left, right) => stableJson(left).localeCompare(stableJson(right))),
  })),
};
const snapshotDigest = digest(reminderSnapshot);
const deliveryDigest = digest({ recipient: config.openId, identity: config.identity, scheduledDate: today, snapshotDigest });
const idempotencyKey = `ser-${today.replaceAll("-", "")}-${deliveryDigest.slice(0, 32)}`;
if (dryRun) {
  console.log(JSON.stringify({ sent: false, dryRun: true, openWeekCount: openWeeks.length, itemCount, total, oldestWeekStart, recipient: config.openId, identity: config.identity, message }, null, 2));
  process.exit(0);
}

const cli = config.larkCliPath || process.env.LARK_CLI_PATH || "lark-cli.cmd";
try {
  await execute(cli, ["im", "+messages-send", "--user-id", config.openId, "--text", message, "--as", config.identity, "--idempotency-key", idempotencyKey]);
} catch (error) {
  throw new Error(`Unable to run Feishu CLI at '${cli}'. Set config.larkCliPath or LARK_CLI_PATH, then verify the CLI login. Original error: ${error.message}`);
}
for (const { weekStart } of openWeeks) {
  const week = state.weeks[weekStart];
  week.reminderStatus = "notified";
  week.remindedAt = new Date().toISOString();
  week.remindedOn = today;
}
await fs.writeFile(statePath, `${JSON.stringify(state, null, 2)}\n`, "utf8");
console.log(JSON.stringify({ sent: true, openWeekCount: openWeeks.length, itemCount, total, oldestWeekStart }, null, 2));
