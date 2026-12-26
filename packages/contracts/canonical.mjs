import { canonical } from "../stet-check/src/slip.js";

export { canonical };

export async function sentenceHash(s) {
  const norm = String(s).normalize("NFC").replace(/\s+/g, " ").trim().toLowerCase();
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(norm));
  return "sha256:" + [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export async function objectHash(obj) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(canonical(obj)));
  return "sha256:" + [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
