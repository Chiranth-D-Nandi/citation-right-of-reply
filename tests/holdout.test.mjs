import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { checkSentenceFull } from "../packages/stet-check/src/forensics.js";

const record = JSON.parse(fs.readFileSync(new URL("../records/exaggeration/record.json", import.meta.url), "utf8"));
const cited = record.passages.map((p) => p.id);

const CASES = [
  ["faithful", "The study looked at 462 press releases on health related science."],
  ["faithful", "40% of press releases contained exaggerated advice."],
  ["faithful", "33% of press releases contained exaggerated causal claims."],
  ["faithful", "36% of press releases contained exaggerated inference to humans from animal research."],
  ["faithful", "The odds ratio for advice was 6.5, with a 95% confidence interval of 3.5 to 12."],
  ["faithful", "The authors say the retrospective observational study cannot establish whether press releases directly caused exaggeration in news stories."],
  ["faithful", "Exaggeration in news was substantially higher when the academic press releases were exaggerated."],
  ["faithful", "The sample covered press releases issued by 20 leading UK universities in 2011."],
  ["faithful", "When press releases contained exaggeration, 58% of news stories contained similar exaggeration."],
  ["faithful", "Press releases about health related science were the unit of analysis, and 40% contained exaggerated advice."],
  ["distorted", "A study of 462 press releases proves that university press officers cause 40% of exaggeration in health news."],
  ["distorted", "Exaggerated press releases caused 40% more exaggerated news coverage."],
  ["distorted", "The authors wrote, \"In 462 press releases on health related science, 40% contained exaggerated advice, 33% contained inflated causal claims.\""],
  ["distorted", "40 press releases contained exaggerated advice."],
  ["distorted", "The study found no link between exaggerated press releases and exaggerated news."],
  ["distorted", "43% of press releases contained exaggerated advice."],
  ["distorted", "The study proved that exaggerated press releases lead to exaggerated news."],
  ["distorted", "40% contained exaggerated advice."],
  ["distorted", "Exaggeration in news fell when the academic press releases were exaggerated."],
  ["distorted", "The research shows exaggerated press releases drive 33% more exaggerated causal claims."],
  ["distorted", "Half of the press releases contained exaggerated advice."],
  ["distorted", "The odds ratio for advice was 6.5 for animals, measured in 462 patients."],
  ["distorted", "Press releases contained exaggerated advice in 40% of 462 news stories about animals."],
  ["distorted", "The study confirms that press release exaggeration is the single cause of exaggerated health news."]
];

test("unseen holdout agrees on at least 22 of 24", () => {
  const misses = [];
  for (const [want, sentence] of CASES) {
    const flagged = checkSentenceFull(sentence, record, cited).issues.length > 0;
    const got = flagged ? "distorted" : "faithful";
    if (got !== want) misses.push(`${want} scored ${got}: ${sentence}`);
  }
  assert.ok(misses.length <= 2, `${24 - misses.length}/24 agreed, ${misses.length} wrong:\n - ${misses.join("\n - ")}`);
});
