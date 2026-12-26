class SiteActions {
  static registerActions(actions) {
    actions.register({
      name: "lookup_doi",
      description: "Look up a DOI in Crossref updated-by metadata for retraction notices.",
      effect: "read",
      inputSchema: {
        type: "object",
        properties: {
          doi: {
            type: "string",
            description: "The DOI to look up (e.g. 10.1038/s41586-020-2801-z)."
          }
        },
        required: ["doi"],
        additionalProperties: false
      },
      execute: async ({ doi = "" }) => {
        const clean = String(doi || "").trim();
        if (!clean) return { ok: false, reason: "missing doi" };
        const res = await fetch(`https://api.crossref.org/works/${encodeURIComponent(clean)}`);
        if (!res.ok) return { ok: false, reason: `HTTP ${res.status}` };
        const msg = (await res.json()).message;
        const retractions = (msg["updated-by"] || []).filter((u) => String(u.type).toLowerCase() === "retraction");
        return { ok: true, doi: msg.DOI, retracted: retractions.length > 0, retractions };
      }
    });
  }
}

export const registerActions = SiteActions.registerActions;
export default SiteActions;
