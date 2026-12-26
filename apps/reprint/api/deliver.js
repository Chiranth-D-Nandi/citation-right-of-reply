import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";

const MAX_BYTES = 32 * 1024;
const MAX_STORED = 50;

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

function loadCommittedReplies() {
  try {
    const file = path.join(process.cwd(), "replies.json");
    if (!fs.existsSync(file)) return [];
    const parsed = JSON.parse(fs.readFileSync(file, "utf8"));
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function getMemStore() {
  if (!Array.isArray(globalThis.__stetReprintReplies)) {
    globalThis.__stetReprintReplies = [];
  }
  return globalThis.__stetReprintReplies;
}

function listAll() {
  const mem = getMemStore();
  const committed = loadCommittedReplies();
  const seen = new Set();
  const merged = [];
  for (const entry of [...mem, ...committed]) {
    const h = entry?.receipt?.replyHash;
    if (h && seen.has(h)) continue;
    if (h) seen.add(h);
    merged.push(entry);
  }
  return merged;
}

export default async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");
  res.setHeader("Cache-Control", "no-store");

  if (req.method === "OPTIONS") {
    res.status(204).end();
    return;
  }

  if (req.method === "GET") {
    const receipts = listAll();
    res.status(200).json({ ok: true, live: true, count: receipts.length, receipts });
    return;
  }

  if (req.method !== "POST") {
    res.status(405).json({ ok: false, reason: "method_not_allowed" });
    return;
  }

  let parsed = req.body;
  if (typeof parsed === "string") {
    try {
      parsed = JSON.parse(parsed);
    } catch {
      res.status(400).json({ ok: false, reason: "invalid_json" });
      return;
    }
  }
  const text = JSON.stringify(parsed ?? {});
  if (Buffer.byteLength(text, "utf8") > MAX_BYTES) {
    res.status(413).json({ ok: false, reason: "payload_too_large" });
    return;
  }

  const reply = parsed?.reply;
  if (!reply || reply.schema !== "stet.reply/1" || typeof reply.body !== "string" || reply.body.trim().length < 10) {
    res.status(400).json({ ok: false, reason: "invalid_reply_schema" });
    return;
  }

  if (process.env.STET_PUBLIC_KEY_JWK) {
    try {
      const pubJwk = JSON.parse(process.env.STET_PUBLIC_KEY_JWK);
      const key = await crypto.subtle.importKey("jwk", pubJwk, { name: "Ed25519" }, false, ["verify"]);
      const unsigned = { ...reply };
      delete unsigned.signature;
      const sigB64 = String(reply.signature?.sig || "").replace(/-/g, "+").replace(/_/g, "/");
      const ok = await crypto.subtle.verify(
        { name: "Ed25519" },
        key,
        Buffer.from(sigB64, "base64"),
        new TextEncoder().encode(canonical(unsigned))
      );
      if (!ok) {
        res.status(401).json({ ok: false, reason: "invalid_signature" });
        return;
      }
    } catch {
      res.status(401).json({ ok: false, reason: "signature_verification_error" });
      return;
    }
  }

  const replyHash = "sha256:" + crypto.createHash("sha256").update(canonical(reply)).digest("hex");
  const origin = req.headers?.host ? `https://${req.headers.host}` : "";
  const mem = getMemStore();
  const existing = listAll().find((e) => e?.receipt?.replyHash === replyHash);
  if (existing) {
    res.status(200).json({
      schema: "stet.receipt/1",
      replyHash,
      origin,
      outcome: "updated",
      detail: "duplicate delivery (already stored)",
      at: existing.receipt.at
    });
    return;
  }

  const at = new Date().toISOString();
  const receipt = {
    schema: "stet.receipt/1",
    replyHash,
    origin,
    outcome: "updated",
    detail: `Stored reply (${String(reply.stance || "clarify")})`,
    at,
    responseHash: "sha256:" + crypto.createHash("sha256").update(`${replyHash}:${at}`).digest("hex")
  };

  mem.unshift({ receipt, reply });
  if (mem.length > MAX_STORED) mem.length = MAX_STORED;
  res.status(200).json(receipt);
}
