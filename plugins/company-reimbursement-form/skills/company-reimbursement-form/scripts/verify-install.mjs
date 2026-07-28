import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const requiredFiles = [
  "SKILL.md",
  "INSTALL.md",
  "assets/reimbursement-form-template.xlsx",
  "references/filling-guide.md",
  "scripts/fill_reimbursement_form.mjs",
];
const missing = [];
for (const relativePath of requiredFiles) {
  try {
    await fs.access(path.join(root, relativePath));
  } catch {
    missing.push(relativePath);
  }
}

let artifactRuntime = false;
try {
  await import("@oai/artifact-tool");
  artifactRuntime = true;
} catch {
  // This dependency is bundled with the Codex spreadsheet runtime, not installed from npm.
}

const report = {
  ok: missing.length === 0,
  node: process.version,
  skillRoot: root,
  requiredFiles: { missing },
  artifactRuntime,
  nextStep: missing.length > 0
    ? "Installation incomplete: missing required files. Re-extract the skill folder and preserve its directory structure."
    : artifactRuntime
      ? "Start a new Codex task and use the default reimbursement prompt."
      : "Core skill installation is complete. Run automated scripts only from a Codex workspace with the bundled spreadsheet runtime available.",
};
console.log(JSON.stringify(report, null, 2));
process.exitCode = report.ok ? 0 : 1;
