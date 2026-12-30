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
    <div class="meta-label">Source passages (demo record; verify quotes against linked DOI)</div>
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

  $("#check-crossref-btn")?.addEventListener("click", async () => {
    const rec = Source.record;
    const doi = rec?.meta?.doi;
    const btn = $("#check-crossref-btn");
    if (!doi || !btn) return;
    btn.disabled = true;
    btn.textContent = "Checking Crossref...";
    try {
      const res = await fetch(`https://api.crossref.org/works/${encodeURIComponent(doi)}`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const msg = (await res.json()).message;
      const updatedBy = msg["updated-by"] || [];
      rec.meta.crossref = {
        checkedAt: new Date().toISOString(),
        updateTo: msg["update-to"] || [],
        updatedBy: updatedBy.map((u) => ({
          DOI: u.DOI || "",
          type: u.type || "",
          label: u.label || u.type || "",
          source: u.source || ""
        })),
        type: msg.type || ""
      };
      Source.emit();
      btn.textContent = `Crossref checked (${updatedBy.length} update${updatedBy.length === 1 ? "" : "s"})`;
    } catch (err) {
      btn.textContent = `Crossref error: ${err.message}`;
    } finally {
      btn.disabled = false;
    }
  });

  $("#relay-reply-btn")?.addEventListener("click", async () => {
    const out = $("#relay-results");
    if (!out) return;
    out.classList.remove("hidden");
    out.textContent = "Signing reply with source origin key...";
    const reprintOrigin = "https://citation-right-of-reply-reprint.vercel.app";
    const t0 = Date.now();
    try {
      const signRes = await fetch("./api/sign", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          recordId: Source.record?.id || "sumner-bmj-2014",
          passageId: "p1",
          stance: "clarify",
          body: `Record v${Source.record?.version ?? 4} (${Source.record?.source || "source record"}): passage p1 reports 40% exaggerated advice in 462 UK university press releases (observational).`
        })
      });
      const signData = await signRes.json();
      if (!signRes.ok || !signData.ok || !signData.reply) {
        out.innerHTML = `<div><strong>Signing refused:</strong> <code>${esc(signData.reason || `HTTP ${signRes.status}`)}</code>. Set <code>STET_SOURCE_PRIVATE_JWK</code> on the source project to enable signing.</div>`;
        return;
      }
      const signedReply = signData.reply;
      const kid = signedReply.signature?.kid || "unknown";
      const sigPrefix = String(signedReply.signature?.sig || "").slice(0, 12);
      out.textContent = `Sealed (${kid}, sig ${sigPrefix}…). Delivering to reprint...`;

      const res = await fetch(`${reprintOrigin}/api/deliver`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          schema: "stet.deliver/1",
          reply: signedReply
        })
      });
      const ms = Date.now() - t0;
      const receipt = await res.json();
      const shortHash = String(receipt.replyHash || signData.replyHash || "").slice(0, 16);
      out.innerHTML = `<div><strong>Sealed reply:</strong> <code>${esc(kid)}</code> · sig <code>${esc(sigPrefix)}…</code> · ${esc(reprintOrigin)} · <strong>${esc(receipt.outcome || receipt.reason || "refused")}</strong> · ${ms}ms · <code>${esc(shortHash)}</code></div>`;
    } catch (err) {
      out.textContent = `No page in the network answered (${err.message}).`;
    }
  });

  $("#simulate-correction-btn")?.addEventListener("click", () => {
    Source.simulateCorrection();
  });

  $("#reset-record-btn")?.addEventListener("click", () => {
    Source.load($("#record-switcher")?.value || "exaggeration");
  });

  await bootRuntime();
  watchExternalArrows(document.querySelector("#agent-app"));
}

function makeExtIcon() {
  const ns = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(ns, "svg");
  svg.setAttribute("class", "icon-ext");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("width", "12");
  svg.setAttribute("height", "12");
  svg.setAttribute("fill", "none");
  svg.setAttribute("stroke", "currentColor");
  svg.setAttribute("stroke-width", "1.8");
  svg.setAttribute("stroke-linecap", "round");
  svg.setAttribute("stroke-linejoin", "round");
  svg.setAttribute("aria-hidden", "true");
  svg.setAttribute("focusable", "false");
  svg.style.verticalAlign = "-1px";
  svg.style.marginLeft = "3px";
  svg.style.flex = "none";
  svg.style.opacity = "0.75";
  for (const d of ["M14 4h6v6", "M20 4 11 13", "M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"]) {
    const p = document.createElementNS(ns, "path");
    p.setAttribute("d", d);
    svg.appendChild(p);
  }
  return svg;
}

function replaceExtArrows(root) {
  if (!root) return;
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const nodes = [];
  let n;
  while ((n = walker.nextNode())) {
    if (n.nodeValue && n.nodeValue.includes("↗")) nodes.push(n);
  }
  for (const node of nodes) {
    const parts = node.nodeValue.split(/\s*↗/g);
    const frag = document.createDocumentFragment();
    parts.forEach((part, idx) => {
      if (part) frag.appendChild(document.createTextNode(part));
      if (idx < parts.length - 1) frag.appendChild(makeExtIcon());
    });
    node.parentNode?.replaceChild(frag, node);
  }
}

function watchExternalArrows(root) {
  if (!root) return;
  replaceExtArrows(root);
  const obs = new MutationObserver(() => replaceExtArrows(root));
  obs.observe(root, { childList: true, subtree: true, characterData: true });
}

main();
