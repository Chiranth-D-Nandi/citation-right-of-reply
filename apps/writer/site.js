import { Desk } from "./desk.js";

const $ = (sel) => document.querySelector(sel);

const ISSUE_GLOSS = {
  unknown_passage: "The reply cites a passage the source has not published.",
  quote_not_found: "A quoted phrase does not appear verbatim in the published record.",
  number_not_found: "A number in the sentence is not in the cited passage.",
  causal_claim: "The study is observational; the sentence uses causal wording without a hedge.",
  population_missing: "The sentence omits the study population.",
  retracted: "The cited record has been retracted."
};

const STANCE_LABELS = {
  stands: "STANDS : source supports the sentence and cited passages pass checks",
  narrower: "NARROWER : deterministic checks or source narrowed the claim",
  disputed: "DISPUTED : source disputes the sentence",
  disputes: "DISPUTES : source disputes the sentence",
  cannot_say: "CANNOT SAY : source did not take a stance",
  conflict: "CONFLICT : hard mismatch (missing quote, unknown passage, or retracted record)",
  no_reply: "NO REPLY : source did not answer; never counts as approval",
  pending: "UNCHECKED : ask the source to check this sentence"
};

function esc(s) {
  return String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function showError(msg) {
  const el = $("#error-banner");
  if (!el) return;
  if (!msg) {
    el.classList.add("hidden");
    el.textContent = "";
    return;
  }
  el.textContent = msg;
  el.classList.remove("hidden");
}

let freshReplyId = null;
let freshReplyTimer = null;
let replyToastTimer = null;

function highlightFreshReply(sentenceId, stance, out) {
  freshReplyId = sentenceId;
  if (freshReplyTimer) clearTimeout(freshReplyTimer);
  freshReplyTimer = setTimeout(() => {
    freshReplyId = null;
    document.querySelectorAll(".reply-box.fresh").forEach((el) => el.classList.remove("fresh"));
    document.querySelectorAll(".new-reply-pill").forEach((el) => el.remove());
  }, 60_000);

  render();

  const card = document.querySelector(`[data-select='${sentenceId}'] .reply-box`) || document.querySelector(`[data-select='${sentenceId}']`);
  if (card) {
    card.scrollIntoView({ behavior: "smooth", block: "center" });
  }

  let toast = document.getElementById("reply-toast");
  if (!toast) {
    toast = document.createElement("div");
    toast.id = "reply-toast";
    toast.className = "reply-toast";
    toast.setAttribute("role", "status");
    toast.setAttribute("aria-live", "polite");
    document.body.appendChild(toast);
  }
  toast.innerHTML = `
    <div class="reply-toast-head">
      <strong>New reply for ${esc(sentenceId)}</strong>
      <button type="button" class="ghost" id="reply-toast-close" aria-label="Dismiss notification" style="min-height:26px; padding:2px 8px;">×</button>
    </div>
    <div>Source: <strong>${esc(String(stance || "").toUpperCase())}</strong> · Outcome: <strong>${esc(String(out || "").toUpperCase())}</strong></div>
    <div class="reply-toast-actions">
      <button type="button" class="primary" id="reply-toast-jump" style="min-height:32px; padding:4px 10px; font-size:13px;">Jump to reply</button>
    </div>
  `;
  toast.classList.remove("hidden");
  toast.querySelector("#reply-toast-close")?.addEventListener("click", () => toast.classList.add("hidden"));
  toast.querySelector("#reply-toast-jump")?.addEventListener("click", () => {
    const target = document.querySelector(`[data-select='${sentenceId}'] .reply-box`) || document.querySelector(`[data-select='${sentenceId}']`);
    if (target) target.scrollIntoView({ behavior: "smooth", block: "center" });
  });

  if (replyToastTimer) clearTimeout(replyToastTimer);
  replyToastTimer = setTimeout(() => toast.classList.add("hidden"), 60_000);
}

function showQuiet(msg) {
  const el = $("#quiet-banner");
  if (!el) return;
  if (!msg) {
    el.classList.add("hidden");
    el.textContent = "";
    return;
  }
  el.textContent = msg;
  el.classList.remove("hidden");
}

/** Load bundled source policy (zero pre-consent peer network calls; keeps Stage-1 P5 PASS). */
async function loadPolicyLine() {
  try {
    const res = await fetch("./records/stet-policy.json", { cache: "no-store" });
    if (!res.ok) {
      return `Warning: source terms could not be loaded (HTTP ${res.status}).`;
    }
    const p = await res.json();
    const parts = [];
    if (p.oneQuestionPerSentence) parts.push("one question per sentence");
    if (p.maxQuoteChars) parts.push(`quotes up to ${p.maxQuoteChars} chars`);
    if (p.retainDays) parts.push(`retains ≤${p.retainDays} days`);
    if (p.allowPublicSlip) parts.push("allows public slip");
    if (p.noVeto) parts.push("no veto");
    const stamp = `${p.updatedAt ? `as published ${p.updatedAt}` : "undated"}${p.protocol ? `, ${p.protocol}` : ""}`;
    return parts.length ? `Source terms (${stamp}): ${parts.join(" · ")}.` : `Source terms (${stamp}).`;
  } catch (err) {
    return `Warning: source terms unavailable (${err.message || "fetch error"}).`;
  }
}

/** Accessible keyboard-reachable Consent Card : shows the FULL sentence, origin, purpose, policy terms, and one-use warning. */
function openConsentDialog({ label, origin, purpose, sentence, policyLine, warning, onApprove }) {
  return new Promise((resolve) => {
    const overlay = document.createElement("div");
    overlay.className = "overlay";
    overlay.setAttribute("role", "dialog");
    overlay.setAttribute("aria-modal", "true");
    overlay.setAttribute("aria-labelledby", "consent-title");

    overlay.innerHTML = `
      <div class="dialog-card" tabindex="-1">
        <h3 id="consent-title">Send one sentence to ${esc(label)}?</h3>
        <p class="meta-label">To: ${esc(label)} · ${esc(origin)}</p>
        <p>${esc(purpose)}</p>
        <div class="dialog-quote">${esc(sentence)}</div>
        ${policyLine ? `<p class="para-id">${esc(policyLine)}</p>` : ""}
        <p class="dialog-warn">${esc(warning)}</p>
        <div class="btn-row">
          <button type="button" class="primary" id="consent-send">Send once</button>
          <button type="button" id="consent-cancel">Cancel</button>
        </div>
      </div>
    `;

    const cleanup = (result) => {
      document.removeEventListener("keydown", onKey);
      overlay.remove();
      resolve(result);
    };

    const onKey = (e) => {
      if (e.key === "Escape") cleanup("decline");
    };
    document.addEventListener("keydown", onKey);

    overlay.querySelector("#consent-send").addEventListener("click", () => {
      try {
        if (onApprove) onApprove();
        cleanup("allow");
      } catch (err) {
        showError(err.message || String(err));
        cleanup("decline");
      }
    });
    overlay.querySelector("#consent-cancel").addEventListener("click", () => cleanup("decline"));

    document.body.appendChild(overlay);
    overlay.querySelector("#consent-send").focus();
  });
}

/** Accessible irreversible confirmation dialog showing destination + exact arguments. */
function openSealDialog({ title, destination, argsObj }) {
  return new Promise((resolve) => {
    const overlay = document.createElement("div");
    overlay.className = "overlay";
    overlay.setAttribute("role", "dialog");
    overlay.setAttribute("aria-modal", "true");
    overlay.setAttribute("aria-labelledby", "seal-title");

    overlay.innerHTML = `
      <div class="dialog-card" tabindex="-1">
        <h3 id="seal-title">${esc(title)}</h3>
        <p><strong>Destination:</strong> ${esc(destination)}</p>
        <p class="meta-label">Exact arguments</p>
        <pre class="dialog-args">${esc(JSON.stringify(argsObj, null, 2))}</pre>
        <p class="dialog-warn">Sealing writes an append-only W3C Web Annotation slip with a SHA-256 digest and record version. It cannot be undone.</p>
        <div class="btn-row">
          <button type="button" class="primary" id="seal-confirm">Seal slip</button>
          <button type="button" id="seal-cancel">Cancel</button>
        </div>
      </div>
    `;

    const cleanup = (result) => {
      document.removeEventListener("keydown", onKey);
      overlay.remove();
      resolve(result);
    };
    const onKey = (e) => {
      if (e.key === "Escape") cleanup(false);
    };
    document.addEventListener("keydown", onKey);

    overlay.querySelector("#seal-confirm").addEventListener("click", () => cleanup(true));
    overlay.querySelector("#seal-cancel").addEventListener("click", () => cleanup(false));
    document.body.appendChild(overlay);
    overlay.querySelector("#seal-confirm").focus();
  });
}

function renderBadge(code) {
  const cls = code || "pending";
  const text = (code || "pending").replace("_", " ").toUpperCase();
  const label = STANCE_LABELS[code] || text;
  return `<span class="badge ${esc(cls)}" aria-label="${esc(label)}">${esc(text)}</span>`;
}

function render() {
  const listEl = $("#sentence-list");
  const sourceEl = $("#source-panel");
  const watchEl = $("#correction-watch");
  const peerLink = $("#open-source-link");
  const peerFrame = $("#peer-iframe");

  if (peerLink) peerLink.href = `${Desk.peerOrigin}/`;

  // Correction Watch banner
  const staleList = Desk.staleSlips();
  if (watchEl) {
    if (staleList.length > 0 && Desk.record) {
      const items = staleList.map(({ slip, now }) => {
        const was = slip["stet:outcome"] || slip["stet:stance"];
        const nowOutcome = now.issues.length
          ? (now.issues.some((i) => ["quote_not_found", "retracted", "unknown_passage"].includes(i.code)) ? "conflict" : "narrower")
          : slip["stet:stance"];
        return `<div><strong>${esc(slip["stet:recordVersion"])} → v${esc(Desk.record.version)}</strong> · was: <code>${esc(was)}</code> / now: <code>${esc(nowOutcome)}</code></div>`;
      }).join("");
      watchEl.innerHTML = `
        <div>
          <strong>Correction Watch ×${staleList.length}</strong>: this draft has slips pinned to an older record version.
          ${items}
        </div>
        <button type="button" id="watch-ask-again">Ask again</button>
      `;
      watchEl.classList.remove("hidden");
      watchEl.querySelector("#watch-ask-again")?.addEventListener("click", () => {
        const firstStale = staleList[0]?.slip?.target?.exact;
        const match = Desk.sentences.find((s) => s.text === firstStale);
        if (match) Desk.select(match.id);
        handleAsk(Desk.selectedId);
      });
    } else {
      const superseded = (Desk.record?.passages || []).filter((p) => Boolean(p.validTo));
      const supersededMap = new Map(superseded.map((p) => [p.id, String(p.validTo).slice(0, 10)]));
      const affected = supersededMap.size
        ? Desk.sentences.map((s) => {
            const cited = Desk.pendingReplies.get(s.id)?.cited || Desk.latestSlipFor(s.text)?.["stet:passages"] || s.demoReply?.cited || [];
            const dates = cited.map((id) => supersededMap.get(id)).filter(Boolean).sort();
            return dates.length ? { id: s.id, date: dates[0] } : null;
          }).filter(Boolean)
        : [];
      if (affected.length > 0) {
        const earliest = affected.map((a) => a.date).sort()[0];
        const links = affected.map((a) => `<a href="#sentence-${esc(a.id)}" data-jump-sentence="${esc(a.id)}">${esc(a.id)}</a>`).join(", ");
        watchEl.innerHTML = `<div><strong>Correction Propagation:</strong> ${affected.length} drafted sentence${affected.length === 1 ? "" : "s"} rest on a passage superseded ${esc(earliest)} (${links}).</div>`;
        watchEl.classList.remove("hidden");
        watchEl.querySelectorAll("[data-jump-sentence]").forEach((a) => {
          a.addEventListener("click", (e) => {
            e.preventDefault();
            Desk.select(a.getAttribute("data-jump-sentence"));
          });
        });
      } else {
        watchEl.classList.add("hidden");
        watchEl.innerHTML = "";
      }
    }
  }

  // Draft sentences
  if (listEl) {
    listEl.innerHTML = Desk.sentences.map((s) => {
      const isSelected = s.id === Desk.selectedId;
      const latest = Desk.latestSlipFor(s.text);
      const pending = Desk.pendingReplies.get(s.id);
      const activeOutcome = pending ? pending.outcome : (latest ? latest["stet:outcome"] : "pending");
      const citedList = pending ? pending.cited : (latest ? latest["stet:passages"] : []);
      const noteText = pending ? pending.note : (latest ? latest.body?.value : "");

      const sealDisabled = !pending || pending.peerOffline || pending.outcome === "no_reply";
      const slipFooter = latest ? `
        <div class="slip-footer">
          <div class="slip-meta-line">
            slip pinned · record v${esc(latest["stet:recordVersion"])} · ${esc((latest.target?.digest || "").slice(0, 18))}…
          </div>
          <div class="btn-row">
            <button type="button" class="ghost" data-copy-slip="${esc(s.id)}">Copy JSON</button>
            <button type="button" class="ghost" data-download-slip="${esc(s.id)}">Download</button>
            <button type="button" class="ghost" data-verify-slip="${esc(s.id)}">Verify</button>
          </div>
        </div>
      ` : "";

      const replyLabels = {
        live: "Reply from the source desk, live (publisher-funded)",
        live_guard: "Reply from the source desk, live (quotation guard applied)",
        budget_fallback: "Recorded example, the demo budget for this hour is spent",
        provider_limited: "Model provider rate-limited this request, showing a recorded example",
        proxy_error: "Recorded example reply (demo mode, where the source agent was not run)",
        demo: "Recorded example reply (demo mode, where the source agent was not run)"
      };
      const replyLabel = replyLabels[pending?.sourceMode || "demo"] || replyLabels.demo;

      return `
        <article class="sentence-card ${isSelected ? "selected" : ""}" data-select="${esc(s.id)}" tabindex="0">
          <div class="sentence-meta">
            <span class="para-id">${esc(s.paragraph)} · ${esc(s.id)}</span>
            <span aria-live="polite">${renderBadge(activeOutcome)}</span>
            ${citedList?.length ? `<span class="para-id">passages: ${esc(citedList.join(", "))}</span>` : ""}
          </div>
          <p class="sentence-prose">${esc(s.text)}</p>
          ${noteText ? `
            <div class="reply-box ${freshReplyId === s.id ? "fresh" : ""}">
              <div class="meta-label">${esc(replyLabel)}${freshReplyId === s.id ? `<span class="new-reply-pill">New reply</span>` : ""}</div>
              <p class="reply-note">${esc(noteText)}</p>
              ${citedList?.length ? `<p class="para-id reply-citations" style="margin:6px 0 0;">Cited passages: ${citedList.map((id) => `<a href="#passage-${esc(id)}" data-passage-link="${esc(id)}" aria-label="Jump to passage ${esc(id)}">${esc(id)}</a>`).join(", ")}</p>` : ""}
              ${s.hostile ? `<p class="para-id" style="margin-top:6px;"><strong>Instruction-like text in the reply was kept as text and not followed.</strong> Note truncated to 2 sentences / 600 characters; control characters stripped.</p>` : ""}
            </div>
          ` : ""}
          <div class="btn-row">
            <button type="button" class="primary" data-ask="${esc(s.id)}">Ask the source</button>
            <button type="button" data-use="${esc(s.id)}">Use the source's wording</button>
            <button type="button" data-keep="${esc(s.id)}">Keep mine</button>
            <button type="button" data-seal="${esc(s.id)}" ${sealDisabled ? "disabled" : ""}>Seal slip</button>
          </div>
          ${slipFooter}
        </article>
      `;
    }).join("");

    listEl.querySelectorAll("[data-select]").forEach((el) => {
      el.addEventListener("click", (e) => {
        if (e.target.closest("button, a")) return;
        Desk.select(el.getAttribute("data-select"));
      });
      el.addEventListener("keydown", (e) => {
        if (e.key === "Enter" || e.key === " ") {
          if (e.target.closest("button, a")) return;
          e.preventDefault();
          Desk.select(el.getAttribute("data-select"));
        }
      });
    });

    listEl.querySelectorAll("[data-passage-link]").forEach((link) => {
      link.addEventListener("click", (e) => {
        e.preventDefault();
        e.stopPropagation();
        const pid = link.getAttribute("data-passage-link");
        const target = document.getElementById(`passage-${pid}`);
        if (target) {
          target.scrollIntoView({ behavior: "smooth", block: "nearest" });
          target.focus();
        }
      });
    });

    listEl.querySelectorAll("[data-ask]").forEach((btn) => {
      btn.addEventListener("click", () => handleAsk(btn.getAttribute("data-ask")));
    });
    listEl.querySelectorAll("[data-use]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const id = btn.getAttribute("data-use");
        const s = Desk.sentence(id);
        if (s && s.suggested) {
          Desk.updateSentenceText(id, s.suggested);
          showQuiet("Updated sentence to the source's narrower wording. Ask again to seal a new slip.");
        }
      });
    });
    listEl.querySelectorAll("[data-keep]").forEach((btn) => {
      btn.addEventListener("click", () => {
        showQuiet("Kept your wording. The source has no veto; you can publish against a slip.");
      });
    });
    listEl.querySelectorAll("[data-seal]").forEach((btn) => {
      btn.addEventListener("click", () => handleSeal(btn.getAttribute("data-seal"), btn));
    });
    listEl.querySelectorAll("[data-copy-slip]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const s = Desk.sentence(btn.getAttribute("data-copy-slip"));
        const sl = s && Desk.latestSlipFor(s.text);
        if (!sl) return;
        const json = JSON.stringify(sl, null, 2);
        try {
          await navigator.clipboard.writeText(json);
          showQuiet("Copied reply slip JSON to clipboard.");
        } catch {
          $("#verify-input").value = json;
          showQuiet("Clipboard unavailable; pasted slip JSON into the Verify panel below.");
        }
      });
    });
    listEl.querySelectorAll("[data-download-slip]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const s = Desk.sentence(btn.getAttribute("data-download-slip"));
        const sl = s && Desk.latestSlipFor(s.text);
        if (!sl) return;
        const blob = new Blob([JSON.stringify(sl, null, 2) + "\n"], { type: "application/json" });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = `stet-slip-${s.id}-v${sl["stet:recordVersion"]}.json`;
        a.click();
        URL.revokeObjectURL(url);
      });
    });
    listEl.querySelectorAll("[data-verify-slip]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const s = Desk.sentence(btn.getAttribute("data-verify-slip"));
        const sl = s && Desk.latestSlipFor(s.text);
        if (!sl) return;
        $("#verify-input").value = JSON.stringify(sl, null, 2);
        $("#verify-btn").click();
        $("#verify-panel").scrollIntoView({ behavior: "smooth", block: "nearest" });
      });
    });
  }

  // Right pane: Source's Desk panel
  if (sourceEl) {
    const rec = Desk.record;
    const selected = Desk.sentence(Desk.selectedId);
    const pending = selected ? Desk.pendingReplies.get(selected.id) : null;
    const latest = selected ? Desk.latestSlipFor(selected.text) : null;
    const activeCited = new Set(pending ? pending.cited : (latest ? latest["stet:passages"] : []));
    const activeIssues = pending ? pending.check.issues : (latest ? latest["stet:issues"] : []);
    const activeIssueCodes = new Set((activeIssues || []).map((i) => i.code));

    const checkRows = ["number_not_found", "quote_not_found", "population_missing", "causal_claim", "unknown_passage", "retracted"].map((code) => {
      const fail = activeIssueCodes.has(code);
      return `<li class="check-row ${fail ? "fail" : ""}">
        <span class="check-glyph" aria-hidden="true">${fail ? "■" : "✓"}</span>
        <span>${esc(code)} : ${fail ? "FAIL: " : "pass: "}${esc(ISSUE_GLOSS[code])}</span>
      </li>`;
    }).join("");

    sourceEl.innerHTML = `
      <div class="source-header">
        <div>
          <div class="meta-label">${esc(rec?.source || "Source desk")}</div>
          <div>
            record v${esc(rec?.version ?? "?")} · ${esc(rec?.status || "unknown")}
            · ${Desk.recordSource === "live_peer" ? "live from Origin B" : "local snapshot (not contacted yet)"}
            ${Desk.peerOnline ? "" : " · <strong>offline</strong>"}
          </div>
          ${rec?.meta?.doi ? `<div class="para-id">DOI: <a href="${esc(rec.meta.url)}" target="_blank" rel="noopener">${esc(rec.meta.doi)}</a></div>` : ""}
        </div>
        <button type="button" class="ghost" id="refresh-record-btn">Refresh record</button>
      </div>
      ${rec?.notice ? `<div class="banner">${esc(rec.notice)}</div>` : ""}
      <div class="meta-label">Published passages (verbatim)</div>
      <ul class="passage-list">
        ${(rec?.passages || []).map((p) => `
          <li id="passage-${esc(p.id)}" tabindex="-1" class="passage-item ${activeCited.has(p.id) ? "cited" : ""} ${p.withdrawn ? "withdrawn" : ""}">
            <span class="passage-id">${esc(p.id)}</span>
            “${esc(p.text)}”
            <span class="para-id">(${esc(p.locator || "source")}${p.withdrawn ? ", withdrawn" : ""})</span>
          </li>
        `).join("")}
      </ul>
      <div class="meta-label">What the authors say it does not show</div>
      <ul class="limit-list">
        ${(rec?.limits || []).map((l) => `
          <li class="passage-item">
            <span class="passage-id">${esc(l.id)}</span>
            “${esc(l.text)}”
          </li>
        `).join("")}
      </ul>
      <div class="meta-label">Deterministic lexical checks (${esc(selected?.id || ": ")})</div>
      <ul class="check-list" aria-live="polite">${checkRows}</ul>
    `;

    sourceEl.querySelector("#refresh-record-btn")?.addEventListener("click", () => Desk.refreshRecord());
  }
}

