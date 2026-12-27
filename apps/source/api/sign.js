import crypto from "node:crypto";
import { canonical } from "../stet-check/slip.js";

const DOMAIN_PREFIX = "stet.reply/1\n";
const KID = "stet-source-1";
const SOURCE_ORIGIN = "https://citation-right-of-reply-source.vercel.app";
const VALID_STANCES = new Set(["stands", "narrower", "disputes", "disagree", "agree", "clarify", "cannot_say"]);
const RATE_LIMIT_WINDOW_MS = 60_000;
const RATE_LIMIT_MAX = 30;

function checkRateLimit(key) {
  const now = Date.now();
  if (!(globalThis.__stetSignRate instanceof Map)) {
    globalThis.__stetSignRate = new Map();
  }
  const store = globalThis.__stetSignRate;
  const entry = store.get(key) || { count: 0, resetAt: now + RATE_LIMIT_WINDOW_MS };
  if (now > entry.resetAt) {
    entry.count = 0;
    entry.resetAt = now + RATE_LIMIT_WINDOW_MS;
  }
  entry.count += 1;
  store.set(key, entry);
  return entry.count <= RATE_LIMIT_MAX;
}

export function buildSigningPayload(unsignedSlip) {
  return new TextEncoder().encode(DOMAIN_PREFIX + canonical(unsignedSlip));
}

export default async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");
  res.setHeader("Cache-Control", "no-store");

  if (req.method === "OPTIONS") {
    res.status(204).end();
    return;
  }

  if (req.method !== "POST") {
    res.status(405).json({ ok: false, reason: "method_not_allowed" });
    return;
  }

  const clientKey = String(req.headers?.["x-forwarded-for"] || req.socket?.remoteAddress || "default").split(",")[0].trim();
  if (!checkRateLimit(clientKey)) {
    res.status(429).json({ ok: false, reason: "rate_limited" });
    return;
  }

  const rawPrivateJwk = process.env.STET_SOURCE_PRIVATE_JWK;
  if (!rawPrivateJwk) {
    res.status(503).json({ ok: false, reason: "key_unconfigured" });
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

  const { recordId, passageId, body, stance, inReplyTo = null } = parsed || {};

  if (typeof recordId !== "string" || !recordId.trim()) {
    res.status(400).json({ ok: false, reason: "invalid_record_id" });
    return;
  }
  if (typeof passageId !== "string" || !passageId.trim()) {
    res.status(400).json({ ok: false, reason: "invalid_passage_id" });
    return;
  }
  if (typeof body !== "string") {
    res.status(400).json({ ok: false, reason: "invalid_body" });
    return;
  }
  const nfcBody = body.normalize("NFC");
  if (nfcBody !== body) {
    res.status(400).json({ ok: false, reason: "body_not_nfc_normalised" });
    return;
  }
  const trimmed = nfcBody.trim();
  if (trimmed.length < 10 || trimmed.length > 2000) {
    res.status(400).json({ ok: false, reason: "body_length_out_of_range" });
    return;
  }
  const cleanStance = typeof stance === "string" ? stance.trim().toLowerCase() : "";
  if (!VALID_STANCES.has(cleanStance)) {
    res.status(400).json({ ok: false, reason: "invalid_stance" });
    return;
  }

  let privateKey;
  try {
    const jwk = JSON.parse(rawPrivateJwk);
    if (!jwk || jwk.kty !== "OKP" || jwk.crv !== "Ed25519" || !jwk.d) {
      res.status(503).json({ ok: false, reason: "key_unconfigured" });
      return;
    }
    privateKey = await crypto.subtle.importKey("jwk", jwk, { name: "Ed25519" }, false, ["sign"]);
  } catch {
    res.status(503).json({ ok: false, reason: "key_unconfigured" });
    return;
  }

  const unsignedSlip = {
    schema: "stet.reply/1",
    recordId: recordId.trim(),
    passageId: passageId.trim(),
    stance: cleanStance,
    body: nfcBody,
    sourceOrigin: SOURCE_ORIGIN,
    inReplyTo: inReplyTo ? String(inReplyTo) : null,
    createdAt: new Date().toISOString()
  };

  try {
    const signingBytes = buildSigningPayload(unsignedSlip);
    const sigBuf = await crypto.subtle.sign({ name: "Ed25519" }, privateKey, signingBytes);
    const sig = Buffer.from(sigBuf).toString("base64url");
    const reply = {
      ...unsignedSlip,
      signature: {
        alg: "Ed25519",
        kid: KID,
        sig
      }
    };
    const replyHash = "sha256:" + crypto.createHash("sha256").update(canonical(reply)).digest("hex");
    res.status(200).json({
      ok: true,
      reply,
      kid: KID,
      replyHash
    });
  } catch {
    res.status(500).json({ ok: false, reason: "sign_failed" });
  }
}
