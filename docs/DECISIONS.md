# Design & Architecture Decisions

Autonomous decisions made during the build where the specification left a choice open.

1. **`expectedVersion` contract in `site-actions.js`**
   - The installed reference runtime template (`vendor/agentic-web/skills/agentify-website/templates/site-actions.js`, commit `a54a1e499ad0f8166752795cb13210b87b4eb0e9`) declares `expectedVersion` as a required `integer` field inside `inputSchema.properties` on irreversible actions, with the model reading the latest version from `website_get_draft` in the same turn.
   - Decision: Followed the template exactly. `Desk.settle()` checks `Number(expectedVersion) !== this.version` and returns `{ ok: false, reason, field: "expectedVersion" }` on mismatch.

2. **Fourth evaluation record (`third`)**
   - Selected Schmidt, Sørensen & Pedersen, *"Diclofenac use and cardiovascular risks: series of nationwide cohort studies"*, BMJ 2018 (`10.1136/bmj.k3426`), verified live against `https://api.crossref.org/works/10.1136/bmj.k3426` (`status: "current"`, `published: "2018-9-4"`).
   - Population set to `"Danish adults"` with `population_words: ["danish adults", "adults"]`.

3. **Real Crossref correction on `exaggeration` record (`10.1136/bmj.g7015`)**
   - Live Crossref lookup returned `updatedBy: [{ DOI: "10.1136/bmj.g7666", type: "correction", label: "Correction", source: "publisher" }]`.
   - Decision: Kept `records/exaggeration/record.json` at `version: 3`, `status: "current"` as the baseline for the interactive Correction Watch demo, while caching the real Crossref `updatedBy` entry verbatim in `meta.crossref`.

4. **Self-contained `@stet/check` copies inside static bundles**
   - To avoid broken parent-directory imports when deploying `apps/writer/` and `apps/source/` as independent static origins, `scripts/build.mjs` copies `packages/stet-check/src/*` into `apps/writer/stet-check/` and `apps/source/stet-check/`.

5. **Local cross-origin host pairing**
   - Origin A (Writer Desk): `http://localhost:8801/`
   - Origin B (Source Desk): `http://127.0.0.1:8802/`
   - Distinct host spellings ensure browsers enforce true cross-origin semantics locally.

6. **Headless Chrome binary**
   - Used system Google Chrome at `C:\Program Files\Google\Chrome\Application\chrome.exe` for Windows Stage-1 conformance runs, and kept `scripts/chrome-wrapper.sh` in the repository for Linux CI/portable environments.

7. **Hosting & Router (zero custom domain cost)**
   - Both static origins deploy to separate free Vercel projects (`https://citation-right-of-reply-writer.vercel.app/` and `https://citation-right-of-reply-source.vercel.app/`) with explicit CORS and framing headers in `apps/writer/vercel.json` and `apps/source/vercel.json`.
   - Self-hosted open-source Otari was deployed to Render Free (512 MB RAM) during development and hit `Out of memory (used over 512Mi)` within 5 seconds of startup; the hosted Otari key had `$0.00` balance (HTTP 402). Default router was therefore switched to **Groq directly (`https://api.groq.com/openai/v1`, model `openai/gpt-oss-20b`)**, keeping the manifest 100% OpenAI-compatible and zero-cost with zero cold start.
   - UptimeRobot monitors both Vercel origins' `/agent-manifest.json` every 5 minutes.
