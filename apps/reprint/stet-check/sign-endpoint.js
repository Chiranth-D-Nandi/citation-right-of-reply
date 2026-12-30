import crypto from "node:crypto";
import { keyDocument, signPayload, verifyReply } from "./attest.js";
import { canonical } from "./slip.js";

const CANONICAL_STANCES = new Set(["clarify", "agree", "challenge", "decline"]);
const STANCE_ALIASES = Object.freeze({
  stands: "agree",
  narrower: "clarify",
  disputes: "challenge",
  disagree: "challenge",
  cannot_say: "decline"
});

function normaliseStance(raw) {
  if (typeof raw !== "string") return null;
  const s = raw.trim().toLowerCase();
  if (CANONICAL_STANCES.has(s)) return { stance: s, stanceAsSent: s };
  if (STANCE_ALIASES[s]) return { stance: STANCE_ALIASES[s], stanceAsSent: s };
  return null;
}
const MAX_BODY_BYTES = 4 * 1024;
const MAX_REPLY_CHARS = 2000;
const RATE_LIMIT_WINDOW_MS = 60 * 60 * 1000;
const RATE_LIMIT_MAX = 60;

export function readSigner(env = process.env) {
  const raw = env.STET_SOURCE_PRIVATE_JWK || "";
  if (!raw) return null;
  let jwk;
  try {
    jwk = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!jwk || jwk.kty !== "OKP" || jwk.crv !== "Ed25519" || !jwk.d || !jwk.x) return null;
  const kid = env.STET_SIGNING_KID || "stet-source-1";
  const created = env.STET_SIGNING_CREATED || "2026-12-27T00:00:00.000Z";
  const retiredKids = new Set(
    String(env.STET_RETIRED_KIDS || "")
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean)
  );
  let previous = [];
  if (env.STET_PREVIOUS_KEYS) {
    try {
      const parsed = JSON.parse(env.STET_PREVIOUS_KEYS);
      if (Array.isArray(parsed)) previous = parsed;
    } catch {
      previous = [];
    }
  }
  return { jwk, kid, created, retiredKids, previous };
}

function checkRateLimit(bucket, ip) {
  const now = Date.now();
  if (!(globalThis.__stetEndpointRate instanceof Map)) {
    globalThis.__stetEndpointRate = new Map();
  }
  const key = `${bucket}:${ip}`;
  const entry = globalThis.__stetEndpointRate.get(key) || { count: 0, resetAt: now + RATE_LIMIT_WINDOW_MS };
  if (now > entry.resetAt) {
    entry.count = 0;
    entry.resetAt = now + RATE_LIMIT_WINDOW_MS;
  }
  entry.count += 1;
  globalThis.__stetEndpointRate.set(key, entry);
  return entry.count <= RATE_LIMIT_MAX;
}

function parseJsonBody(req) {
  if (req.body && typeof req.body === "object") return { ok: true, data: req.body };
  if (typeof req.body === "string") {
    try {
      return { ok: true, data: JSON.parse(req.body) };
    } catch {
      return { ok: false, reason: "invalid_json" };
    }
  }
  return { ok: true, data: {} };
}

export function createKeyHandler({ env = process.env, fallbackDoc = null } = {}) {
  return async function handleKey(req, res) {
    res.setHeader("Access-Control-Allow-Origin", "*");
    res.setHeader("Cache-Control", "public, max-age=300");
    if (req.method === "OPTIONS") {
      res.status(204).end();
      return;
    }
    const signer = readSigner(env);
    if (!signer) {
      if (fallbackDoc) {
        res.status(200).json(fallbackDoc);
        return;
      }
      res.status(503).json({ ok: false, reason: "stet_signing_unconfigured" });
      return;
    }
    const doc = keyDocument({
      kid: signer.kid,
      jwk: signer.jwk,
      created: signer.created,
      status: signer.retiredKids.has(signer.kid) ? "retired" : "active",
      previous: signer.previous
    });
    res.status(200).json(doc);
  };
}