async function handleAsk(sentenceId) {
  showError("");
  showQuiet("");
  const approved = Desk.approveQuestion(sentenceId);
  if (!approved.ok) {
    showError(approved.reason);
    return;
  }

  const policyLine = await loadPolicyLine();
  let gatePassed = false;
  const decision = await openConsentDialog({
    label: Desk.record?.source || "Source Record Desk",
    origin: approved.peerOrigin,
    purpose: "Ask this source whether it stands by the sentence below.",
    sentence: approved.question,
    policyLine,
    warning: "Sent once. This page cannot send your draft, your notes or any other sentence.",
    onApprove: () => { gatePassed = true; }
  });

  if (decision !== "allow" || !gatePassed) {
    showQuiet("Cancelled. Nothing left this page.");
    return;
  }

  // Test replay button tracks the exact approved requestText for the selected sentence
  const replayBtn = $("#replay-test-btn");
  if (replayBtn) {
    replayBtn.dataset.lastQuestion = approved.question;
    replayBtn.dataset.lastSentence = sentenceId;
    replayBtn.disabled = false;
  }

  const res = await Desk.sendApprovedQuestion(sentenceId, approved.question);
  if (!res.ok) {
    showError(res.reason);
    return;
  }
  highlightFreshReply(sentenceId, res.pending.stance, res.pending.outcome);
  if (res.pending.outcome === "no_reply") {
    showError("NO REPLY: the source desk did not respond. Silence never counts as approval.");
  } else if (res.pending.sourceMode === "live_guard") {
    const pill = $("#mode-pill");
    if (pill) { pill.textContent = "publisher-funded: live"; pill.classList.add("connected"); }
    showQuiet(`Live reply from the source's desk (quotation guard): ${res.pending.stance.toUpperCase()}, outcome after checks: ${res.pending.outcome.toUpperCase()}.`);
  } else if (res.pending.sourceMode === "live") {
    const pill = $("#mode-pill");
    if (pill) { pill.textContent = "publisher-funded: live"; pill.classList.add("connected"); }
    showQuiet(`Live reply from the source's desk: ${res.pending.stance.toUpperCase()}, outcome after checks: ${res.pending.outcome.toUpperCase()}.`);
  } else if (res.pending.sourceMode === "provider_limited") {
    const pill = $("#mode-pill");
    if (pill) { pill.textContent = "demo: recorded example"; pill.classList.remove("connected"); }
    showQuiet(`Model provider rate-limited this request, showing a recorded example: ${res.pending.stance.toUpperCase()}, outcome after checks: ${res.pending.outcome.toUpperCase()}.`);
  } else if (res.pending.sourceMode === "budget_fallback") {
    const pill = $("#mode-pill");
    if (pill) { pill.textContent = "demo: recorded example"; pill.classList.remove("connected"); }
    showQuiet(`Daily demo budget reached, so we are showing a recorded example instead: ${res.pending.stance.toUpperCase()}, outcome after checks: ${res.pending.outcome.toUpperCase()}.`);
  } else {
    if (Desk.lastError) showError(Desk.lastError);
    showQuiet(`Recorded example (demo mode, where the source agent was not run): ${res.pending.stance.toUpperCase()}, outcome after checks: ${res.pending.outcome.toUpperCase()}. Add a key below for a live source reply.`);
  }
}

