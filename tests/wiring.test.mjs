import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { checkSentenceFull } from "../packages/stet-check/src/forensics.js";

const record = JSON.parse(fs.readFileSync(new URL("../records/exaggeration/record.json", import.meta.url), "utf8"));
const cited = record.passages.map((p) => p.id);

test("certaintyShift is wired into checkSentenceFull", () => {
  const s = "Press releases proved that news exaggeration is significant and clear.";
  const issues = checkSentenceFull(s, record, cited).issues.map((i) => i.code);
  assert.ok(issues.includes("certainty_shift"), `expected certainty_shift, got ${JSON.stringify(issues)}`);
});

test("every issue carries a code and a plain-English detail", () => {
  const s = "The study found no link between exaggerated press releases and exaggerated news.";
  const issues = checkSentenceFull(s, record, cited).issues;
  for (const i of issues) {
    assert.equal(typeof i.code, "string", `issue without a code: ${JSON.stringify(i)}`);
    assert.ok(typeof i.detail === "string" && i.detail.length > 10, `issue without a detail: ${JSON.stringify(i)}`);
  }
});

test("a percentage reported as a count is caught when a noun sits in between", () => {
  const issues = checkSentenceFull("40 press releases contained exaggerated advice.", record, cited).issues.map((i) => i.code);
  assert.ok(issues.length > 0, "expected a unit flag for '40 press releases' where the record says 40%");
});

test("the authors' own stated limitation is not scored as a causal claim", () => {
  const s = "The authors say the retrospective observational study cannot establish whether press releases directly caused exaggeration in news stories.";
  const issues = checkSentenceFull(s, record, cited).issues.map((i) => i.code);
  assert.ok(!issues.includes("causal_claim"), `a faithful restatement of the paper's limitation was flagged: ${JSON.stringify(issues)}`);
});

test("a faithful restatement of the paper's limitations is not flagged for missing numbers", () => {
  const s = "The sample covered press releases issued by 20 leading UK universities in 2011.";
  const issues = checkSentenceFull(s, record, cited).issues.map((i) => i.code);
  assert.ok(!issues.includes("number_not_found"), `the checks ignore the record's limits: ${JSON.stringify(issues)}`);
});
