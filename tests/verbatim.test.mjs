import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const ROOT = process.cwd();
const SNAP = path.join(ROOT, "source-snapshots");

const squash = (s) =>
  String(s)
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201c\u201d]/g, '"')
    .replace(/[\u2013\u2014]/g, "-")
    .replace(/\s*=\s*/g, "=")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();

function bestMatch(haystacks, needle) {
  let best = { matched: 0, from: 0, file: null };
  for (const [file, text] of haystacks) {
    if (text.includes(needle)) return { matched: needle.length, from: 0, file };
    for (let i = 0; i < needle.length; i++) {
      let len = 0;
      while (i + len < needle.length && text.includes(needle.slice(i, i + len + 1))) len++;
      if (len > best.matched) best = { matched: len, from: i, file };
    }
  }
  return best;
}

const recordDirs = fs
  .readdirSync(path.join(ROOT, "records"))
  .filter((d) => fs.existsSync(path.join(ROOT, "records", d, "record.json")));

for (const id of recordDirs) {
  const rec = JSON.parse(fs.readFileSync(path.join(ROOT, "records", id, "record.json"), "utf8"));
  const doi = rec?.meta?.doi;
  if (!doi) continue;
  const key = doi.replace(/\//g, "-");
  const snaps = fs
    .readdirSync(SNAP)
    .filter((f) => f.includes(key))
    .map((f) => [f, squash(fs.readFileSync(path.join(SNAP, f), "utf8"))]);
  if (!snaps.length) {
    test(`${id}: a snapshot of ${doi} exists`, () => {
      assert.fail(`no source-snapshots/*${key}* file. Run node scripts/snapshot-sources.mjs and commit the result.`);
    });
    continue;
  }
  const fullText = snaps.some(([, t]) => t.length > 6000);

  for (const p of rec.passages || []) {
    if (p.kind === "derived") {
      test(`${id}/${p.id} labels its non-verbatim origin`, () => {
        assert.ok(p.derivedFrom && /^https:\/\//.test(p.derivedFrom), "a derived passage must carry derivedFrom with a URL");
        assert.ok(p.fetchedAt, "a derived passage must carry fetchedAt");
      });
      continue;
    }
    test(`${id}/${p.id} is verbatim from ${doi}`, () => {
      const needle = squash(p.text).replace(/[.\u2026]+$/, "");
      const best = bestMatch(snaps, needle);
      if (best.matched === needle.length) return;
      const pct = Math.round((best.matched / needle.length) * 100);
      const depth = fullText ? "full text is in hand for this DOI" : "snapshots are abstract level";
      assert.fail(
        `${pct}% traceable (${best.matched} of ${needle.length} characters, ${depth}).\n` +
          `  record: "${p.text.slice(0, 110)}${p.text.length > 110 ? "..." : ""}"\n` +
          `  traceable fragment starts: "...${needle.slice(best.from, best.from + 60)}..."\n` +
          `  Quote the source exactly, or stop presenting the block as verbatim.`
      );
    });
  }
}
