---
name: company-reimbursement-form
description: Create company expense reimbursement forms from expense details and receipt images. Use whenever the user asks to make, fill, update, or prepare a Chinese 费用报销单/报销表 using this company's supplied Excel template and filling rules.
---

# Company reimbursement form

For a newly installed copy, read `INSTALL.md` before the first use. Path convention: `~/.codex/` below refers to the current user's `.codex` directory — on Windows this is under `%USERPROFILE%`, on macOS/Linux under the home directory. Before collecting expenses, complete the first-use setup: explain the confirmation and receipt-crop rules, ask for the colleague's default claimant name, and ask whether to save it in `~/.codex/company-reimbursement-form-profile.json`. If no saved profile exists, do not default a claimant and do not create a workbook until the colleague provides one. Core workbook creation works inside Codex; the small-expense reminder is optional and needs its own local configuration.

Use the supplied template in `assets/reimbursement-form-template.xlsx`; never recreate or restyle it.

Read `references/filling-guide.md` before filling a form. Use the Spreadsheets skill and its bundled runtime. Keep data typed as dates and numbers, preserve the formula in the total, and render-verify the finished workbook.

## Intake

Collect or infer only these fields:

- Claimant (`报销人`) and reimbursement date (`报销时间`). Read the claimant from the current user's local profile only after the colleague confirms it; otherwise ask for it. Never inherit another person's name. Propose the current date as the reimbursement date, but always obtain the user's confirmation before creating the final workbook.
- For each expense: occurrence date, purchased-item name, amount in yuan, and either receipt image(s) or a remark such as `无发票`.

Write the business-reason cell as the purchased-item name only. Remove all parenthetical content, including Chinese and English parentheses (`（…）` and `(...)`), and do not add order position, platform, shop, specification, source, receipt status, or explanatory wording. For example, write `直播补光灯` rather than `直播补光灯（T-98000Lm太阳灯 + 柔光箱）`.

Ask a concise follow-up only for missing required yellow fields. Do not invent an invoice, amount, date, business reason, or claimant. If an order screenshot has no visible purchase date, label the occurrence date as a proposed value in the confirmation table rather than treating it as verified. If the form is for small expenses and the date is unspecified, propose the relevant Thursday as the reimbursement date, per the company rule.

## Order screenshots and confirmation

When the user supplies a shopping/order-list screenshot and specifies items such as `前三个` or `第 1、3、5 个`:

1. Select only the requested cards in visible top-to-bottom order. For each card, extract the visible product title and the price marked with `¥`; do not use struck-through, coupon, shipping, or refund figures as the reimbursable amount. Derive the business reason from the title as a concise purchased-item name, removing all `（…）` / `(...)` content and any non-name context before the confirmation table.
2. Create one receipt crop per selected card. Use the built-in image-editing tool with the original screenshot as the target. Preserve screenshot pixels and all visible product title, `¥` price, store/status, and product image; remove only unrelated surrounding cards and UI. Never recreate, translate, retouch, or guess text in a receipt crop. If a faithful crop cannot be produced, stop and ask the user rather than using an altered image.
3. Build a draft confirmation table with: selected position, business reason (purchased-item name only), amount, proposed occurrence date, receipt crop, and the formula-derived total. Independently compare every table amount against the visible `¥` amount in both the original screenshot and its crop.
4. Stop for confirmation. Show the colleague's confirmed profile name as `报销人` and `<today>` as the proposed reimbursement date, then ask the user to confirm or correct the rows, total, and dates. Do not export the final reimbursement workbook before an explicit confirmation such as `确认`.
5. After confirmation, populate the template, insert the receipt crops in the matching remarks cells, and keep the total as an Excel `SUM` formula. Reconcile the formula result against the approved confirmation-table total before delivery.

## Hard receipt gate

For a screenshot-based reimbursement, treat a card-level receipt crop as a mandatory output, not as an optional image attachment. Before exporting the workbook, verify all of the following for every selected card:

- The embedded image is a distinct crop, never the original full screenshot and never the same file path as its source screenshot.
- The crop contains exactly one order card and visibly retains its product image, purchased-item title, actual-payment amount, and order status/store context.
- The crop excludes other order cards and unrelated surrounding UI.
- A visual review confirms the crop's title and amount match the source screenshot.

If any check fails, do not create or deliver a reimbursement workbook. Report the failed card and ask for correction. A workbook with a full screenshot thumbnail is always a failed result, even if the image is embedded successfully.

## Receipt layout verification

For the supplied template, an embedded receipt replaces placeholder remark text: when an image is present, leave the corresponding remark cell blank unless the user supplied a separate text remark. Do not write `凭证已附` or similar text under, beside, or over the image.

The receipt must stay fully within its matching remarks cell. Use the placement constants in `fill_reimbursement_form.mjs`; do not invent a large centering offset. After export, verify the drawing anchor and inspect the rendered sheet. When Microsoft Excel is available, also open the completed workbook read-only and verify that each image shape's `TopLeftCell` and `BottomRightCell` are the matching remarks cell. If this native geometry check cannot be performed, state that visual positioning remains unverified rather than claiming it fits.

Never substitute a historical test workbook, blank template, or unfinished draft when the user requests a specific current reimbursement form. If the requested workbook was not generated, say so plainly and generate it only after the required confirmation and receipt checks.

