import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const target = path.join(ROOT, "node_modules", "@chiranth_nandi", "stet-check");

if (!fs.existsSync(target)) {
  console.error("PREFLIGHT FAILED: node_modules/@chiranth_nandi/stet-check is missing.");
  console.error("Fix: run `npm ci` from the repository root so workspace symlinks are created.");
  process.exit(1);
}

console.log("preflight OK: node_modules/@chiranth_nandi/stet-check present");
