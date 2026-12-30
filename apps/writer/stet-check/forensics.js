import { norm, checkSentence, outcome } from "./core.js";

function tokenise(text) {
  return norm(text)
    .replace(/[^\p{L}\p{N}%]+/gu, " ")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
}

function tokenLevenshtein(a, b) {
  const m = a.length;
  const n = b.length;
  const dp = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0));
  for (let i = 0; i <= m; i++) dp[i][0] = i;
  for (let j = 0; j <= n; j++) dp[0][j] = j;
  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      dp[i][j] = a[i - 1] === b[j - 1]
        ? dp[i - 1][j - 1]
        : 1 + Math.min(dp[i - 1][j], dp[i][j - 1], dp[i - 1][j - 1]);
    }
  }
  return dp[m][n];
}

export function nearQuoteDrift(sentence, passages = [], { minTokens = 8, maxDistance = 3 } = {}) {
  const quotes = [...String(sentence).matchAll(/["\u201c]([^"\u201d]+)["\u201d]/g)].map((m) => m[1]);
  const issues = [];
  for (const q of quotes) {
    const qTokens = tokenise(q);
    if (qTokens.length < minTokens) continue;
    let exactFound = false;
    let bestDist = Infinity;
    for (const p of passages) {
      if (norm(p.text).includes(norm(q))) {
        exactFound = true;
        break;
      }
      const pTokens = tokenise(p.text);
      for (let i = 0; i <= pTokens.length - qTokens.length; i++) {
        const win = pTokens.slice(i, i + qTokens.length);
        const d = tokenLevenshtein(qTokens, win);
        if (d < bestDist) bestDist = d;
      }
    }
    if (!exactFound && bestDist > 0 && bestDist <= maxDistance) {
      issues.push("near_quote_drift");
      break;
    }
  }
  return issues;
}

export function unitMismatch(sentence, passages = []) {
  const s = norm(sentence);
  const pText = passages.map((p) => norm(p.text)).join(" ");
  const pctInPassage = /\b\d+(?:\.\d+)?\s*%/.test(pText);
  const countInSentence = /\b\d+\s+(?:in|of|out of)\s+\d+\b/.test(s);
  if (pctInPassage && countInSentence && !/\b\d+(?:\.\d+)?\s*%/.test(s)) {
    return ["unit_mismatch"];
  }
  return [];
}

const DENIAL_RE = /\b(no|not|never|did not|does not|failed to|without)\b/i;

export function negationFlip(sentence, passages = []) {
  const sNorm = norm(sentence);
  if (!DENIAL_RE.test(sNorm)) return [];
  const sWords = new Set(tokenise(sentence).filter((w) => w.length >= 4));
  for (const p of passages) {
    const pNorm = norm(p.text);
    if (DENIAL_RE.test(pNorm)) continue;
    const shared = tokenise(p.text).filter((w) => w.length >= 4 && sWords.has(w));
    if (new Set(shared).size >= 3) {
      return ["negation_flip"];
    }
  }
  return [];
}

const CAUSAL_RE = /\b(proves?|causes?|caused|drives?|leads? to)\b/i;
const HEDGE_RE = /\b(may|might|could|suggests?|associated with|correlated|observational|linked to)\b/i;

export function causalLeap(sentence, record) {
  if (!/observational|retrospective|cohort/i.test(String(record?.design || ""))) return [];
  const s = norm(sentence);
  if (CAUSAL_RE.test(s) && !HEDGE_RE.test(s)) {
    return ["causal_claim"];
  }
  return [];
}

const HEDGE_STRONG = /\b(proves?|confirms?|causes?|caused|certainly|definitely)\b/i;
const HEDGE_WEAK = /\b(may|might|could|suggests?|appears?|possibly|potentially)\b/i;
const ASPECT_PATIENT = /\b(patients?|humans?|people|adults?|children|clinical)\b/i;
const ASPECT_PRECLIN = /\b(mice|rats?|animals?|cells?|vitro|rodents?|model)\b/i;
const STRENGTH_HIGH = /\b(significant|strong|clear|dramatic|massive|major|breakthrough)\b/i;

const DENIAL = /\b(no|not|never|cannot|can't|without|failed to|did not|does not)\b/i;

function scoreHedge(s) {
  // "cannot establish whether press releases caused" is the least certain thing a sentence
  // can say. A denial must never read as high certainty, whatever verbs it contains.
  if (DENIAL.test(s)) return 0;
  if (HEDGE_STRONG.test(s) && !HEDGE_WEAK.test(s)) return 2;
  if (HEDGE_WEAK.test(s)) return 0;
  return 1;
}

function scoreAspect(s) {
  if (ASPECT_PATIENT.test(s) && !ASPECT_PRECLIN.test(s)) return 2;
  if (ASPECT_PRECLIN.test(s)) return 0;
  return 1;
}

function scoreStrength(s) {
  return STRENGTH_HIGH.test(s) ? 2 : 0;
}

/**
 * Certainty-strength shift detector (K5, inspired by Pei & Jurgens).
 * Evaluates three axes independently (never collapses them into one score):
 *   - hedge (0..2)
 *   - aspect (0..2)
 *   - strength (0..2)
 * Fires `certainty_shift` when the sentence scores >= 2 above the passage on any axis
 * while sharing >= 3 content words.
 */
export function certaintyShift(sentence, passageText) {
  const sWords = new Set(tokenise(sentence).filter((w) => w.length >= 4));
  const pWords = new Set(tokenise(passageText).filter((w) => w.length >= 4));
  const shared = [...sWords].filter((w) => pWords.has(w)).length;

  const axes = {
    hedge: { sentence: scoreHedge(sentence), passage: scoreHedge(passageText) },
    aspect: { sentence: scoreAspect(sentence), passage: scoreAspect(passageText) },
    strength: { sentence: scoreStrength(sentence), passage: scoreStrength(passageText) }
  };
  const movedAxes = Object.entries(axes)
    .filter(([, v]) => v.sentence - v.passage >= 2)
    .map(([k]) => k);

  return {
    fired: shared >= 3 && movedAxes.length > 0,
    issue: shared >= 3 && movedAxes.length > 0 ? "certainty_shift" : null,
    sharedWords: shared,
    movedAxes,
    axes
  };
}

const ISSUE_DETAIL = {
  causal_claim: () => "The study is observational; the sentence says one thing causes the other.",
  certainty_shift: (axis) => `The sentence is more certain about ${axis || "the finding"} than the cited passage.`,
  near_quote_drift: () => "A quoted phrase is close to the published wording but not the same.",
  negation_flip: () => "The sentence denies something the cited passage states.",
  unit_mismatch: () => "A count appears where the record reports a percentage, or the reverse."
};

export function checkSentenceFull(sentence, record, cited = []) {
  const base = checkSentence(sentence, record, cited);
  const passages = (record?.passages || []).filter((p) => !p.withdrawn);
  const shifted = passages
    .map((p) => certaintyShift(sentence, p.text))
    .filter((r) => r.fired)
    .flatMap((r) => r.movedAxes.map((axis) => `certainty_shift:${axis}`));

  const raw = [
    ...nearQuoteDrift(sentence, passages),
    ...unitMismatch(sentence, passages),
    ...negationFlip(sentence, passages),
    ...causalLeap(sentence, record),
    ...shifted
  ];
  const extra = raw.map((i) => {
    if (typeof i !== "string") return i;
    const [code, axis] = i.split(":");
    return { code, detail: ISSUE_DETAIL[code] ? ISSUE_DETAIL[code](axis) : "" };
  });
  const seen = new Set();
  const issues = [];
  for (const i of [...base.issues, ...extra]) {
    const key = `${i.code}|${i.detail || ""}`;
    if (seen.has(key)) continue;
    seen.add(key);
    issues.push(i);
  }
  return { ...base, issues };
}

export { outcome };
