# Verification Receipt

Updated `2026-12-23` from live Vercel deployments and local test runs.

## Live Deployed Origins

- **Origin A (Writer's Desk):** `https://citation-right-of-reply-writer.vercel.app/`
- **Origin B (Source's Desk : demonstration record, not operated by authors or BMJ):** `https://citation-right-of-reply-source.vercel.app/`
- **Default router:** `https://api.groq.com/openai/v1` (model `openai/gpt-oss-20b`, OpenAI-compatible BYOK)
- **GitHub:** `https://github.com/Chiranth-D-Nandi/citation-right-of-reply`
- **Reference repo:** `https://github.com/cognizant-ai-labs/agentic-web.git` at commit `a54a1e499ad0f8166752795cb13210b87b4eb0e9`

## Live Stage-1 Conformance Summary (`conformance/check_site.mjs`)

- **Origin A (`https://citation-right-of-reply-writer.vercel.app/`, real model via `CONFORMANCE_GROQ_API_KEY`, no `--scripted-only`):**
  - `PASS S1, S2, M1–M5, L1, N1–N12, F1, R1, P1, P2, P3, P4, P5, P6`
  - **0 WARN · 0 FAIL**
  - `P2`: `api.groq.com answered 200 to the one request sent with the check's key.`
  - `P5`: `The page asked before it contacted source_desk. The check said no, and the page sent it nothing.`
  - `Result: PASS. The files and the page meet the Stage 1 criteria.`
- **Origin B (`https://citation-right-of-reply-source.vercel.app/`, real model via `CONFORMANCE_GROQ_API_KEY`, no `--scripted-only`):**
  - `PASS S1, S2, M1–M5, L1, N1–N12, F1, R1, P1, P2, P3, P5, P6` · `INFO P4` (no irreversible actions)
  - `Result: PASS. The files and the page meet the Stage 1 criteria.`

## Local Verification Commands

- `npm run setup` : verifies/clones `vendor/agentic-web` at `a54a1e499ad0f8166752795cb13210b87b4eb0e9`
- `npm run check:sync` : confirms `packages/stet-check/src/*` matches `apps/writer/stet-check/*` and `apps/source/stet-check/*`
- `npm test --prefix packages/stet-check` : unit + adversarial tests (including `recordDigest`, `cannot_say`, `unit_mismatch`, `direction_mismatch`, and `not only/just/merely` checks)
- `node eval/run_eval.mjs` : `23/24 (95.8%)` agreement (honest miss `C21`: citing withdrawn passage `p4` flags both `unknown_passage` and `number_not_found`, outcome `conflict`)
- `node packages/stet-check/bin/cli.js verify examples/slips/valid.json apps/source/record.json` : exit `0`
- `node packages/stet-check/bin/cli.js verify examples/slips/tampered.json apps/source/record.json` : exit `1`
- `node scripts/export-receipt.mjs` : exports `research/relay/verified-reply.json` (`kid=stet-source-1`, `bytes=596`, `id=43f56c2a251e5cf6`) and updates `apps/reprint/replies.json`
- `node packages/verify-slip/bin/cli.js research/relay/verified-reply.json --key ./research/relay/verified-key.json` : `PASS kid=stet-source-1 bytes=596`, exit `0`
- `node scripts/verify-tamper-matrix.mjs` : `7/7 matched` (1 PASS + 6 expected failures):

| Case | Expected | Actual | Result |
| --- | --- | --- | --- |
| unmodified slip | PASS, exit 0 | PASS, exit 0 | MATCH |
| one character changed in body | TAMPERED, exit 2 | TAMPERED, exit 2 | MATCH |
| one byte changed in sig | TAMPERED, exit 2 | TAMPERED, exit 2 | MATCH |
| signature removed | TAMPERED, exit 2 | TAMPERED, exit 2 | MATCH |
| kid swapped | UNKNOWN_KEY, exit 3 | UNKNOWN_KEY, exit 3 | MATCH |
| key file replaced with another origin's key | TAMPERED, exit 2 | TAMPERED, exit 2 | MATCH |
| stance changed | TAMPERED, exit 2 | TAMPERED, exit 2 | MATCH |

## Remaining Human / Optional Items

1. Record the 1:50 human-voice YouTube video from `docs/VIDEO-SCRIPT.md` and submit `docs/SUBMISSION.md` on Devpost.
2. Optional Wave 2 upgrades: publisher-funded serverless proxy for keyless live LLM replies, Ed25519 signature tier (`/.well-known/stet-key.json`), and a second independent Origin B operator.
3. Optional: remove the unused `stet-otari-gateway` Render service (OOM'd at 512 MB RAM) and its UptimeRobot monitor; keep both Vercel `agent-manifest.json` monitors running.
