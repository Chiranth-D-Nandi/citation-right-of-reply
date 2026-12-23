# STET : Independent Audit

Commit: `uncommitted` (root is not a git repo) · Tree: `n/a` · Audit run: `2026-12-22T18:16:00Z` · Auditor: Antigravity (Gemini Helium)
Reference: `agentic-web@a54a1e499ad0f8166752795cb13210b87b4eb0e9` · Node `v22.18.0` · Chrome `159.0.8154.113`

## Verdict

- **S0 blockers:** 2 · **S1:** 4 · **S2:** 2 · **S3:** 2
- **Submission-ready:** **NO** : Neither Origin A nor Origin B is deployed on live public HTTPS yet, so live `curl` CORS checks and non-scripted Stage-1 conformance (`S2`, `P2`) are **UNVERIFIED**. *The entry does not meet the stated submission requirements until the live URLs are deployed and verified, regardless of how well it works locally.*
- **Stage 1 (local, both origins):** **PASS** (`P4 PASS`, `P5 PASS`, `P6 PASS` on Origin A; `P5 PASS`, `P6 PASS` on Origin B)
- **Stage 1 (live, both origins):** **UNVERIFIED** (not yet deployed)
- **Reproduction of the builder's receipt:** **MATCHES** (16/16 tests, 23/24 eval, 0 build errors, both local `check_site.mjs` runs `Result: PASS`, 39/39 runtime files byte-identical, clean secret/copy scans)

## S0 blockers

### S0-1 Live deployment & live Stage-1 conformance UNVERIFIED
- **Requirement:** `D2`, `D14`, §5.5, §11 ("two static origins on HTTPS with working CORS, live non-scripted Stage-1 PASS on both")
- **Evidence:** Neither Origin A nor Origin B has been pushed to GitHub or deployed to Vercel yet. `docs/SUBMISSION.md:19` still references `https://stet.<domain>/` and `https://record.<domain>/`.
- **Why it blocks:** Stage 1 is pass/fail against the submitted public HTTPS URLs, including real-model check `P2` and HTTPS check `S2`.
- **Fix:** Human/deploy step : push repo to GitHub, deploy `apps/source` and `apps/writer` to Vercel (both have `vercel.json` ready), rebuild Origin A with `--peer-origin https://<source>.vercel.app`, then run `check_site.mjs` without `--scripted-only` using `CONFORMANCE_OTARI_API_KEY`.

### S0-2 Root workspace is not a git repository
- **Requirement:** Phase 0 baseline, `eval/run_eval.mjs` commit recording, CI & GitHub Action hosting
- **Evidence:** `git status --porcelain` → `fatal: not a git repository (or any of the parent directories): .git`; `docs/EVALUATION.md` shows `Commit: uncommitted`.
- **Why it blocks:** Prevents reproducible commit hashes, `git diff` audit trails, GitHub Actions CI, and Git-connected Vercel deployments.
- **Fix:** Run `git init`, commit the clean tree (`.gitignore` already excludes `vendor/`, `node_modules/`, `.cache/`, `audit-logs/`), and push to GitHub.

## S1 findings

### S1-1 No custom domain (user decision: free `*.vercel.app` origins)
- **Requirement:** `D14`, §5.2 ("submitted URL not a bare `*.vercel.app`")
- **Evidence:** User explicitly stated *"we are not paying for domains"*.
- **Why it matters:** Both origins will live on separate free Vercel projects (`*.vercel.app`), which still satisfy two distinct origins with HTTPS and CORS, though a bare `*.vercel.app` URL is less polished.
- **Fix:** Accepted divergence per user budget constraint.

### S1-2 URL placeholders remain in docs
- **Requirement:** `D15` ("no placeholder text anywhere in shipped artifacts")
- **Evidence:**
  - `docs/BUILD.md:34,37` : `<your-domain>`
  - `docs/SUBMISSION.md:19` : `<domain>`
  - `docs/VERIFICATION.md:116` : `<domain>`
- **Why it matters:** Must be replaced with live URLs before submitting to Devpost.
- **Fix:** Replace immediately after Vercel deployment.

### S1-3 Unmodified runtime exceeds single-file 300 KB un-gzipped budget
- **Requirement:** §8 ("Any single file un-gzipped ≤ 300 KB")
- **Evidence:** `apps/writer/runtime/generated/agent-runner.bundle.js` = `1,574,315 bytes` (~1.57 MB).
- **Why it matters:** Exceeds the raw size budget, though Stet's own application code (`site.js` 23.5 KB, `desk.css` 12.6 KB) is well within budget.
- **Fix:** Do **not** modify : `D3` requires keeping the reference runtime byte-identical to `agentic-web@a54a1e499ad0f8166752795cb13210b87b4eb0e9` (verified: 39/39 files, 0 diffs). Rely on Vercel Brotli/gzip compression.

