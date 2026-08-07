import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";

import { runScript } from "./helpers/run-script.mjs";

async function createFixture(t) {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), "pending-reimbursement-flow-"));
  t.after(() => fs.rm(directory, { recursive: true, force: true }));

  const statePath = path.join(directory, "state.json");
  const configPath = path.join(directory, "config.json");
  const payloadPath = path.join(directory, "payload.json");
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
    "2026-07-20": {
      status: "processed",
      items: [{ occurrenceDate: "2026-07-21", title: "已处理", amountCents: 3401, sourceId: "old#1" }],
    },
  } }, null, 2)}\n`, "utf8");
  await fs.writeFile(configPath, `${JSON.stringify({
    channel: "feishu",
    openId: "ou_testrecipient",
    identity: "bot",
    reminderWeekday: 4,
    messagePrefix: "小额报销提醒",
  }, null, 2)}\n`, "utf8");
  return { statePath, configPath, payloadPath };
}

test("Thursday dry run includes old and current open weeks", async (t) => {
  const { statePath, configPath } = await createFixture(t);

  const { stdout } = await runScript("send_small_expense_reminder.mjs", [
    "--state", statePath, "--config", configPath, "--today", "2026-08-06", "--dry-run",
  ]);
  const result = JSON.parse(stdout);

  assert.equal(result.openWeekCount, 2);
  assert.equal(result.itemCount, 2);
  assert.equal(result.total, 54);
  assert.equal(result.oldestWeekStart, "2026-07-27");
  assert.equal(result.message, "小额报销提醒：有 2 周未提交报销，共 2 笔，合计 ¥54.00。最早为 2026-07-27 当周。回复“导出报销表格”可合并导出。");
});

test("all-open export keeps actual occurrence dates and leaves every week open", async (t) => {
  const { statePath, payloadPath } = await createFixture(t);

  await runScript("prepare_small_expense_reimbursement.mjs", [
    "--state", statePath, "--all-open", "--claimant", "Zacks", "--reimbursement-date", "2026-08-07", "--output", payloadPath,
  ]);
  const payload = JSON.parse(await fs.readFile(payloadPath, "utf8"));
  const state = JSON.parse(await fs.readFile(statePath, "utf8"));

  assert.deepEqual(payload.expenses.map((item) => item.date), ["2026-07-29", "2026-08-05"]);
  assert.equal(state.weeks["2026-07-27"].status, "open");
  assert.equal(state.weeks["2026-08-03"].status, "open");
});

test("all-open and week-start cannot be used together", async (t) => {
  const { statePath, payloadPath } = await createFixture(t);

  await assert.rejects(
    () => runScript("prepare_small_expense_reimbursement.mjs", [
      "--state", statePath, "--all-open", "--week-start", "2026-08-03", "--claimant", "Zacks", "--reimbursement-date", "2026-08-07", "--output", payloadPath,
    ]),
    /mutually exclusive/,
  );
});
