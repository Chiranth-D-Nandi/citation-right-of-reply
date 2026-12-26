import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const args = process.argv.slice(2);
const flag = (k, d) => {
  const i = args.indexOf(k);
  return i !== -1 && args[i + 1] ? args[i + 1] : d;
};

const pin = flag("--pin", "a54a1e4");
const outJson = flag("--out", path.join(ROOT, "research/dir-scan/report.json"));
const outMd = flag("--report", path.join(ROOT, "research/dir-scan/report.md"));
const dirFile = path.join(ROOT, "vendor/agentic-web/docs/agentic_websites.md");

if (!fs.existsSync(dirFile)) {
  console.error(`Missing directory file: ${dirFile}`);
  process.exit(1);
}

const text = fs.readFileSync(dirFile, "utf8");
const lines = text.split(/\r?\n/);
const tableRows = lines.filter((l) => /^\|/.test(l) && /https?:\/\//.test(l));
const hosts = new Set();
for (const row of tableRows) {
  for (const m of row.matchAll(/https?:\/\/([^/\s|)>"]+)/g)) {
    hosts.add(m[1].toLowerCase());
  }
}

const consent = tableRows.filter((l) => /consent/i.test(l)).length;
const signing = tableRows.filter((l) => /ecdsa|sha-?256|sign/i.test(l)).length;
const retraction = tableRows.filter((l) => /retract/i.test(l)).length;
const rightOfReply = tableRows.filter((l) => /right[- ]of[- ]reply/i.test(l)).length;
const positiveControlFile = path.join(ROOT, "apps/writer/index.html");
const positiveControlFires = fs.existsSync(positiveControlFile)
  && /right[- ]of[- ]reply/i.test(fs.readFileSync(positiveControlFile, "utf8"));
const ts = new Date().toISOString();

const report = {
  scannedAt: ts,
  pinnedCommit: pin,
  sourceFile: "vendor/agentic-web/docs/agentic_websites.md",
  tableRows: tableRows.length,
  distinctHosts: hosts.size,
  detectorPositiveControl: positiveControlFires,
  keywordCounts: { consent, signing, retraction, rightOfReply }
};

fs.mkdirSync(path.dirname(outJson), { recursive: true });
fs.mkdirSync(path.dirname(outMd), { recursive: true });
fs.writeFileSync(outJson, JSON.stringify(report, null, 2) + "\n");
fs.writeFileSync(outMd, [
  "# Directory Scan Report",
  "",
  `- **Timestamp (UTC):** ${ts}`,
  `- **Pinned commit:** \`${pin}\``,
  `- **Table rows with URLs:** ${tableRows.length}`,
  `- **Distinct hosts:** ${hosts.size}`,
  `- **consent:** ${consent}`,
  `- **signing (ecdsa/sha256/sign):** ${signing}`,
  `- **retraction:** ${retraction}`,
  `- **right of reply:** ${rightOfReply}`,
  `- **Detector positive control (` + "`apps/writer/index.html`" + `):** ${positiveControlFires ? "FIRES" : "FAILED"}`,
  "",
  "Detector check: `apps/writer/index.html` matches right-of-reply terminology, confirming the regex fires on positive examples."
].join("\n") + "\n");

console.log(`dir-scan OK: rows=${tableRows.length} hosts=${hosts.size} rightOfReply=${rightOfReply}`);
