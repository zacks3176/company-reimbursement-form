import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";

import { runScript } from "./helpers/run-script.mjs";

function openState() {
  return { weeks: {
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
  } };
}

async function writeOpenState(statePath, state = openState()) {
  await fs.writeFile(statePath, `${JSON.stringify(state, null, 2)}\n`, "utf8");
}

async function writeSuccessfulCli(directory) {
  const scriptPath = path.join(directory, "fake-lark-cli.mjs");
  const logPath = path.join(directory, "fake-lark-cli.log");
  await fs.writeFile(scriptPath, [
    "import fs from \"node:fs\";",
    "const [logPath, ...args] = process.argv.slice(2);",
    "fs.appendFileSync(logPath, `${JSON.stringify(args)}\\n`, \"utf8\");",
    "",
  ].join("\n"), "utf8");

  if (process.platform === "win32") {
    const cliPath = path.join(directory, "fake-lark-cli.cmd");
    await fs.writeFile(cliPath, "@node \"%~dp0fake-lark-cli.mjs\" \"%~dp0fake-lark-cli.log\" %*\r\n", "utf8");
    return { cliPath, logPath };
  }

  const cliPath = path.join(directory, "fake-lark-cli");
  await fs.writeFile(cliPath, "#!/bin/sh\nexec node \"$(dirname \"$0\")/fake-lark-cli.mjs\" \"$(dirname \"$0\")/fake-lark-cli.log\" \"$@\"\n", { mode: 0o755 });
  return { cliPath, logPath };
}

async function readCliCalls(logPath) {
  return (await fs.readFile(logPath, "utf8")).trim().split("\n").map((line) => JSON.parse(line));
}

async function createFixture(t) {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), "reminder-install-and-close-"));
  t.after(() => fs.rm(directory, { recursive: true, force: true }));

  const statePath = path.join(directory, "state.json");
  const configPath = path.join(directory, "config.json");
  const missingWorkbook = path.join(directory, "missing.xlsx");
  const existingWorkbook = path.join(directory, "submitted.xlsx");
  const badCliConfig = path.join(directory, "bad-cli-config.json");
  const successfulCliConfig = path.join(directory, "successful-cli-config.json");
  const { cliPath, logPath: fakeCliLog } = await writeSuccessfulCli(directory);
  await writeOpenState(statePath);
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
  await fs.writeFile(successfulCliConfig, `${JSON.stringify({
    channel: "feishu",
    openId: "ou_testrecipient",
    identity: "bot",
    reminderWeekday: 4,
    messagePrefix: "小额报销提醒",
    larkCliPath: cliPath,
  }, null, 2)}\n`, "utf8");
  return { statePath, configPath, missingWorkbook, existingWorkbook, badCliConfig, successfulCliConfig, fakeCliLog };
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
  await fs.writeFile(existingWorkbook, Buffer.from([0x50, 0x4b, 0x03, 0x04]));

  await runScript("mark_small_expense_week_processed.mjs", [
    "--state", statePath, "--week-start", "2026-07-27", "--output", existingWorkbook,
  ]);
  const state = JSON.parse(await fs.readFile(statePath, "utf8"));
  assert.equal(state.weeks["2026-07-27"].status, "processed");
  assert.equal(state.weeks["2026-08-03"].status, "open");
});

test("closes multiple explicitly named open weeks after workbook verification", async (t) => {
  const { statePath, existingWorkbook } = await createFixture(t);
  await fs.writeFile(existingWorkbook, Buffer.from([0x50, 0x4b, 0x03, 0x04]));

  await runScript("mark_small_expense_week_processed.mjs", [
    "--state", statePath,
    "--week-start", "2026-07-27",
    "--week-start", "2026-08-03",
    "--output", existingWorkbook,
  ]);
  const state = JSON.parse(await fs.readFile(statePath, "utf8"));
  assert.equal(state.weeks["2026-07-27"].status, "processed");
  assert.equal(state.weeks["2026-08-03"].status, "processed");
  assert.equal(state.weeks["2026-07-27"].processedOutput, existingWorkbook);
  assert.equal(state.weeks["2026-08-03"].processedOutput, existingWorkbook);
});

