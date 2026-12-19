import { norm, checkSentence, outcome } from "./core.js";

export async function digest(text) {
  const b = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return "sha256-" + [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");
}

export async function slip({ sentence, record, check, stance, note, when }) {
  return {
    "@context": "http://www.w3.org/ns/anno.jsonld",
    type: "Annotation",
    motivation: "replying",
    created: when,
    creator: { id: record.home, name: record.source },
    target: { type: "TextQuoteSelector", exact: sentence, digest: await digest(norm(sentence)) },
    body: { type: "TextualBody", value: note, purpose: "commenting" },
    "stet:stance": stance,
    "stet:outcome": outcome(check, stance),
    "stet:issues": check.issues,
    "stet:passages": check.cited,
    "stet:recordVersion": record.version
  };
}

/** Offline third-party verification: recompute the digest, re-run the check against the cited record version. */
export async function verifySlip(slipObj, record) {
  const want = await digest(norm(slipObj.target.exact));
  const digestOk = want === slipObj.target.digest;
  const check = checkSentence(slipObj.target.exact, record, slipObj["stet:passages"] || []);
  const versionOk = String(record.version) === String(slipObj["stet:recordVersion"]);
  return {
    digestOk,
    versionOk,
    stale: !versionOk,
    issues: check.issues,
    outcomeNow: outcome(check, slipObj["stet:stance"]),
    ok: digestOk && versionOk && check.issues.length === 0
  };
}

/** Return slips whose recordVersion differs from the current record, re-checked against it. */
export const stale = (slips, record) =>
  slips.filter((s) => String(s["stet:recordVersion"]) !== String(record.version))
    .map((s) => ({ slip: s, now: checkSentence(s.target.exact, record, s["stet:passages"] || []) }));
