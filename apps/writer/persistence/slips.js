// Optional shared slip store adapter — called from site actions and UI only,
// never from agent-manifest.json, *.network.json, links.json, or agent-mcp.json.
import { SUPABASE, enabled } from "../config/optional-supabase.js";

const KEY = "stet.slips.v1";

export const local = {
  all: () => {
    try {
      const parsed = JSON.parse(localStorage.getItem(KEY) || "[]");
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  },
  put: (s) => {
    const a = local.all();
    a.push(s);
    localStorage.setItem(KEY, JSON.stringify(a));
    return a;
  },
  clear: () => {
    localStorage.removeItem(KEY);
  }
};

export async function push(slip, recordSlug) {
  if (!enabled()) return { durable: false, configured: false };
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3000);
    const r = await fetch(`${SUPABASE.url}/rest/v1/slips`, {
      method: "POST",
      signal: controller.signal,
      headers: {
        apikey: SUPABASE.anonKey,
        Authorization: `Bearer ${SUPABASE.anonKey}`,
        "Content-Type": "application/json",
        Prefer: "return=minimal"
      },
      body: JSON.stringify({
        id: `${slip["stet:recordVersion"]}-${slip.target.digest.slice(0, 16)}`,
        record_slug: recordSlug,
        record_version: String(slip["stet:recordVersion"]),
        stance: slip["stet:stance"],
        outcome: slip["stet:outcome"],
        sentence: slip.target.exact,
        cited: slip["stet:passages"],
        issues: slip["stet:issues"],
        note: slip.body?.value ?? null,
        slip,
        digest: slip.target.digest
      })
    });
    clearTimeout(timer);
    return { durable: r.ok, configured: true };
  } catch {
    return { durable: false, configured: true }; // never throw out of an action
  }
}
