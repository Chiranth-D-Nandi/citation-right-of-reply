// Origin B read-only record bridge shared only with the configured writer origin.
const CALLERS = ["https://citation-right-of-reply-writer.vercel.app"];

async function loadRecord() {
  const res = await fetch(new URL("../record.json", import.meta.url), { cache: "no-store" });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

export function registerBridgeActions(actions) {
  actions.register({
    name: "find_passages",
    description: "Read published (non-withdrawn) passages from this demonstration source record.",
    effect: "read",
    callers: CALLERS,
    inputSchema: { type: "object", properties: { query: { type: "string" } }, additionalProperties: false },
    execute: async () => {
      const rec = await loadRecord();
      return { ok: true, version: rec.version, status: rec.status, passages: (rec.passages || []).filter((p) => !p.withdrawn) };
    }
  });
  actions.register({
    name: "get_limits",
    description: "Read the authors' stated limitations from this demonstration source record.",
    effect: "read",
    callers: CALLERS,
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
    execute: async () => {
      const rec = await loadRecord();
      return { ok: true, version: rec.version, status: rec.status, design: rec.design, population: rec.population, limits: rec.limits || [] };
    }
  });
}
