import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";

export const DOMAIN_PREFIX = "stet.reply/1\n";
export const EXPECTED_RECORD_ID = "sumner-bmj-2014";
export const EXPECTED_PASSAGE_ID = "p1";
const KEY_CACHE_TTL_MS = 5 * 60 * 1000;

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

// Single-source canonical format matching @chiranth_nandi/stet-check.
export const canonical = (obj) => JSON.stringify(sortKeys(normaliseNfc(obj)));

export function sha256Hex(input) {
  return "sha256:" + crypto.createHash("sha256").update(input).digest("hex");
}

function readJsonIfExists(filePath) {
  try {
    if (!fs.existsSync(filePath)) return null;
    return JSON.parse(fs.readFileSync(filePath, "utf8"));
  } catch {
    return null;
  }
}

export function loadTrustedSigners() {
  const candidates = [
    path.join(process.cwd(), "trusted-signers.json"),
    path.join(process.cwd(), "apps", "reprint", "trusted-signers.json")
  ];
  for (const file of candidates) {
    const parsed = readJsonIfExists(file);
    if (Array.isArray(parsed?.allowlist)) return parsed.allowlist;
  }
  return [];
}

export function loadCommittedReplies() {
  const candidates = [
    path.join(process.cwd(), "replies.json"),
    path.join(process.cwd(), "apps", "reprint", "replies.json")
  ];
  for (const file of candidates) {
    const parsed = readJsonIfExists(file);
    if (Array.isArray(parsed)) return parsed;
  }
  return [];
}

export function getMemStore() {
  if (!Array.isArray(globalThis.__stetReprintReplies)) {
    globalThis.__stetReprintReplies = [];
  }
  return globalThis.__stetReprintReplies;
}

export function listAllReplies() {
  const mem = getMemStore();
  const committed = loadCommittedReplies();
  const seen = new Set();
  const merged = [];
  for (const entry of [...mem, ...committed]) {
    const h = entry?.receipt?.replyHash || entry?.replyHash;
    if (h && seen.has(h)) continue;
    if (h) seen.add(h);
    merged.push(entry);
  }
  return merged;
}

function getKeyCache() {
  if (!(globalThis.__stetKeyCache instanceof Map)) {
    globalThis.__stetKeyCache = new Map();
  }
  return globalThis.__stetKeyCache;
}

export async function fetchAllowlistedKey(origin, kid, { allowRetired = false } = {}) {
  const allowlist = loadTrustedSigners();
  const normOrigin = String(origin || "").replace(/\/+$/, "");
  const entry = allowlist.find((a) => String(a.origin || "").replace(/\/+$/, "") === normOrigin);
  if (!entry) {
    return { ok: false, status: 403, reason: "origin_not_allowlisted" };
  }

  const cacheKey = `${normOrigin}::${kid}`;
  const cache = getKeyCache();
  const cached = cache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    const k = cached.keyDoc;
    if (!allowRetired && k.status !== "active") {
      return { ok: false, status: 401, reason: `key_${k.status || "inactive"}` };
    }
    return { ok: true, keyDoc: k, keyOrigin: normOrigin };
  }

  let keyDoc;
  try {
    const res = await fetch(entry.keyUrl, { cache: "no-store" });
    if (!res.ok) {
      return { ok: false, status: 502, reason: `key_fetch_failed_http_${res.status}` };
    }
    keyDoc = await res.json();
  } catch {
    return { ok: false, status: 502, reason: "key_fetch_failed" };
  }

  if (!keyDoc || keyDoc.schema !== "stet.key/1" || keyDoc.alg !== "Ed25519" || !keyDoc.jwk) {
    return { ok: false, status: 401, reason: "invalid_key_document" };
  }

  if (keyDoc.kid !== kid) {
    return { ok: false, status: 401, reason: "unknown_kid" };
  }

  cache.set(cacheKey, { keyDoc, expiresAt: Date.now() + KEY_CACHE_TTL_MS });

  if (!allowRetired && keyDoc.status !== "active") {
    return { ok: false, status: 401, reason: `key_${keyDoc.status || "inactive"}` };
  }
  if (allowRetired && keyDoc.status === "revoked") {
    return { ok: false, status: 401, reason: "key_revoked" };
  }

  return { ok: true, keyDoc, keyOrigin: normOrigin };
}

export async function verifyReplySlip(reply, { checkRecord = true, allowRetired = false } = {}) {
  if (!reply || typeof reply !== "object" || reply.schema !== "stet.reply/1") {
    return { ok: false, status: 400, reason: "invalid_reply_schema" };
  }
  if (typeof reply.body !== "string" || reply.body.trim().length < 10 || reply.body.length > 2000) {
    return { ok: false, status: 400, reason: "invalid_reply_body" };
  }
  if (checkRecord) {
    if (reply.recordId !== EXPECTED_RECORD_ID) {
      return { ok: false, status: 400, reason: "record_id_mismatch" };
    }
    if (reply.passageId !== EXPECTED_PASSAGE_ID) {
      return { ok: false, status: 400, reason: "passage_id_mismatch" };
    }
  }
  const sig = reply.signature;
  if (!sig || typeof sig !== "object" || sig.alg !== "Ed25519" || !sig.kid || !sig.sig) {
    return { ok: false, status: 401, reason: "missing_signature" };
  }

  const keyRes = await fetchAllowlistedKey(reply.sourceOrigin, sig.kid, { allowRetired });
  if (!keyRes.ok) {
    return keyRes;
  }

  const unsigned = { ...reply };
  delete unsigned.signature;
  const payloadBytes = new TextEncoder().encode(DOMAIN_PREFIX + canonical(unsigned));
  const sigB64 = String(sig.sig).replace(/-/g, "+").replace(/_/g, "/");
  const sigBytes = Buffer.from(sigB64, "base64");

  let verified = false;
  try {
    const pubKey = await crypto.subtle.importKey("jwk", keyRes.keyDoc.jwk, { name: "Ed25519" }, false, ["verify"]);
    verified = await crypto.subtle.verify({ name: "Ed25519" }, pubKey, sigBytes, payloadBytes);
  } catch {
    return { ok: false, status: 401, reason: "signature_verification_error" };
  }

  if (!verified) {
    return { ok: false, status: 401, reason: "invalid_signature", bytesChecked: payloadBytes.byteLength };
  }

  return {
    ok: true,
    status: 200,
    kid: sig.kid,
    keyOrigin: keyRes.keyOrigin,
    keyStatus: keyRes.keyDoc.status,
    bytesChecked: payloadBytes.byteLength,
    replyHash: sha256Hex(canonical(reply)),
    bodyHash: sha256Hex(String(reply.body).normalize("NFC"))
  };
}
