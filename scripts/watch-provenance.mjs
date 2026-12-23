import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { fetchCrossref } from "../packages/stet-check/src/crossref.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SLUGS = ["exaggeration", "quotation", "third", "retracted"];

async function main() {
  for (const slug of SLUGS) {
    const recPath = path.join(ROOT, "records", slug, "record.json");
    const rec = JSON.parse(await readFile(recPath, "utf8"));
    const doi = rec.meta?.doi;
    if (!doi) continue;
    try {
      const cr = await fetchCrossref(doi);
      const out = {
        checkedAt: cr.checkedAt,
        doi: cr.doi,
        recordVersion: rec.version,
        recordStatus: rec.status,
        crossref: {
          status: cr.status,
          type: cr.type,
          updatedByCount: (cr.updatedBy || []).length,
          updateToCount: (cr.updateTo || []).length
        },
        verdict: cr.status === rec.status ? "matches" : `diff (record=${rec.status}, crossref=${cr.status})`
      };
      const outPath = path.join(ROOT, "records", slug, "status-check.json");
      await writeFile(outPath, JSON.stringify(out, null, 2) + "\n", "utf8");
      console.log(`OK  ${slug} (${doi}): ${out.verdict}`);
    } catch (err) {
      console.warn(`WARN  ${slug} (${doi}): ${err.message}`);
    }
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