async function handleSeal(sentenceId, buttonEl) {
  showError("");
  const pending = Desk.pendingReplies.get(sentenceId);
  if (!pending) {
    showError("Ask the source before sealing a slip.");
    return;
  }
  const argsObj = {
    sentence_id: sentenceId,
    stance: pending.stance,
    cited: pending.cited,
    note: pending.note,
    expectedVersion: Desk.version
  };

  const confirmed = await openSealDialog({
    title: "Seal this reply as a slip?",
    destination: "local slip store (stet.slips.v1) + optional append-only Supabase table if configured",
    argsObj
  });
  if (!confirmed) {
    showQuiet("Cancelled. No slip was sealed.");
    return;
  }

  // 3-second unknown outcome timer (never auto-retry a write)
  let done = false;
  const origText = buttonEl.textContent;
  buttonEl.disabled = true;
  const timer = setTimeout(() => {
    if (!done) {
      buttonEl.textContent = "Unknown outcome : check page";
      showError("Unknown outcome: the write did not finish within 3 seconds. Check the page before clicking again; Stet never auto-retries a write.");
    }
  }, 3000);

  const result = await Desk.settle(argsObj);
  done = true;
  clearTimeout(timer);
  buttonEl.textContent = origText;

  if (!result.ok) {
    showError(result.reason);
    buttonEl.disabled = false;
    return;
  }
  if (result.configured && !result.durable) {
    showQuiet("Saved on this device. The shared record is unavailable right now.");
  } else {
    showQuiet(`Sealed slip · record v${result.slip["stet:recordVersion"]} · ${result.slip.target.digest.slice(0, 18)}…`);
  }
}

