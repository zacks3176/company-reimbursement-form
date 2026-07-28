/**
 * Usage:
 * node fill_reimbursement_form.mjs --input reimbursement.json --output filled.xlsx
 *
 * reimbursement.json:
 * {
 *   "claimant": "张三",
 *   "reimbursementDate": "2026-07-16",
 *   "expenses": [
 *     {"date":"2026-07-14","reason":"办公用品采购","amount":45.6,
 *      "remark":"无发票","sourceScreenshotPath":"C:/source.png",
 *      "receiptCropPath":"C:/receipts/order-card.png"}
 *   ] // supports any positive number of expenses
 * }
 */
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { FileBlob, SpreadsheetFile } from "@oai/artifact-tool";

function valueAfter(flag) {
  const index = process.argv.indexOf(flag);
  if (index < 0 || !process.argv[index + 1]) throw new Error(`Missing ${flag}`);
  return process.argv[index + 1];
}

function toDate(value, label) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(value));
  if (!match) throw new Error(`Invalid ${label}: ${value}`);
  const [, yearText, monthText, dayText] = match;
  const date = new Date(Date.UTC(Number(yearText), Number(monthText) - 1, Number(dayText)));
  if (date.getUTCFullYear() !== Number(yearText) || date.getUTCMonth() !== Number(monthText) - 1 || date.getUTCDate() !== Number(dayText)) {
    throw new Error(`Invalid ${label}: ${value}`);
  }
  return date;
}

function positiveAmount(value, label) {
  const raw = Number(value);
  const cents = Math.round(raw * 100);
  if (!Number.isFinite(raw) || cents <= 0 || Math.abs(raw * 100 - cents) > 1e-8) {
    throw new Error(`Invalid ${label}: use a positive yuan amount with at most two decimals.`);
  }
  return cents / 100;
}

function businessReason(value) {
  // Keep only the purchased-item name; parenthetical specification/context is excluded.
  return String(value)
    .replace(/（[^（）]*）|\([^()]*\)/g, "")
    .replace(/\s{2,}/g, " ")
    .trim();
}

function imageDataUrl(filePath) {
  return fs.readFile(filePath).then((bytes) => {
    const ext = path.extname(filePath).toLowerCase();
    const mime = ext === ".jpg" || ext === ".jpeg" ? "image/jpeg" : ext === ".gif" ? "image/gif" : "image/png";
    return `data:${mime};base64,${Buffer.from(bytes).toString("base64")}`;
  });
}

const thinBlackBorders = { preset: "all", style: "thin", color: "#000000" };
// The supplied template's remarks cell is 96pt wide. These values keep the
// portrait receipt image inside its target remarks cell after Excel's px→pt conversion.
const receiptImagePlacement = { colOffsetPx: 13, rowOffsetPx: 6, widthPx: 100, heightPx: 168, rowHeightPx: 180 };
function formatDetailRow(sheet, row) {
  sheet.getRange(`A${row}`).format = { borders: thinBlackBorders, horizontalAlignment: "center" };
  sheet.getRange(`B${row}`).format = { fill: "#FFF2CC", borders: thinBlackBorders, horizontalAlignment: "center" };
  sheet.getRange(`C${row}`).format = { fill: "#FFF2CC", borders: thinBlackBorders, horizontalAlignment: "left", wrapText: true };
  sheet.getRange(`D${row}`).format = { fill: "#FFF2CC", borders: thinBlackBorders, horizontalAlignment: "center" };
  sheet.getRange(`E${row}`).format = { borders: thinBlackBorders, horizontalAlignment: "center", wrapText: true };
}

const inputPath = valueAfter("--input");
const outputPath = valueAfter("--output");
const explicitTemplate = process.argv.includes("--template") ? valueAfter("--template") : null;
const payload = JSON.parse(await fs.readFile(inputPath, "utf8"));
if (!payload.claimant || !payload.reimbursementDate || !Array.isArray(payload.expenses) || payload.expenses.length < 1) {
  throw new Error("Provide claimant, reimbursementDate, and at least one expense.");
}

const templatePath = explicitTemplate
  ? path.resolve(explicitTemplate)
  : path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "assets", "reimbursement-form-template.xlsx");
const workbook = await SpreadsheetFile.importXlsx(await FileBlob.load(templatePath));
const sheet = workbook.worksheets.getItemAt(0);

