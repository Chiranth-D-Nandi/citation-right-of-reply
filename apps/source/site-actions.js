import { Source } from "./source.js";

class SourceActions {
  static registerActions(actions) {
    actions.register({
      name: "find_passages",
      description: "Search this study's published (non-withdrawn) passages and return matching passage ids, verbatim text, record version, and status.",
      effect: "read",
      inputSchema: {
        type: "object",
        properties: {
          query: {
            type: "string",
            description: "The sentence or keywords to look up in the published record."
          }
        },
        additionalProperties: false
      },
      execute: async ({ query }) => Source.findPassages(query)
    });

    actions.register({
      name: "get_limits",
      description: "Return the authors' own statements of what this study does not show, plus its design, population, version, and status.",
      effect: "read",
      inputSchema: {
        type: "object",
        properties: {},
        additionalProperties: false
      },
      execute: async () => Source.getLimits()
    });
  }
}

export const registerActions = SourceActions.registerActions;
