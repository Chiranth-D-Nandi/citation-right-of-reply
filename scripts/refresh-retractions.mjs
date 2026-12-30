import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { lookupDoiStatus } from "../packages/stet-check/src/retraction.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const recordsDir = path.join(ROOT, "records");
const outDir = path.join(ROOT, "out");
fs.mkdirSync(outDir, { recursive: true });

const cache = {};
for (const entry of fs.readdirSync(recordsDir, { withFileTypes: true })) {
  if (!entry.isDirectory()) continue;
  const file = path.join(recordsDir, entry.name, "record.json");
  if (!fs.existsSync(file)) continue;
  const rec = JSON.parse(fs.readFileSync(file, "utf8"));
  const doi = rec?.meta?.doi;
  if (!doi) continue;
  cache[doi] = await lookupDoiStatus(doi);
  console.log(`${entry.name} (${doi}): retracted=${cache[doi].retracted} kind=${cache[doi].kind} source=${cache[doi].source}`);
}

const outPath = path.join(outDir, "retraction-cache.json");
fs.writeFileSync(outPath, JSON.stringify({ updatedAt: new Date().toISOString(), dois: cache }, null, 2) + "\n", "utf8");
console.log(`Wrote ${path.relative(ROOT, outPath)} (${Object.keys(cache).length} DOI(s))`);
