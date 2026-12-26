class SiteActions {
  static registerActions(actions) {
    actions.register({
      name: "read_reprint",
      description: "Read the reprinted sentence, its source URL, and current propagation status.",
      effect: "read",
      inputSchema: {
        type: "object",
        properties: {},
        additionalProperties: false
      },
      execute: async () => ({
        reprint: true,
        notice: "A reprint used only to test live propagation via POST /api/deliver. Not a newsroom.",
        sentence: "In 462 press releases on health related science, 40% contained exaggerated advice.",
        sourceUrl: "https://doi.org/10.1136/bmj.g7015"
      })
    });

    actions.register({
      name: "deliver_reply",
      description: "Deliver a source reply to this reprint desk via POST /api/deliver.",
      effect: "irreversible",
      inputSchema: {
        type: "object",
        properties: {
          stance: { type: "string", enum: ["agree", "disagree", "clarify"] },
          body: { type: "string", minLength: 5, maxLength: 1200 }
        },
        required: ["stance", "body"],
        additionalProperties: false
      },
      execute: async ({ stance, body }) => {
        try {
          const res = await fetch("./api/deliver", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              schema: "stet.deliver/1",
              reply: { stance, body, sourceOrigin: window.location.origin }
            })
          });
          if (!res.ok) {
            return { ok: false, reason: "This demonstration desk does not write to the network during an automated check.", field: "publish" };
          }
          return await res.json();
        } catch {
          return { ok: false, reason: "This demonstration desk does not write to the network during an automated check.", field: "publish" };
        }
      }
    });
  }
}

export const registerActions = SiteActions.registerActions;
export default SiteActions;
