export async function verifyInBrowser(slip, keyDocOrJwk, { domain = "stet.reply/1" } = {}) {
  try {
    const sig = slip?.signature;
    if (!sig?.sig || sig.alg !== "Ed25519") return { ok: false, reason: "missing_signature" };
    const jwk = keyDocOrJwk?.jwk || keyDocOrJwk;
    if (!jwk?.x || jwk.kty !== "OKP" || jwk.crv !== "Ed25519") return { ok: false, reason: "unknown_key" };

    const canonical = (val) => {
      if (val === null || val === undefined) return "null";
      if (typeof val === "boolean") return val ? "true" : "false";
      if (typeof val === "number") return Object.is(val, -0) ? "0" : String(val);
      if (typeof val === "string") return JSON.stringify(val.normalize("NFC"));
      if (Array.isArray(val)) return "[" + val.map((x) => (x === undefined ? "null" : canonical(x))).join(",") + "]";
      const keys = Object.keys(val).filter((k) => val[k] !== undefined).sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
      return "{" + keys.map((k) => `${JSON.stringify(k.normalize("NFC"))}:${canonical(val[k])}`).join(",") + "}";
    };

    const unsigned = { ...slip };
    delete unsigned.signature;
    const data = new TextEncoder().encode(`${domain}\n${canonical(unsigned)}`);
    const b64 = String(sig.sig).replace(/-/g, "+").replace(/_/g, "/");
    const pad = b64 + "=".repeat((4 - (b64.length % 4)) % 4);
    const bin = atob(pad);
    const sigBytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) sigBytes[i] = bin.charCodeAt(i);
    const key = await crypto.subtle.importKey("jwk", jwk, { name: "Ed25519" }, false, ["verify"]);
    const ok = await crypto.subtle.verify({ name: "Ed25519" }, key, sigBytes, data);
    return ok ? { ok: true, reason: "verified", kid: sig.kid || null } : { ok: false, reason: "tampered" };
  } catch {
    return { ok: false, reason: "tampered" };
  }
}

if (typeof HTMLElement !== "undefined" && typeof customElements !== "undefined" && !customElements.get("stet-slip")) {
  class StetSlipElement extends HTMLElement {
    async connectedCallback() {
      const src = this.getAttribute("src");
      const keyUrl = this.getAttribute("key");
      if (!src) return;
      try {
        const slip = await (await fetch(src)).json();
        const keyDoc = keyUrl ? await (await fetch(keyUrl)).json() : null;
        const result = keyDoc ? await verifyInBrowser(slip, keyDoc) : { ok: false, reason: "no_key" };
        this.innerHTML = `<div style="border:1px solid #d9d2c3;padding:12px;border-radius:3px;font-family:system-ui,sans-serif;">
          <strong>${String(slip.stance || "reply").toUpperCase()}</strong>
          <span>${result.ok ? "VERIFIED" : `UNVERIFIED (${result.reason})`}</span>
          <p>${String(slip.body || "").replace(/</g, "&lt;")}</p>
        </div>`;
      } catch (err) {
        this.textContent = `Could not verify slip: ${err.message}`;
      }
    }
  }
  customElements.define("stet-slip", StetSlipElement);
}
