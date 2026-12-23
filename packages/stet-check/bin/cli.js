#!/usr/bin/env node
import { readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { verifySlip, fetchCrossref } from "../src/index.js";

function usage() {
  console.error(`Usage:
  stet-check verify <slip.json> [<slip2.json> ...] <record.json>
  stet-check record <paper.pdf|press.html> --source "<Name>" [--doi <doi>] [-o record.json]`);
}

function stripHtml(html) {
  return String(html)
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, " ")
    .trim();
}

function extractSentences(text, max = 6) {
  const cleaned = String(text).replace(/\s+/g, " ").trim();
  const parts = cleaned.match(/[^.!?]+[.!?]/g) || [cleaned];
  return parts
    .map((s) => s.trim())
    .filter((s) => s.length >= 35 && s.length <= 420)
    .slice(0, max);
}

async function cmdVerify(args) {
  const allowUnbound = args.includes("--allow-unbound");
  const allowDraft = args.includes("--allow-draft");
  const cleanArgs = args.filter((a) => a !== "--allow-unbound" && a !== "--allow-draft");
  if (cleanArgs.length < 2) {
    usage();
    process.exitCode = 1;
    return;
  }
  const recordPath = resolve(cleanArgs[cleanArgs.length - 1]);
  const slipPaths = cleanArgs.slice(0, -1).map((p) => resolve(p));
  const record = JSON.parse(await readFile(recordPath, "utf8"));

  if (record.meta?.status === "draft" && !allowDraft) {
    console.error("FAIL: record is marked meta.status='draft' and has unverified passages. Verify verbatim against the source first, or pass --allow-draft.");
    process.exitCode = 1;
    return;
  }

  let allOk = true;
  for (const slipPath of slipPaths) {
    const slipObj = JSON.parse(await readFile(slipPath, "utf8"));
    const result = await verifySlip(slipObj, record, { allowUnbound });
    const status = result.ok ? "OK" : "FAIL";
    console.log(`${status}  ${slipPath}  digestOk=${result.digestOk} recordDigestOk=${result.recordDigestOk} versionOk=${result.versionOk} stale=${result.stale} outcomeNow=${result.outcomeNow}`);
    if (result.issues.length) {
      for (const issue of result.issues) {
        console.log(`      issue: ${issue.code} : ${issue.detail}`);
      }
    }
    if (!result.ok) allOk = false;
  }
  process.exitCode = allOk ? 0 : 1;
}

async function cmdRecord(args) {
  const input = args[0];
  if (!input) {
    usage();
    process.exitCode = 1;
    return;
  }
  let sourceName = "Unknown Source";
  let doi = "";
  let outPath = "record.json";
  for (let i = 1; i < args.length; i++) {
    if (args[i] === "--source" && args[i + 1]) { sourceName = args[++i]; }
    else if (args[i] === "--doi" && args[i + 1]) { doi = args[++i]; }
    else if ((args[i] === "-o" || args[i] === "--out") && args[i + 1]) { outPath = args[++i]; }
  }

  const rawBuf = await readFile(resolve(input));
  const isPdf = /\.pdf$/i.test(input);
  let text = "";
  if (isPdf) {
    // Minimal dependency-free text extraction heuristic for PDFs; always flagged TODO for manual verification.
    const latin = rawBuf.toString("latin1");
    const chunks = latin.match(/\(([^()\\]{20,})\)/g) || [];
    text = chunks.map((c) => c.slice(1, -1)).join(" ");
  } else {
    text = stripHtml(rawBuf.toString("utf8"));
  }

  const sentences = extractSentences(text, 6);
  const passages = (sentences.length ? sentences : ["[No readable text extracted]"]).map((s, idx) => ({
    id: `p${idx + 1}`,
    text: s,
    locator: `${input}, auto-extracted #${idx + 1}`
  }));

  let crossref = { checkedAt: new Date().toISOString(), updateTo: [], type: "" };
  let title = "";
  let container = "";
  let published = "";
  let status = "current";
  if (doi) {
    try {
      const cr = await fetchCrossref(doi);
      crossref = { checkedAt: cr.checkedAt, updateTo: cr.updateTo, type: cr.type };
      title = cr.title;
      container = cr.container;
      published = cr.published;
      status = cr.status;
    } catch (err) {
      console.error(`WARN: Crossref lookup failed for ${doi}: ${err.message}`);
    }
  }

  const record = {
    source: sourceName,
    home: "https://example.org/",
    version: 1,
    status,
    notice: status === "current" ? "" : `Crossref reports status: ${status}`,
    design: "observational",
    population: "TODO: set study population phrase",
    population_words: [],
    passages,
    limits: [
      { id: "l1", text: "TODO: copy the authors' own limitation statement verbatim." },
      { id: "l2", text: "TODO: copy a second limitation statement verbatim." }
    ],
    meta: {
      status: "draft",
      passagesVerifiedBy: [],
      doi,
      title,
      container,
      published,
      url: doi ? `https://doi.org/${doi}` : "",
      crossref
    },
    changelog: [
      { version: 1, date: new Date().toISOString().slice(0, 10), change: "initial draft generated by stet-check record" }
    ]
  };

  await writeFile(resolve(outPath), JSON.stringify(record, null, 2) + "\n", "utf8");
  for (const p of passages) {
    console.log(`TODO: verify each passage verbatim against the source (${p.id}: ${p.locator})`);
  }
  console.log(`Wrote draft record to ${resolve(outPath)}`);
}

const [, , cmd, ...rest] = process.argv;
if (cmd === "verify") await cmdVerify(rest);
else if (cmd === "record") await cmdRecord(rest);
else {
  usage();
  process.exitCode = 1;
}
