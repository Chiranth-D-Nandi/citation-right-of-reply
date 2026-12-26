import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";
import { extractNeedles, matchPage } from "../packages/relay-scan/index.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const args = process.argv.slice(2);
const flag = (k, d) => {
  const i = args.indexOf(k);
  return i !== -1 && args[i + 1] ? args[i + 1] : d;
};

const pin = flag("--pin", "");
if (!pin) {
  console.error("ERROR: --pin <commit-sha> is required.");
  process.exit(1);
}

const recPath = flag("--record", path.join(ROOT, "apps/source/record.json"));
const outJson = flag("--out", path.join(ROOT, "research/relay/citing-sites.json"));
const outMd = flag("--report", path.join(ROOT, "research/relay/report.md"));
const offline = args.includes("--offline");
const concurrency = Math.max(1, Number(flag("--concurrency", "5")));
const timeoutMs = Number(flag("--timeout", "10000"));
const maxBytes = Number(flag("--max-bytes", "2000000"));
const maxHosts = Number(flag("--max-hosts", "0")); // 0 = all

const start = Date.now();
const record = JSON.parse(fs.readFileSync(recPath, "utf8"));
const needles = extractNeedles(record);
const dirFile = path.join(ROOT, "vendor/agentic-web/docs/agentic_websites.md");
const dirText = fs.existsSync(dirFile) ? fs.readFileSync(dirFile, "utf8") : "";
const rowLines = dirText.split(/\r?\n/).filter((l) => /^\|/.test(l) && /https?:\/\//.test(l));
const hostMap = new Map();
for (const line of rowLines) {
  for (const m of line.matchAll(/https:\/\/[^\s|)>"]+/g)) {
    try {
      const u = new URL(m[0]);
      if (!hostMap.has(u.origin)) hostMap.set(u.origin, u.href);
    } catch { /* skip malformed */ }
  }
}

fs.mkdirSync(path.dirname(outJson), { recursive: true });
fs.mkdirSync(path.dirname(outMd), { recursive: true });

if (offline) {
  const localBundle = ["apps/writer/index.html", "apps/source/index.html", "apps/relay/index.html"]
    .filter((rel) => fs.existsSync(path.join(ROOT, rel)));
  const ts = new Date().toISOString();
  fs.writeFileSync(outJson, JSON.stringify({
    pinnedCommit: pin,
    scannedAt: ts,
    mode: "offline",
    reason: "--offline passed; no network crawl performed",
    localBundle
  }, null, 2) + "\n");
  fs.writeFileSync(outMd, [
    "# Stet Relay Scan Report (Offline)",
    "",
    `- **Timestamp (UTC):** ${ts}`,
    `- **Pinned commit:** \`${pin}\``,
    `- **Directory rows:** ${rowLines.length}`,
    `- **Distinct hosts:** ${hostMap.size}`,
    `- **Hosts attempted:** 0`,
    `- **Hosts answering:** 0`,
    `- **Mode:** offline (no network crawl performed)`,
    "",
    "This is a scan of published pages, not a legal analysis."
  ].join("\n") + "\n");
  console.log(`relay-scan (offline) OK: rows=${rowLines.length} hosts=${hostMap.size} attempted=0`);
  process.exit(0);
}

let targets = [...hostMap.entries()];
if (maxHosts > 0) targets = targets.slice(0, maxHosts);

let attempted = 0;
let answering = 0;
const citing = [];

async function fetchOne([origin, pageUrl]) {
  attempted++;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(pageUrl, {
      redirect: "manual",
      signal: ctrl.signal,
      headers: {
        "User-Agent": "stet-relay/1.0 (+https://github.com/Chiranth-D-Nandi/citation-right-of-reply)",
        "Accept": "text/html"
      }
    });
    if (res.status >= 300 && res.status < 400) return;
    answering++;
    const ct = res.headers.get("content-type") || "";
    if (!ct.toLowerCase().includes("text/html")) return;
    const buf = await res.arrayBuffer();
    if (buf.byteLength > maxBytes) return;
    const html = new TextDecoder("utf-8", { fatal: false }).decode(buf);
    const m = matchPage(html, needles);
    if (m.needlesMatched.length) {
      const lower = html.normalize("NFC").replace(/\s+/g, " ").toLowerCase();
      const idx = lower.indexOf(m.needlesMatched[0]);
      const snippet = idx >= 0 ? lower.slice(Math.max(0, idx - 60), idx + 140).slice(0, 200) : "";
      const excerptHash = "sha256:" + crypto.createHash("sha256").update(snippet).digest("hex");
      citing.push({
        origin: new URL(origin).origin,
        url: pageUrl,
        needlesMatched: m.needlesMatched,
        status: res.status,
        hasCorrectionNotice: m.hasCorrectionNotice,
        excerptHash,
        fetchedAt: new Date().toISOString()
      });
    }
  } catch {
    // Unreachable host counted under attempted only.
  } finally {
    clearTimeout(timer);
  }
}

let cursor = 0;
const workers = Array.from({ length: Math.min(concurrency, targets.length) }, async () => {
  while (cursor < targets.length) {
    const idx = cursor++;
    await fetchOne(targets[idx]);
  }
});
await Promise.all(workers);

// Validate every origin parses as an absolute URI before writing.
for (const c of citing) {
  const parsed = new URL(c.origin);
  if (!/^https?:$/.test(parsed.protocol)) throw new Error(`Invalid origin URI: ${c.origin}`);
}

const durationMs = Date.now() - start;
const ts = new Date().toISOString();
const corrected = citing.filter((c) => c.hasCorrectionNotice).length;

fs.writeFileSync(outJson, JSON.stringify({
  pinnedCommit: pin,
  scannedAt: ts,
  mode: "live",
  directoryRows: rowLines.length,
  distinctHosts: hostMap.size,
  hostsAttempted: attempted,
  hostsAnswering: answering,
  citing
}, null, 2) + "\n");

const md = [
  "# Stet Relay Scan Report",
  "",
  `- **Timestamp (UTC):** ${ts}`,
  `- **Pinned commit:** \`${pin}\``,
  `- **Duration:** ${durationMs} ms`,
  `- **Directory rows:** ${rowLines.length}`,
  `- **Distinct hosts:** ${hostMap.size}`,
  `- **Hosts attempted:** ${attempted}`,
  `- **Hosts answering:** ${answering}`,
  `- **Citing pages found:** ${citing.length}`,
  `- **Pages with a correction notice:** ${corrected}`,
  "",
  citing.length === 0 ? "citing: 0 (a zero result is a valid result)." : "",
  "This is a scan of published pages, not a legal analysis."
].filter(Boolean).join("\n") + "\n";

fs.writeFileSync(outMd, md);
console.log(`relay-scan OK: rows=${rowLines.length} hosts=${hostMap.size} attempted=${attempted} answering=${answering} citing=${citing.length} corrected=${corrected} durationMs=${durationMs}`);
