# Company reimbursement form

一个可通过仓库 marketplace 安装的 Codex plugin，用于按公司 Excel 模板生成费用报销单，并核验费用、合计与凭证。

## 安装方式

这个仓库同时提供 plugin 本体和 marketplace 目录：

```text
.agents/plugins/marketplace.json                # 插件目录
plugins/company-reimbursement-form/             # 插件本体
```

同事先克隆仓库到本机，然后在终端运行：

```powershell
codex plugin marketplace add <仓库本地路径>
codex plugin add company-reimbursement-form@personal
```

安装后，在 Codex App 新开一个任务并输入：

```text
Use $company-reimbursement-form to create a reimbursement form from my expense details and receipts.
```

## 本地验证

需要 Node.js 20+。在仓库根目录运行：

```powershell
npm.cmd run check
npm.cmd run check:scripts
```

## 首次使用

skill 会先说明确认和票据规则，要求同事确认自己的默认报销人姓名，并提供“不提醒、飞书提醒、Codex 提醒”三选一。个人状态、提醒配置和任何真实报销资料都不应提交到 Git。

详细流程见 [plugin 内的安装说明](plugins/company-reimbursement-form/skills/company-reimbursement-form/INSTALL.md)。

本项目采用 [MIT License](LICENSE)。
