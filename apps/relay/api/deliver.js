import crypto from "node:crypto";

const MAX_BODY_BYTES = 32 * 1024;
const MAX_STORED = 50;

function sha256Prefixed(input) {
  return "sha256:" + crypto.createHash("sha256").update(input).digest("hex");
}

function getStore() {
  if (!Array.isArray(globalThis.__stetRelayReceipts)) {
    globalThis.__stetRelayReceipts = [];
  }
  return globalThis.__stetRelayReceipts;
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

  const store = getStore();

  if (req.method === "GET") {
    res.status(200).json({
      ok: true,
      live: true,
      count: store.length,
      receipts: store
    });
    return;
  }

  if (req.method !== "POST") {
    res.status(405).json({ ok: false, reason: "method_not_allowed" });
    return;
  }

  let bodyObj = req.body;
  if (typeof bodyObj === "string") {
    try {
      bodyObj = JSON.parse(bodyObj);
    } catch {
      res.status(400).json({ ok: false, reason: "invalid_json" });
      return;
    }
  }
  if (!bodyObj || typeof bodyObj !== "object") {
    res.status(400).json({ ok: false, reason: "missing_body" });
    return;
  }

  const raw = JSON.stringify(bodyObj);
  if (Buffer.byteLength(raw, "utf8") > MAX_BODY_BYTES) {
    res.status(413).json({ ok: false, reason: "payload_too_large" });
    return;
  }

  const reply = bodyObj.reply;
  if (!reply || typeof reply !== "object" || typeof reply.body !== "string" || reply.body.trim().length < 5) {
    res.status(400).json({ ok: false, reason: "invalid_reply" });
    return;
  }

  const at = new Date().toISOString();
  const replyHash = sha256Prefixed(JSON.stringify(reply));
  const origin = req.headers?.host ? `https://${req.headers.host}` : "https://citation-right-of-reply-relay.vercel.app";

  const receipt = {
    schema: "stet.receipt/1",
    replyHash,
    origin,
    outcome: "updated",
    detail: `Live delivery accepted (${String(reply.stance || "clarify")}): ${reply.body.trim().slice(0, 140)}`,
    at,
    responseHash: sha256Prefixed(`${replyHash}:${at}`)
  };

  store.unshift({ receipt, reply: { stance: reply.stance || "clarify", body: reply.body.trim().slice(0, 600), sourceOrigin: reply.sourceOrigin || "" } });
  if (store.length > MAX_STORED) store.length = MAX_STORED;

  res.status(200).json(receipt);
}