async function bootRuntime() {
  const status = $("#assistant-status");
  const modePill = $("#mode-pill");
  const siteBase = new URL("./", import.meta.url).href;

  try {
    const { boot } = await import("./runtime/index.js");
    const booted = await boot("#agent-app", {
      originUrl: siteBase,
      sandboxWorkerUrl: new URL("runtime/sandbox-worker.js", siteBase).href
    });

    const engine = booted.engine;
    const defaultConfirm = engine.onActionConfirm;

    // Override onConsent (stock runtime allows by default and truncates at 140 chars)
    engine.onConsent = async (info) => {
      const policyLine = await loadPolicyLine();
      let allowed = false;
      const decision = await openConsentDialog({
        label: info.peerLabel || "Source Record Desk",
        origin: info.peerOrigin,
        purpose: "Ask this source whether it stands by the sentence below.",
        sentence: info.requestText, // shown IN FULL
        policyLine,
        warning: "Sent once. This page cannot send your draft, your notes or any other sentence.",
        onApprove: () => {
          Desk.gate.check({ peerOrigin: info.peerOrigin, requestText: info.requestText });
          allowed = true;
        }
      });
      return decision === "allow" && allowed ? "allow" : "decline";
    };

    // Override onActionConfirm for settle_sentence (P4 irreversible confirmation)
    engine.onActionConfirm = async (items) => {
      const pageOrigin = new URL(document.URL).origin;
      const own = items.length === 1 && items[0].origin === pageOrigin && items[0].action === "settle_sentence";
      if (own) {
        return openSealDialog({
          title: "Seal this reply as a slip?",
          destination: "local slip store (stet.slips.v1) + optional append-only table",
          argsObj: items[0].arguments || {}
        });
      }
      return defaultConfirm(items);
    };

    const needsKey = !engine.mockLLM && !engine.publisherFundedLLM && (!engine.byokKey || engine.byokKey === "demo");
    if (status) {
      status.textContent = needsKey
        ? "Demo mode active: add your Otari key below to run the live model, or use the desk buttons above."
        : "Assistant connected to this page.";
    }
    if (modePill) {
      modePill.textContent = needsKey ? "no key: demo mode" : "BYOK connected";
      modePill.classList.toggle("connected", !needsKey);
    }

    // Wire visible Delete my key button
    $("#delete-key-btn")?.addEventListener("click", () => {
      try {
        for (const k of Object.keys(localStorage)) {
          if (/key|token|byok|otari|ns-/i.test(k)) localStorage.removeItem(k);
        }
        engine.byokKey = "";
        showQuiet("Deleted saved API key from this browser.");
        if (modePill) {
          modePill.textContent = "no key: demo mode";
          modePill.classList.remove("connected");
        }
      } catch (err) {
        showError(`Could not clear key: ${err.message}`);
      }
    });
  } catch (err) {
    if (status) status.textContent = "Assistant runtime unavailable offline. The desk controls and checks above still work.";
    console.warn("Runtime boot failed:", err);
  }
}

