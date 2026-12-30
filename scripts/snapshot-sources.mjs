// Fetches the abstract of every DOI a record cites and writes it to source-snapshots/.
// Run from the repo root: node scripts/snapshot-sources.mjs
// The written file is committed, so a "verbatim" claim can be re-checked offline, forever.
import fs from "node:fs";
import path from "node:path";

const DOIS = (() => {
  const dir = "records";
  const out = new Set();
  for (const id of fs.readdirSync(dir)) {
    const f = path.join(dir, id, "record.json");
    if (!fs.existsSync(f)) continue;
    const doi = JSON.parse(fs.readFileSync(f, "utf8"))?.meta?.doi;
    if (doi) out.add(doi);
  }
  return [...out];
})();

const strip = (s) => String(s || "").replace(/<[^>]+>/g, " ");
const dir = "source-snapshots";
fs.mkdirSync(dir, { recursive: true });

for (const doi of DOIS) {
  const q = encodeURIComponent(`DOI:"${doi}"`);
  const url = `https://www.ebi.ac.uk/europepmc/webservices/rest/search?query=${q}&resultType=core&format=json`;
  const res = await fetch(url, { headers: { "user-agent": "stet-source-snapshot/1" } });
  if (!res.ok) throw new Error(`${doi}: Europe PMC returned ${res.status}`);
  const hit = (await res.json())?.resultList?.result?.[0];
  if (!hit) throw new Error(`${doi}: no Europe PMC record`);
  const abstract = strip(hit.abstractText);
  if (!abstract) throw new Error(`${doi}: record has no abstract text`);
  const file = path.join(dir, `epmc-${doi.replace(/\//g, "-")}.txt`);
  fs.writeFileSync(file, `source: Europe PMC REST, DOI ${doi}, fetched ${new Date().toISOString().slice(0, 10)}\n\n${abstract}\n`);
  console.log(`${file}  ${abstract.length} chars`);
}
