import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const CLI = path.join(ROOT, "packages", "verify-slip", "bin", "cli.js");
const RECEIPT_PATH = path.join(ROOT, "research", "relay", "verified-reply.json");
const KEY_PATH = path.join(ROOT, "research", "relay", "verified-key.json");

const bundle = JSON.parse(fs.readFileSync(RECEIPT_PATH, "utf8"));
const baseSlip = bundle.slip || bundle;
const baseKey = JSON.parse(fs.readFileSync(KEY_PATH, "utf8"));

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "stet-tamper-"));

function writeTmp(name, obj) {
  const p = path.join(tmp, name);
  fs.writeFileSync(p, JSON.stringify(obj, null, 2) + "\n", "utf8");
  return p;
}

// Generate a second distinct Ed25519 key for the "another origin's key" test.
const otherKp = await crypto.subtle.generateKey({ name: "Ed25519" }, true, ["sign", "verify"]);
const otherPub = await crypto.subtle.exportKey("jwk", otherKp.publicKey);
const otherKey = {
  ...baseKey,
  kid: baseKey.kid,
  jwk: { kty: otherPub.kty, crv: otherPub.crv, x: otherPub.x }
};

function flipOneSigByte(b64url) {
  const buf = Buffer.from(b64url, "base64url");
  buf[Math.floor(buf.length / 2)] ^= 0xff;
  return buf.toString("base64url");
}

function flipOneBodyChar(s) {
  const idx = Math.floor(s.length / 2);
  const ch = s[idx];
  return s.slice(0, idx) + (ch === "a" ? "e" : "a") + s.slice(idx + 1);
}

const cases = [
  {
    name: "unmodified slip",
    slip: baseSlip,
    key: baseKey,
    expectedToken: "PASS",
    expectedExit: 0
  },
  {
    name: "one character changed in body",
    slip: { ...baseSlip, body: flipOneBodyChar(baseSlip.body) },
    key: baseKey,
    expectedToken: "TAMPERED",
    expectedExit: 2
  },
  {
    name: "one byte changed in sig",
    slip: { ...baseSlip, signature: { ...baseSlip.signature, sig: flipOneSigByte(baseSlip.signature.sig) } },
    key: baseKey,
    expectedToken: "TAMPERED",
    expectedExit: 2
  },
  {
    name: "signature removed",
    slip: (() => { const c = { ...baseSlip }; delete c.signature; return c; })(),
    key: baseKey,
    expectedToken: "TAMPERED",
    expectedExit: 2
  },
  {
    name: "kid swapped",
    slip: { ...baseSlip, signature: { ...baseSlip.signature, kid: "stet-source-999" } },
    key: baseKey,
    expectedToken: "UNKNOWN_KEY",
    expectedExit: 3
  },
  {
    name: "key file replaced with another origin's key",
    slip: baseSlip,
    key: otherKey,
    expectedToken: "TAMPERED",
    expectedExit: 2
  },
  {
    name: "stance changed",
    slip: { ...baseSlip, stance: baseSlip.stance === "clarify" ? "stands" : "clarify" },
    key: baseKey,
    expectedToken: "TAMPERED",
    expectedExit: 2
  }
];

let failed = 0;
const rows = [];

for (let i = 0; i < cases.length; i++) {
  const c = cases[i];
  const slipFile = writeTmp(`slip-${i}.json`, c.slip);
  const keyFile = writeTmp(`key-${i}.json`, c.key);
  const res = spawnSync(process.execPath, [CLI, slipFile, "--key", keyFile], { encoding: "utf8" });
  const output = ((res.stdout || "") + (res.stderr || "")).trim().split(/\r?\n/)[0] || "";
  const tokenOk = output.startsWith(c.expectedToken);
  const exitOk = res.status === c.expectedExit;
  const ok = tokenOk && exitOk;
  if (!ok) failed++;
  rows.push({
    name: c.name,
    expected: `${c.expectedToken}, exit ${c.expectedExit}`,
    actual: `${output.split(" ")[0]}, exit ${res.status}`,
    status: ok ? "MATCH" : "MISMATCH"
  });
}

fs.rmSync(tmp, { recursive: true, force: true });

console.log("| Case | Expected | Actual | Result |");
console.log("| --- | --- | --- | --- |");
for (const r of rows) {
  console.log(`| ${r.name} | ${r.expected} | ${r.actual} | ${r.status} |`);
}

if (failed > 0) {
  console.error(`\nTamper matrix FAILED (${failed}/${cases.length} mismatches)`);
  process.exit(1);
}
console.log(`\nTamper matrix OK: 1 PASS + 6 expected failures (${cases.length}/${cases.length} matched)`);
