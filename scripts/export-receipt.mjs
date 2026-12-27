import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";
import { canonical } from "../packages/stet-check/src/slip.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const DOMAIN_PREFIX = "stet.reply/1\n";
const SOURCE_ORIGIN = "https://citation-right-of-reply-source.vercel.app";
const REPRINT_ORIGIN = "https://citation-right-of-reply-reprint.vercel.app";
const KID = "stet-source-1";

const pubKeyPath = path.join(ROOT, "apps", "source", ".well-known", "stet-key.json");
const keyDoc = JSON.parse(fs.readFileSync(pubKeyPath, "utf8"));

let privJwkRaw = process.env.STET_SOURCE_PRIVATE_JWK || "";
if (!privJwkRaw) {
  const privFile = path.join(ROOT, ".stet-private", "stet-source-1.private.jwk.json");
  if (fs.existsSync(privFile)) {
    privJwkRaw = fs.readFileSync(privFile, "utf8");
  }
}

const outDir = path.join(ROOT, "research", "relay");
fs.mkdirSync(outDir, { recursive: true });

// Always keep the offline key snapshot in sync with the published key document.
fs.writeFileSync(path.join(outDir, "verified-key.json"), JSON.stringify(keyDoc, null, 2) + "\n", "utf8");

const exportedPath = path.join(outDir, "verified-reply.json");
if (!privJwkRaw) {
  if (fs.existsSync(exportedPath)) {
    console.log("STET_SOURCE_PRIVATE_JWK not set locally; reusing committed research/relay/verified-reply.json");
    process.exit(0);
  }
  console.error("ERROR: STET_SOURCE_PRIVATE_JWK is not set and .stet-private/stet-source-1.private.jwk.json is missing.");
  process.exit(1);
}

const privJwk = JSON.parse(privJwkRaw);
const privateKey = await crypto.subtle.importKey("jwk", privJwk, { name: "Ed25519" }, false, ["sign"]);

const createdAt = "2026-12-27T10:00:00.000Z";
const body = "Passage p1 reports 40% exaggerated advice, 33% exaggerated causal claims, and 36% exaggerated inference to humans from animal research in an observational sample of 462 UK university press releases. A published correction (10.1136/bmj.g7666, 2014-12-12) is linked on the source record.";
const nfcBody = body.normalize("NFC");

const unsignedSlip = {
  schema: "stet.reply/1",
  recordId: "sumner-bmj-2014",
  passageId: "p1",
  stance: "clarify",
  body: nfcBody,
  sourceOrigin: SOURCE_ORIGIN,
  inReplyTo: "https://medicalxpress.com/news/2014-12-exaggeration-health-news-academic.html",
  createdAt
};

const signedBytes = new TextEncoder().encode(DOMAIN_PREFIX + canonical(unsignedSlip));
const sigBuf = await crypto.subtle.sign({ name: "Ed25519" }, privateKey, signedBytes);
const sig = Buffer.from(sigBuf).toString("base64url");

const signedSlip = {
  ...unsignedSlip,
  signature: {
    alg: "Ed25519",
    kid: KID,
    sig
  }
};

const replyHash = "sha256:" + crypto.createHash("sha256").update(canonical(signedSlip)).digest("hex");
const bodyHash = "sha256:" + crypto.createHash("sha256").update(nfcBody).digest("hex");
const id = replyHash.slice(7, 23);

const bundle = {
  schema: "stet.exported-receipt/1",
  slip: signedSlip,
  key: keyDoc,
  signedBytesBase64: Buffer.from(signedBytes).toString("base64"),
  domainPrefix: "stet.reply/1\\n",
  replyHash,
  bodyHash
};

fs.writeFileSync(exportedPath, JSON.stringify(bundle, null, 2) + "\n", "utf8");

// Write durable stored entry to apps/reprint/replies.json
const reprintRepliesPath = path.join(ROOT, "apps", "reprint", "replies.json");
const storedEntry = {
  receipt: {
    schema: "stet.receipt/1",
    ok: true,
    id,
    replyHash,
    bodyHash,
    origin: REPRINT_ORIGIN,
    kid: KID,
    keyOrigin: SOURCE_ORIGIN,
    verifiedAt: createdAt,
    outcome: "updated",
    detail: `Verified and stored reply (${signedSlip.stance}, kid=${KID})`,
    at: createdAt,
    responseHash: "sha256:" + crypto.createHash("sha256").update(`${replyHash}:${createdAt}`).digest("hex")
  },
  reply: signedSlip
};
fs.writeFileSync(reprintRepliesPath, JSON.stringify([storedEntry], null, 2) + "\n", "utf8");

console.log(`Exported ${path.relative(ROOT, exportedPath)} (kid=${KID}, bytes=${signedBytes.byteLength}, id=${id})`);
console.log(`Updated ${path.relative(ROOT, reprintRepliesPath)} (1 verified reply)`);
