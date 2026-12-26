const CORRECTION_RE = /\b(retracted|retraction|correction notice|corrected on|erratum|corrigendum|updated by source|stet reply|this article has been (corrected|retracted|updated))\b/i;
const CORRECTION_POLICY_RE = /corrections?\s*policy|help\/corrections|editorial[- ]corrections/i;
const COMMENT_FORM_RE = /(commentform|id=["']comments?["']|leave a comment|post a comment|substack\.com|wp-comments)/i;
const CONTACT_RE = /(contact\s+us|mailto:|feedback\s+form|href=["'][^"']*contact[^"']*["'])/i;

/** Normalise text to NFC, collapsed whitespace, lowercase. */
export function normaliseText(input) {
  return String(input || "").normalize("NFC").replace(/\s+/g, " ").trim().toLowerCase();
}

/** Strip tags that represent site chrome (nav/header/footer/script/style) before matching prose. */
export function stripChrome(html) {
  return String(html || "")
    .replace(/<(script|style|noscript|svg|nav|footer|header)\b[^>]*>[\s\S]*?<\/\1>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, "\"")
    .replace(/&#39;|&apos;/gi, "'");
}

/**
 * Extract 8-consecutive-word fragments (NFC, whitespace-normalised, lowercase)
 * from each non-withdrawn passage of a Stet record, matching the citing-sites scan method.
 */
export function extractNeedles(record, { words = 8 } = {}) {
  const needles = [];
  if (record?.meta?.doi) needles.push({ passageId: "doi", text: normaliseText(record.meta.doi) });
  if (record?.doi) needles.push({ passageId: "doi", text: normaliseText(record.doi) });

  for (const p of record?.passages || []) {
    if (p.withdrawn) continue;
    const tokens = normaliseText(p.text).split(" ").filter(Boolean);
    if (tokens.length < words) continue;
    const id = p.id || "p";
    for (let i = 0; i <= tokens.length - words; i++) {
      needles.push({ passageId: id, text: tokens.slice(i, i + words).join(" ") });
    }
  }

  const seen = new Set();
  return needles.filter((n) => {
    const key = `${n.passageId}:${n.text}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

/**
 * Match a page's HTML against needles (either string[] or {passageId, text}[]),
 * checking for a correction notice only within a local window around each match
 * (with site chrome stripped so global nav links like "corrections policy" do not false-positive).
 */
export function matchPage(html, needles, { windowChars = 600 } = {}) {
  const prose = normaliseText(stripChrome(html));
  const rawList = Array.isArray(needles) ? needles : [];
  const normNeedles = rawList.map((n) =>
    typeof n === "string"
      ? { passageId: null, text: normaliseText(n) }
      : { passageId: n.passageId || null, text: normaliseText(n.text) }
  ).filter((n) => n.text.length > 0);

  const matchedNeedles = [];
  const matchedPassageIds = new Set();
  let matchedText = "";
  let hasCorrectionNotice = false;

  for (const n of normNeedles) {
    const idx = prose.indexOf(n.text);
    if (idx === -1) continue;
    matchedNeedles.push(n.text);
    if (n.passageId) matchedPassageIds.add(n.passageId);

    const start = Math.max(0, idx - windowChars);
    const end = Math.min(prose.length, idx + n.text.length + windowChars);
    const localWindow = prose.slice(start, end);
    if (!matchedText) {
      const snippetStart = Math.max(0, idx - 60);
      const snippetEnd = Math.min(prose.length, idx + n.text.length + 120);
      matchedText = prose.slice(snippetStart, snippetEnd);
    }
    if (CORRECTION_RE.test(localWindow)) {
      hasCorrectionNotice = true;
    }
  }

  return {
    needlesMatched: matchedPassageIds.size > 0 ? [...matchedPassageIds] : matchedNeedles,
    matchedFragments: matchedNeedles.length,
    matchedText,
    hasCorrectionNotice
  };
}

/** Classify a page's reply capability from its raw HTML and /.well-known/stet-reply.json status. */
export function classifyReplyCapability(html, descriptorStatus = 404, descriptorJson = null) {
  const raw = String(html || "");
  if (descriptorStatus === 200 && descriptorJson?.acceptsReply !== false) {
    return {
      acceptsReply: true,
      replyCapability: "stet-reply",
      capabilityEvidence: "GET /.well-known/stet-reply.json returned 200"
    };
  }
  const suffix = `GET /.well-known/stet-reply.json returned ${descriptorStatus}`;
  if (CORRECTION_POLICY_RE.test(raw)) {
    return {
      acceptsReply: false,
      replyCapability: "correction-policy",
      capabilityEvidence: `page links a published corrections policy; ${suffix}`
    };
  }
  if (COMMENT_FORM_RE.test(raw)) {
    return {
      acceptsReply: false,
      replyCapability: "comment-form",
      capabilityEvidence: `page carries a public comment form; ${suffix}`
    };
  }
  if (CONTACT_RE.test(raw)) {
    return {
      acceptsReply: false,
      replyCapability: "contact-only",
      capabilityEvidence: `page exposes contact or feedback links; ${suffix}`
    };
  }
  return {
    acceptsReply: false,
    replyCapability: "none",
    capabilityEvidence: `no comment form, corrections policy, or contact channel found; ${suffix}`
  };
}

/** Probe <origin>/.well-known/stet-reply.json and classify reply capability. */
export async function probeReplyCapability(origin, html, { fetchImpl = fetch } = {}) {
  const url = `${String(origin).replace(/\/+$/, "")}/.well-known/stet-reply.json`;
  let status = 0;
  let json = null;
  try {
    const res = await fetchImpl(url, { redirect: "follow" });
    status = res.status;
    if (res.ok) {
      try { json = await res.json(); } catch { json = null; }
    }
  } catch (err) {
    return {
      acceptsReply: false,
      replyCapability: classifyReplyCapability(html, 0).replyCapability,
      capabilityEvidence: `descriptor fetch failed (${err?.message || "network error"})`
    };
  }
  return classifyReplyCapability(html, status, json);
}
