export const norm = (s) => String(s).toLowerCase()
  .replace(/[\u2018\u2019]/g, "'").replace(/[\u201c\u201d]/g, '"')
  .replace(/\u2212/g, "-").replace(/\s+/g, " ").trim();

const WORDS = { half: 50, twice: 2, double: 2, doubles: 2, doubled: 2 };

export const numbers = (s) => [
  ...(norm(s).match(/\d+(?:[.,]\d+)?/g) || []).map((n) => Number(n.replace(",", ""))),
  ...norm(s).split(/[^a-z]+/).filter((w) => w in WORDS).map((w) => WORDS[w])
];

const CAUSAL = /\b(cause[sd]?|causing|prevent(s|ed|ing)?|cut(s|ting)?|reduce[sd]?|reducing|boost(s|ed|ing)?|lower(s|ed|ing)?|improve[sd]?|makes?|leads? to|protects?( against)?|halve[sd]?|doubles?|cures?|reverse[sd]?|prove[sdn]?|proved|works?|worked|effect(ive)?|driv(e|es|en)|drove)\b/i;
const NEGATED_CAUSAL = /\b(not|no|never|cannot|can't|did not|didn't|does not|doesn't|do not|don't|failed to|no evidence(?: that)?|unable to)\s+(?:\w+\s+){0,4}(cause[sd]?|causing|prevent(s|ed|ing)?|cut(s|ting)?|reduce[sd]?|reducing|boost(s|ed|ing)?|lower(s|ed|ing)?|improve[sd]?|leads? to|protects?( against)?|halve[sd]?|doubles?|cures?|reverse[sd]?|prove[sdn]?|proved|driv(e|es|en)|drove)\b/i;
const HEDGE  = /\b(associated|association|linked|link between|correlat\w+|may|might|could)\b/i;

/** Extract (value, unit) pairs for explicit time/currency units so unit swaps like "6 days" vs "6 weeks" or "€980" vs "$980" are caught. */
export function numberUnits(s) {
  const txt = norm(s);
  const out = [];
  for (const m of txt.matchAll(/([$€£])\s*(\d+(?:[.,]\d+)?)/g)) {
    out.push({ value: Number(m[2].replace(",", "")), unit: m[1] });
  }
  for (const m of txt.matchAll(/(\d+(?:[.,]\d+)?)\s*(days?|weeks?|months?|years?)\b/g)) {
    const raw = m[2].replace(/s$/, "");
    out.push({ value: Number(m[1].replace(",", "")), unit: raw });
  }
  return out;
}

export const VALID_STANCES = new Set(["stands", "narrower", "disputes", "cannot_say"]);

