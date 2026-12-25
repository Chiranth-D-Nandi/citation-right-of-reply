# Human Action Checklist

Only actions that require a human account, 2FA, or external submission live here.

## 1. Secrets (Host Environment)
- Verify `STET_ROUTER_KEY` (Groq) and `STET_ROUTER_KEY_FALLBACK` (Gemini) are set in Vercel Production & Preview for both projects.
- Optional: set `STET_MODEL` or `STET_DAILY_MAX` (default `400`).
- Rotate API keys before final judging if desired.

## 2. npm Publishes (2FA Required)
Already published: `@chiranth_nandi/stet-check` (`0.2.1` / `0.2.2` / `0.2.3`).
Remaining packages to publish (if desired on npm):
```powershell
cd packages/create-stet-source && npm publish --access public
cd packages/outbound-gate      && npm publish --access public
cd packages/verify-slip        && npm publish --access public
cd packages/relay-scan         && npm publish --access public
```
Then confirm each resolves via `npm view <pkg> version`.

## 3. Deploy Origin C (Relay / Reprint Desk & Retraction Desk)
- Deploy `apps/relay/` as a static Vercel project (and optionally `apps/retraction-desk/`).
- Paste the live URL into `README.md`, `docs/SUBMISSION.md`, and `.github/workflows/canary.yml`.

## 4. Upstream Pull Requests (`cognizant-ai-labs/agentic-web`)
- Review `docs/CONTRIBUTIONS.md` and `upstream-prs/*.patch` + `*.body.md`.
- Push branches and open PRs/comments under your GitHub handle.

## 5. Video & Final Submit
- Record the 110-second public YouTube video in your own voice (no AI voice/avatar, no unlicensed music) using `docs/VIDEO-FINAL.md`.
- Upload as **Public**, paste the URL into `README.md`, `docs/SUBMISSION.md`, and `docs/DEVPOST-FIELDS.md`, flip guard 9 in `tests/readme.test.mjs`, tag `submission-3`, and press **Submit** before **11 January 2027, 16:00 UTC**.
- Keep all live origins running through **18 January 2027**.