const extraRows = Math.max(0, payload.expenses.length - 3);
const totalRow = 6 + extraRows;
if (extraRows) {
  // Move the bottom fields from the bottom up to avoid overlapping copies.
  sheet.getRange("A9:B9").copyTo(sheet.getRange(`A${totalRow + 3}:B${totalRow + 3}`), "all");
  sheet.getRange("A8:B8").copyTo(sheet.getRange(`A${totalRow + 2}:B${totalRow + 2}`), "all");
  sheet.getRange("A6:C6").unmerge();
  sheet.getRange("A6:E6").copyTo(sheet.getRange(`A${totalRow}:E${totalRow}`), "all");
  sheet.getRange(`A${totalRow}:C${totalRow}`).merge();
  sheet.getRange(`A${totalRow + 1}:E${totalRow + 1}`).clear({ applyTo: "all" });
  for (let row = 6; row < totalRow; row += 1) {
    sheet.getRange("A5:E5").copyTo(sheet.getRange(`A${row}:E${row}`), "all");
    formatDetailRow(sheet, row);
  }
}

for (let i = 0; i < payload.expenses.length; i += 1) {
  const row = i + 3;
  const expense = payload.expenses[i];
  if (!expense.date || !expense.reason || expense.amount === undefined) {
    throw new Error(`Expense ${i + 1} needs date, reason, and amount.`);
  }
  if (expense.sourceScreenshotPath && !expense.receiptCropPath) {
    throw new Error(`Expense ${i + 1} came from a screenshot and needs a separate receiptCropPath.`);
  }
  if (expense.sourceScreenshotPath && path.resolve(expense.sourceScreenshotPath) === path.resolve(expense.receiptCropPath)) {
    throw new Error(`Expense ${i + 1} receiptCropPath must not be the original full screenshot.`);
  }
  const receiptPath = expense.receiptCropPath ?? expense.receiptPath;
  sheet.getRange(`B${row}`).values = [[toDate(expense.date, `expense ${i + 1} date`)]];
  sheet.getRange(`A${row}`).values = [[i + 1]];
  sheet.getRange(`B${row}`).setNumberFormat("yyyy.m.d");
  const reason = businessReason(expense.reason);
  if (!reason) throw new Error(`Expense ${i + 1} has no purchased-item name after removing parenthetical content.`);
  sheet.getRange(`C${row}`).values = [[reason]];
  sheet.getRange(`D${row}`).values = [[positiveAmount(expense.amount, `expense ${i + 1} amount`)]];
  sheet.getRange(`D${row}`).setNumberFormat("0.00");
  // An embedded receipt is the remark itself; do not leave placeholder text below or over it.
  sheet.getRange(`E${row}`).values = [[expense.remark ? String(expense.remark) : ""]];
  if (row > 5) formatDetailRow(sheet, row);
  if (receiptPath) {
    const dataUrl = await imageDataUrl(receiptPath);
    sheet.images.add({
      dataUrl,
      anchor: {
        from: { row: row - 1, col: 4, colOffsetPx: receiptImagePlacement.colOffsetPx, rowOffsetPx: receiptImagePlacement.rowOffsetPx },
        extent: { widthPx: receiptImagePlacement.widthPx, heightPx: receiptImagePlacement.heightPx },
      },
    });
    sheet.getRange(`A${row}:E${row}`).format.rowHeightPx = receiptImagePlacement.rowHeightPx;
  }
}

sheet.getRange(`A${totalRow}`).values = [["合    计"]];
sheet.getRange(`A${totalRow}:C${totalRow}`).format.borders = { preset: "outside", style: "thin", color: "#000000" };
sheet.getRange(`D${totalRow}:E${totalRow}`).format.borders = thinBlackBorders;
sheet.getRange(`D${totalRow}`).format.fill = "#FFF2CC";
sheet.getRange(`D${totalRow}`).formulas = [[`=SUM(D3:D${totalRow - 1})`]];
sheet.getRange(`D${totalRow}`).setNumberFormat("0.00");
sheet.getRange(`B${totalRow + 2}`).values = [[String(payload.claimant)]];
sheet.getRange(`B${totalRow + 3}`).values = [[toDate(payload.reimbursementDate, "reimbursementDate")]];
sheet.getRange(`B${totalRow + 3}`).setNumberFormat("yyyy.m.d");

await fs.mkdir(path.dirname(outputPath), { recursive: true });
const output = await SpreadsheetFile.exportXlsx(workbook);
await output.save(outputPath);

const expectedReceiptImages = payload.expenses.filter((expense) => expense.receiptCropPath ?? expense.receiptPath).length;
if (expectedReceiptImages) {
  const verificationWorkbook = await SpreadsheetFile.importXlsx(await FileBlob.load(outputPath));
  const drawings = await verificationWorkbook.inspect({ kind: "drawing", maxChars: 10000 });
  const embeddedImages = (drawings.ndjson.match(/"drawingType":"image"/g) ?? []).length;
  if (embeddedImages !== expectedReceiptImages) {
    throw new Error(`Receipt image verification failed: expected ${expectedReceiptImages}, found ${embeddedImages}.`);
  }
}
