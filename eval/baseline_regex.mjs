import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { checkSentence, outcome } from "../packages/stet-check/src/index.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const cases = JSON.parse(fs.readFileSync(path.join(ROOT, "eval/cases.json"), "utf8"));
const records = new Map();
for (const slug of ["exaggeration", "quotation", "third", "retracted"]) {
  records.set(slug, JSON.parse(fs.readFileSync(path.join(ROOT, "records", slug, "record.json"), "utf8")));
}

function naiveBaseline(sentence, record) {
  if (record.status === "retracted") return "conflict";
  if (/proves?|causes?|reduces?|cuts?/i.test(sentence)) return "narrower";
  return "stands";
}

let stetOk = 0;
let baseOk = 0;
for (const tc of cases) {
  const rec = records.get(tc.recordId);
  const sOut = outcome(checkSentence(tc.sentence, rec, tc.cited), tc.stance);
  const bOut = naiveBaseline(tc.sentence, rec);
  if (sOut === tc.expect.outcome) stetOk++;
  if (bOut === tc.expect.outcome) baseOk++;
}

console.log(`baseline_regex: ${baseOk}/${cases.length} (${((baseOk / cases.length) * 100).toFixed(1)}%)`);
console.log(`stet_check:     ${stetOk}/${cases.length} (${((stetOk / cases.length) * 100).toFixed(1)}%)`);
