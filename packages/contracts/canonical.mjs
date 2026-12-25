function normaliseNfc(val) {
  if (typeof val === "string") return val.normalize("NFC");
  if (Array.isArray(val)) return val.map(normaliseNfc);
  if (val && typeof val === "object") {
    const out = {};
    for (const k of Object.keys(val)) out[k] = normaliseNfc(val[k]);
    return out;
  }
  return val;
}

function sortKeys(val) {
  if (Array.isArray(val)) return val.map(sortKeys);
  if (val && typeof val === "object") {
    const out = {};
    for (const k of Object.keys(val).sort()) out[k] = sortKeys(val[k]);
    return out;
  }
  return val;
}

export function canonical(obj) {
  return JSON.stringify(sortKeys(normaliseNfc(obj)));
}

export async function sentenceHash(s) {
  const norm = String(s).normalize("NFC").replace(/\s+/g, " ").trim().toLowerCase();
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(norm));
  return "sha256:" + [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export async function objectHash(obj) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(canonical(obj)));
  return "sha256:" + [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
