# Operations Runbook (Judging Window: 11 to 18 Jan 2027)

## Live Origins & Monitoring

- **Pinned directory commit:** `3655714f0182f834c561b78ba012a9c604b569c1` (`cognizant-ai-labs/agentic-web`)
- **Writer (Origin A):** `https://citation-right-of-reply-writer.vercel.app/`
- **Source (Origin B, demonstration record):** `https://citation-right-of-reply-source.vercel.app/`
- **Reprint / Relay (Origin C):** `https://citation-right-of-reply-relay.vercel.app/`
- **Retraction Desk (real Crossref `updated-by`):** `https://citation-right-of-reply-retraction.vercel.app/`
- **UptimeRobot:** 5-minute monitors on both origins' `agent-manifest.json`.
- **Nightly Canary:** `.github/workflows/canary.yml` runs daily at `04:00 UTC` (HTTP 200 on both origins, live `/api/route` completion, clean-dir `npx @chiranth_nandi/stet-check --help`, and `stet-conformance.mjs` on both origins). Failures open a GitHub issue automatically.

## Incident Playbooks

### 1. Groq (`STET_ROUTER_KEY`) returns 429 or 5xx
- Both `apps/writer/api/route.js` and `apps/source/api/route.js` automatically retry once against Gemini (`gemini-2.5-flash`) using `STET_ROUTER_KEY_FALLBACK` with provider-specific `reasoning_effort` stripped.
- If Gemini also throttles, the proxy returns `stet_upstream_limit` and the UI honestly displays `"Model provider rate-limited this request, showing a recorded example"`.
- No manual intervention required for transient spikes. For sustained outages, swap `STET_ROUTER_KEY` in Vercel project settings and redeploy.

### 2. Daily demo budget (`STET_DAILY_MAX`) reached
- Default cap is `400` requests/day (and `60`/hour per `sha256(IP + User-Agent)` bucket).
- If judges hit the cap, raise `STET_DAILY_MAX` in Vercel Environment Variables for both projects and redeploy.

### 3. Vercel outage
- Both origins are static HTML/CSS/JS bundles.
- Fallback mirror: push `apps/writer/` and `apps/source/` to GitHub Pages (keyless `/api/route` proxy disabled on static mirror; BYOK direct browser calls still work because Groq, Gemini, OpenRouter, Mistral, Together, and Hugging Face allow browser CORS).
- Update the mirror URLs in a pinned issue if primary Vercel hosting goes down.

### 4. npm package lookup fails
- All runtime modules are bundled directly inside `apps/writer/stet-check/` and `apps/source/stet-check/`, and full source lives in `packages/stet-check/`.
- Visitors and live origins do not depend on `registry.npmjs.org` at runtime.

## Post-freeze rules
- Do not change evaluation thresholds, record text, or `vendor/agentic-web/` during judging.
- Only deploy hotfixes for availability, security, or outage recovery.
