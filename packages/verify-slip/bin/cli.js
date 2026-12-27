#!/usr/bin/env node
import fs from "node:fs";
import { canonical } from "@chiranth_nandi/stet-check";

const DOMAIN_PREFIX = "stet.reply/1\n";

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

let raw;
try {
  raw = JSON.parse(fs.readFileSync(replyPath, "utf8"));
} catch (err) {
  console.error(`TAMPERED field=json (${err.message})`);
  process.exit(2);
}

// Support both raw stet.reply/1 slips and exported receipt bundles { slip, ... }.
const slip = raw?.schema === "stet.reply/1" ? raw : raw?.slip;
if (!slip || slip.schema !== "stet.reply/1") {
  console.error("TAMPERED field=schema");
  process.exit(2);
}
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

if (!keyObj?.jwk || keyObj.jwk.kty !== "OKP" || keyObj.jwk.crv !== "Ed25519") {
  console.error("UNKNOWN_KEY (missing or invalid Ed25519 jwk)");
  process.exit(3);
}

const slipKid = slip.signature.kid || slip.signature.keyId || null;
const keyKid = keyObj.kid || keyObj.keyId || null;
if (!slipKid || !keyKid || slipKid !== keyKid) {
  console.error(`UNKNOWN_KEY (kid mismatch: slip=${slipKid || "none"} key=${keyKid || "none"})`);
  process.exit(3);
}

if (keyObj.status === "revoked") {
  console.error(`UNKNOWN_KEY (key revoked: ${keyKid})`);
  process.exit(3);
}

let pubKey;
try {
  pubKey = await crypto.subtle.importKey("jwk", keyObj.jwk, { name: "Ed25519" }, false, ["verify"]);
} catch (err) {
  console.error(`UNKNOWN_KEY (${err.message})`);
  process.exit(3);
}

const unsigned = { ...slip };
delete unsigned.signature;
const data = new TextEncoder().encode(DOMAIN_PREFIX + canonical(unsigned));
const sigB64 = String(slip.signature.sig).replace(/-/g, "+").replace(/_/g, "/");
const sigBytes = Buffer.from(sigB64, "base64");

let ok = false;
try {
  ok = await crypto.subtle.verify({ name: "Ed25519" }, pubKey, sigBytes, data);
} catch {
  ok = false;
}

if (ok) {
  console.log(`PASS kid=${keyKid} bytes=${data.byteLength}${keyObj.status === "retired" ? " status=retired" : ""}`);
  process.exit(0);
} else {
  console.error("TAMPERED field=signature");
  process.exit(2);
}
