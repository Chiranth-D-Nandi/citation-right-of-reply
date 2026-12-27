import crypto from "node:crypto";

const DOMAIN_PREFIX = "stet.reply/1\n";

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

export const canonical = (obj) => JSON.stringify(sortKeys(normaliseNfc(obj)));

/**
 * Verify a stet.reply/1 slip against an Ed25519 key document (stet.key/1) or raw JWK.
 * Uses domain separation: utf8("stet.reply/1\n" + canonical(unsignedSlip)).
 */
export async function verifySlip(reply, keyOrDoc, { allowRetired = false } = {}) {
  if (!reply || typeof reply !== "object" || reply.schema !== "stet.reply/1") {
    return { ok: false, status: 400, reason: "invalid_reply_schema" };
  }
  if (typeof reply.body !== "string" || reply.body.trim().length < 10 || reply.body.length > 2000) {
    return { ok: false, status: 400, reason: "invalid_reply_body" };
  }
  const sig = reply.signature;
  if (!sig || typeof sig !== "object" || sig.alg !== "Ed25519" || !sig.sig) {
    return { ok: false, status: 401, reason: "missing_signature" };
  }

  const keyDoc = keyOrDoc?.jwk ? keyOrDoc : keyOrDoc ? { jwk: keyOrDoc, status: "active" } : null;
  if (!keyDoc?.jwk || keyDoc.jwk.kty !== "OKP" || keyDoc.jwk.crv !== "Ed25519") {
    return { ok: false, status: 401, reason: "key_unconfigured" };
  }
  if (keyDoc.kid && sig.kid && keyDoc.kid !== sig.kid) {
    return { ok: false, status: 401, reason: "unknown_kid" };
  }
  if (!allowRetired && keyDoc.status && keyDoc.status !== "active") {
    return { ok: false, status: 401, reason: `key_${keyDoc.status}` };
  }
  if (allowRetired && keyDoc.status === "revoked") {
    return { ok: false, status: 401, reason: "key_revoked" };
  }

  const unsigned = { ...reply };
  delete unsigned.signature;
  const payloadBytes = new TextEncoder().encode(DOMAIN_PREFIX + canonical(unsigned));
  const sigB64 = String(sig.sig).replace(/-/g, "+").replace(/_/g, "/");
  const sigBytes = Buffer.from(sigB64, "base64");

  try {
    const pubKey = await crypto.subtle.importKey("jwk", keyDoc.jwk, { name: "Ed25519" }, false, ["verify"]);
    const ok = await crypto.subtle.verify({ name: "Ed25519" }, pubKey, sigBytes, payloadBytes);
    if (!ok) {
      return { ok: false, status: 401, reason: "invalid_signature", bytesChecked: payloadBytes.byteLength };
    }
    const replyHash = "sha256:" + crypto.createHash("sha256").update(canonical(reply)).digest("hex");
    const bodyHash = "sha256:" + crypto.createHash("sha256").update(reply.body.normalize("NFC")).digest("hex");
    return {
      ok: true,
      status: 200,
      kid: sig.kid || keyDoc.kid || null,
      bytesChecked: payloadBytes.byteLength,
      replyHash,
      bodyHash
    };
  } catch {
    return { ok: false, status: 401, reason: "signature_verification_error" };
  }
}

/**
 * Create a portable Stet reply delivery handler.
 * Refuses by default: if neither publicKey nor resolveKey is provided, every POST is refused.
 */
export function createReplyHandler({ store, publicKey, resolveKey, expectedRecordId, expectedPassageId, maxBytes = 32 * 1024 } = {}) {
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
    if (!reply || reply.schema !== "stet.reply/1" || typeof reply.body !== "string" || reply.body.trim().length < 10) {
      return { status: 400, body: { ok: false, reason: "invalid_reply_schema" } };
    }
    if (expectedRecordId && reply.recordId !== expectedRecordId) {
      return { status: 400, body: { ok: false, reason: "record_id_mismatch" } };
    }
    if (expectedPassageId && reply.passageId !== expectedPassageId) {
      return { status: 400, body: { ok: false, reason: "passage_id_mismatch" } };
    }

    const keyOrDoc = typeof resolveKey === "function"
      ? await resolveKey(reply.sourceOrigin, reply.signature?.kid)
      : publicKey;
    if (!keyOrDoc) {
      return { status: 401, body: { ok: false, reason: "key_unconfigured" } };
    }

    const check = await verifySlip(reply, keyOrDoc);
    if (!check.ok) {
      return { status: check.status || 401, body: { ok: false, reason: check.reason } };
    }

    const { replyHash, bodyHash, kid } = check;
    if (store?.has && await store.has(replyHash)) {
      return {
        status: 200,
        body: {
          schema: "stet.receipt/1",
          ok: true,
          replyHash,
          bodyHash,
          kid,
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
      ok: true,
      replyHash,
      bodyHash,
      kid,
      keyOrigin: reply.sourceOrigin || null,
      verifiedAt: at,
      origin,
      outcome: "updated",
      detail: `Verified and stored reply (${reply.stance})`,
      at,
      responseHash: "sha256:" + crypto.createHash("sha256").update(`${replyHash}:${at}`).digest("hex")
    };
    if (store?.put) await store.put(replyHash, { receipt, reply });
    return { status: 200, body: receipt };
  };
}
