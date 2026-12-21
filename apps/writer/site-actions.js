import { Desk } from "./desk.js";

class SiteActions {
  static registerActions(actions) {
    actions.register({
      name: "get_draft",
      description: "Read the draft's sentences, their ids, current version, and the latest slip for each. Call before answering anything about the draft or sealing a sentence.",
      effect: "read",
      inputSchema: {
        type: "object",
        properties: {},
        additionalProperties: false
      },
      execute: async () => Desk.view()
    });

    actions.register({
      name: "prepare_question",
      description: "Return the exact one-sentence question that may be sent to the source for a sentence id. Nothing else may be sent.",
      effect: "read",
      inputSchema: {
        type: "object",
        properties: {
          sentence_id: {
            type: "string",
            description: "The sentence id from website_get_draft (e.g. s1, s2, s3)."
          }
        },
        required: ["sentence_id"],
        additionalProperties: false
      },
      execute: async ({ sentence_id }) => Desk.approveQuestion(sentence_id)
    });

    actions.register({
      name: "settle_sentence",
      description: "Seal the source's stance for one sentence as an append-only W3C Web Annotation slip. Call only after calling website_get_draft in this turn and pass its current version as expectedVersion.",
      effect: "irreversible",
      inputSchema: {
        type: "object",
        properties: {
          sentence_id: {
            type: "string",
            description: "The sentence id from website_get_draft."
          },
          stance: {
            type: "string",
            enum: ["stands", "narrower", "disputes", "cannot_say"],
            description: "The stance the source gave."
          },
          cited: {
            type: "array",
            items: { type: "string" },
            description: "The passage ids the source cited."
          },
          note: {
            type: "string",
            maxLength: 600,
            description: "Short note from the source reply (at most two sentences)."
          },
          expectedVersion: {
            type: "integer",
            minimum: 0,
            description: "The latest version from website_get_draft."
          }
        },
        required: ["sentence_id", "stance", "cited", "expectedVersion"],
        additionalProperties: false
      },
      execute: async ({ sentence_id, stance, cited, note, expectedVersion }) => {
        return Desk.settle({ sentence_id, stance, cited, note, expectedVersion });
      }
    });
  }
}

export const registerActions = SiteActions.registerActions;