export function createSignHandler({ origin = "", env = process.env } = {}) {
  return async function handleSign(req, res) {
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

    const ip = String(req.headers?.["x-forwarded-for"] || req.socket?.remoteAddress || "default").split(",")[0].trim();
    if (!checkRateLimit("sign", ip)) {
      res.status(429).json({ ok: false, reason: "rate_limited" });
      return;
    }

    const signer = readSigner(env);
    if (!signer) {
      res.status(503).json({ ok: false, reason: "stet_signing_unconfigured" });
      return;
    }
    if (signer.retiredKids.has(signer.kid)) {
      res.status(403).json({ ok: false, reason: "kid_retired" });
      return;
    }

    const parsed = parseJsonBody(req);
    if (!parsed.ok) {
      res.status(400).json({ ok: false, reason: "invalid_json" });
      return;
    }
    const rawStr = JSON.stringify(parsed.data ?? {});
    if (Buffer.byteLength(rawStr, "utf8") > MAX_BODY_BYTES) {
      res.status(413).json({ ok: false, reason: "payload_too_large" });
      return;
    }

    const { recordId, passageId, stance, body, parent = null, inReplyTo = null } = parsed.data || {};
    if (typeof recordId !== "string" || !recordId.trim()) {
      res.status(400).json({ ok: false, reason: "invalid_record_id" });
      return;
    }
    if (typeof passageId !== "string" || !passageId.trim()) {
      res.status(400).json({ ok: false, reason: "invalid_passage_id" });
      return;
    }
    const normStance = normaliseStance(stance);
    if (!normStance) {
      res.status(400).json({ ok: false, reason: "invalid_stance" });
      return;
    }
    if (typeof body !== "string" || body.trim().length < 1 || body.length > MAX_REPLY_CHARS) {
      res.status(400).json({ ok: false, reason: "invalid_body" });
      return;
    }
    if (parent !== null && typeof parent !== "string") {
      res.status(400).json({ ok: false, reason: "invalid_parent" });
      return;
    }

    const payload = {
      schema: "stet.reply/1",
      recordId: recordId.trim(),
      passageId: passageId.trim(),
      stance: normStance.stance,
      stanceAsSent: normStance.stanceAsSent,
      body: body.normalize("NFC"),
      parent: parent || null,
      inReplyTo: inReplyTo ? String(inReplyTo) : null,
      sourceOrigin: origin || (req.headers?.host ? `https://${req.headers.host}` : ""),
      createdAt: new Date().toISOString(),
      nonce: crypto.randomBytes(12).toString("base64url")
    };

    const signed = await signPayload(payload, signer.jwk, { domain: "stet.reply/1", kid: signer.kid });
    const replyHash = "sha256:" + crypto.createHash("sha256").update(canonical(signed)).digest("hex");
    res.status(200).json({ ok: true, slip: signed, reply: signed, kid: signer.kid, replyHash });
  };
}

/**
 * Create POST /api/ack handler: verifies an incoming stet.reply/1 slip against
 * this origin's key and returns a receipt signed in domain `stet.receipt/1`.
 */
export function createAckHandler({ origin = "", env = process.env, keyDoc = null } = {}) {
  return async function handleAck(req, res) {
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

    const signer = readSigner(env);
    if (!signer) {
      res.status(503).json({ ok: false, reason: "stet_signing_unconfigured" });
      return;
    }

    const parsed = parseJsonBody(req);
    if (!parsed.ok) {
      res.status(400).json({ ok: false, reason: "invalid_json" });
      return;
    }

    const slip = parsed.data?.slip || parsed.data?.reply || parsed.data;
    const verifyAgainst = keyDoc || keyDocument({
      kid: signer.kid,
      jwk: signer.jwk,
      created: signer.created,
      status: "active",
      previous: signer.previous
    });
    const check = await verifyReply(slip, verifyAgainst, { domain: "stet.reply/1", allowRetired: true });
    if (!check.ok) {
      res.status(401).json({ ok: false, reason: check.reason });
      return;
    }

    const receiptPayload = {
      schema: "stet.receipt/1",
      slipSig: slip.signature.sig,
      receivedAt: new Date().toISOString(),
      origin: origin || (req.headers?.host ? `https://${req.headers.host}` : "")
    };
    const signedReceipt = await signPayload(receiptPayload, signer.jwk, {
      domain: "stet.receipt/1",
      kid: signer.kid
    });
    res.status(200).json({ ok: true, receipt: signedReceipt });
  };
}
