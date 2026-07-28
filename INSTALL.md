# 安装与验证

## 安装前条件

- 已安装并能正常打开 Codex。
- 已安装 Node.js 20 或更高版本（用于运行安装自检和辅助脚本）。在终端执行 `node -v` 可查看版本（Windows 用 PowerShell，macOS 用「终端」App）；未安装可从 https://nodejs.org 下载 LTS 版。核心填单在 Codex 内完成，不装 Node 也能用，但无法跑 `verify-install.mjs` 等本机脚本。
- 对自己的 `.codex/skills` 目录有写入权限（Windows：`%USERPROFILE%\.codex\skills`；macOS：`~/.codex/skills`）。
- 需要生成 Excel 时，建议在 Codex 内执行；skill 会使用 Codex 的表格运行时。Microsoft Excel 只用于额外的本机版式复核，不是安装前置条件。

## 安装步骤

1. 获取仓库内容，保留目录名 `company-reimbursement-form`。
2. 关闭正在使用旧版本 skill 的 Codex 任务。
3. 复制目录到：

   ```text
   # Windows
   %USERPROFILE%\.codex\skills\company-reimbursement-form
   # macOS
   ~/.codex/skills/company-reimbursement-form
   ```

4. 新建 Codex 任务（不要沿用旧任务），输入：

   ```text
   Use $company-reimbursement-form to create a reimbursement form from my expense details and receipts.
   ```

5. 首次测试时，预期行为是：Codex 先说明“确认后才导出、订单截图需要逐卡裁图、不会编造金额或票据”，然后询问你的默认报销人姓名及是否保存到本机，并提供提醒三选一：不提醒、飞书提醒、Codex 提醒。未提供或确认姓名前，不应生成正式报销单；未选择提醒方式前，不应创建任何提醒。
6. 输入一个不含真实票据的测试费用。预期行为是：Codex 展示报销人、日期、费用日期、名称、金额与合计的确认信息；未确认前不应生成正式报销单。

## 配置自己的默认报销人

首次交互确认后，Codex 可以将你的姓名保存到：

```text
# Windows
%USERPROFILE%\.codex\company-reimbursement-form-profile.json
# macOS
~/.codex/company-reimbursement-form-profile.json
```

该文件只属于当前用户。也可以从 `config/user-profile.example.json` 复制后手动填写；不要将它提交到 Git 或复制给其他同事。

## 可选的本机自检

在仓库根目录运行：

```powershell
# Windows (PowerShell)
node .\scripts\verify-install.mjs
```

```bash
# macOS / Linux
node ./scripts/verify-install.mjs
```

通过标准是 JSON 中 `ok: true`。`artifactRuntime: false` 表示当前终端的 Node 环境未加载 Codex 随附的表格包；这不是 skill 安装失败。请在 Codex 工作区中完成自动填表，或由维护者按其 Codex 运行时配置补齐脚本环境。

## 常见问题

| 现象 | 处理 |
| --- | --- |
| Codex 没有识别 skill | 确认路径正好是 `.codex/skills/company-reimbursement-form/SKILL.md`（Windows：`%USERPROFILE%\.codex\skills\...`；macOS：`~/.codex/skills/...`），然后新开任务。 |
| 生成表格前直接导出 | 这是流程异常：先确认费用、日期、报销人和合计；订单截图还必须先得到独立的订单卡片裁剪图。 |
| `@oai/artifact-tool` 找不到 | 不要从公开 npm 猜测安装包；该脚本依赖 Codex 的表格运行时。优先在 Codex 内运行，或由维护者提供经验证的运行时接入方案。 |
| 飞书提醒找不到 CLI | 飞书提醒仅支持 Windows。在配置的 `larkCliPath` 写入实际 `lark-cli.cmd` 路径，或设置 `LARK_CLI_PATH`，并先执行 `--dry-run`。macOS 用户请改选 Codex 提醒或不提醒。 |
| 提醒时间不适合我 | 修改个人配置中的 `reminderWeekday`（1=周一，7=周日）和 `reminderTime`，然后重新运行注册脚本。 |
| 我不想用飞书 | 选择 Codex 提醒或不提醒；这两项都不需要 Feishu CLI。 |
| 状态写入另一位同事的目录 | 任何脚本调用都显式传入当前用户的 `--state` 路径（Windows 用 `$env:USERPROFILE`，macOS 用 `$HOME` 组装）。 |

## 升级

升级前备份当前用户的 `.codex\reimbursement-small-expenses.json` 和提醒配置；它们不属于仓库。替换 skill 目录后，重复“可选的本机自检”和一次最小费用确认测试。不要用新版本覆盖已经生成的报销工作簿。
