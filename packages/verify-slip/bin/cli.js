#!/usr/bin/env node
import fs from "node:fs";

function normaliseNfc(val) {
  if (typeof val === "string") return val.normalize("NFC");
  if (Array.isArray(val)) return val.map(normaliseNfc);
  if (val && typeof val === "object") {
    const out = {};
    for (const k of Object.keys(val)) out[k] = normaliseNfc(val[k]);
    return out;
  }
  return val;
}
function sortKeys(val) {
  if (Array.isArray(val)) return val.map(sortKeys);
  if (val && typeof val === "object") {
    const out = {};
    for (const k of Object.keys(val).sort()) out[k] = sortKeys(val[k]);
    return out;
  }
  return val;
}
const canonical = (obj) => JSON.stringify(sortKeys(normaliseNfc(obj)));

const args = process.argv.slice(2);
if (args.includes("--help") || args.includes("-h") || !args[0]) {
  console.log("Usage: verify-slip <reply.json> --key <key-file-or-url>");
  process.exit(args.length ? 0 : 1);
}

const replyPath = args[0];
const keyIdx = args.indexOf("--key");
const keyRef = keyIdx !== -1 ? args[keyIdx + 1] : null;
if (!keyRef) {
  console.error("UNKNOWN_KEY (missing --key)");
  process.exit(3);
}

const slip = JSON.parse(fs.readFileSync(replyPath, "utf8"));
if (!slip?.signature?.sig || !slip?.signature?.alg) {
  console.error("TAMPERED field=signature");
  process.exit(2);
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
  console.error(`UNKNOWN_KEY (${err.message})`);
  process.exit(3);
}

if (!keyObj?.jwk) {
  console.error("UNKNOWN_KEY (missing jwk)");
  process.exit(3);
}

const pubKey = await crypto.subtle.importKey("jwk", keyObj.jwk, { name: "Ed25519" }, false, ["verify"]);
const payload = { ...slip };
delete payload.signature;
const data = new TextEncoder().encode(canonical(payload));
const sigB64 = slip.signature.sig.replace(/-/g, "+").replace(/_/g, "/");
const sigBytes = Buffer.from(sigB64, "base64");

const ok = await crypto.subtle.verify({ name: "Ed25519" }, pubKey, sigBytes, data);
if (ok) {
  console.log(`VALID keyId=${slip.signature.keyId || keyObj.keyId || "default"}`);
  process.exit(0);
} else {
  console.error("TAMPERED field=body");
  process.exit(2);
}
