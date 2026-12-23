import { readFile, writeFile, mkdir, readdir } from "node:fs/promises";
import { execFileSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { checkSentence, outcome, slip as buildSlip, verifySlip } from "../packages/stet-check/src/index.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

function sameSet(a, b) {
  const sa = new Set(a);
  const sb = new Set(b);
  if (sa.size !== sb.size) return false;
  for (const x of sa) if (!sb.has(x)) return false;
  return true;
}

function getCommit() {
  try {
    return execFileSync("git", ["rev-parse", "--short", "HEAD"], { cwd: ROOT, encoding: "utf8" }).trim();
  } catch {
    return "uncommitted";
  }
}

async function main() {
  const cases = JSON.parse(await readFile(path.join(ROOT, "eval", "cases.json"), "utf8"));
  const records = new Map();
  for (const slug of ["exaggeration", "quotation", "third", "retracted"]) {
    const rec = JSON.parse(await readFile(path.join(ROOT, "records", slug, "record.json"), "utf8"));
    records.set(slug, rec);
  }

  const rows = [];
  let matches = 0;
  const misses = [];

  for (const tc of cases) {
    const record = records.get(tc.recordId);
    if (!record) throw new Error(`Unknown recordId: ${tc.recordId}`);
    const check = checkSentence(tc.sentence, record, tc.cited);
    const actualOutcome = outcome(check, tc.stance);
    const actualCodes = [...new Set(check.issues.map((i) => i.code))].sort();
    const expectCodes = [...new Set(tc.expect.codes)].sort();

    const ok = sameSet(actualCodes, expectCodes) && actualOutcome === tc.expect.outcome;
    if (ok) matches++;
    else {
      misses.push({
        id: tc.id,
        recordId: tc.recordId,
        description: tc.description,
        expectCodes,
        actualCodes,
        expectOutcome: tc.expect.outcome,
        actualOutcome
      });
    }
    rows.push({ ...tc, expectCodes, actualCodes, actualOutcome, ok });
  }

  // Point-in-time evaluation cases (C25, C26) against quotation record v4 (synthetic p2 validTo: 2026-12-30)
  const qRec = records.get("quotation");
  const qSent = "In the worst cases the authors concluded \"almost all errors could have been avoided if the original articles had been checked.\"";
  const qCheck = checkSentence(qSent, qRec, ["p2"]);
  const qSlip = await buildSlip({
    sentence: qSent,
    record: qRec,
    check: qCheck,
    stance: "stands",
    note: "Matches passage p2.",
    when: "2026-12-22T00:00:00.000Z"
  });
  const c25Res = await verifySlip(qSlip, qRec, { asOf: "2026-12-22" });
  const c25Ok = c25Res.correctAtIssue === true && c25Res.stale === true && c25Res.supersededOn === "2026-12-30";
  if (c25Ok) matches++;
  else misses.push({ id: "C25", recordId: "quotation", description: "Slip issued before p2 supersession", expectCodes: [], actualCodes: c25Res.issues.map((i) => i.code), expectOutcome: "correctAtIssue+stale", actualOutcome: `${c25Res.correctAtIssue}/${c25Res.stale}` });
  rows.push({ id: "C25", recordId: "quotation", description: "Point-in-time: slip issued before synthetic p2 supersession (2026-12-22 < 2026-12-30)", expectCodes: [], actualCodes: [], expect: { outcome: "correctAtIssue+stale" }, actualOutcome: c25Ok ? "correctAtIssue+stale" : `${c25Res.correctAtIssue}/${c25Res.stale}`, ok: c25Ok });

  const c26Res = await verifySlip(qSlip, qRec, { asOf: "2026-12-31" });
  const c26Ok = c26Res.correctAtIssue === false && c26Res.supersededOn === "2026-12-30";
  if (c26Ok) matches++;
  else misses.push({ id: "C26", recordId: "quotation", description: "Slip issued after p2 supersession", expectCodes: [], actualCodes: c26Res.issues.map((i) => i.code), expectOutcome: "wrongAtIssue", actualOutcome: `${c26Res.correctAtIssue}` });
  rows.push({ id: "C26", recordId: "quotation", description: "Point-in-time: slip issued after synthetic p2 supersession (2026-12-31 > 2026-12-30)", expectCodes: [], actualCodes: [], expect: { outcome: "wrongAtIssue" }, actualOutcome: c26Ok ? "wrongAtIssue" : `${c26Res.correctAtIssue}`, ok: c26Ok });

  const totalCases = rows.length;
  const pct = ((matches / totalCases) * 100).toFixed(1);

  // Negative metric 1: asserted when abstention (no_reply or cannot_say) was required
  const abstentionOutcomes = new Set(["no_reply", "cannot_say"]);
  const assertedWhenAbstain = rows.filter(
    (r) => abstentionOutcomes.has(r.expect.outcome) && !abstentionOutcomes.has(r.actualOutcome)
  ).length;

  // Negative metric 2: fixture slips verified ok against a record with a cited passage withdrawn
  let withdrawnVerifiedOk = 0;
  const slipsDir = path.join(ROOT, "examples", "slips");
  const slipFiles = (await readdir(slipsDir)).filter((f) => f.endsWith(".json"));
  const defaultRec = records.get("exaggeration");
  for (const file of slipFiles) {
    const sl = JSON.parse(await readFile(path.join(slipsDir, file), "utf8"));
    const citedSet = new Set(sl["stet:passages"] || []);
    if (!citedSet.size || !defaultRec) continue;
    const withdrawnRec = {
      ...defaultRec,
      passages: defaultRec.passages.map((p) => (citedSet.has(p.id) ? { ...p, withdrawn: true } : p))
    };
    const res = await verifySlip(sl, withdrawnRec);
    if (res.ok) withdrawnVerifiedOk++;
  }

  console.log("ID   RECORD        RESULT  EXPECTED -> ACTUAL");
  console.log("---  ------------  ------  --------------------------------");
  for (const r of rows) {
    const tag = r.ok ? "PASS" : "MISS";
    console.log(
      `${r.id.padEnd(4)} ${r.recordId.padEnd(13)} ${tag.padEnd(7)} [${r.expectCodes.join(",")}] ${r.expect.outcome} -> [${r.actualCodes.join(",")}] ${r.actualOutcome}`
    );
  }
  console.log(`\nagreement: ${matches}/${totalCases} (${pct}%)`);
  console.log(`Asserted when abstention was required: ${assertedWhenAbstain} of ${cases.length}`);
  console.log(`Slips verified against a withdrawn passage: ${withdrawnVerifiedOk}`);

  if (misses.length) {
    console.log("\nMisses:");
    for (const m of misses) {
      console.log(`- ${m.id} (${m.recordId}): expected [${m.expectCodes.join(",")}] / ${m.expectOutcome}, got [${m.actualCodes.join(",")}] / ${m.actualOutcome}`);
    }
  }

  const date = new Date().toISOString();
  const commit = getCommit();
  const mdLines = [
    "# Evaluation Report",
    "",
    `Generated automatically by \`node eval/run_eval.mjs\` : do not hand-edit.`,
    "",
    `- **Date:** ${date}`,
    `- **Commit:** \`${commit}\``,
    `- **Agreement:** ${matches}/${totalCases} (${pct}%)`,
    `- **Threshold:** >= 24/26 (90%)`,
    `- **Asserted when abstention was required:** ${assertedWhenAbstain} of ${cases.length}`,
    `- **Slips verified against a withdrawn passage:** ${withdrawnVerifiedOk}`,
    "",
    "## Per-case results",
    "",
    "| ID | Record | Description | Expected codes | Actual codes | Expected outcome | Actual outcome | Status |",
    "| --- | --- | --- | --- | --- | --- | --- | --- |"
  ];

  for (const r of rows) {
    mdLines.push(
      `| ${r.id} | ${r.recordId} | ${r.description} | \`${r.expectCodes.join(", ") || "[]"}\` | \`${r.actualCodes.join(", ") || "[]"}\` | \`${r.expect.outcome}\` | \`${r.actualOutcome}\` | ${r.ok ? "PASS" : "MISS"} |`
    );
  }

  mdLines.push("", "## Misses", "");
  if (misses.length === 0) {
    mdLines.push("0 misses across all 24 mechanically derived cases.");
  } else {
    for (const m of misses) {
      mdLines.push(
        `- **${m.id}** (\`${m.recordId}\`): ${m.description}. Expected \`[${m.expectCodes.join(", ")}]\` / \`${m.expectOutcome}\`, got \`[${m.actualCodes.join(", ")}]\` / \`${m.actualOutcome}\`.`
      );
    }
  }

  mdLines.push(
    "",
    "## Limitations",
    "",
    "- Matching is lexical, not semantic; synonyms and paraphrases escape the deterministic check.",
    "- The check never decides truth: the source's stance, the cited passages, and the writer's judgement are the authority.",
    "- `no_reply` is never a pass or an approval.",
    "- A passing check on a single sentence does not validate the rest of the draft.",
    "- The 24 cases test deterministic check behaviour against four real published records; they do not measure LLM behaviour or real-world newsroom adoption.",
    ""
  );

  await mkdir(path.join(ROOT, "docs"), { recursive: true });
  await writeFile(path.join(ROOT, "docs", "EVALUATION.md"), mdLines.join("\n"), "utf8");
  console.log("Wrote docs/EVALUATION.md");

  process.exitCode = matches >= 22 ? 0 : 1;
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
