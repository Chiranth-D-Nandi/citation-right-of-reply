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

export function checkSentenceFull(sentence, record, cited = []) {
  const base = checkSentence(sentence, record, cited);
  const passages = (record?.passages || []).filter((p) => !p.withdrawn);
  const extra = new Set([
    ...nearQuoteDrift(sentence, passages),
    ...unitMismatch(sentence, passages),
    ...negationFlip(sentence, passages),
    ...causalLeap(sentence, record)
  ]);
  const issues = [...new Set([...base.issues, ...extra])];
  return { ...base, issues };
}

export { outcome };
