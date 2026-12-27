import { listAllReplies, verifyReplySlip } from "./_verify.js";

function flipOneChar(text) {
  const s = String(text || "");
  if (!s.length) return "X";
  const idx = Math.floor(s.length / 2);
  const ch = s[idx];
  const replacement = ch === "a" ? "e" : ch === "e" ? "a" : ch === " " ? "_" : "X";
  return s.slice(0, idx) + replacement + s.slice(idx + 1);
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
    res.status(405).json({ ok: false, result: "FAIL", reason: "method_not_allowed" });
    return;
  }

  let parsed = req.body;
  if (typeof parsed === "string") {
    try {
      parsed = JSON.parse(parsed);
    } catch {
      res.status(400).json({ ok: false, result: "FAIL", reason: "invalid_json" });
      return;
    }
  }

  // Never trust a client-supplied reply body: always load the stored slip by id.
  const id = parsed?.id ? String(parsed.id).trim() : "";
  const tamper = Boolean(parsed?.tamper);
  const all = listAllReplies();
  const entry = id
    ? all.find((e) => e?.receipt?.id === id || e?.receipt?.replyHash === id)
    : all[0];

  if (!entry?.reply) {
    res.status(404).json({ ok: false, result: "FAIL", reason: "slip_not_found" });
    return;
  }

  const candidate = tamper
    ? { ...entry.reply, body: flipOneChar(entry.reply.body) }
    : entry.reply;

  const check = await verifyReplySlip(candidate, { checkRecord: true, allowRetired: true });
  if (!check.ok) {
    res.status(200).json({
      ok: false,
      result: "FAIL",
      tampered: tamper,
      id: entry.receipt?.id || entry.receipt?.replyHash?.slice(7, 23) || null,
      reason: check.reason,
      bytesChecked: check.bytesChecked ?? null
    });
    return;
  }

  const replyHashMatch = check.replyHash === entry.receipt?.replyHash;
  const bodyHashMatch = !entry.receipt?.bodyHash || check.bodyHash === entry.receipt?.bodyHash;
  if (!replyHashMatch || !bodyHashMatch) {
    res.status(200).json({
      ok: false,
      result: "FAIL",
      tampered: tamper,
      id: entry.receipt?.id || null,
      reason: "hash_mismatch",
      bytesChecked: check.bytesChecked
    });
    return;
  }

  res.status(200).json({
    ok: true,
    result: "PASS",
    tampered: false,
    id: entry.receipt?.id || check.replyHash.slice(7, 23),
    kid: check.kid,
    keyOrigin: check.keyOrigin,
    keyStatus: check.keyStatus,
    bytesChecked: check.bytesChecked,
    replyHash: check.replyHash,
    bodyHash: check.bodyHash,
    verifiedAt: new Date().toISOString()
  });
}
