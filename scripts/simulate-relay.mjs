import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";
import { canonical, sentenceHash } from "../packages/contracts/canonical.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const outDir = path.join(ROOT, "research/relay");
fs.mkdirSync(outDir, { recursive: true });

const RELAY_ORIGIN = process.env.RELAY_URL || "https://citation-right-of-reply-relay.vercel.app";
const TARGETS = [RELAY_ORIGIN.replace(/\/+$/, "")];

// Sign a real stet.reply/1 slip with an ephemeral Ed25519 keypair.
const kp = await crypto.subtle.generateKey({ name: "Ed25519" }, true, ["sign", "verify"]);
const pubJwk = await crypto.subtle.exportKey("jwk", kp.publicKey);
const keyId = "stet-relay-ed25519-1";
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
const signedReply = { ...unsignedReply, signature: { alg: "Ed25519", keyId, sig: Buffer.from(sigBuf).toString("base64url") } };

const receipts = [];
let anyPostOk = false;

for (const origin of TARGETS) {
  const endpoint = `${origin}/api/deliver`;
  const t0 = Date.now();
  try {
    const res = await fetch(endpoint, {
      method: "POST",
      redirect: "manual",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ schema: "stet.deliver/1", reply: signedReply, sentenceHash: sHash })
    });
    const ms = Date.now() - t0;
    const rawBody = await res.text();
    const responseHash = "sha256:" + crypto.createHash("sha256").update(rawBody).digest("hex");
    let parsed = null;
    try { parsed = JSON.parse(rawBody); } catch { /* leave null */ }
    let outcome = parsed?.outcome || (res.ok ? "refused" : "no_answer");
    let detail = parsed?.detail || `HTTP ${res.status}`;
    let verifiedRendered = false;

    if (res.ok && parsed?.replyHash) {
      anyPostOk = true;
      // Immediately re-GET the origin's delivery endpoint to verify the reply is actually rendered/served.
      const checkRes = await fetch(endpoint, { cache: "no-store" });
      const checkText = await checkRes.text();
      if (checkText.includes(parsed.replyHash) || checkText.includes(signedReply.body.slice(0, 40))) {
        verifiedRendered = true;
      } else {
        outcome = "refused";
        detail = "delivery accepted but reply not visible on re-read";
      }
    }

    const receipt = {
      schema: "stet.receipt/1",
      replyHash: parsed?.replyHash || responseHash,
      origin,
      outcome,
      detail,
      at: parsed?.at || new Date().toISOString(),
      responseHash,
      ms,
      verifiedRendered
    };
    receipts.push(receipt);
    console.log(`${origin} HTTP ${res.status} ${outcome} verified=${verifiedRendered} (${ms}ms)`);
  } catch (err) {
    const ms = Date.now() - t0;
    receipts.push({
      schema: "stet.receipt/1",
      replyHash: "sha256:" + crypto.createHash("sha256").update(String(err.message)).digest("hex"),
      origin,
      outcome: "no_answer",
      detail: err.message,
      at: new Date().toISOString(),
      ms,
      verifiedRendered: false
    });
    console.log(`${origin} ERR no_answer verified=false (${ms}ms)`);
  }
}

if (!anyPostOk) {
  console.error("Zero live POSTs succeeded; refusing to write receipts.");
  process.exit(1);
}

fs.writeFileSync(path.join(outDir, "sample-key.json"), JSON.stringify({ alg: "Ed25519", keyId, jwk: pubJwk }, null, 2) + "\n");
fs.writeFileSync(path.join(outDir, "sample-reply.json"), JSON.stringify(signedReply, null, 2) + "\n");
fs.writeFileSync(path.join(outDir, "receipts.json"), JSON.stringify(receipts, null, 2) + "\n");
