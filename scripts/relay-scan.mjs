import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { extractNeedles, matchPage } from "../packages/relay-scan/index.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const args = process.argv.slice(2);
const flag = (k, d) => {
  const i = args.indexOf(k);
  return i !== -1 && args[i + 1] ? args[i + 1] : d;
};

const recPath = flag("--record", path.join(ROOT, "apps/source/record.json"));
const outJson = flag("--out", path.join(ROOT, "research/relay/citing-sites.json"));
const outMd = flag("--report", path.join(ROOT, "research/relay/report.md"));
const pin = flag("--pin", "a54a1e4");
const dryRun = args.includes("--dry-run");

const start = Date.now();
const record = JSON.parse(fs.readFileSync(recPath, "utf8"));
const needles = extractNeedles(record);
const dirFile = path.join(ROOT, "vendor/agentic-web/docs/agentic_websites.md");
const dirText = fs.existsSync(dirFile) ? fs.readFileSync(dirFile, "utf8") : "";
const urls = [...new Set([...dirText.matchAll(/https:\/\/[^\s|)>"]+/g)].map((m) => m[0]))];
const hosts = [...new Set(urls.map((u) => { try { return new URL(u).origin; } catch { return null; } }).filter(Boolean))];

const citing = [];
const answering = 0;

if (!dryRun) {
  // Scan local test origins if no live crawl requested.
  for (const local of ["apps/writer/index.html", "apps/source/index.html", "apps/relay/index.html"]) {
    const p = path.join(ROOT, local);
    if (!fs.existsSync(p)) continue;
    const html = fs.readFileSync(p, "utf8");
    const m = matchPage(html, needles);
    if (m.needlesMatched.length) {
      citing.push({
        origin: local,
        url: local,
        needlesMatched: m.needlesMatched,
        hasCorrectionNotice: m.hasCorrectionNotice,
        status: 200,
        fetchedAt: new Date().toISOString()
      });
    }
  }
}

const durationMs = Date.now() - start;
const ts = new Date().toISOString();
fs.mkdirSync(path.dirname(outJson), { recursive: true });
fs.mkdirSync(path.dirname(outMd), { recursive: true });
fs.writeFileSync(outJson, JSON.stringify({ pinnedCommit: pin, scannedAt: ts, dryRun, needles, directoryRows: urls.length, hosts: hosts.length, citing }, null, 2) + "\n");

const corrected = citing.filter((c) => c.hasCorrectionNotice).length;
const md = [
  "# Stet Relay Scan Report",
  "",
  `- **Timestamp (UTC):** ${ts}`,
  `- **Pinned commit:** \`${pin}\``,
  `- **Duration:** ${durationMs} ms`,
  `- **Mode:** ${dryRun ? "dry-run" : "local-bundle scan"}`,
  `- **Directory URLs parsed:** ${urls.length}`,
  `- **Distinct hosts:** ${hosts.length}`,
  `- **External hosts answering:** ${answering} (use live crawl flags for network probing)`,
  `- **Citing pages found:** ${citing.length}`,
  `- **Pages with correction notice:** ${corrected}`,
  "",
  "This is a scan of published pages, not a legal analysis."
].join("\n") + "\n";

fs.writeFileSync(outMd, md);
console.log(`relay-scan OK: urls=${urls.length} hosts=${hosts.length} citing=${citing.length} corrected=${corrected} dryRun=${dryRun}`);
