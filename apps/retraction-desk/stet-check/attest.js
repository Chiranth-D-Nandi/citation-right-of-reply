import { canonical } from "./slip.js";

export const DOMAINS = Object.freeze(["stet.reply/1", "stet.receipt/1", "stet.record/1"]);

function encodeDomainBytes(domain, payload) {
  return new TextEncoder().encode(`${domain}\n${canonical(payload)}`);
}

function bytesToBase64Url(bytes) {
  if (typeof Buffer !== "undefined") {
    return Buffer.from(bytes).toString("base64url");
  }
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function base64UrlToBytes(b64url) {
  const s = String(b64url || "").replace(/-/g, "+").replace(/_/g, "/");
  if (typeof Buffer !== "undefined") {
    return new Uint8Array(Buffer.from(s, "base64"));
  }
  const pad = s + "=".repeat((4 - (s.length % 4)) % 4);
  const bin = atob(pad);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

/** Build a public stet.key/1 document without any private key material. */
export function keyDocument({
  kid,
  jwk,
  created = new Date().toISOString(),
  status = "active",
  previous = [],
  rotation = "https://github.com/Chiranth-D-Nandi/citation-right-of-reply/blob/main/docs/KEYS.md"
}) {
  const pub = jwk ? { kty: jwk.kty, crv: jwk.crv, x: jwk.x } : null;
  const doc = {
    schema: "stet.key/1",
    alg: "Ed25519",
    kid,
    jwk: pub,
    created,
    status,
    rotation
  };
  if (Array.isArray(previous) && previous.length > 0) {
    doc.previous = previous.map((p) => ({
      kid: p.kid,
      jwk: p.jwk ? { kty: p.jwk.kty, crv: p.jwk.crv, x: p.jwk.x } : null,
      retiredAt: p.retiredAt || null
    }));
  }
  return doc;
}

/** Find a public JWK for `kid` inside a stet.key/1 document (current or `previous`) or raw JWK. */
export function resolveKeyJwk(keyDocOrJwk, kid, { allowPrevious = true } = {}) {
  if (!keyDocOrJwk || typeof keyDocOrJwk !== "object") return null;
  if (keyDocOrJwk.kty === "OKP" && keyDocOrJwk.crv === "Ed25519" && keyDocOrJwk.x) {
    return { jwk: keyDocOrJwk, kid: kid || null, status: "active" };
  }
  if (keyDocOrJwk.schema === "stet.key/1" || keyDocOrJwk.jwk) {
    const activeKid = keyDocOrJwk.kid || keyDocOrJwk.keyId || null;
    if (!kid || activeKid === kid) {
      return { jwk: keyDocOrJwk.jwk, kid: activeKid, status: keyDocOrJwk.status || "active" };
    }
    if (allowPrevious && Array.isArray(keyDocOrJwk.previous)) {
      const prev = keyDocOrJwk.previous.find((p) => p && p.kid === kid);
      if (prev?.jwk) {
        return { jwk: prev.jwk, kid: prev.kid, status: "retired", retiredAt: prev.retiredAt || null };
      }
    }
  }
  return null;
}

/** Sign a payload in the given domain (`stet.reply/1`, `stet.receipt/1`, or `stet.record/1`). */
export async function signPayload(payload, privateJwk, { domain = "stet.reply/1", kid = "stet-source-1" } = {}) {
  const unsigned = { ...payload };
  delete unsigned.signature;
  const key = await crypto.subtle.importKey("jwk", privateJwk, { name: "Ed25519" }, false, ["sign"]);
  const bytes = encodeDomainBytes(domain, unsigned);
  const sigBuf = await crypto.subtle.sign({ name: "Ed25519" }, key, bytes);
  return {
    ...unsigned,
    signature: {
      alg: "Ed25519",
      kid,
      sig: bytesToBase64Url(new Uint8Array(sigBuf))
    }
  };
}

/**
 * Verify a signed slip/receipt/record. Fails closed and never throws.
 * Checks domain separation, key id, revocation status, and Ed25519 signature.
 */
export async function verifyReply(slip, keyDocOrJwk, { domain = "stet.reply/1", allowRetired = true } = {}) {
  try {
    if (!slip || typeof slip !== "object") {
      return { ok: false, reason: "malformed" };
    }
    const sig = slip.signature;
    if (!sig || typeof sig !== "object" || sig.alg !== "Ed25519" || typeof sig.sig !== "string" || !sig.sig) {
      return { ok: false, reason: "missing_signature" };
    }
    const slipKid = sig.kid || sig.keyId || null;
    const resolved = resolveKeyJwk(keyDocOrJwk, slipKid, { allowPrevious: allowRetired });
    if (!resolved?.jwk || resolved.jwk.kty !== "OKP" || resolved.jwk.crv !== "Ed25519") {
      return { ok: false, reason: "unknown_key", kid: slipKid };
    }
    if (resolved.status === "revoked") {
      return { ok: false, reason: "key_revoked", kid: resolved.kid };
    }
    if (!allowRetired && resolved.status === "retired") {
      return { ok: false, reason: "key_retired", kid: resolved.kid };
    }

    const unsigned = { ...slip };
    delete unsigned.signature;
    const data = encodeDomainBytes(domain, unsigned);
    const sigBytes = base64UrlToBytes(sig.sig);
    const pubKey = await crypto.subtle.importKey("jwk", resolved.jwk, { name: "Ed25519" }, false, ["verify"]);
    const valid = await crypto.subtle.verify({ name: "Ed25519" }, pubKey, sigBytes, data);
    if (!valid) {
      return { ok: false, reason: "tampered", kid: resolved.kid, bytesChecked: data.byteLength };
    }
    return { ok: true, reason: "verified", kid: resolved.kid, status: resolved.status, bytesChecked: data.byteLength };
  } catch {
    return { ok: false, reason: "tampered" };
  }
}

/**
 * Verify a chain of `stet.reply/1` slips.
 * - Max 8 hops (`maxDepth`)
 * - Hop 0 must have `parent === null` (or omitted/undefined treated as null only for legacy? No: strict null)
 * - Hop i must have `parent === hop[i-1].signature.sig`
 * - No repeated signature inside one chain
 * - Fails closed like verifyReply and never throws
 */
export async function verifyChain(slips, { keyFor, maxDepth = 8, domain = "stet.reply/1" } = {}) {
  try {
    if (!Array.isArray(slips) || slips.length === 0) {
      return { ok: false, depth: 0, hops: [], reason: "empty_chain" };
    }
    if (slips.length > maxDepth) {
      return {
        ok: false,
        depth: slips.length,
        hops: slips.map((s) => ({ kid: s?.signature?.kid || null, ok: false, reason: "max_depth_exceeded" })),
        reason: "max_depth_exceeded"
      };
    }

    const seenSigs = new Set();
    const hops = [];
    let prevSig = null;

    for (let i = 0; i < slips.length; i++) {
      const slip = slips[i];
      const kid = slip?.signature?.kid || slip?.signature?.keyId || null;
      const sig = slip?.signature?.sig || null;

      if (!sig || typeof sig !== "string") {
        hops.push({ kid, ok: false, reason: "missing_signature" });
        return { ok: false, depth: slips.length, hops, reason: "missing_signature" };
      }

      if (seenSigs.has(sig)) {
        hops.push({ kid, ok: false, reason: "repeated_hop" });
        return { ok: false, depth: slips.length, hops, reason: "repeated_hop" };
      }
      seenSigs.add(sig);

      const expectedParent = i === 0 ? null : prevSig;
      const actualParent = slip.parent ?? null;
      if (actualParent !== expectedParent) {
        hops.push({ kid, ok: false, reason: "parent_mismatch" });
        return { ok: false, depth: slips.length, hops, reason: "parent_mismatch" };
      }

      const keyObj = typeof keyFor === "function" ? await keyFor(kid, slip) : keyFor;
      const check = await verifyReply(slip, keyObj, { domain, allowRetired: true });
      if (!check.ok) {
        hops.push({ kid, ok: false, reason: check.reason });
        return { ok: false, depth: slips.length, hops, reason: check.reason };
      }

      hops.push({ kid: check.kid, ok: true, reason: "verified" });
      prevSig = sig;
    }

    return { ok: true, depth: slips.length, hops, reason: "verified" };
  } catch {
    return { ok: false, depth: Array.isArray(slips) ? slips.length : 0, hops: [], reason: "tampered" };
  }
}
