import { execFile } from "node:child_process";
import path from "node:path";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);
const scriptsRoot = path.resolve("plugins/company-reimbursement-form/skills/company-reimbursement-form/scripts");

export async function runScript(scriptName, args) {
  return execFileAsync(process.execPath, [path.join(scriptsRoot, scriptName), ...args]);
}
