import { verifyReply } from "./stet-check/attest.js";

const $ = (s) => document.querySelector(s);
let originalSlip = null;
let lastSlip = null;
let keyDoc = null;

function show(msg) {
  const el = $("#proof-output");
  if (!el) return;
  el.classList.remove("hidden");
  el.textContent = msg;
}

$("#proof-sign-btn")?.addEventListener("click", async () => {
  show("Signing via POST /api/sign...");
  try {
    const res = await fetch("./api/sign", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        recordId: "sumner-bmj-2014",
        passageId: "p1",
        stance: "clarify",
        body: "Judge proof strip reply citing passage p1 (40% exaggerated advice in 462 press releases)."
      })
    });
    const data = await res.json();
    if (!res.ok || !data?.slip) {
      show(`SIGN REFUSED: HTTP ${res.status} (${data?.reason || "unknown"})`);
      return;
    }
    originalSlip = structuredClone(data.slip);
    lastSlip = structuredClone(data.slip);
    const kRes = await fetch("./.well-known/stet-key.json", { cache: "no-store" });
    keyDoc = kRes.ok ? await kRes.json() : null;
    show(`SIGNED OK · kid=${data.kid || data.slip.signature?.kid} · sig=${String(data.slip.signature?.sig || "").slice(0, 16)}...`);
  } catch (err) {
    show(`SIGN ERROR: ${err.message}`);
  }
});

$("#proof-verify-btn")?.addEventListener("click", async () => {
  if (!lastSlip || !keyDoc) {
    show("Click Sign first to mint a slip and fetch /.well-known/stet-key.json.");
    return;
  }
  const res = await verifyReply(lastSlip, keyDoc, { domain: "stet.reply/1", allowRetired: true });
  show(res.ok
    ? `VERIFY PASS · kid=${res.kid} · bytesChecked=${res.bytesChecked}`
    : `VERIFY FAIL · reason=${res.reason}`);
});

$("#proof-tamper-btn")?.addEventListener("click", async () => {
  if (!originalSlip || !keyDoc) {
    show("Click Sign first.");
    return;
  }
  lastSlip = { ...structuredClone(originalSlip), body: `${originalSlip.body} [TAMPERED]` };
  const res = await verifyReply(lastSlip, keyDoc, { domain: "stet.reply/1", allowRetired: true });
  $("#proof-restore-btn")?.classList.remove("hidden");
  show(`TAMPER CHECK -> ${res.ok ? "PASS (UNEXPECTED)" : `FAIL (reason=${res.reason})`}`);
});

$("#proof-restore-btn")?.addEventListener("click", () => {
  if (!originalSlip) return;
  lastSlip = structuredClone(originalSlip);
  $("#proof-restore-btn")?.classList.add("hidden");
  show("Original unmodified slip restored. Click Verify to confirm PASS again.");
});

$("#proof-refuse-btn")?.addEventListener("click", async () => {
  show("Sending invalid stance to POST /api/sign (must refuse with 4xx)...");
  try {
    const res = await fetch("./api/sign", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        recordId: "sumner-bmj-2014",
        passageId: "p1",
        stance: "not_a_real_stance",
        body: "Refusal check payload."
      })
    });
    const data = await res.json().catch(() => ({}));
    show(`REFUSE CHECK -> HTTP ${res.status} (${data?.reason || "unknown"})`);
  } catch (err) {
    show(`REFUSE CHECK ERROR: ${err.message}`);
  }
});
