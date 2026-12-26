import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(import.meta.dirname, "..");
const readme = fs.readFileSync(path.join(ROOT, "README.md"), "utf8");
const lines = readme.split(/\r?\n/);

test("hero order: all four live URLs and advisory-only sentence in first 12 lines", () => {
  const hero = lines.slice(0, 12).join("\n");
  const urls = [
    "https://citation-right-of-reply-writer.vercel.app/",
    "https://citation-right-of-reply-source.vercel.app/",
    "https://citation-right-of-reply-relay.vercel.app/",
    "https://citation-right-of-reply-retraction.vercel.app/"
  ];
  const canary = fs.readFileSync(path.join(ROOT, ".github/workflows/canary.yml"), "utf8");
  for (const u of urls) {
    assert.ok(hero.includes(u), `missing URL in hero: ${u}`);
    assert.ok(canary.includes(u), `missing URL in canary.yml: ${u}`);
  }
  assert.ok(hero.includes("> **Advisory only:**"), "missing advisory-only sentence in hero");
});

test("section order matches required sequence", () => {
  const headings = [
    "## For judges: five clicks, no key needed",
    "## Where each criterion is proved",
    "## Results",
    "## What this cannot do",
    "## Use @chiranth_nandi/stet-check in your project",
    "## License"
  ];
  let prev = -1;
  for (const h of headings) {
    const idx = readme.indexOf(h);
    assert.ok(idx !== -1, `missing heading: ${h}`);
    assert.ok(idx > prev, `heading out of order: ${h}`);
    prev = idx;
  }
});

test("novelty traceability matches research/novelty-scan/report.json", () => {
  const report = JSON.parse(fs.readFileSync(path.join(ROOT, "research/novelty-scan/report.json"), "utf8"));
  assert.ok(readme.includes(String(report.tableRows)), `missing tableRows ${report.tableRows}`);
  assert.ok(readme.includes(String(report.keywordCounts.consent)), `missing consent ${report.keywordCounts.consent}`);
  assert.ok(readme.includes(String(report.keywordCounts.ecdsaOrSha256)), `missing ecdsaOrSha256 ${report.keywordCounts.ecdsaOrSha256}`);
  assert.ok(readme.includes(String(report.keywordCounts.retraction)), `missing retraction ${report.keywordCounts.retraction}`);
  assert.ok(readme.includes(String(report.keywordCounts.rightOfReply)), `missing rightOfReply ${report.keywordCounts.rightOfReply}`);
  assert.ok(readme.includes(report.pinnedCommit.slice(0, 7)), `missing pinnedCommit ${report.pinnedCommit.slice(0, 7)}`);
});

test("eval traceability matches docs/EVALUATION.md", () => {
  const evalDoc = fs.readFileSync(path.join(ROOT, "docs/EVALUATION.md"), "utf8");
  const match = evalDoc.match(/\*\*Agreement:\*\*\s*(\d+\/\d+)/);
  assert.ok(match, "could not parse Agreement from docs/EVALUATION.md");
  assert.ok(readme.includes(match[1]), `missing agreement ${match[1]} in README`);
  assert.ok(readme.includes("C21"), "missing C21 miss in README");
  assert.ok(/\*\*Asserted when abstention was required:\*\*\s*0 of 29/.test(evalDoc), "missing abstention negative metric in docs/EVALUATION.md");
  assert.ok(/\*\*Slips verified against a withdrawn passage:\*\*\s*0/.test(evalDoc), "missing withdrawn passage negative metric in docs/EVALUATION.md");
  assert.ok(readme.includes("0 of 29 asserted when abstention required"), "missing abstention negative metric in README");
  assert.ok(readme.includes("0 slips verified against withdrawn passage"), "missing withdrawn passage negative metric in README");
});

test("conformance traceability matches docs/CONFORMANCE.md", () => {
  const confDoc = fs.readFileSync(path.join(ROOT, "docs/CONFORMANCE.md"), "utf8");
  const urls = [
    "https://citation-right-of-reply-writer.vercel.app/",
    "https://citation-right-of-reply-source.vercel.app/"
  ];
  for (const u of urls) {
    assert.ok(confDoc.includes(u), `missing URL ${u} in docs/CONFORMANCE.md`);
  }
  assert.ok(confDoc.includes("Result: PASS"), "missing Result: PASS in docs/CONFORMANCE.md");
  assert.ok(readme.includes("docs/CONFORMANCE.md"), "README must cite docs/CONFORMANCE.md");
});

test("demo outcomes match apps/writer/desk.js", () => {
  const desk = fs.readFileSync(path.join(ROOT, "apps/writer/desk.js"), "utf8");
  const expected = [
    ["s1", "stands"],
    ["s2", "narrower"],
    ["s3", "disputes"],
    ["s4", "narrower"],
    ["s5", "stands"]
  ];
  for (const [id, stance] of expected) {
    assert.ok(readme.includes(id), `README missing ${id}`);
    assert.ok(desk.includes(`id: "${id}"`), `desk.js missing ${id}`);
    assert.ok(desk.includes(`stance: "${stance}"`), `desk.js missing stance ${stance}`);
  }
});

test("all relative links and images resolve with non-empty alt text", () => {
  const imgRegex = /!\[([^\]]*)\]\(([^)]+)\)/g;
  for (const m of readme.matchAll(imgRegex)) {
    const [, alt, target] = m;
    assert.ok(alt.trim().length > 0, `empty alt text for image ${target}`);
    const clean = target.split("#")[0];
    if (!/^https?:\/\//.test(clean)) {
      assert.ok(fs.existsSync(path.join(ROOT, clean)), `missing image file: ${clean}`);
    }
  }
  const linkRegex = /(?<!!)\[[^\]]*\]\(([^)]+)\)/g;
  for (const m of readme.matchAll(linkRegex)) {
    const clean = m[1].split("#")[0];
    if (!/^https?:\/\//.test(clean) && clean.length > 0) {
      assert.ok(fs.existsSync(path.join(ROOT, clean)), `missing link target: ${clean}`);
    }
  }
});

test("forbidden strings are absent", () => {
  const forbidden = [
    "trust score",
    "AI-powered",
    "enterprise-ready",
    "revolutionary",
    "coming soon",
    "will be added",
    "used by",
    "downloads",
    "npm install @stet/check",
    "@stet/check",
    "\u2014",
    "Ask the Sender",
    "Knot Verified",
    "AgentTrust",
    "PantryGuard",
    "KeyCheck",
    "W3GENT"
  ];
  const lower = readme.toLowerCase();
  for (const f of forbidden) {
    assert.ok(!lower.includes(f.toLowerCase()), `forbidden string found: ${f}`);
  }
  assert.ok(readme.includes("@chiranth_nandi/stet-check"), "missing published package name @chiranth_nandi/stet-check");
  assert.ok(readme.includes("npm i @chiranth_nandi/stet-check"), "missing install command npm i @chiranth_nandi/stet-check");
});

test("no YouTube URL or future video promise", () => {
  assert.ok(!/youtube\.com|youtu\.be/i.test(readme), "README must not link YouTube");
});

test("rubric criteria and 25% weights appear verbatim", () => {
  const matches = readme.match(/\(25%\)/g) || [];
  assert.equal(matches.length, 4, `expected four (25%) weights, found ${matches.length}`);
  const criteria = [
    "Technological Implementation (25%)",
    "Design (25%)",
    "Potential Impact (25%)",
    "Quality of the Idea (25%)"
  ];
  for (const c of criteria) {
    assert.ok(readme.includes(c), `missing criterion: ${c}`);
  }
});
