import fs from "node:fs";
import path from "node:path";
import { keyDocument } from "../packages/stet-check/src/attest.js";

const args = process.argv.slice(2);
const kidIdx = args.indexOf("--kid");
const outIdx = args.indexOf("--out");
const kid = kidIdx !== -1 && args[kidIdx + 1] ? args[kidIdx + 1] : `stet-key-${new Date().toISOString().slice(0, 10)}`;
const outDir = path.resolve(outIdx !== -1 && args[outIdx + 1] ? args[outIdx + 1] : ".");
fs.mkdirSync(outDir, { recursive: true });

const kp = await crypto.subtle.generateKey({ name: "Ed25519" }, true, ["sign", "verify"]);
const pubJwk = await crypto.subtle.exportKey("jwk", kp.publicKey);
const privJwk = await crypto.subtle.exportKey("jwk", kp.privateKey);

const created = new Date().toISOString();
const publicDoc = keyDocument({ kid, jwk: pubJwk, created, status: "active" });

const pubPath = path.join(outDir, "stet-key.json");
const privPath = path.join(outDir, "stet-key.private.json");

fs.writeFileSync(pubPath, JSON.stringify(publicDoc, null, 2) + "\n", "utf8");
fs.writeFileSync(privPath, JSON.stringify(privJwk, null, 2) + "\n", { mode: 0o600, encoding: "utf8" });

console.log(`Wrote public key:  ${pubPath} (kid=${kid})`);
console.log(`Wrote private key: ${privPath} (gitignored — NEVER commit)`);
console.log(`Env vars to paste into host settings:`);
console.log(`  STET_SIGNING_KID=${kid}`);
console.log(`  STET_SIGNING_CREATED=${created}`);
console.log(`  STET_SOURCE_PRIVATE_JWK=<paste contents of ${privPath} as single-line JSON>`);
