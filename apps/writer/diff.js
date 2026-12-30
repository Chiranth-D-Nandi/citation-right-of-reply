/**
 * Dependency-free token diff (K8).
 * Colour is never the only signal: changed tokens are bold AND underlined.
 */
function esc(s) {
  return String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function normTok(t) {
  return String(t).toLowerCase().replace(/[^\p{L}\p{N}%]+/gu, "");
}

export function renderTokenDiff(passage, sentence) {
  const pTokens = String(passage || "").trim().split(/\s+/).filter(Boolean);
  const sTokens = String(sentence || "").trim().split(/\s+/).filter(Boolean);
  const pSet = new Set(pTokens.map(normTok).filter(Boolean));
  const sSet = new Set(sTokens.map(normTok).filter(Boolean));

  const passageHtml = pTokens.map((t) => {
    const n = normTok(t);
    if (n && !sSet.has(n)) {
      return `<mark style="font-weight:700; text-decoration:underline; background:#FFF4E5; color:#14110F; padding:0 2px;">${esc(t)}</mark>`;
    }
    return esc(t);
  }).join(" ");

  const sentenceHtml = sTokens.map((t) => {
    const n = normTok(t);
    if (n && !pSet.has(n)) {
      return `<mark style="font-weight:700; text-decoration:underline; background:#FBEDEA; color:#14110F; padding:0 2px;">${esc(t)}</mark>`;
    }
    return esc(t);
  }).join(" ");

  return `<div class="diff-lines" style="font-family:var(--mono); font-size:12.5px; line-height:1.6;">
    <div><strong>Passage:</strong> ${passageHtml}</div>
    <div><strong>Sentence:</strong> ${sentenceHtml}</div>
  </div>`;
}
