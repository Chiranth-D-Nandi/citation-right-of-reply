import { renderTokenDiff } from "./diff.js";

const $ = (sel) => document.querySelector(sel);

async function signWithStance(stance) {
  const recordId = ($("#composer-record-id")?.value || "").trim();
  const passageId = ($("#composer-passage-id")?.value || "").trim();
  const body = $("#composer-body")?.value || "";
  const statusEl = $("#composer-status");
  const outEl = $("#composer-output");
  const fallbackRow = $("#composer-fallback-row");

  if (!statusEl || !outEl) return;
  statusEl.classList.remove("hidden");
  outEl.classList.add("hidden");
  fallbackRow?.classList.add("hidden");

  if (!body.trim()) {
    statusEl.textContent = "Enter reply text before signing.";
    return;
  }

  const buttons = document.querySelectorAll("[data-sign-stance]");
  buttons.forEach((b) => { b.disabled = true; });
  statusEl.textContent = `Signing (${stance}) via POST /api/sign...`;

  try {
    const res = await fetch("./api/sign", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ recordId, passageId, stance, body })
    });
    const data = await res.json().catch(() => ({}));
    if (res.status === 503 && data?.reason === "stet_signing_unconfigured") {
      statusEl.textContent = "This origin cannot sign right now (stet_signing_unconfigured). Copy your unsigned text below.";
      outEl.textContent = JSON.stringify({ recordId, passageId, stance, body }, null, 2);
      outEl.classList.remove("hidden");
      fallbackRow?.classList.remove("hidden");
      return;
    }
    if (!res.ok || !data?.ok || !data?.slip) {
      statusEl.textContent = `Signing refused (${data?.reason || `HTTP ${res.status}`}).`;
      return;
    }
    statusEl.innerHTML = renderTokenDiff(
      `Record ${recordId} / ${passageId}`,
      body
    ) + `<div class="para-id" style="margin-top:6px;">Signed with <code>kid=${data.kid || data.slip.signature?.kid || "unknown"}</code> (stance=${stance}${data.slip.stanceAsSent && data.slip.stanceAsSent !== stance ? `, sent=${data.slip.stanceAsSent}` : ""}).</div>`;
    outEl.textContent = JSON.stringify(data.slip, null, 2);
    outEl.classList.remove("hidden");
  } catch (err) {
    statusEl.textContent = `Signing unavailable (${err.message}). Copy your unsigned text below.`;
    outEl.textContent = JSON.stringify({ recordId, passageId, stance, body }, null, 2);
    outEl.classList.remove("hidden");
    fallbackRow?.classList.remove("hidden");
  } finally {
    buttons.forEach((b) => { b.disabled = false; });
  }
}

document.querySelectorAll("[data-sign-stance]").forEach((btn) => {
  btn.addEventListener("click", () => {
    signWithStance(btn.getAttribute("data-sign-stance"));
  });
});

$("#composer-copy-unsigned-btn")?.addEventListener("click", async () => {
  const body = $("#composer-body")?.value || "";
  const statusEl = $("#composer-status");
  try {
    await navigator.clipboard.writeText(body);
    if (statusEl) statusEl.textContent = "Copied unsigned text to clipboard.";
  } catch {
    if (statusEl) statusEl.textContent = "Clipboard unavailable; copy manually from the box above.";
  }
});
