# Unsubmitted Reimbursement Closure Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Keep every approved, unsubmitted small expense visible in Thursday reminders and make an unqualified export combine every open week into one verified workbook.

**Architecture:** Add a small pure state module that validates, lists, and totals open weeks. The reminder and export-preparation scripts consume that module rather than selecting only the calendar week containing today. Preserve the JSON state file as the sole local data store; no MCP service is introduced.

**Tech Stack:** Node.js 20+, native `node:test`, Windows Task Scheduler PowerShell, lark-cli, and the existing `@oai/artifact-tool` workbook script.

## Global Constraints

- Store small expenses in the Monday–Sunday week derived from their actual `occurrenceDate` in `Asia/Shanghai`.
- A reminder or export never changes `status: "open"`; only an explicit close command may set `status: "processed"`.
- An unqualified export includes every non-empty open week, ordered by occurrence date then source id.
- Send no reminder state update until lark-cli returns success; delivery failure stays retryable.
- Keep the supplied workbook template and existing receipt-image checks unchanged.
- Run every test with Node's built-in test runner; do not add external dependencies.

---

### Task 1: Add reusable open-week state operations with regression tests

**Files:**
- Create: `plugins/company-reimbursement-form/skills/company-reimbursement-form/scripts/small-expense-state.mjs`
- Create: `test/small-expense-state.test.mjs`
- Create: `test/helpers/run-script.mjs`
- Modify: `plugins/company-reimbursement-form/skills/company-reimbursement-form/scripts/update_small_expense_pool.mjs:10-122`
- Modify: `package.json:6-10`

**Interfaces:**
- Produces `mondayFor(occurrenceDate: string): string`.
- Produces `listOpenWeeks(state: object): Array<{weekStart: string, items: object[], itemCount: number, totalCents: number}>` sorted by `weekStart` ascending.
- Produces `listOpenItems(state: object): Array<object>` sorted by `occurrenceDate`, then `sourceId`.
- Produces `assertWeekIntegrity(state: object): void`, throwing when an item's occurrence date does not map to its containing week key.
- Produces `runScript(scriptName: string, args: string[]): Promise<{stdout: string, stderr: string}>` for CLI integration tests; it rejects with the child-process stderr on a non-zero exit.
- `update_small_expense_pool.mjs` imports these functions and validates the complete state immediately before writing it.

- [ ] **Step 1: Write failing state tests**

```js
import test from "node:test";
import assert from "node:assert/strict";
import { assertWeekIntegrity, listOpenItems, listOpenWeeks } from "../plugins/company-reimbursement-form/skills/company-reimbursement-form/scripts/small-expense-state.mjs";

test("returns every non-empty open week and sorts oldest first", () => {
  const weeks = listOpenWeeks({ weeks: {
    "2026-08-03": { status: "open", items: [{ occurrenceDate: "2026-08-05", amountCents: 1600, sourceId: "vpn#1" }] },
    "2026-07-27": { status: "open", items: [{ occurrenceDate: "2026-08-01", amountCents: 3800, sourceId: "codex#1" }] },
    "2026-07-20": { status: "processed", items: [{ occurrenceDate: "2026-07-21", amountCents: 3401, sourceId: "old#1" }] },
  }});
  assert.deepEqual(weeks.map(({ weekStart, itemCount, totalCents }) => ({ weekStart, itemCount, totalCents })), [
    { weekStart: "2026-07-27", itemCount: 1, totalCents: 3800 },
    { weekStart: "2026-08-03", itemCount: 1, totalCents: 1600 },
  ]);
});

test("rejects an expense stored under a week other than its occurrence-date Monday", () => {
  assert.throws(() => assertWeekIntegrity({ weeks: {
    "2026-08-03": { status: "open", items: [{ occurrenceDate: "2026-07-29", amountCents: 600, sourceId: "battery#1" }] },
  }}), /2026-07-29.*2026-07-27/);
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `node --test test/small-expense-state.test.mjs`

Expected: FAIL because `small-expense-state.mjs` does not exist.

- [ ] **Step 3: Implement the state module and integrate the pool writer**

```js
export function listOpenWeeks(state) {
  return Object.entries(state.weeks ?? {})
    .filter(([, week]) => week.status === "open" && Array.isArray(week.items) && week.items.length > 0)
    .map(([weekStart, week]) => ({ weekStart, items: week.items, itemCount: week.items.length,
      totalCents: week.items.reduce((sum, item) => sum + Number(item.amountCents), 0) }))
    .sort((a, b) => a.weekStart.localeCompare(b.weekStart));
}
```

Call `assertWeekIntegrity(state)` after normalizing all weeks and before `fs.writeFile` in the pool updater. Keep its existing duplicate-source and processed-week behavior.

Create the shared CLI test helper:

```js
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import path from "node:path";