test("refuses directory and non-xlsx outputs without mutating state", async (t) => {
  const { statePath } = await createFixture(t);
  const directoryOutput = path.join(path.dirname(statePath), "folder.xlsx");
  const nonXlsxOutput = path.join(path.dirname(statePath), "submitted.txt");
  await fs.mkdir(directoryOutput);
  await fs.writeFile(nonXlsxOutput, "not a workbook", "utf8");

  for (const outputPath of [directoryOutput, nonXlsxOutput]) {
    await writeOpenState(statePath);
    await assert.rejects(
      () => runScript("mark_small_expense_week_processed.mjs", [
        "--state", statePath, "--week-start", "2026-07-27", "--output", outputPath,
      ]),
      /regular \.xlsx file/,
    );
    const state = JSON.parse(await fs.readFile(statePath, "utf8"));
    assert.equal(state.weeks["2026-07-27"].status, "open");
    assert.equal(state.weeks["2026-08-03"].status, "open");
  }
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

test("successful reminder idempotency keys are stable per snapshot and diverge by recipient, identity, and contents", async (t) => {
  const { statePath, successfulCliConfig, fakeCliLog } = await createFixture(t);
  const baseConfig = JSON.parse(await fs.readFile(successfulCliConfig, "utf8"));

  await runScript("send_small_expense_reminder.mjs", [
    "--state", statePath, "--config", successfulCliConfig, "--today", "2026-08-06",
  ]);
  await writeOpenState(statePath);
  await runScript("send_small_expense_reminder.mjs", [
    "--state", statePath, "--config", successfulCliConfig, "--today", "2026-08-06",
  ]);

  await writeOpenState(statePath);
  await fs.writeFile(successfulCliConfig, `${JSON.stringify({ ...baseConfig, openId: "ou_otherrecipient" }, null, 2)}\n`, "utf8");
  await runScript("send_small_expense_reminder.mjs", [
    "--state", statePath, "--config", successfulCliConfig, "--today", "2026-08-06",
  ]);

  await writeOpenState(statePath);
  await fs.writeFile(successfulCliConfig, `${JSON.stringify({ ...baseConfig, identity: "user" }, null, 2)}\n`, "utf8");
  await runScript("send_small_expense_reminder.mjs", [
    "--state", statePath, "--config", successfulCliConfig, "--today", "2026-08-06",
  ]);

  const changedState = openState();
  changedState.weeks["2026-08-03"].items[0].title = "同金额的新内容";
  await writeOpenState(statePath, changedState);
  await fs.writeFile(successfulCliConfig, `${JSON.stringify(baseConfig, null, 2)}\n`, "utf8");
  await runScript("send_small_expense_reminder.mjs", [
    "--state", statePath, "--config", successfulCliConfig, "--today", "2026-08-06",
  ]);

  await writeOpenState(statePath);
  await fs.writeFile(successfulCliConfig, `${JSON.stringify({ ...baseConfig, messagePrefix: "待提交费用" }, null, 2)}\n`, "utf8");
  await runScript("send_small_expense_reminder.mjs", [
    "--state", statePath, "--config", successfulCliConfig, "--today", "2026-08-06",
  ]);

  const calls = await readCliCalls(fakeCliLog);
  const keys = calls.map((args) => args[args.indexOf("--idempotency-key") + 1]);
  assert.equal(keys.length, 6);
  assert.ok(keys.every((key) => typeof key === "string" && key.length <= 50));
  assert.equal(keys[0], keys[1]);
  assert.notEqual(keys[0], keys[2]);
  assert.notEqual(keys[0], keys[3]);
  assert.notEqual(keys[0], keys[4]);
  assert.notEqual(keys[0], keys[5]);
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
