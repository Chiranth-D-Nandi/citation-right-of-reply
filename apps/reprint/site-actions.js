class SiteActions {
  static registerActions(actions) {
    actions.register({
      name: "read_reprint",
      description: "Read the verbatim reprinted sentence, source URL, fetch date, and omitted correction notice.",
      effect: "read",
      inputSchema: {
        type: "object",
        properties: {},
        additionalProperties: false
      },
      execute: async () => ({
        reprint: true,
        operator: "Stet (not the publisher)",
        sourceUrl: "https://medicalxpress.com/news/2014-12-exaggeration-health-news-academic.html",
        fetchedAt: "2026-12-26T08:05:00.678Z",
        recordId: "sumner-bmj-2014",
        passageId: "p1",
        correctionDoi: "10.1136/bmj.g7666",
        correctionDate: "2014-12-12",
        sentence: ". they found that 40% of press releases contained exaggerated advice, 33% contained exaggerated causal claims, and 36% contained exaggerated inference to humans from animal research, compared with the"
      })
    });

    actions.register({
      name: "verify_receipt",
      description: "Re-verify the stored signed reply slip by id against the allowlisted source origin key.",
      effect: "read",
      inputSchema: {
        type: "object",
        properties: {
          id: { type: "string", minLength: 1, maxLength: 160 }
        },
        required: [],
        additionalProperties: false
      },
      execute: async ({ id } = {}) => {
        try {
          const res = await fetch("./api/verify", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(id ? { id } : {})
          });
          return await res.json();
        } catch (err) {
          return { ok: false, result: "FAIL", reason: err.message };
        }
      }
    });
  }
}

export const registerActions = SiteActions.registerActions;
export default SiteActions;
