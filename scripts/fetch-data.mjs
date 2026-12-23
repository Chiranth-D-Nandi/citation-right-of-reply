#!/usr/bin/env node
/**
 * Licence-safe, fetch-at-eval-time dataset helper.
 * Downloads public reference datasets into gitignored data/, logs SHA-256 and fetch date.
 * Never vendors external datasets into the MIT package.
 */
import { mkdir, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const DATA_DIR = path.join(ROOT, "data");

const DATASETS = {
  "retraction-watch": {
    url: "https://api.crossref.org/works?filter=update-type:retraction&rows=25",
    file: "retraction-watch-sample.json",
    citation: "Crossref / Retraction Watch (https://gitlab.com/crossref/retraction-watch-data)"
  },
  "sumner-meta": {
    url: "https://api.crossref.org/works/10.1136/bmj.g7015",
    file: "sumner-crossref.json",
    citation: "Sumner et al., BMJ 2014 (doi:10.1136/bmj.g7015; open data figshare 10.6084/m9.figshare.903704)"
  },
  "citation-integrity": {
    url: "https://api.github.com/repos/ScienceNLP-Lab/Citation-Integrity",
    file: "citation-integrity-meta.json",
    citation: "ScienceNLP-Lab/Citation-Integrity (JAMIA/PMC 2024)"
  }
};

function sha256(buf) {
  return "sha256-" + createHash("sha256").update(buf).digest("hex");
}

async function main() {
  const name = process.argv[2];
  if (!name || !DATASETS[name]) {
    console.log("Usage: node scripts/fetch-data.mjs <dataset>");
    console.log("Available:", Object.keys(DATASETS).join(", "));
    process.exitCode = name ? 1 : 0;
    return;
  }
  const ds = DATASETS[name];
  await mkdir(DATA_DIR, { recursive: true });
  const res = await fetch(ds.url, { headers: { "User-Agent": "stet-check/0.1.0 (dataset-fetch)" } });
  if (!res.ok) throw new Error(`HTTP ${res.status} fetching ${ds.url}`);
  const buf = Buffer.from(await res.arrayBuffer());
  const outPath = path.join(DATA_DIR, ds.file);
  await writeFile(outPath, buf);
  const digest = sha256(buf);
  const manifestEntry = { dataset: name, url: ds.url, file: ds.file, bytes: buf.length, digest, fetchedAt: new Date().toISOString(), citation: ds.citation };
  console.log(JSON.stringify(manifestEntry, null, 2));
}

main().catch((err) => {
  console.error("fetch-data failed:", err.message);
  process.exit(1);
});
