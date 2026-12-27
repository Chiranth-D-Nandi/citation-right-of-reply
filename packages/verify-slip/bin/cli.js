#!/usr/bin/env node
import fs from "node:fs";
import { verifyReply, verifyChain } from "@chiranth_nandi/stet-check";

const args = process.argv.slice(2);
if (args.includes("--help") || args.includes("-h") || !args[0]) {
  console.log("Usage: verify-slip <slip-or-chain.json> (--key <file|url> | --origin <https://host>) [--chain] [--domain <stet.reply/1>] [--insecure] [--json]");
  process.exit(args.length ? 0 : 1);
}

const inputPath = args[0];
const chainMode = args.includes("--chain");
const jsonMode = args.includes("--json");
const insecure = args.includes("--insecure");
const keyIdx = args.indexOf("--key");
const originIdx = args.indexOf("--origin");
const domainIdx = args.indexOf("--domain");
const domain = domainIdx !== -1 && args[domainIdx + 1] ? args[domainIdx + 1] : "stet.reply/1";

let keyRef = keyIdx !== -1 ? args[keyIdx + 1] : null;
let originLabel = null;
if (originIdx !== -1 && args[originIdx + 1]) {
  const rawOrigin = args[originIdx + 1].replace(/\/+$/, "");
  if (rawOrigin.startsWith("http://") && !insecure) {
    const msg = `UNKNOWN_KEY (plain http origin refused without --insecure: ${rawOrigin})`;
    console.error(jsonMode ? JSON.stringify({ ok: false, reason: "insecure_origin", origin: rawOrigin }) : msg);
    process.exit(3);
  }
  originLabel = rawOrigin;
  keyRef = `${rawOrigin}/.well-known/stet-key.json`;
}

if (!keyRef) {
  console.error(jsonMode ? JSON.stringify({ ok: false, reason: "missing_key" }) : "UNKNOWN_KEY (missing --key or --origin)");
  process.exit(3);
}

let parsed;
try {
  parsed = JSON.parse(fs.readFileSync(inputPath, "utf8"));
} catch (err) {
  console.error(jsonMode ? JSON.stringify({ ok: false, reason: "malformed", detail: err.message }) : `MALFORMED (${err.message})`);
  process.exit(4);
}

let keyObj;
try {
  if (/^https?:\/\//.test(keyRef)) {
    const res = await fetch(keyRef);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    keyObj = await res.json();
  } else {
    keyObj = JSON.parse(fs.readFileSync(keyRef, "utf8"));
  }
} catch (err) {
  console.error(jsonMode ? JSON.stringify({ ok: false, reason: "unknown_key", origin: originLabel, detail: err.message }) : `UNKNOWN_KEY (${err.message})`);
  process.exit(3);
}

if (chainMode) {
  if (!Array.isArray(parsed)) {
    console.error(jsonMode ? JSON.stringify({ ok: false, reason: "malformed", detail: "chain must be a JSON array" }) : "MALFORMED (chain must be a JSON array)");
    process.exit(4);
  }
  const result = await verifyChain(parsed, { keyFor: () => keyObj, domain });
  if (result.ok) {
    const out = originLabel
      ? `PASS depth=${result.depth} origin=${originLabel}`
      : `PASS depth=${result.depth}`;
    console.log(jsonMode ? JSON.stringify({ ...result, origin: originLabel }) : out);
    process.exit(0);
  }
  const code = result.reason === "unknown_key" ? 3 : 2;
  const label = code === 3 ? "UNKNOWN_KEY" : "TAMPERED";
  console.error(jsonMode ? JSON.stringify({ ...result, origin: originLabel }) : `${label} reason=${result.reason} depth=${result.depth}`);
  process.exit(code);
}

const slip = parsed?.schema === "stet.reply/1" || parsed?.schema === "stet.receipt/1" || parsed?.schema === "stet.record/1"
  ? parsed
  : parsed?.slip;
if (!slip || typeof slip !== "object") {
  console.error(jsonMode ? JSON.stringify({ ok: false, reason: "malformed" }) : "MALFORMED (missing slip)");
  process.exit(4);
}

const result = await verifyReply(slip, keyObj, { domain, allowRetired: true });
if (result.ok) {
  const out = originLabel
    ? `PASS kid=${result.kid} bytes=${result.bytesChecked} origin=${originLabel}`
    : `PASS kid=${result.kid} bytes=${result.bytesChecked}`;
  console.log(jsonMode ? JSON.stringify({ ...result, origin: originLabel }) : out);
  process.exit(0);
}

const exitCode = result.reason === "unknown_key" || result.reason === "key_revoked" ? 3 : 2;
const label = exitCode === 3 ? "UNKNOWN_KEY" : "TAMPERED";
console.error(jsonMode ? JSON.stringify({ ...result, origin: originLabel }) : `${label} reason=${result.reason}`);
process.exit(exitCode);
