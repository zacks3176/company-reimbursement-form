import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";

import { runScript } from "./helpers/run-script.mjs";

async function createFixture(t) {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), "reminder-install-and-close-"));
  t.after(() => fs.rm(directory, { recursive: true, force: true }));

  const statePath = path.join(directory, "state.json");
  const configPath = path.join(directory, "config.json");
  const missingWorkbook = path.join(directory, "missing.xlsx");
  const existingWorkbook = path.join(directory, "submitted.xlsx");
  const badCliConfig = path.join(directory, "bad-cli-config.json");
  await fs.writeFile(statePath, `${JSON.stringify({ weeks: {
    "2026-07-27": {
      status: "open",
      reminderStatus: "pending",
      items: [{ occurrenceDate: "2026-07-29", title: "云服务", amountCents: 3800, sourceId: "codex#1" }],
    },
    "2026-08-03": {
      status: "open",
      reminderStatus: "pending",
      items: [{ occurrenceDate: "2026-08-05", title: "网络服务", amountCents: 1600, sourceId: "vpn#1" }],
    },
  } }, null, 2)}\n`, "utf8");
  await fs.writeFile(configPath, `${JSON.stringify({
    channel: "feishu",
    openId: "ou_testrecipient",
    identity: "bot",
    reminderWeekday: 4,
    reminderTime: "16:00",
    messagePrefix: "小额报销提醒",
    taskName: "small-expense-reminder-test",
  }, null, 2)}\n`, "utf8");
  await fs.writeFile(badCliConfig, `${JSON.stringify({
    channel: "feishu",
    openId: "ou_testrecipient",
    identity: "bot",
    reminderWeekday: 4,
    larkCliPath: path.join(directory, "missing-lark-cli"),
  }, null, 2)}\n`, "utf8");
  return { statePath, configPath, missingWorkbook, existingWorkbook, badCliConfig };
}

test("refuses to close a week when the claimed workbook does not exist", async (t) => {
  const { statePath, missingWorkbook } = await createFixture(t);

  await assert.rejects(
    () => runScript("mark_small_expense_week_processed.mjs", ["--state", statePath, "--week-start", "2026-07-27", "--output", missingWorkbook]),
    /does not exist/,
  );
  assert.equal(JSON.parse(await fs.readFile(statePath, "utf8")).weeks["2026-07-27"].status, "open");
});

test("closes only explicitly named open weeks after workbook verification", async (t) => {
  const { statePath, existingWorkbook } = await createFixture(t);
  await fs.writeFile(existingWorkbook, "verified workbook", "utf8");

  await runScript("mark_small_expense_week_processed.mjs", [
    "--state", statePath, "--week-start", "2026-07-27", "--output", existingWorkbook,
  ]);
  const state = JSON.parse(await fs.readFile(statePath, "utf8"));
  assert.equal(state.weeks["2026-07-27"].status, "processed");
  assert.equal(state.weeks["2026-08-03"].status, "open");
});

test("a failed Feishu invocation keeps every open week pending", async (t) => {
  const { statePath, badCliConfig } = await createFixture(t);

  await assert.rejects(
    () => runScript("send_small_expense_reminder.mjs", ["--state", statePath, "--config", badCliConfig, "--today", "2026-08-06"]),
    /Unable to run Feishu CLI/,
  );
  const state = JSON.parse(await fs.readFile(statePath, "utf8"));
  assert.equal(state.weeks["2026-07-27"].reminderStatus, "pending");
  assert.equal(state.weeks["2026-08-03"].reminderStatus, "pending");
});

test("installation verification reports reminder configuration and pending open weeks", async (t) => {
  const { statePath, configPath } = await createFixture(t);

  const { stdout } = await runScript("verify-install.mjs", ["--state", statePath, "--config", configPath]);
  const report = JSON.parse(stdout);
  assert.equal(report.reminderConfig.exists, true);
  assert.equal(report.reminderConfig.valid, true);
  assert.equal(report.scheduledTask.taskName, "small-expense-reminder-test");
  assert.deepEqual(report.pendingOpenWeeks, ["2026-07-27", "2026-08-03"]);
});
