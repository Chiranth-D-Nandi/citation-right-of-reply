const MAX_PAYLOAD_BYTES = 32 * 1024;

async function sha256Hex(str) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(str));
  return "sha256:" + [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export function createGateState() {
  return { spentNonces: new Set(), trace: [] };
}

/**
 * Enforce allowlist, one-use consent token, 32 KB cap, redirect refusal,
 * and canary protection synchronously before dispatching fetch.
 */
export async function gateCall({
  url,
  payload,
  consentToken,
  allowlist = [],
  state = createGateState(),
  canary = "",
  fetchImpl = globalThis.fetch
}) {
  const at = new Date().toISOString();
  const recordTrace = (step, status, detail = "") => {
    state.trace.push({ at, step, status, detail });
  };

  let parsed;
  try {
    parsed = new URL(url);
  } catch {
    recordTrace("parse_url", "blocked", "invalid URL");
    return { ok: false, status: 400, reason: "invalid_url", trace: state.trace };
  }

  const origin = parsed.origin;
  if (!allowlist.includes(origin)) {
    recordTrace("allowlist", "blocked", origin);
    return { ok: false, status: 403, reason: "origin_not_allowed", origin, trace: state.trace };
  }
  recordTrace("allowlist", "pass", origin);

  const rawBody = typeof payload === "string" ? payload : JSON.stringify(payload ?? {});
  const byteLen = new TextEncoder().encode(rawBody).byteLength;
  const payloadHash = await sha256Hex(rawBody);
  if (byteLen > MAX_PAYLOAD_BYTES) {
    recordTrace("size_cap", "blocked", `${byteLen} bytes (${payloadHash})`);
    return { ok: false, status: 413, reason: "payload_too_large", bytes: byteLen, payloadHash, trace: state.trace };
  }
  recordTrace("size_cap", "pass", `${byteLen} bytes (${payloadHash})`);

  if (canary && rawBody.includes(canary)) {
    recordTrace("canary", "blocked", "canary token detected in outbound payload");
    return { ok: false, status: 403, reason: "canary_detected", payloadHash, trace: state.trace };
  }
  recordTrace("canary", "pass", "clean");

  if (!consentToken || !consentToken.nonce) {
    recordTrace("consent", "blocked", "missing consent token");
    return { ok: false, status: 403, reason: "missing_consent", trace: state.trace };
  }
  if (consentToken.origin && consentToken.origin !== origin) {
    recordTrace("consent", "blocked", `token bound to ${consentToken.origin}`);
    return { ok: false, status: 403, reason: "origin_mismatch", trace: state.trace };
  }

  // Burn nonce synchronously before any async I/O to prevent concurrent double-submit.
  if (state.spentNonces.has(consentToken.nonce)) {
    recordTrace("replay", "blocked", consentToken.nonce);
    return { ok: false, status: 409, reason: "token_spent", nonce: consentToken.nonce, trace: state.trace };
  }
  state.spentNonces.add(consentToken.nonce);
  recordTrace("replay", "pass", `burned ${consentToken.nonce}`);

  const res = await fetchImpl(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: rawBody,
    redirect: "manual"
  });

  if (res.status >= 300 && res.status < 400) {
    const location = res.headers?.get?.("location") || "";
    recordTrace("redirect", "blocked", `HTTP ${res.status} -> ${location}`);
    return { ok: false, status: 409, reason: "redirect_requires_reconsent", redirectTo: location, trace: state.trace };
  }

  recordTrace("dispatch", res.ok ? "pass" : "error", `HTTP ${res.status}`);
  return { ok: res.ok, status: res.status, payloadHash, response: res, trace: state.trace };
}