### S1-4 Playwright + axe tests not executed locally
- **Requirement:** §4.4, §6.7 ("axe clean at desktop and 390 px, live route-interception canary test")
- **Evidence:** `tests/e2e.spec.mjs` and `tests/a11y.spec.mjs` exist, but `@playwright/test` and `@axe-core/playwright` are not installed in `node_modules`.
- **Why it matters:** Automated greyscale/axe/INP/LCP checks remain UNVERIFIED.
- **Fix:** Install `@playwright/test` and `@axe-core/playwright` as devDependencies and run against the live or local origins.

## S2 findings

### S2-1 Real-model `P2` conformance check not yet run
- **Requirement:** `P2 page.model`
- **Evidence:** Both local `check_site.mjs` runs used `--scripted-only` (`INFO P2`).
- **Fix:** Run `check_site.mjs` with `CONFORMANCE_OTARI_API_KEY` set once an API key is created in Otari (`chiranth.nandi@gmail.com`).

### S2-2 No standalone unit test parsing `stet_desk.network.json` tool list
- **Requirement:** §3 ("test parsing compiled `stet_desk.network.json` to prove `desk_editor` has no publish/send/spend tool")
- **Evidence:** Stage 1 `N5/N8/N10/N11` verify the compiled network, but `tests/unit.test.mjs` does not include this assertion directly.
- **Fix:** Add one unit test asserting `desk_editor.tools` contains only the expected read/prepare/settle/rewording/peer entries.

## S3 observations

### S3-1 Evaluation `C21` miss analysis (§4.9)
- `C21` (`quotation`) cites withdrawn passage `p4` (which contains `41%`). Expected `["unknown_passage"] / conflict`, actual `["number_not_found", "unknown_passage"] / conflict`.
- **Audit verdict:** The *checker* is strictly safer : filtering out withdrawn passages before building the verified number set prevents an unpublished passage from grounding `41%`. Keeping `23/24 (95.8%)` honestly reported in `docs/EVALUATION.md` is the right call.

### S3-2 Copy & honesty guardrails (§4.10) : PASS
- `Select-String` across `apps/writer` and `apps/source` (excluding `runtime/` and `bridge/`) returned **0 matches** for `trust score`, `AI-powered`, `agentic`, `confidence`, `first of its kind`, `users`, `customers`, `pilot`.
- `apps/writer/styles/desk.css` returned **0 matches** for `gradient`, `@import`, `fonts.googleapis`, `cdn.`, `http://`, or `https://`.
- Otari account email in `docs/SUBMISSION.md:47` is now updated to `chiranth.nandi@gmail.com`.

## Measurements

See [AUDIT-PERF.md](./AUDIT-PERF.md) for the full performance and bundle size table.

## Divergences from the build spec

1. **Vercel free `*.vercel.app` instead of custom domains** : explicit user constraint (*"we are not paying for domains"*). Both `apps/writer/vercel.json` and `apps/source/vercel.json` are present with explicit CORS and `frame-ancestors *` headers so `_headers` being ignored by Vercel is already mitigated (`§5.1`).
2. **No Render/UptimeRobot needed** : both origins are pure static bundles on Vercel's CDN with zero cold start; Render web-service sleep does not apply.

## Things this audit could not verify, and why

- Live HTTPS URLs, live `curl` CORS headers, and non-scripted `check_site.mjs` (`S2`, `P2`) : not yet deployed.
- Live `P2` real-model call against `api.otari.ai/api/v1` : awaiting API key entry by user.
- Playwright E2E, axe-core, LCP, CLS, INP, and heap metrics : `@playwright/test` and `@axe-core/playwright` not installed locally.
- Live Cross publisher/PMC HTML verbatim spot-check of all 4 records beyond Crossref API metadata.

## The three highest-leverage improvements, in order

1. **Initialize Git, push to GitHub, deploy both origins to Vercel**, rebuild Origin A with `--peer-origin`, and replace `<domain>` placeholders.
2. **Run non-scripted `check_site.mjs` with `CONFORMANCE_OTARI_API_KEY`** on both live Vercel URLs to turn `S2` and `P2` green.
3. **Install and run `@playwright/test` + `@axe-core/playwright`** against the live origins to verify E2E, canary interception, and zero critical/serious axe violations.

## Plain-language judgement

A judge who opens this repository today sees an unusually honest, well-engineered, standards-faithful product: the proofreader's desk UI is restrained and clear, the one-use `OutboundGate` and W3C Web Annotation slips are clean zero-dependency MIT code, the reference runtime is 100% unmodified, and both origins pass Stage 1 locally including `P4`, `P5`, and `P6`. The **single thing most likely to cost points** right now is simply that it has not yet been pushed to GitHub and deployed to live HTTPS with a real-model `P2` check.

*This audit does not predict a win. It predicts whether the entry will survive Stage 1 and whether its claims match its behaviour.*
