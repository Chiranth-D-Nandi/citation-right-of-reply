import { Source } from "./source.js";

const $ = (sel) => document.querySelector(sel);

function esc(s) {
  return String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function render() {
  const rec = Source.record;
  const el = $("#record-view");
  if (!el || !rec) return;

  const badgeCls = rec.status === "retracted" ? "conflict" : rec.status === "corrected" ? "narrower" : "stands";
  const crossrefNote = rec.meta?.crossref?.updatedBy?.length
    ? `Crossref reports ${rec.meta.crossref.updatedBy.length} publisher/retraction update(s) for this DOI.`
    : "No Crossref updates recorded in cached metadata.";

  el.innerHTML = `
    <div class="source-header">
      <div>
        <div class="meta-label">Published source record</div>
        <h2 style="margin:0; font-family:var(--serif); font-size:22px;">${esc(rec.source)}</h2>
        <div class="para-id" style="margin-top:4px;">
          ${esc(rec.meta?.title || "")} · ${esc(rec.meta?.container || "")} (${esc(rec.meta?.published || "")})
        </div>
        ${rec.meta?.doi ? `<div class="para-id">DOI: <a href="${esc(rec.meta.url)}" target="_blank" rel="noopener">${esc(rec.meta.doi)}</a></div>` : ""}
      </div>
      <div style="text-align:right;">
        <span class="badge ${badgeCls}">${esc(rec.status.toUpperCase())}</span>
        <div class="para-id" style="margin-top:4px;">record v${esc(rec.version)}</div>
      </div>
    </div>
    ${rec.notice ? `<div class="banner">${esc(rec.notice)}</div>` : ""}
    <p class="para-id">Design: <strong>${esc(rec.design)}</strong> · Population: <strong>${esc(rec.population)}</strong> · ${esc(crossrefNote)}</p>
    <div class="meta-label">Passages (verbatim)</div>
    <ul class="passage-list">
      ${(rec.passages || []).map((p) => `
        <li class="passage-item ${p.withdrawn ? "withdrawn" : ""}">
          <span class="passage-id">${esc(p.id)}</span>
          “${esc(p.text)}”
          <span class="para-id">(${esc(p.locator || "source")}${p.withdrawn ? ", withdrawn" : ""})</span>
        </li>
      `).join("")}
    </ul>
    <div class="meta-label">What the authors say it does not show</div>
    <ul class="limit-list">
      ${(rec.limits || []).map((l) => `
        <li class="passage-item">
          <span class="passage-id">${esc(l.id)}</span>
          “${esc(l.text)}”
        </li>
      `).join("")}
    </ul>
    <div class="meta-label">Changelog</div>
    <ul class="limit-list">
      ${(rec.changelog || []).map((c) => `
        <li class="para-id">v${esc(c.version)} (${esc(c.date)}): ${esc(c.change)}</li>
      `).join("")}
    </ul>
  `;
}

async function bootRuntime() {
  const status = $("#assistant-status");
  const siteBase = new URL("./", import.meta.url).href;
  try {
    const { boot } = await import("./runtime/index.js");
    const booted = await boot("#agent-app", {
      originUrl: siteBase,
      sandboxWorkerUrl: new URL("runtime/sandbox-worker.js", siteBase).href
    });
    const needsKey = !booted.engine.mockLLM && !booted.engine.publisherFundedLLM && (!booted.engine.byokKey || booted.engine.byokKey === "demo");
    if (status) {
      status.textContent = needsKey
        ? "Demo mode: add your Otari key below to run the live source_desk network."
        : "Source desk assistant connected.";
    }
  } catch (err) {
    if (status) status.textContent = "Assistant runtime unavailable offline. Published record above remains readable.";
    console.warn("Source runtime boot failed:", err);
  }
}

async function main() {
  Source.subscribe(render);
  await Source.load("exaggeration");

  $("#record-switcher")?.addEventListener("change", (e) => {
    Source.load(e.target.value);
  });

  $("#simulate-correction-btn")?.addEventListener("click", () => {
    Source.simulateCorrection();
  });

  $("#reset-record-btn")?.addEventListener("click", () => {
    Source.load($("#record-switcher")?.value || "exaggeration");
  });

  await bootRuntime();
}

main();
