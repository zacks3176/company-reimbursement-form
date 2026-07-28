# 安装与验证

## 本地开发验证

克隆仓库后，在根目录运行：

```powershell
npm run check
npm run check:scripts
```

通过时，`verify-install.mjs` 会返回 `"ok": true`。`artifactRuntime: false` 仅表示当前终端没有加载 Codex 的内置表格运行时；这不代表 plugin 或 skill 安装失败。

## 安装后试用

在 Codex 中安装本 plugin 后，新开一个任务并发送：

```text
Use $company-reimbursement-form to create a reimbursement form from my expense details and receipts.
```

首次测试的预期行为：Codex 先说明“确认后才导出、订单截图需要逐卡裁图、不会编造金额或票据”，然后询问并确认当前同事的默认报销人姓名。未提供姓名前，不应生成正式报销单。

## 个人配置

姓名、小额费用状态和提醒配置均应放在当前用户自己的 Codex 目录，不应提交到仓库。飞书提醒仅适用于已安装且登录 `lark-cli` 的 Windows 环境；不使用飞书时，可选择 Codex 提醒或不提醒。

## 维护者说明

如果修改 plugin 内容，请保持以下路径不变：

```text
.codex-plugin/plugin.json
skills/company-reimbursement-form/SKILL.md
```

修改后重新运行本页开头的两项检查，再在新的 Codex 任务中进行最小费用确认测试。
