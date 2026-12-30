/**
 * Retraction and correction oracle (K4): checks OpenAlex and Crossref.
 * Intended for build-time / server-side use only (never called from browser).
 */

const CACHE_TTL_MS = 24 * 60 * 60 * 1000;
const memCache = new Map();

export async function lookupDoiStatus(doi, { fetchImpl = globalThis.fetch, now = Date.now() } = {}) {
  const clean = String(doi || "").replace(/^doi:/i, "").trim();
  if (!clean) {
    return { retracted: false, kind: null, source: null, checkedAt: new Date(now).toISOString() };
  }

  const cached = memCache.get(clean);
  if (cached && cached.expiresAt > now) {
    return cached.value;
  }

  const checkedAt = new Date(now).toISOString();
  let result = { retracted: false, kind: null, source: null, checkedAt };

  try {
    const oaRes = await fetchImpl(`https://api.openalex.org/works/doi:${encodeURIComponent(clean)}`);
    if (oaRes.ok) {
      const oa = await oaRes.json();
      if (oa?.is_retracted === true) {
        result = { retracted: true, kind: "retraction", source: "openalex", checkedAt };
        memCache.set(clean, { value: result, expiresAt: now + CACHE_TTL_MS });
        return result;
      }
      result.source = "openalex";
    }
  } catch {
    // Fall through to Crossref.
  }

  try {
    const crRes = await fetchImpl(`https://api.crossref.org/works/${encodeURIComponent(clean)}`);
    if (crRes.ok) {
      const cr = await crRes.json();
      const updates = Array.isArray(cr?.message?.["updated-by"]) ? cr.message["updated-by"] : [];
      const types = updates.map((u) => String(u.type || u.label || "").toLowerCase());
      if (types.some((t) => t.includes("retract"))) {
        result = { retracted: true, kind: "retraction", source: "crossref", checkedAt };
      } else if (types.some((t) => t.includes("concern"))) {
        result = { retracted: false, kind: "concern", source: "crossref", checkedAt };
      } else if (types.some((t) => t.includes("correct") || t.includes("errat"))) {
        result = { retracted: false, kind: "correction", source: "crossref", checkedAt };
      } else if (!result.source) {
        result.source = "crossref";
      }
    }
  } catch {
    // Leave best-known result.
  }

  memCache.set(clean, { value: result, expiresAt: now + CACHE_TTL_MS });
  return result;
}