const execFileAsync = promisify(execFile);
const scriptsRoot = path.resolve("plugins/company-reimbursement-form/skills/company-reimbursement-form/scripts");

export async function runScript(scriptName, args) {
  return execFileAsync(process.execPath, [path.join(scriptsRoot, scriptName), ...args]);
}
```

- [ ] **Step 4: Run the focused tests and script syntax checks**

Run: `node --test test/small-expense-state.test.mjs && npm run check:scripts`

Expected: PASS.

- [ ] **Step 5: Commit the state boundary**

```bash
git add package.json test/helpers/run-script.mjs test/small-expense-state.test.mjs plugins/company-reimbursement-form/skills/company-reimbursement-form/scripts/small-expense-state.mjs plugins/company-reimbursement-form/skills/company-reimbursement-form/scripts/update_small_expense_pool.mjs
git commit -m "feat: validate and list open reimbursement weeks"
```

### Task 2: Make reminders and export preparation backlog-aware

**Files:**
- Modify: `plugins/company-reimbursement-form/skills/company-reimbursement-form/scripts/send_small_expense_reminder.mjs:1-97`
- Modify: `plugins/company-reimbursement-form/skills/company-reimbursement-form/scripts/prepare_small_expense_reimbursement.mjs:1-34`
- Create: `test/pending-reimbursement-flow.test.mjs`
- Modify: `package.json:6-10`

**Interfaces:**
- `send_small_expense_reminder.mjs --state <file> --config <file> [--today YYYY-MM-DD] [--dry-run]` reports `openWeekCount`, `itemCount`, `total`, and `oldestWeekStart`.
- `prepare_small_expense_reimbursement.mjs --state <file> --all-open --reimbursement-date YYYY-MM-DD --output <file> --claimant <name>` writes one fill-script payload from all open items.
- Existing `--week-start YYYY-MM-DD` remains supported and is mutually exclusive with `--all-open`.

- [ ] **Step 1: Write failing reminder and combined-export tests**

```js
test("Thursday dry run includes old and current open weeks", async () => {
  const { stdout } = await runScript("send_small_expense_reminder.mjs", ["--state", statePath, "--config", configPath, "--today", "2026-08-06", "--dry-run"]);
  const result = JSON.parse(stdout);
  assert.equal(result.openWeekCount, 2);
  assert.equal(result.itemCount, 2);
  assert.equal(result.total, 54);
  assert.equal(result.oldestWeekStart, "2026-07-27");
});

