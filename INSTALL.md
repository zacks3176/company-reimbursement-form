# Plugin marketplace installation

克隆本仓库后，在仓库根目录执行：

```powershell
codex plugin marketplace add <仓库本地路径>
codex plugin add company-reimbursement-form@personal
```

然后在 Codex App 新开一个任务，调用 `$company-reimbursement-form`。

维护者在修改后可执行：

```powershell
npm.cmd run check
npm.cmd run check:scripts
```
