/**
 * Crossref / Crossmark status check.
 * Queries https://api.crossref.org/works/<doi> (no key needed) and inspects
 * update-to entries and type to detect corrections or retractions.
 */
export async function fetchCrossref(doi, { mailto = "stet-check@example.org", fetchImpl = fetch } = {}) {
  const clean = String(doi || "").trim().replace(/^https?:\/\/doi\.org\//i, "");
  if (!clean) throw new Error("DOI is required");
  const url = `https://api.crossref.org/works/${encodeURIComponent(clean)}`;
  const res = await fetchImpl(url, {
    headers: {
      "User-Agent": `stet-check/0.1.0 (mailto:${mailto})`,
      Accept: "application/json"
    }
  });
  if (!res.ok) throw new Error(`Crossref returned HTTP ${res.status} for ${clean}`);
  const data = await res.json();
  const msg = data.message || {};
  const updateTo = Array.isArray(msg["update-to"]) ? msg["update-to"] : [];
  const updatedBy = Array.isArray(msg["updated-by"]) ? msg["updated-by"] : [];
  const isRetracted =
    msg.type === "retraction" ||
    updateTo.some((u) => /retract/i.test(u.type || u.label || "")) ||
    updatedBy.some((u) => /retract/i.test(u.type || u.label || ""));
  const isCorrected =
    !isRetracted &&
    (updateTo.length > 0 || updatedBy.length > 0);

  const dateParts =
    msg.published?.["date-parts"]?.[0] ||
    msg["published-print"]?.["date-parts"]?.[0] ||
    msg["published-online"]?.["date-parts"]?.[0] ||
    msg.issued?.["date-parts"]?.[0] ||
    [];

  return {
    doi: msg.DOI || clean,
    title: Array.isArray(msg.title) ? msg.title[0] : (msg.title || ""),
    container: Array.isArray(msg["container-title"]) ? msg["container-title"][0] : (msg["container-title"] || ""),
    published: dateParts.length ? dateParts.join("-") : "",
    type: msg.type || "",
    authors: Array.isArray(msg.author)
      ? msg.author.map((a) => [a.given, a.family].filter(Boolean).join(" ")).filter(Boolean)
      : [],
    updateTo,
    updatedBy,
    referencedByCount: msg["is-referenced-by-count"] ?? null,
    status: isRetracted ? "retracted" : isCorrected ? "corrected" : "current",
    checkedAt: new Date().toISOString()
  };
}

/** Apply cached Crossref metadata to determine if a record should be flagged as corrected/retracted. */
export function statusFromCrossref(crossrefMeta) {
  if (!crossrefMeta) return "current";
  const updateTo = Array.isArray(crossrefMeta.updateTo) ? crossrefMeta.updateTo : [];
  const updatedBy = Array.isArray(crossrefMeta.updatedBy) ? crossrefMeta.updatedBy : [];
  if (
    crossrefMeta.type === "retraction" ||
    updateTo.some((u) => /retract/i.test(u.type || u.label || "")) ||
    updatedBy.some((u) => /retract/i.test(u.type || u.label || ""))
  ) {
    return "retracted";
  }
  if (updateTo.length > 0 || updatedBy.length > 0) return "corrected";
  return "current";
}
