# 安装与验证

## 本地开发验证

克隆仓库后，在根目录运行：

```powershell
npm run check
npm run check:scripts
```

通过时，`verify-install.mjs` 会返回 `"ok": true`。`artifactRuntime: false` 仅表示当前终端没有加载 Codex 的内置表格运行时；这不代表 plugin 或 skill 安装失败。

源代码修改发生在这个 Git 仓库；安装后的 Skill 目录只是部署副本。修改后需要重新安装或部署，不要把部署副本当作源代码修改。

## 安装后试用

在 Codex 中安装本 plugin 后，新开一个任务并发送：

```text
Use $company-reimbursement-form to create a reimbursement form from my expense details and receipts.
```

首次测试的预期行为：Codex 先说明“确认后才导出、订单截图需要逐卡裁图、不会编造金额或票据”，然后询问并确认当前同事的默认报销人姓名。未提供姓名前，不应生成正式报销单。

## 个人配置

姓名、小额费用状态和提醒配置均应放在当前用户自己的 Codex 目录，不应提交到仓库。飞书提醒仅适用于已安装且登录 `lark-cli` 的 Windows 环境；不使用飞书时，可选择 Codex 提醒或不提醒。

星期四的飞书提醒会汇总每一周仍处于 open 状态且非空的小额费用。回复 `导出报销表格` 会合并导出所有 open 周，但不会关闭它们；只有明确回复 `已提交` 才能关闭指定周，且必须先确认对应提交工作簿文件存在。

注册提醒后，用以下命令验证当前用户的状态与配置：

```powershell
node .\plugins\company-reimbursement-form\skills\company-reimbursement-form\scripts\verify-install.mjs --state "$env:USERPROFILE\.codex\reimbursement-small-expenses.json" --config "$env:USERPROFILE\.codex\reimbursement-small-expenses-reminder.json"
```

输出会包含 `scheduledTask`、`reminderConfig` 和 `pendingOpenWeeks`。运行 `register-small-expense-reminder.ps1` 成功时还必须输出已验证的任务名称和 `NextRunTime`；没有 `NextRunTime` 时注册失败。

## 维护者说明

如果修改 plugin 内容，请保持以下路径不变：

```text
.codex-plugin/plugin.json
skills/company-reimbursement-form/SKILL.md
```

修改后重新运行本页开头的两项检查，再在新的 Codex 任务中进行最小费用确认测试。
