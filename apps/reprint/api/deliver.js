import crypto from "node:crypto";
import { getMemStore, listAllReplies, verifyReplySlip } from "./_verify.js";

const MAX_BYTES = 32 * 1024;
const MAX_STORED = 50;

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
    const receipts = listAllReplies();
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
  const check = await verifyReplySlip(reply, { checkRecord: true, allowRetired: false });
  if (!check.ok) {
    res.status(check.status || 401).json({ ok: false, reason: check.reason });
    return;
  }

  const origin = req.headers?.host ? `https://${req.headers.host}` : "";
  const existing = listAllReplies().find((e) => e?.receipt?.replyHash === check.replyHash);
  if (existing) {
    res.status(200).json({
      schema: "stet.receipt/1",
      ok: true,
      id: existing.receipt.id || check.replyHash.slice(7, 23),
      replyHash: check.replyHash,
      bodyHash: check.bodyHash,
      origin,
      kid: check.kid,
      keyOrigin: check.keyOrigin,
      verifiedAt: existing.receipt.verifiedAt || existing.receipt.at,
      outcome: "updated",
      detail: "duplicate delivery (already stored)",
      at: existing.receipt.at
    });
    return;
  }

  const at = new Date().toISOString();
  const receipt = {
    schema: "stet.receipt/1",
    ok: true,
    id: check.replyHash.slice(7, 23),
    replyHash: check.replyHash,
    bodyHash: check.bodyHash,
    origin,
    kid: check.kid,
    keyOrigin: check.keyOrigin,
    verifiedAt: at,
    outcome: "updated",
    detail: `Verified and stored reply (${String(reply.stance || "clarify")}, kid=${check.kid})`,
    at,
    responseHash: "sha256:" + crypto.createHash("sha256").update(`${check.replyHash}:${at}`).digest("hex")
  };

  const mem = getMemStore();
  mem.unshift({ receipt, reply });
  if (mem.length > MAX_STORED) mem.length = MAX_STORED;
  res.status(200).json(receipt);
}
