import { norm, checkSentence, outcome } from "./core.js";

function jcsSerialise(val) {
  if (val === null || val === undefined) return "null";
  if (typeof val === "boolean") return val ? "true" : "false";
  if (typeof val === "number") {
    if (!Number.isFinite(val)) throw new TypeError("RFC 8785 JCS forbids NaN and Infinity");
    return Object.is(val, -0) ? "0" : String(val);
  }
  if (typeof val === "string") return JSON.stringify(val.normalize("NFC"));
  if (Array.isArray(val)) return "[" + val.map((x) => (x === undefined ? "null" : jcsSerialise(x))).join(",") + "]";
  if (typeof val === "object") {
    // RFC 8785 §3.2.3: sort property names by UTF-16 code unit order.
    const keys = Object.keys(val)
      .filter((k) => val[k] !== undefined)
      .sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
    return "{" + keys.map((k) => `${JSON.stringify(k.normalize("NFC"))}:${jcsSerialise(val[k])}`).join(",") + "}";
  }
  throw new TypeError(`Unsupported type in RFC 8785 JCS: ${typeof val}`);
}

/** Single-source RFC 8785 (JCS) canonical JSON serialiser with NFC-normalised strings. */
export function canonical(obj) {
  return jcsSerialise(obj);
}

export async function digest(text) {
  const b = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return "sha256-" + [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");
}

/** Canonical SHA-256 digest of the record's content so tampering under the same version number is detected. */
export async function recordDigest(record) {
  const canonical = JSON.stringify({
    version: String(record.version),
    status: record.status || "",
    passages: (record.passages || []).map((p) => ({
      id: p.id,
      text: norm(p.text),
      withdrawn: Boolean(p.withdrawn)
    })),
    limits: (record.limits || []).map((l) => ({
      id: l.id,
      text: norm(l.text)
    }))
  });
  return digest(canonical);
}

export async function slip({ sentence, record, check, stance, note, when }) {
  const recDigest = await recordDigest(record);
  const sourceId = record?.meta?.doi ? `doi:${record.meta.doi}` : String(record?.source || "");
  return {
    "@context": "http://www.w3.org/ns/anno.jsonld",
    type: "Annotation",
    motivation: "replying",
    created: when,
    creator: { id: record.home, name: record.source },
    target: { type: "TextQuoteSelector", exact: sentence, digest: await digest(norm(sentence)) },
    body: { type: "TextualBody", value: note, purpose: "commenting" },
    "stet:sourceId": sourceId,
    "stet:stance": stance,
    "stet:outcome": outcome(check, stance),
    "stet:issues": check.issues,
    "stet:passages": check.cited,
    "stet:recordVersion": record.version,
    "stet:recordDigest": recDigest,
    "stet:verifiedAgainst": {
      recordDigest: recDigest,
      version: record.version,
      retrievedAt: when
    }
  };
}

/** Offline third-party verification: recompute sentence digest, record digest, point-in-time validity, and re-run checks. */
export async function verifySlip(slipObj, record, { allowUnbound = false, asOf } = {}) {
  const want = await digest(norm(slipObj.target.exact));
  const digestOk = want === slipObj.target.digest;
  const check = checkSentence(slipObj.target.exact, record, slipObj["stet:passages"] || []);
  const versionOk = String(record.version) === String(slipObj["stet:recordVersion"]);
  const wantRecDigest = await recordDigest(record);
  const expectedRecDigest = slipObj["stet:recordDigest"] || slipObj["stet:verifiedAgainst"]?.recordDigest || null;
  const recordDigestOk = expectedRecDigest ? wantRecDigest === expectedRecDigest : null;
  const recordBoundOk = allowUnbound ? recordDigestOk !== false : recordDigestOk === true;

  const asOfRaw = asOf ?? slipObj.created ?? new Date().toISOString();
  const asOfDate = String(asOfRaw).slice(0, 10);
  const citedIds = slipObj["stet:passages"] || [];
  let correctAtIssue = true;
  let supersededLater = false;
  let supersededOn = null;
  for (const id of citedIds) {
    const p = (record.passages || []).find((x) => x.id === id);
    const validTo = p?.validTo ? String(p.validTo).slice(0, 10) : null;
    if (validTo) {
      if (!supersededOn || validTo < supersededOn) supersededOn = validTo;
      if (validTo <= asOfDate) {
        correctAtIssue = false;
      } else {
        supersededLater = true;
      }
    }
  }

  return {
    digestOk,
    versionOk,
    recordDigestOk,
    stale: !versionOk || supersededLater,
    correctAtIssue,
    supersededOn,
    issues: check.issues,
    outcomeNow: outcome(check, slipObj["stet:stance"]),
    ok: digestOk && versionOk && recordBoundOk && check.issues.length === 0
  };
}

/** Return slips whose recordVersion differs from the current record, re-checked against it. */
export const stale = (slips, record) =>
  slips.filter((s) => String(s["stet:recordVersion"]) !== String(record.version))
    .map((s) => ({ slip: s, now: checkSentence(s.target.exact, record, s["stet:passages"] || []) }));