export const quoted = (s) => [...String(s).matchAll(/["\u201c]([^"\u201d]{8,})["\u201d]/g)].map((m) => m[1]);

/** The one question a source may be asked: exactly one attributed sentence, nothing else. */
export const question = (sentence) => `Reply on the record. Sentence: ${JSON.stringify(String(sentence).trim())}`;

/** Outbound gate. Only an exact, visitor-approved question may leave for that source. */
export class OutboundGate {
  constructor() { this.approved = new Map(); }
  approve(peerHost, sentence) { const q = question(sentence); this.approved.set(`${peerHost}\n${q}`, 1); return q; }
  check(info) {
    const key = `${info.peerOrigin}\n${info.requestText}`;
    if (!this.approved.has(key)) throw new Error("Blocked before contact: only one approved sentence may leave this page, and this request is different.");
    this.approved.delete(key); // one use
    return true;
  }
}

/** Strip ASCII control characters and truncate to at most two sentences. */
export function sanitiseNote(note, maxLen = 600) {
  const cleaned = String(note ?? "").replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim();
  const capped = cleaned.slice(0, maxLen);
  const sentences = capped.match(/[^.!?]+[.!?]+(?:\s+|$)|[^.!?]+$/g) || [];
  return sentences.slice(0, 2).join("").trim();
}

/**
 * Validate an untrusted peer reply against the strict reply schema.
 * Never interprets reply text as instructions.
 */
export function validateReply(raw) {
  let obj = raw;
  if (typeof raw === "string") {
    try { obj = JSON.parse(raw); } catch { return { ok: false, reason: "unreadable reply" }; }
  }
  if (!obj || typeof obj !== "object" || Array.isArray(obj)) {
    return { ok: false, reason: "unreadable reply" };
  }
  const stance = typeof obj.stance === "string" ? obj.stance.trim().toLowerCase() : "";
  if (!VALID_STANCES.has(stance)) {
    return { ok: false, reason: "unreadable reply" };
  }
  if (!Array.isArray(obj.cited) || obj.cited.length > 20 || obj.cited.some((id) => typeof id !== "string" || id.length === 0 || id.length > 64)) {
    return { ok: false, reason: "unreadable reply" };
  }
  const rawNote = obj.note === undefined || obj.note === null ? "" : obj.note;
  if (typeof rawNote !== "string" || rawNote.length > 600) {
    return { ok: false, reason: "unreadable reply" };
  }
  return {
    ok: true,
    stance,
    cited: obj.cited.map((id) => id.trim()),
    note: sanitiseNote(rawNote, 600)
  };
}

/** Compare one attributed sentence with the source's own published record. */
export function checkSentence(sentence, record, citedIds = []) {
  const issues = [], passages = record.passages.filter((p) => !p.withdrawn);
  const cited = citedIds.map((id) => passages.find((p) => p.id === id)).filter(Boolean);
  if (citedIds.length !== cited.length) issues.push({ code: "unknown_passage", detail: "The reply cites a passage the source has not published." });
  const text = norm(passages.map((p) => p.text).join(" "));
  for (const q of quoted(sentence)) if (!text.includes(norm(q))) issues.push({ code: "quote_not_found", detail: q });
  const body = String(sentence).replace(/["\u201c][^"\u201d]*["\u201d]/g, "");
  const have = new Set(numbers((cited.length ? cited : passages).map((p) => p.text).join(" ")));
  for (const n of numbers(body)) if (!have.has(n)) issues.push({ code: "number_not_found", detail: String(n) });
  // Flag explicit time/currency unit swaps (e.g. "6 days" vs "6 weeks", "€980" vs "$980").
  const srcText = (cited.length ? cited : passages).map((p) => p.text).join(" ");
  const srcUnits = numberUnits(srcText);
  if (srcUnits.length) {
    const srcByValue = new Map();
    for (const u of srcUnits) {
      if (!srcByValue.has(u.value)) srcByValue.set(u.value, new Set());
      srcByValue.get(u.value).add(u.unit);
    }
    for (const u of numberUnits(body)) {
      const allowed = srcByValue.get(u.value);
      if (allowed && !allowed.has(u.unit)) {
        issues.push({ code: "unit_mismatch", detail: `${u.value} ${u.unit} (record uses ${[...allowed].join("/")})` });
      }
    }
  }
  if (record.design === "observational" && CAUSAL.test(body) && !HEDGE.test(body) && !NEGATED_CAUSAL.test(body))
    issues.push({ code: "causal_claim", detail: "The study is observational; the sentence says one thing causes the other." });
  if (record.population !== "people" && !norm(body).includes(norm(record.population)) && !(record.population_words || []).some((w) => norm(body).includes(w)))
    issues.push({ code: "population_missing", detail: `The study was in ${record.population}, and the sentence does not say so.` });
  if (record.status === "retracted") issues.push({ code: "retracted", detail: record.notice || "" });
  return { issues, cited: cited.map((p) => p.id), recordVersion: record.version, status: record.status };
}

/** The outcome shown to the writer. The source has a voice, code has the last check, the writer decides. */
export function outcome(check, stance) {
  const hard = check.issues.filter((i) => ["quote_not_found", "retracted", "unknown_passage"].includes(i.code));
  if (hard.length) return "conflict";
  if (check.issues.length) return "narrower";
  if (stance === "disputes") return "disputed";
  if (stance === "stands" && check.cited.length) return "stands";
  return "no_reply";
}
