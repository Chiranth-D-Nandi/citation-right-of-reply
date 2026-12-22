# Open Agentic Web Challenge — Submission Pack

Paste the fields below directly into Devpost.

## Name

Stet — let the source answer

## Pitch (<= 200 chars)

A right-of-reply desk that runs on the source's own website. One sentence leaves the writer's page; the source answers on the record; code checks the answer; the writer decides.

## Track

Track 2 — trust, discovery, provenance, and security

## Try it

Open `https://citation-right-of-reply-writer.vercel.app/`, click **Ask the source** on the first sentence, approve the consent card — it names the origin, the purpose, and the exact sentence, and it allows one send. The source's desk is a second origin and also opens on its own at `https://citation-right-of-reply-source.vercel.app/`. Press **Attempt replay (must block)** to watch the gate refuse. Click **Simulate a correction** on the source's desk (or run `node scripts/simulate-correction.mjs`) to trigger **Correction Watch**.

## Description

In February 2026 Ars Technica retracted an article containing fabricated quotations; the publication's own process did not catch it — the person being quoted had to register on the site and post a comment to flag it. This is a general failure, not one case: the EBU/BBC study of 22 October 2025 found 45% of AI news answers had a significant issue; the Tow Center at Columbia found inaccurate citations in more than 60% of AI search tests across eight engines. The web now has agent registries, signed media credentials and crawler preference files, and still no channel for the person a sentence is about.

Stet is that channel: two static websites running in the visitor's browser. A writer's desk holds drafted sentences attributing claims, numbers, or quotations to a named source. A source's desk — a second origin, running that source's own published record — answers on the record whether it stands, is narrower, disputes, or cannot say. Code checks the answer; the writer decides; the reply is sealed as a portable W3C Web Annotation with a record version and a SHA-256 digest, and re-flagged by Correction Watch when the source corrects its record or Crossref reports an update.

No submitted site in the 507-site corpus we indexed exposes a right-of-reply desk (keyword scan of 548 published networks plus ~30 manifests read by hand).

**Four core components (shipped as MIT-licensed `@stet/check`):**
1. **One-use `OutboundGate`** — breaks the lethal trifecta in code: only one human-approved sentence leaves the page, once, to one origin.
2. **Deterministic lexical checks** — `unknown_passage`, `quote_not_found`, `number_not_found`, `causal_claim`, `population_missing`, and `retracted`.
3. **Portable W3C Web Annotation reply slip** — SHA-256 digest of the normalised sentence, `stet:recordVersion`, offline verifier (`verifySlip` + `stet-check verify`).
4. **Correction Watch** — flags stale slips when the source updates `record.json` or Crossref/Crossmark reports a correction/retraction.

**Advisory only: one sentence, after drafting; the source has no veto; the writer can publish against a slip; the lexical check never decides truth.**

## Prior art

See [PRIOR-ART.md](./PRIOR-ART.md) for the full table comparing Stet to CommonTable, Ask the Sender (PR #286), Brief Desk, Memory Court, Agent Customs, Plainly, RSL 1.0 / IETF AIPREF / Web Bot Auth, and `jdzhrch/source-agent-benchmark`.

## Built with

HTML/CSS/JS, the reference runtime (`skills/agentify-website`), data-only HOCON compiled with `build_network.mjs`, W3C Web Annotation, Otari gateway (OpenAI-compatible), Crossref REST API / Crossmark, optional Supabase with row-level security.

## Otari feedback

- **Account email:** `chiranth.nandi@gmail.com`
- **One problem observed:** The Otari base URL must end in `/api/v1` and a wrong suffix fails as a bare HTTP 404 on the first model call without indicating the expected path; additionally, error bodies do not consistently expose the resolved model ID or remaining per-key budget.
- **One improvement:** Include the resolved model ID, expected endpoint hint on 404, and remaining per-key budget / reset timestamp in error headers or JSON bodies so browser-side BYOK apps can display accurate over-budget states.

## Screenshots to attach (4)

1. Draft with a **NARROWER** stance and the source's own words.
2. The consent card showing the full sentence and origin (`Send once`).
3. The issue checklist with `causal_claim` flagged and passing checks marked.
4. The **Correction Watch** banner after `v3 → v4`.