async function main() {
  Desk.subscribe(render);
  await Desk.init();
  render();

  // Quote-aware and abbreviation-aware sentence splitter for draft triage.
  function splitSentences(text) {
    const abbrev = /\b(?:Dr|Mr|Mrs|Ms|Prof|Sr|Jr|St|vs|etc|e\.g|i\.e|Fig|No|Vol)\./i;
    const out = [];
    let cur = "";
    let inQuote = false;
    const s = String(text || "").replace(/\r\n/g, "\n");
    for (let i = 0; i < s.length; i++) {
      const ch = s[i];
      cur += ch;
      if (ch === '"' || ch === "\u201c" || ch === "\u201d") {
        if (ch === "\u201c") inQuote = true;
        else if (ch === "\u201d") inQuote = false;
        else inQuote = !inQuote;
        // If closing quote followed an end-of-sentence mark inside the quote, end sentence here.
        if (!inQuote && /[.!?]["\u201d]$/.test(cur)) {
          const next = s.slice(i + 1, i + 3);
          if (!next || /^\s/.test(next)) {
            if (cur.trim()) out.push(cur.trim());
            cur = "";
          }
        }
        continue;
      }
      if (ch === "\n" && s[i + 1] === "\n") {
        if (cur.trim()) out.push(cur.trim());
        cur = "";
        inQuote = false;
        continue;
      }
      if (!inQuote && (ch === "." || ch === "!" || ch === "?")) {
        const next = s[i + 1];
        if (!next || /\s/.test(next)) {
          if (ch === "." && abbrev.test(cur.trim().split(/\s+/).pop() || "")) continue;
          if (cur.trim()) out.push(cur.trim());
          cur = "";
        }
      }
    }
    if (cur.trim()) out.push(cur.trim());
    return out;
  }

  $("#triage-add-direct-btn")?.addEventListener("click", () => {
    const raw = ($("#triage-input")?.value || "").trim();
    if (raw.length < 5) {
      showError("Enter a sentence (at least 5 characters) before adding it to the draft.");
      return;
    }
    const nextId = `s${Desk.sentences.length + 1}`;
    Desk.sentences.push({
      id: nextId,
      paragraph: `¶${Desk.sentences.length + 1}`,
      text: raw,
      suggested: raw,
      demoReply: { stance: "cannot_say", cited: [], note: "Custom sentence added live. Click Ask the source for a live reply." }
    });
    Desk.version += 1;
    Desk.select(nextId);
    $("#triage-input").value = "";
    showQuiet(`Added ${nextId} to draft. Click Ask the source to check it live.`);
  });

  // Draft triage: split pasted article into sentences and rank by attribution signals (G1)
  $("#triage-run-btn")?.addEventListener("click", () => {
    const raw = $("#triage-input")?.value || "";
    const out = $("#triage-results");
    if (!out) return;
    const parts = splitSentences(raw);
    const scored = parts.map((t) => t.trim()).filter((t) => t.length >= 20).map((text) => {
      const reasons = [];
      if (/["\u201c][^"\u201d]{4,}["\u201d]/.test(text)) reasons.push("quotation");
      if (/\d+%?/.test(text)) reasons.push("number");
      if (/\b(prove[sd]?|cause[sd]?|prevents?|reduces?|cuts?|leads? to)\b/i.test(text)) reasons.push("causal");
      if (/\b(said|wrote|found|reported|according to|showed)\b/i.test(text)) reasons.push("attribution");
      return { text, reasons, score: reasons.length };
    }).filter((x) => x.score > 0).sort((a, b) => b.score - a.score).slice(0, 6);

    if (!scored.length) {
      out.textContent = "No attributed, numeric, quoted, or causal sentences detected.";
      return;
    }
    out.innerHTML = scored.map((item, idx) => `
      <div style="padding:6px 0; border-top:1px solid var(--rule);">
        <div><strong>${esc(item.reasons.join(" · "))}</strong> : ${esc(item.text)}</div>
        <button type="button" class="ghost" data-add-triage="${idx}" style="margin-top:4px;">Add to draft</button>
      </div>
    `).join("");
    out.querySelectorAll("[data-add-triage]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const chosen = scored[Number(btn.getAttribute("data-add-triage"))];
        if (!chosen) return;
        const nextId = `s${Desk.sentences.length + 1}`;
        Desk.sentences.push({
          id: nextId,
          paragraph: `¶${Desk.sentences.length + 1}`,
          text: chosen.text,
          suggested: chosen.text,
          demoReply: { stance: "cannot_say", cited: [], note: "Added via draft triage. Ask a source desk with a live key for an on-record reply." }
        });
        Desk.version += 1;
        Desk.select(nextId);
        showQuiet(`Added ${nextId} to draft.`);
      });
    });
  });

  // Private draft notes (never sent anywhere)
  $("#private-notes")?.addEventListener("input", (e) => {
    Desk.setPrivateNotes(e.target.value);
  });

  // Replay block test button (sends the exact already-used question a second time)
  $("#replay-test-btn")?.addEventListener("click", async (e) => {
    const q = e.currentTarget.dataset.lastQuestion;
    const sid = e.currentTarget.dataset.lastSentence;
    if (!q || !sid) return;
    try {
      await Desk.sendApprovedQuestion(sid, q);
      showError("Unexpected: replay was allowed.");
    } catch (err) {
      showError(err.message);
    }
  });

  // Copy offline CLI command button
  $("#copy-cli-btn")?.addEventListener("click", async () => {
    const cmd = $("#cli-cmd-text")?.textContent?.trim() || "";
    if (!cmd) return;
    try {
      await navigator.clipboard.writeText(cmd);
      showQuiet("Copied offline CLI verify command.");
    } catch {
      showQuiet(`Offline CLI command: ${cmd}`);
    }
  });

  // Verify panel
  $("#verify-btn")?.addEventListener("click", async () => {
    const raw = $("#verify-input")?.value || "";
    const out = $("#verify-result");
    if (!out) return;
    const res = await Desk.verifyPastedSlip(raw);
    out.classList.remove("hidden");
    if (!res.ok && res.reason) {
      out.textContent = `ERROR: ${res.reason}`;
      return;
    }
    const issuedDate = (() => {
      try { return String(JSON.parse(raw).created || "").slice(0, 10) || "unknown date"; } catch { return "unknown date"; }
    })();
    const temporalLine = !res.correctAtIssue
      ? `Wrong when issued (${issuedDate})`
      : res.supersededOn
        ? `Correct when issued ${issuedDate} · superseded ${res.supersededOn}`
        : `Correct when issued ${issuedDate} · current`;
    out.textContent =
      `digest: ${res.digestOk ? "ok" : "MISMATCH"}\n` +
      `version: ${res.versionOk ? `current (v${res.recordVersionNow})` : `STALE (slip v${res.slipVersion}, record v${res.recordVersionNow})`}\n` +
      `temporal: ${temporalLine}\n` +
      `outcome now: ${res.outcomeNow}\n` +
      `issues now: ${res.issues.length ? res.issues.map((i) => `${i.code}: ${i.detail}`).join("; ") : "none"}`;
  });

  // Click-to-connect preview of Origin B (prevents pre-consent cross-origin contact; Stage-1 P5)
  $("#load-peer-preview-btn")?.addEventListener("click", () => {
    const frame = $("#peer-iframe");
    const gateBox = $("#peer-preview-gate");
    if (frame) {
      frame.setAttribute("src", `${Desk.peerOrigin}/`);
      frame.classList.remove("hidden");
    }
    if (gateBox) gateBox.classList.add("hidden");
    Desk.refreshRecord();
  });

  // Reload record on focus only if visitor already connected to Origin B
  window.addEventListener("focus", () => {
    if (Desk.recordSource === "live_peer") Desk.refreshRecord();
  });

  await bootRuntime();
  watchExternalArrows(document.querySelector("#agent-app"));
  loadRelayReach();
  loadCitingReach();
}

