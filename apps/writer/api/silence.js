import fs from "node:fs";
import path from "node:path";
import { signPayload } from "../stet-check/attest.js";
import { readSigner } from "../stet-check/sign-endpoint.js";

function findRecordsDir() {
  const candidates = [
    path.join(process.cwd(), "records"),
    path.join(process.cwd(), "apps", "writer", "records")
  ];
  for (const c of candidates) {
    if (fs.existsSync(c)) return c;
  }
  return null;
}

/**
 * Compute unanswered records carrying a DOI. Exported for direct unit tests.
 */
export function computeSilenceList(records, replies = [], nowIso = new Date().toISOString()) {
  const nowMs = Date.parse(nowIso);
  const answered = new Set();
  for (const rep of replies) {
    const rid = rep?.recordId || rep?.reply?.recordId;
    const at = rep?.createdAt || rep?.reply?.createdAt || rep?.receipt?.at;
    if (rid && (!at || Date.parse(at) <= nowMs)) {
      answered.add(rid);
    }
  }
  const rows = [];
  for (const rec of records) {
    const doi = rec?.meta?.doi;
    const recordId = rec?.id || rec?.recordId;
    if (!doi || !recordId) continue;
    if (answered.has(recordId)) continue;
    const publishedAt = rec?.meta?.published || rec?.publishedAt || null;
    const daysSilent = publishedAt
      ? Math.max(0, Math.floor((nowMs - Date.parse(publishedAt)) / (24 * 60 * 60 * 1000)))
      : null;
    rows.push({ recordId, doi, publishedAt, daysSilent });
  }
  return rows;
}

export default async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Cache-Control", "no-store");

  if (req.method === "OPTIONS") {
    res.status(204).end();
    return;
  }
  if (req.method !== "GET") {
    res.status(405).json({ ok: false, reason: "method_not_allowed" });
    return;
  }

  const recordsDir = findRecordsDir();
  const records = [];
  if (recordsDir) {
    for (const entry of fs.readdirSync(recordsDir, { withFileTypes: true })) {
      if (!entry.isDirectory()) continue;
      const file = path.join(recordsDir, entry.name, "record.json");
      if (!fs.existsSync(file)) continue;
      try {
        const rec = JSON.parse(fs.readFileSync(file, "utf8"));
        records.push({ ...rec, id: rec.id || entry.name });
      } catch {
        // skip unreadable record
      }
    }
  }

  const checkedAt = new Date().toISOString();
  const silent = computeSilenceList(records, [], checkedAt);

  const signer = readSigner();
  let statements = [];
  if (signer) {
    statements = await Promise.all(
      silent.map((row) =>
        signPayload(
          { schema: "stet.record/1", kind: "no_reply", recordId: row.recordId, checkedAt },
          signer.jwk,
          { domain: "stet.record/1", kid: signer.kid }
        )
      )
    );
  }

  res.status(200).json({ ok: true, checkedAt, count: silent.length, records: silent, statements });
}
