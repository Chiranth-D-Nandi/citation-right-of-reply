export async function lookup_doi({ doi = "" } = {}) {
  const clean = String(doi || "").trim();
  if (!clean) return { ok: false, reason: "missing doi" };
  const res = await fetch(`https://api.crossref.org/works/${encodeURIComponent(clean)}`);
  if (!res.ok) return { ok: false, reason: `HTTP ${res.status}` };
  const msg = (await res.json()).message;
  const retractions = (msg["updated-by"] || []).filter((u) => String(u.type).toLowerCase() === "retraction");
  return { ok: true, doi: msg.DOI, retracted: retractions.length > 0, retractions };
}
