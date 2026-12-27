import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const FILES = ["core.js", "slip.js", "crossref.js", "attest.js", "sign-endpoint.js", "forensics.js", "index.js"];

let mismatches = 0;
for (const file of FILES) {
  const pkg = await readFile(path.join(ROOT, "packages", "stet-check", "src", file), "utf8");
  for (const app of ["writer", "source"]) {
    const copyPath = path.join(ROOT, "apps", app, "stet-check", file);
    const copy = await readFile(copyPath, "utf8");
    if (pkg !== copy) {
      console.error(`DRIFT: apps/${app}/stet-check/${file} differs from packages/stet-check/src/${file}`);
      mismatches++;
    }
  }
}

if (mismatches > 0) {
  console.error(`check:sync FAILED (${mismatches} mismatched file(s)). Run: node scripts/build.mjs`);
  process.exit(1);
}
console.log(`check:sync OK (${FILES.length} files identical across package, writer, and source)`);
