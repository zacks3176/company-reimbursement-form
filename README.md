# Company reimbursement form for Codex

一个用于填写公司费用报销单的 Codex skill。它会沿用仓库中的 Excel 模板，填入已确认的费用和凭证，并保留合计公式与版式。

> 适用范围：Windows + macOS + Codex。核心填单流程不需要配置飞书，也不需要把历史报销数据交给仓库。小额报销池和提醒均为可选功能；提醒可选飞书、Codex 或关闭。

## 30 秒安装

1. 下载或克隆仓库。
2. 将整个 `company-reimbursement-form` 文件夹复制到你的 `.codex/skills/` 目录（Windows：`%USERPROFILE%\.codex\skills\`；macOS：`~/.codex/skills/`）。
3. 新开一个 Codex 任务，发送：`Use $company-reimbursement-form to create a reimbursement form from my expense details and receipts.`
4. 如果 Codex 能显示并遵循本 skill 的报销确认流程，安装即完成。

详细说明、验证方式和排错见 [INSTALL.md](INSTALL.md)。

## 首次使用

首次发起时，Codex 应先说明以下规则：不编造日期、金额或票据；订单截图必须裁成逐笔订单卡片；正式导出前必须确认明细、报销人、日期与合计。随后它必须询问并确认你的默认报销人姓名，才开始收集费用。你可以选择把姓名保存到自己的 `.codex` 目录下 `company-reimbursement-form-profile.json`（Windows：`%USERPROFILE%\.codex\`；macOS：`~/.codex/`）；该文件不在仓库中，也不应提交 Git。

完成首次设置后，把费用明细和票据图片发给 Codex。它应先给出确认表；只有在你确认日期、金额、报销人和合计后，才生成正式工作簿。

最小示例：

```text
Use $company-reimbursement-form to create a reimbursement form.
报销人：张三
报销日期：2026-07-28
费用：2026-07-27，办公用品，45.60 元；无发票。
```

截图订单会要求使用每个订单卡片对应的独立裁剪凭证；整张订单截图不能作为最终凭证。

## 可选功能

### 小额报销池

仅在一笔费用已确认、实际支付金额低于 ¥100 时使用。状态文件必须放在当前用户自己的目录，例如：

```powershell
# Windows (PowerShell)
$state = Join-Path $env:USERPROFILE '.codex\reimbursement-small-expenses.json'
node .\scripts\update_small_expense_pool.mjs --state $state --input .\approved-expenses.json
```

```bash
# macOS / Linux
state="$HOME/.codex/reimbursement-small-expenses.json"
node ./scripts/update_small_expense_pool.mjs --state "$state" --input ./approved-expenses.json
```

### 自定义提醒：关闭、飞书或 Codex

这是可选功能，不会在安装时创建任务或发送消息。首次使用时，Codex 必须让每位同事选择：

- 不提醒：不保存提醒配置，也不创建任务；
- 飞书提醒：使用本机 Windows 计划任务和已登录的 Feishu CLI（仅 Windows，macOS 不可用）；
- Codex 提醒：使用 Codex 原生的定时自动化，不需要 Feishu CLI。

两种提醒都必须由同事确认时间与提示文本后才创建。提醒不等于已报销，也不能自动把周记录标记为已完成。

#### 飞书提醒（仅 Windows）

> 前置准备：飞书提醒依赖本机已安装并登录的 Feishu CLI（`lark-cli`），以及收件人的 `open_id`（以 `ou_` 开头）。如果你不确定这两项怎么获取，建议改选「Codex 提醒」或「不提醒」——这两项都不需要飞书，对小白更友好。

每位同事独立设置收件人、发送身份、星期、时间、消息前缀和任务名称。

1. 复制 `config/reminder.example.json` 到你的 `.codex` 目录下 `reimbursement-small-expenses-reminder.json`（Windows：`%USERPROFILE%\.codex\`；macOS：`~/.codex/`）。
2. 填入经过确认的 Feishu `openId`（即以 `ou_` 开头的 open_id）、发送身份、提醒星期（1=周一，7=周日）、时间、消息前缀、任务名称和（如需要）`larkCliPath`。
3. 先运行 `--dry-run` 验证。只有收件人、消息内容、时间和发送身份都获明确确认后，才运行 `scripts/register-small-expense-reminder.ps1` 创建 Windows 计划任务（此脚本仅支持 Windows；macOS 用户请改选 Codex 提醒）。

脚本优先使用配置中的 `larkCliPath`，其次使用环境变量 `LARK_CLI_PATH`，最后尝试系统 PATH 中的 `lark-cli.cmd`。

#### Codex 提醒

选择此项后，Codex 应先确认提醒星期、时间、提示文本和通知偏好，再通过 Codex 的原生自动化创建定时提醒。它不读取飞书配置，也不会创建 Windows 计划任务。更改或关闭 Codex 提醒也应通过 Codex 自动化管理，而不是修改本仓库脚本。

## 发布前检查

本 skill 附带的是公司模板和填写规则。公开发布前，请确认你有权公开模板、抬头、示例和业务规则；无法确认时请使用私有 GitHub 仓库，或先替换为获授权的脱敏模板。不要提交：报销单、票据、状态文件、Feishu 配置、`open_id`、令牌或任何个人信息。

本仓库采用 MIT 许可证，详见 [LICENSE](LICENSE)。

## 维护者检查

```powershell
# Windows (PowerShell)
node .\scripts\verify-install.mjs
node --check .\scripts\fill_reimbursement_form.mjs
node --check .\scripts\send_small_expense_reminder.mjs
```

```bash
# macOS / Linux
node ./scripts/verify-install.mjs
node --check ./scripts/fill_reimbursement_form.mjs
node --check ./scripts/send_small_expense_reminder.mjs
```

`verify-install.mjs` 会检查仓库关键文件，并报告当前 Node 环境是否能加载 Codex 随附的表格运行时。没有该运行时不影响 Codex 识别 skill，但不能保证命令行自动填表脚本可独立运行。

小额报销池生成正式输入的完整命令如下：

```powershell
# Windows (PowerShell)
node .\scripts\prepare_small_expense_reimbursement.mjs `
  --state $state `
  --week-start 2026-07-27 `
  --reimbursement-date 2026-07-30 `
  --claimant '张三' `
  --output .\payload.json
```

```bash
# macOS / Linux
node ./scripts/prepare_small_expense_reimbursement.mjs \
  --state "$state" \
  --week-start 2026-07-27 \
  --reimbursement-date 2026-07-30 \
  --claimant '张三' \
  --output ./payload.json
```
