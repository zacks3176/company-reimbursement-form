/** Send one Thursday Feishu summary for the current open small-expense record. */
import fs from "node:fs/promises";
import { spawn } from "node:child_process";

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

function mondayFor(dateText) {
  const [year, month, day] = dateText.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  const weekday = date.getUTCDay() || 7;
  date.setUTCDate(date.getUTCDate() - weekday + 1);
  return date.toISOString().slice(0, 10);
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
const weekStart = mondayFor(today);
const week = state.weeks?.[weekStart];
if (!week || week.status !== "open" || !Array.isArray(week.items) || week.items.length === 0) {
  console.log(JSON.stringify({ sent: false, reason: "no_open_items", weekStart }, null, 2));
  process.exit(0);
}
if (week.reminderStatus === "notified") {
  console.log(JSON.stringify({ sent: false, reason: "already_notified", weekStart }, null, 2));
  process.exit(0);
}
const total = week.items.reduce((sum, item) => sum + Number(item.amountCents ?? Math.round(Number(item.amount) * 100)), 0) / 100;
const messagePrefix = String(config.messagePrefix || "小额报销提醒").trim();
const message = `${messagePrefix}：本周已记录 ${week.items.length} 笔，合计 ¥${total.toFixed(2)}。本机记录表已更新：${week.draftWorkbookPath}`;
if (dryRun) {
  console.log(JSON.stringify({ sent: false, dryRun: true, weekStart, recipient: config.openId, identity: config.identity, message }, null, 2));
  process.exit(0);
}

const cli = config.larkCliPath || process.env.LARK_CLI_PATH || "lark-cli.cmd";
try {
  await execute(cli, ["im", "+messages-send", "--user-id", config.openId, "--text", message, "--as", config.identity, "--idempotency-key", `small-expense-${weekStart}`]);
} catch (error) {
  throw new Error(`Unable to run Feishu CLI at '${cli}'. Set config.larkCliPath or LARK_CLI_PATH, then verify the CLI login. Original error: ${error.message}`);
}
week.reminderStatus = "notified";
week.remindedAt = new Date().toISOString();
await fs.writeFile(statePath, `${JSON.stringify(state, null, 2)}\n`, "utf8");
console.log(JSON.stringify({ sent: true, weekStart, itemCount: week.items.length, total }, null, 2));