## Small-expense accumulation and reminder

Treat an explicitly user-approved actual payment strictly below ¥100 as a small expense. Add it to the `Asia/Shanghai` calendar-week pool (Monday through Sunday) using the current user's state file, normally `~/.codex/reimbursement-small-expenses.json`, with `scripts/update_small_expense_pool.mjs`. Pass `approved: true` only after the user confirms the draft table. Require a source identifier made from the receipt/screenshot path and selected-card position; never add an item without it. Do not reopen a processed week: treat a late item as an exception requiring user direction.

For the first approved small expense of a week, create the local weekly reimbursement-record workbook immediately at the state-returned `draftWorkbookPath`. For every later approved small expense in that week, rebuild that same path from the template and the complete open-week pool, so it always contains all confirmed rows, receipt thumbnails, and a `SUM` total. It is a living record, not a submitted claim: do not mark the week processed merely because the workbook was created or updated. Use the colleague's configured reminder day as the proposed reimbursement date when applicable, use the colleague's confirmed profile name as claimant, and perform the normal formula, embedded-image, and render checks before reporting the record path.

For a batch containing both small and non-small expenses, update the weekly small-expense record and continue the normal reimbursement workflow only for the non-small expenses. Do not add a pending, refunded, discounted, or ambiguous amount to the pool.

The small-expense reminder is opt-in and per colleague. During first-use setup, explain that it is separate from workbook creation and offer exactly three choices: no reminder, Feishu reminder, or Codex reminder. Do not configure any reminder until the colleague chooses one.

- For **no reminder**, make no configuration and create no task.
- For a **Feishu reminder**, confirm the Feishu recipient, sending identity, reminder weekday, local time, message prefix, and task name. Store only these confirmed settings in the current user's `~/.codex/reimbursement-small-expenses-reminder.json`; never store tokens or secrets. Use `config/reminder.example.json` as the schema and `scripts/register-small-expense-reminder.ps1` only after confirmation. Thursday's task runs `scripts/send_small_expense_reminder.mjs`, which summarizes every non-empty open week and records only successful reminder delivery. A reminder never closes a week.
- For a **Codex reminder**, confirm the weekday, local time, reminder text, and notification preference, then create a native Codex recurring automation with `automation_update`. Its prompt must instruct Codex to inspect the current user's small-expense state at run time, enumerate every non-empty open week, summarize the full outstanding backlog across those weeks, notify only when at least one such week exists and that scheduled summary was not already notified, and never mark a claim processed. Do not create a Windows task or require Feishu configuration for this choice.

Every reminder implementation must do nothing when there are no approved open items or the scheduled Thursday summary was already delivered. Do not mark a week processed after a reminder or export; `已提交` is the only closure trigger, and it must explicitly name the submitted week after its workbook exists.

## Automation

### Create the workbook

1. Copy the template to the requested output path.
2. For up to three expenses, fill rows 3–5: occurrence date in column B, reason in C, amount in D, and receipt/remark in E. Preserve the serial numbers in A.
3. Set D6 to `=SUM(D3:D5)` and format it as a two-decimal yuan amount. Fill B8 and B9 with claimant and reimbursement date.
4. If a receipt image is supplied, place a legible thumbnail in the matching remarks cell; retain any supplied text remark alongside it. For an order screenshot, accept only the separately verified card crop from the hard receipt gate.
5. The supplied template visibly contains three preformatted detail rows. For every additional expense, add a matching detail row immediately above the total, move the total and claimant/date section down, and extend the total formula. Do this automatically.
6. Inspect formulas/values and render the sheet before delivery. When receipts are supplied, re-open the exported workbook and verify that the number of embedded image objects exactly matches the number of receipt paths. Treat a mismatch as a failed output. Do not overwrite the original template.

### Scripted fills

Use `scripts/fill_reimbursement_form.mjs` for repeatable fills. Copy the script into the working directory, create the required `node_modules` junction there, and run it with `--template <absolute path to assets/reimbursement-form-template.xlsx>`. Create a JSON input file with the schema in the script header. For screenshot orders, provide both `sourceScreenshotPath` and a distinct `receiptCropPath`; the script rejects a source screenshot without its separate crop. The script automatically extends the template with matching detail rows for larger batches.

Use `scripts/update_small_expense_pool.mjs` only after the user confirms the amounts. Run it with `--state <current-user-state-file> --input <approved-expenses.json>` and read its JSON result. `导出报销表格` uses `scripts/prepare_small_expense_reimbursement.mjs --state <current-user-state-file> --all-open --reimbursement-date <YYYY-MM-DD> --claimant <confirmed-profile-name> --output <payload.json>` to combine every open week, then runs the form-fill script without changing state. Use `scripts/send_small_expense_reminder.mjs --dry-run` to validate the colleague's configured reminder before registering it; registration must print a verified task and `NextRunTime`. Use `scripts/mark_small_expense_week_processed.mjs --state <current-user-state-file> --week-start <YYYY-MM-DD> --output <existing-submitted-workbook.xlsx>` only after an explicit `已提交` instruction to close each named claim.

## Source and deployment boundary

Make source changes in this Git repository. The installed Skill directory is a deployment copy, so reinstall or redeploy it after source changes; do not edit the deployed copy as the source of truth.