test("all-open export keeps actual occurrence dates and leaves every week open", async () => {
  await runScript("prepare_small_expense_reimbursement.mjs", ["--state", statePath, "--all-open", "--claimant", "Zacks", "--reimbursement-date", "2026-08-07", "--output", payloadPath]);
  const payload = JSON.parse(await fs.readFile(payloadPath, "utf8"));
  assert.deepEqual(payload.expenses.map((item) => item.date), ["2026-07-29", "2026-08-05"]);
  assert.equal(JSON.parse(await fs.readFile(statePath, "utf8")).weeks["2026-07-27"].status, "open");
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `node --test test/pending-reimbursement-flow.test.mjs`

Expected: FAIL because the reminder selects only `mondayFor(today)` and `--all-open` is unsupported.

- [ ] **Step 3: Implement backlog-aware selection and messages**

Use `listOpenWeeks` in the reminder. If none exist, retain `no_open_items`. Otherwise compose this exact message shape:

```js
const message = `${messagePrefix}：有 ${openWeeks.length} 周未提交报销，共 ${itemCount} 笔，合计 ¥${(totalCents / 100).toFixed(2)}。最早为 ${openWeeks[0].weekStart} 当周。回复“导出报销表格”可合并导出。`;
```

Use an idempotency key based on the scheduled date, `small-expense-reminder-${today}`, so a failed send remains retryable and a same-day successful retry cannot duplicate the message. In the export preparer, reject simultaneous `--week-start` and `--all-open`, and build the all-open payload from `listOpenItems(state)`.

- [ ] **Step 4: Run focused flow tests and all checks**

Run: `node --test test/pending-reimbursement-flow.test.mjs && npm run check:scripts && npm run check`

Expected: PASS; a dry run with a missing state still reports `no_state_or_no_open_items`.

- [ ] **Step 5: Commit backlog behavior**

```bash
git add package.json test/pending-reimbursement-flow.test.mjs plugins/company-reimbursement-form/skills/company-reimbursement-form/scripts/send_small_expense_reminder.mjs plugins/company-reimbursement-form/skills/company-reimbursement-form/scripts/prepare_small_expense_reimbursement.mjs
git commit -m "feat: remind and export all open reimbursement weeks"
```

### Task 3: Verify closure, installation, documentation, and release readiness

**Files:**
- Modify: `plugins/company-reimbursement-form/skills/company-reimbursement-form/scripts/mark_small_expense_week_processed.mjs:1-20`
- Modify: `plugins/company-reimbursement-form/skills/company-reimbursement-form/scripts/register-small-expense-reminder.ps1:1-21`
- Modify: `plugins/company-reimbursement-form/skills/company-reimbursement-form/scripts/verify-install.mjs:5-43`
- Modify: `plugins/company-reimbursement-form/skills/company-reimbursement-form/SKILL.md`
- Modify: `plugins/company-reimbursement-form/skills/company-reimbursement-form/INSTALL.md`
- Create: `test/reminder-install-and-close.test.mjs`

**Interfaces:**
- `mark_small_expense_week_processed.mjs --state <file> --week-start <date> [--week-start <date>...] --output <existing-xlsx>` closes only named open weeks after confirming the output file exists.
- `register-small-expense-reminder.ps1` exits non-zero unless the registered Windows task action, weekly trigger, and next run time match config.
- `verify-install.mjs --state <file> --config <file>` reports `scheduledTask`, `reminderConfig`, and `pendingOpenWeeks` alongside existing file checks.

- [ ] **Step 1: Write failing closure and verification tests**

```js
test("refuses to close a week when the claimed workbook does not exist", async () => {
  await assert.rejects(() => runScript("mark_small_expense_week_processed.mjs", ["--state", statePath, "--week-start", "2026-07-27", "--output", missingWorkbook]), /does not exist/);
  assert.equal(JSON.parse(await fs.readFile(statePath, "utf8")).weeks["2026-07-27"].status, "open");
});

test("a failed Feishu invocation keeps every open week pending", async () => {
  await assert.rejects(() => runScript("send_small_expense_reminder.mjs", ["--state", statePath, "--config", badCliConfig, "--today", "2026-08-06"]), /Unable to run Feishu CLI/);
  assert.equal(JSON.parse(await fs.readFile(statePath, "utf8")).weeks["2026-07-27"].reminderStatus, "pending");
});
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `node --test test/reminder-install-and-close.test.mjs`

Expected: FAIL because closure accepts a nonexistent output and installation checks do not inspect the scheduled task.

- [ ] **Step 3: Implement validated closure and installation checks**

Before modifying any week, call `fs.access(outputPath)` and validate all requested weeks are open and non-empty. Update the PowerShell registration script to call `Get-ScheduledTask` and `Get-ScheduledTaskInfo` after registration, verify task name/action/trigger, and emit `NextRunTime`. Extend `verify-install.mjs` to verify its required reminder scripts/config examples and report whether a supplied state has pending open weeks.

- [ ] **Step 4: Document the user workflow and deployment boundary**

Update `SKILL.md` and `INSTALL.md` with these exact rules: source changes occur in this Git repository; the installed Skill directory is a deployment copy; Thursday reminds every open week; `导出报销表格` combines all open weeks; `已提交` is the only closure trigger. Document the installation verification command and its expected task/next-run output.

- [ ] **Step 5: Run complete verification**

Run: `node --test test/*.test.mjs && npm run check:scripts && npm run check`

Expected: PASS. Then run the reminder script with `--dry-run --today <a Thursday>` against a fixture with an old and current open week and confirm the output contains both weeks and their combined total.

- [ ] **Step 6: Commit release-ready behavior**

```bash
git add package.json test plugins/company-reimbursement-form/skills/company-reimbursement-form
git commit -m "feat: harden reimbursement reminder lifecycle"
```

## Review checklist

- Task 1 covers cross-week integrity and exposes all open weeks.
- Task 2 covers missed-week reminders, retry-safe messaging, and combined export.
- Task 3 covers explicit close, scheduler installation proof, documentation, and end-to-end regression checks.
- No task introduces an MCP server or external dependency.
