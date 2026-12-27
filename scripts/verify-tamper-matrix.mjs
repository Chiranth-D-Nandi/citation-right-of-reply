import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { signPayload, keyDocument, verifyChain } from "../packages/stet-check/src/attest.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const CLI = path.join(ROOT, "packages", "verify-slip", "bin", "cli.js");
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "stet-tamper-12-"));

function writeTmp(name, obj) {
  const p = path.join(tmp, name);
  fs.writeFileSync(p, JSON.stringify(obj, null, 2) + "\n", "utf8");
  return p;
}

const kp = await crypto.subtle.generateKey({ name: "Ed25519" }, true, ["sign", "verify"]);
const pubJwk = await crypto.subtle.exportKey("jwk", kp.publicKey);
const privJwk = await crypto.subtle.exportKey("jwk", kp.privateKey);
const baseKey = keyDocument({ kid: "stet-source-1", jwk: pubJwk, created: "2026-12-27T00:00:00.000Z" });

const otherKp = await crypto.subtle.generateKey({ name: "Ed25519" }, true, ["sign", "verify"]);
const otherPub = await crypto.subtle.exportKey("jwk", otherKp.publicKey);
const otherKey = keyDocument({ kid: "stet-source-1", jwk: otherPub, created: "2026-12-27T00:00:00.000Z" });

function flipOneSigByte(b64url) {
  const buf = Buffer.from(b64url, "base64url");
  buf[Math.floor(buf.length / 2)] ^= 0xff;
  return buf.toString("base64url");
}

function flipOneBodyChar(s) {
  const idx = Math.floor(s.length / 2);
  return s.slice(0, idx) + (s[idx] === "a" ? "e" : "a") + s.slice(idx + 1);
}

const baseSlip = await signPayload(
  {
    schema: "stet.reply/1",
    recordId: "sumner-bmj-2014",
    passageId: "p1",
    stance: "clarify",
    body: "Passage p1 reports 40% exaggerated advice in an observational sample of 462 press releases.",
    parent: null,
    sourceOrigin: "https://citation-right-of-reply-source.vercel.app",
    createdAt: "2026-12-27T10:00:00.000Z"
  },
  privJwk,
  { domain: "stet.reply/1", kid: "stet-source-1" }
);

// Build a valid 3-hop chain and a 9-hop chain for Pillar A3 tests.
const chain = [];
let prevSig = null;
for (let i = 0; i < 3; i++) {
  const hop = await signPayload(
    {
      schema: "stet.reply/1",
      recordId: "sumner-bmj-2014",
      passageId: "p1",
      stance: "clarify",
      body: `Reply chain hop ${i + 1} referencing passage p1.`,
      parent: prevSig,
      sourceOrigin: "https://citation-right-of-reply-source.vercel.app",
      createdAt: `2026-12-27T10:00:0${i}.000Z`
    },
    privJwk,
    { domain: "stet.reply/1", kid: "stet-source-1" }
  );
  chain.push(hop);
  prevSig = hop.signature.sig;
}

const chain9 = [];
let p9 = null;
for (let i = 0; i < 9; i++) {
  const hop = await signPayload(
    {
      schema: "stet.reply/1",
      recordId: "sumner-bmj-2014",
      passageId: "p1",
      stance: "clarify",
      body: `Depth test hop ${i + 1}.`,
      parent: p9,
      sourceOrigin: "https://citation-right-of-reply-source.vercel.app",
      createdAt: `2026-12-27T10:01:0${i}.000Z`
    },
    privJwk,
    { domain: "stet.reply/1", kid: "stet-source-1" }
  );
  chain9.push(hop);
  p9 = hop.signature.sig;
}

// Positive control for chain verification
const validChainRes = await verifyChain(chain, { keyFor: () => baseKey });
if (!validChainRes.ok || validChainRes.depth !== 3) {
  console.error("Positive chain control failed:", validChainRes);
  process.exit(1);
}

const cases = [
  { name: "unmodified slip", data: baseSlip, key: baseKey, args: [], expectedToken: "PASS", expectedExit: 0 },
  { name: "one character changed in body", data: { ...baseSlip, body: flipOneBodyChar(baseSlip.body) }, key: baseKey, args: [], expectedToken: "TAMPERED", expectedExit: 2 },
  { name: "one byte changed in sig", data: { ...baseSlip, signature: { ...baseSlip.signature, sig: flipOneSigByte(baseSlip.signature.sig) } }, key: baseKey, args: [], expectedToken: "TAMPERED", expectedExit: 2 },
  { name: "signature removed", data: (() => { const c = { ...baseSlip }; delete c.signature; return c; })(), key: baseKey, args: [], expectedToken: "TAMPERED", expectedExit: 2 },
  { name: "kid swapped", data: { ...baseSlip, signature: { ...baseSlip.signature, kid: "stet-source-999" } }, key: baseKey, args: [], expectedToken: "UNKNOWN_KEY", expectedExit: 3 },
  { name: "key file replaced with another origin's key", data: baseSlip, key: otherKey, args: [], expectedToken: "TAMPERED", expectedExit: 2 },
  { name: "stance changed", data: { ...baseSlip, stance: "agree" }, key: baseKey, args: [], expectedToken: "TAMPERED", expectedExit: 2 },
  { name: "parent edited in signed reply", data: { ...baseSlip, parent: "AAAA_forged_parent_sig" }, key: baseKey, args: [], expectedToken: "TAMPERED", expectedExit: 2 },
  { name: "chain with swapped parent", data: [chain[0], { ...chain[1], parent: "swapped_parent" }, chain[2]], key: baseKey, args: ["--chain"], expectedToken: "TAMPERED", expectedExit: 2 },
  { name: "chain reordered", data: [chain[0], chain[2], chain[1]], key: baseKey, args: ["--chain"], expectedToken: "TAMPERED", expectedExit: 2 },
  { name: "chain of depth 9", data: chain9, key: baseKey, args: ["--chain"], expectedToken: "TAMPERED", expectedExit: 2 },
  { name: "chain containing one repeated hop", data: [chain[0], chain[1], chain[1]], key: baseKey, args: ["--chain"], expectedToken: "TAMPERED", expectedExit: 2 }
];

let matched = 0;
const rows = [];
for (let i = 0; i < cases.length; i++) {
  const c = cases[i];
  const dataFile = writeTmp(`case-${i}.json`, c.data);
  const keyFile = writeTmp(`key-${i}.json`, c.key);
  const res = spawnSync(process.execPath, [CLI, dataFile, "--key", keyFile, ...c.args], { encoding: "utf8" });
  const output = ((res.stdout || "") + (res.stderr || "")).trim().split(/\r?\n/)[0] || "";
  const ok = output.startsWith(c.expectedToken) && res.status === c.expectedExit;
  if (ok) matched++;
  rows.push({ name: c.name, expected: `${c.expectedToken}, exit ${c.expectedExit}`, actual: `${output.split(" ")[0]}, exit ${res.status}`, status: ok ? "MATCH" : "MISMATCH" });
}

fs.rmSync(tmp, { recursive: true, force: true });

console.log("| Case | Expected | Actual | Result |");
console.log("| --- | --- | --- | --- |");
for (const r of rows) {
  console.log(`| ${r.name} | ${r.expected} | ${r.actual} | ${r.status} |`);
}
console.log(`\n${matched}/${cases.length} behaved as required (positive 3-hop chain control: PASS depth=3)`);
if (matched !== cases.length) process.exit(1);
