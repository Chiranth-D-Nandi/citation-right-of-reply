import crypto from "node:crypto";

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

/**
 * Create a portable Stet reply delivery handler.
 * Caller supplies a durable store ({ has(hash), put(hash, entry), list() }),
 * an Ed25519 JWK publicKey, and optional maxBytes.
 */
export function createReplyHandler({ store, publicKey, maxBytes = 32 * 1024 } = {}) {
  return async function handleDeliver(rawBody, { origin = "" } = {}) {
    const text = typeof rawBody === "string" ? rawBody : JSON.stringify(rawBody ?? {});
    if (Buffer.byteLength(text, "utf8") > maxBytes) {
      return { status: 413, body: { ok: false, reason: "payload_too_large" } };
    }
    let parsed;
    try {
      parsed = typeof rawBody === "string" ? JSON.parse(rawBody) : rawBody;
    } catch {
      return { status: 400, body: { ok: false, reason: "invalid_json" } };
    }
    const reply = parsed?.reply;
    if (!reply || reply.schema !== "stet.reply/1" || typeof reply.body !== "string" || reply.body.length < 10) {
      return { status: 400, body: { ok: false, reason: "invalid_reply_schema" } };
    }
    if (publicKey) {
      try {
        const key = await crypto.subtle.importKey("jwk", publicKey, { name: "Ed25519" }, false, ["verify"]);
        const unsigned = { ...reply };
        delete unsigned.signature;
        const sigB64 = String(reply.signature?.sig || "").replace(/-/g, "+").replace(/_/g, "/");
        const ok = await crypto.subtle.verify({ name: "Ed25519" }, key, Buffer.from(sigB64, "base64"), new TextEncoder().encode(canonical(unsigned)));
        if (!ok) return { status: 401, body: { ok: false, reason: "invalid_signature" } };
      } catch {
        return { status: 401, body: { ok: false, reason: "signature_verification_error" } };
      }
    }

    const replyHash = "sha256:" + crypto.createHash("sha256").update(canonical(reply)).digest("hex");
    if (store?.has && await store.has(replyHash)) {
      return {
        status: 200,
        body: {
          schema: "stet.receipt/1",
          replyHash,
          origin,
          outcome: "updated",
          detail: "duplicate delivery (already stored)",
          at: new Date().toISOString()
        }
      };
    }

    const at = new Date().toISOString();
    const receipt = {
      schema: "stet.receipt/1",
      replyHash,
      origin,
      outcome: "updated",
      detail: `Stored reply (${reply.stance})`,
      at,
      responseHash: "sha256:" + crypto.createHash("sha256").update(`${replyHash}:${at}`).digest("hex")
    };
    if (store?.put) await store.put(replyHash, { receipt, reply });
    return { status: 200, body: receipt };
  };
}