function formatIsoDateLong(iso) {
  const d = new Date(`${iso}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
}

async function loadCitingReach() {
  const el = document.querySelector("#citing-reach");
  if (!el) return;
  try {
    const res = await fetch("./citing-sites.json", { cache: "no-store" });
    if (!res.ok) {
      console.warn(`citing-sites.json unavailable: HTTP ${res.status}`);
      return;
    }
    const data = await res.json();
    const counts = data.counts || {};
    const total = Number(counts.thirdPartyCitingPages ?? 0);
    const showIt = Number(counts.withCorrectionNoticeNearQuote ?? 0);
    const answerable = Number(counts.acceptsReply ?? 0);
    const corr = data.record?.correction;
    const corrDate = corr?.date ? formatIsoDateLong(corr.date) : "unknown date";
    const list = Array.isArray(data.citing) ? data.citing : [];
    const summary = `${total} page${total === 1 ? "" : "s"} quote this sentence. The paper has a published correction from ${corrDate}. ${showIt} of the ${total} show it. ${answerable} of the ${total} publish a way to answer.`;
    const items = list.map((c) => {
      const party = c.selfCiting ? "self-citing" : "third party";
      const rel = esc(c.relationship || "unknown");
      const cap = esc(c.replyCapability || "none");
      const url = esc(c.url || "");
      const host = esc((c.origin || c.url || "").replace(/^https?:\/\//, ""));
      return `<li><a href="${url}" target="_blank" rel="noopener">${host}</a> · ${rel} · reply capability: <code>${cap}</code> · ${party}</li>`;
    }).join("");
    const corrMeta = corr?.doi ? `<p class="para-id" style="margin:6px 0 0;">Correction DOI: <code>${esc(corr.doi)}</code> (${esc(corr.source || "publisher")}, verified ${esc((corr.verifiedAt || "").slice(0, 10))}). Excludes ${Array.isArray(data.unverified) ? data.unverified.length : 0} HTTP 403 unverified and ${Array.isArray(data.noVerbatimMatch) ? data.noVerbatimMatch.length : 0} paraphrased pages.</p>` : "";
    const reprintLine = `<p class="para-id" style="margin:6px 0 0;"><strong>One of these seven pages now accepts a reply. <a href="https://citation-right-of-reply-reprint.vercel.app/" target="_blank" rel="noopener">This one.</a></strong> (Run by Stet, not by the publisher.)</p>`;
    el.innerHTML = `<details><summary>${esc(summary)}</summary><ul>${items}</ul>${corrMeta}${reprintLine}</details>`;
    el.classList.remove("hidden");
  } catch (err) {
    console.warn("Failed to load citing-sites.json:", err);
  }
}

async function loadRelayReach() {
  const el = document.querySelector("#relay-reach");
  if (!el) return;
  const reprintOrigin = "https://citation-right-of-reply-reprint.vercel.app";
  try {
    const res = await fetch(`${reprintOrigin}/api/deliver`, { cache: "no-store" });
    if (!res.ok) return;
    const data = await res.json();
    const list = Array.isArray(data.receipts) ? data.receipts : [];
    if (!list.length) {
      el.classList.add("hidden");
      return;
    }
    const latest = list[0];
    const rec = latest?.receipt || {};
    const rep = latest?.reply || {};
    const kid = rec.kid || rep.signature?.kid || "unknown";
    const date = rec.verifiedAt || rec.at || rep.createdAt || "";
    const slipId = rec.id || rec.replyHash || "";
    el.innerHTML = `
      <details open>
        <summary><strong>v3 -&gt; v4:</strong> Signed reply verified on reprint (<code>${esc(kid)}</code> · ${esc(date.slice(0, 10))})</summary>
        <div style="margin-top:6px;">
          <p class="para-id" style="margin:4px 0;"><strong>${esc((rep.stance || "clarify").toUpperCase())}</strong>: ${esc(rep.body || "")}</p>
          <p class="para-id" style="margin:4px 0;">kid: <code>${esc(kid)}</code> · date: <code>${esc(date)}</code> · <a href="${reprintOrigin}/" target="_blank" rel="noopener">Open reprint</a></p>
          <div class="btn-row" style="margin-top:6px;">
            <button type="button" class="ghost" id="writer-reprint-verify-btn">Verify receipt</button>
            <button type="button" class="ghost" id="writer-reprint-tamper-btn">Tamper and check again</button>
          </div>
          <pre id="writer-reprint-verify-out" class="verify-result hidden" style="margin-top:6px;" aria-live="polite"></pre>
        </div>
      </details>`;
    el.classList.remove("hidden");

    const runWriterVerify = async (tamper) => {
      const out = document.querySelector("#writer-reprint-verify-out");
      if (!out) return;
      out.classList.remove("hidden");
      out.textContent = tamper ? "Testing tampered slip against /api/verify..." : "Verifying receipt against /api/verify...";
      try {
        const vr = await fetch(`${reprintOrigin}/api/verify`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ id: slipId || undefined, tamper })
        });
        const vd = await vr.json();
        out.textContent = vd.ok && vd.result === "PASS"
          ? `PASS · kid=${vd.kid} · bytes=${vd.bytesChecked} · replyHash=${vd.replyHash}`
          : `FAIL · reason=${vd.reason || "verification_failed"}${vd.tampered ? " (tampered 1 char)" : ""}`;
      } catch (err) {
        out.textContent = `FAIL · ${err.message}`;
      }
    };
    document.querySelector("#writer-reprint-verify-btn")?.addEventListener("click", () => runWriterVerify(false));
    document.querySelector("#writer-reprint-tamper-btn")?.addEventListener("click", () => runWriterVerify(true));
  } catch {
    el.classList.add("hidden");
  }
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
