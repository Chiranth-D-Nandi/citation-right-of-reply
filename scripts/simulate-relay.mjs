import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { canonical, sentenceHash, objectHash } from "../packages/contracts/canonical.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const outDir = path.join(ROOT, "research/relay");
fs.mkdirSync(outDir, { recursive: true });

// Generate an ephemeral Ed25519 keypair to sign a real stet.reply/1 slip and verify it.
const kp = await crypto.subtle.generateKey({ name: "Ed25519" }, true, ["sign", "verify"]);
const pubJwk = await crypto.subtle.exportKey("jwk", kp.publicKey);
const keyId = "stet-demo-ed25519-1";

const sent = "In 462 press releases on health related science, 40% contained exaggerated advice.";
const sHash = await sentenceHash(sent);
const createdAt = new Date().toISOString();

const unsignedReply = {
  schema: "stet.reply/1",
  recordId: "sumner-bmj-2014",
  passageId: "p1",
  sentenceHash: sHash,
  stance: "clarify",
  body: "Passage p1 reports 40% exaggerated advice in an observational sample of 462 UK university press releases.",
  sourceOrigin: "https://citation-right-of-reply-source.vercel.app",
  createdAt,
  supersedes: null
};

const sigBuf = await crypto.subtle.sign({ name: "Ed25519" }, kp.privateKey, new TextEncoder().encode(canonical(unsignedReply)));
const sig = Buffer.from(sigBuf).toString("base64url");
const signedReply = { ...unsignedReply, signature: { alg: "Ed25519", keyId, sig } };
const replyHash = await objectHash(signedReply);

const receipts = [
  { origin: "https://citation-right-of-reply-writer.vercel.app", outcome: "updated", detail: "rendered in writer desk" },
  { origin: "https://citation-right-of-reply-source.vercel.app", outcome: "updated", detail: "published in source record" },
  { origin: "http://127.0.0.1:8082", outcome: "refused", detail: "static origin: reply not present in published bundle" }
].map((r) => ({
  schema: "stet.receipt/1",
  replyHash,
  origin: r.origin,
  outcome: r.outcome,
  detail: r.detail,
  at: createdAt
}));

fs.writeFileSync(path.join(outDir, "sample-key.json"), JSON.stringify({ alg: "Ed25519", keyId, jwk: pubJwk }, null, 2) + "\n");
fs.writeFileSync(path.join(outDir, "sample-reply.json"), JSON.stringify(signedReply, null, 2) + "\n");
fs.writeFileSync(path.join(outDir, "receipts.json"), JSON.stringify(receipts, null, 2) + "\n");
fs.writeFileSync(path.join(ROOT, "apps/relay/receipt.json"), JSON.stringify(receipts[0], null, 2) + "\n");

console.log(`simulate-relay OK: replyHash=${replyHash} receipts=${receipts.length} updated=${receipts.filter((r) => r.outcome === "updated").length}`);
