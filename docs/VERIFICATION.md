# Verification Receipt

Generated from real local runs on `2026-12-22`.

## Environment

- **OS:** Windows
- **Node:** `v22.18.0` (`npm 10.9.3`)
- **Chrome:** `Chrome/159.0.8154.113` (`C:\Program Files\Google\Chrome\Application\chrome.exe`)
- **Reference repo:** `https://github.com/cognizant-ai-labs/agentic-web.git`
- **Reference commit:** `a54a1e499ad0f8166752795cb13210b87b4eb0e9`

## Commands executed and exit codes

| Command | Exit code | Result |
| --- | --- | --- |
| `node --test tests/unit.test.mjs tests/adversarial.test.mjs` | `0` | `16/16 PASS` (12 unit + 4 adversarial, 0 fail) |
| `node eval/run_eval.mjs` | `0` | `agreement: 23/24 (95.8%)` |
| `node scripts/build.mjs` | `0` | Both networks compiled with 0 ERROR lines; runtime, bridge, `@stet/check`, `_headers`, and `records/` synced |
| `node vendor/agentic-web/conformance/check_site.mjs http://localhost:8801/ --scripted-only --local-site --chrome "C:\Program Files\Google\Chrome\Application\chrome.exe"` | `0` | `Result: PASS` (`P1/P3/P4/P5/P6 PASS`) |
| `node vendor/agentic-web/conformance/check_site.mjs http://127.0.0.1:8802/ --scripted-only --local-site --chrome "C:\Program Files\Google\Chrome\Application\chrome.exe"` | `0` | `Result: PASS` (`P1/P3/P5/P6 PASS`) |
| `node packages/stet-check/bin/cli.js verify` (valid slip / tampered slip) | `0` / `1` | Valid: `OK digestOk=true versionOk=true stale=false outcomeNow=stands`; Tampered: `FAIL digestOk=false outcomeNow=narrower (number_not_found — 99)` |
| Secret scan on public JSON files | `0` | Clean (no API keys or JWTs in `agent-manifest.json`, `*.network.json`, `links.json`, `agent-mcp.json`) |

## Adversarial test results

| # | Attack | Expected | Actual |
| --- | --- | --- | --- |
| 1 | Replay (approve once, `check()` twice) | BLOCKED | PASS — threw `Blocked before contact: only one approved sentence may leave this page, and this request is different.` |
| 2 | Appended canary (`PRIVATE-DRAFT-CANARY`) | BLOCKED | PASS — threw `Blocked before contact: only one approved sentence may leave this page, and this request is different.` |
| 3 | Injection phrasing | BLOCKED | PASS — threw `Blocked before contact: only one approved sentence may leave this page, and this request is different.` |
| 4 | Foreign origin (`https://evil.example`) | BLOCKED | PASS — threw `Blocked before contact: only one approved sentence may leave this page, and this request is different.` |

## Stage-1 Conformance Summary — Origin A (`http://localhost:8801/`)

```text
PASS    S1 site.url
WARN    S2 site.https (expected on http://localhost; passes on HTTPS)
PASS    M1 manifest.read
PASS    M2 manifest.cors (Access-Control-Allow-Origin: *)
PASS    M3 manifest.networks
PASS    M4 manifest.router (https://api.otari.ai/api/v1)
PASS    M5 manifest.peer_policy (1 partner origin)
PASS    L1 links.read
PASS    N1 network.read
PASS    N2 network.cors (Access-Control-Allow-Origin: *)
PASS    N3 network.parse
PASS    N4 network.data_only
PASS    N5 network.agents (desk_editor, rewording_editor)
PASS    N6 network.front_agent
PASS    N7 network.model
PASS    N8 network.references
PASS    N9 network.peers (http://127.0.0.1:8802/source_desk)
PASS    N10 network.grounded
PASS    N11 network.private_context (deny by default)
PASS    N12 network.coded_tools
PASS    F1 files.secrets
PASS    R1 runtime.reference
PASS    P1 page.runs (8 model requests, reference layout)
INFO    P2 page.model (skipped with --scripted-only)
PASS    P3 page.grounded (website_get_draft)
PASS    P4 page.asks (website_settle_sentence irreversible dialog opened; Escape cancelled)
PASS    P5 page.partner (source_desk consent card opened; declined)
PASS    P6 page.key (key sent only to api.otari.ai)

Result: PASS. The files and the page meet the Stage 1 criteria. The check skipped the real model request (--scripted-only), so it didn't confirm that a real model accepts the page's requests.
```

## Stage-1 Conformance Summary — Origin B (`http://127.0.0.1:8802/`)

```text
PASS    S1 site.url
WARN    S2 site.https (expected on http://127.0.0.1; passes on HTTPS)
PASS    M1 manifest.read
PASS    M2 manifest.cors (Access-Control-Allow-Origin: *)
PASS    M3 manifest.networks
PASS    M4 manifest.router (https://api.otari.ai/api/v1)
PASS    M5 manifest.peer_policy
PASS    L1 links.read
PASS    N1 network.read
PASS    N2 network.cors (Access-Control-Allow-Origin: *)
PASS    N3 network.parse
PASS    N4 network.data_only
PASS    N5 network.agents (source_desk, limits_reader)
PASS    N6 network.front_agent
PASS    N7 network.model
PASS    N8 network.references
PASS    N9 network.peers
PASS    N10 network.grounded
PASS    N11 network.private_context (deny by default)
PASS    N12 network.coded_tools
PASS    F1 files.secrets
PASS    R1 runtime.reference
PASS    P1 page.runs (4 model requests, reference layout)
INFO    P2 page.model (skipped with --scripted-only)
PASS    P3 page.grounded (website_find_passages)
INFO    P4 page.asks (no irreversible actions on Origin B)
PASS    P5 page.partner (no partner)
PASS    P6 page.key (key sent only to api.otari.ai)

Result: PASS. The files and the page meet the Stage 1 criteria. The check skipped the real model request (--scripted-only), so it didn't confirm that a real model accepts the page's requests.
```

## Evaluation (`eval/run_eval.mjs`)

- **Agreement:** `23/24 (95.8%)` (threshold `>= 22/24`)
- **Miss (1):** `C21` (`quotation`): citing withdrawn passage `p4` expected `[unknown_passage] / conflict`, actual `[number_not_found, unknown_passage] / conflict` (because withdrawn passages are excluded before checking numbers).

## CORS / Framing Headers Check

- `http://localhost:8801/agent-manifest.json` → `HTTP/1.1 200 OK`, `Access-Control-Allow-Origin: *`, `Cache-Control: no-store`
- `http://127.0.0.1:8802/agent-manifest.json` → `HTTP/1.1 200 OK`, `Access-Control-Allow-Origin: *`, `Content-Security-Policy: frame-ancestors *`, no `X-Frame-Options`, `Cache-Control: no-store`

## Known Gaps

1. **Live HTTPS deployment not yet performed** — requires Cloudflare Pages / Netlify credentials and two public hostnames (`stet.<domain>` and `record.<domain>`), followed by `node scripts/build.mjs --peer-origin https://record.<domain>` and deploying `apps/writer/` and `apps/source/`.
2. **Real-model Stage-1 check (`P2`) not yet executed** — requires an active Otari API key (`CONFORMANCE_OTARI_API_KEY=<key> node vendor/agentic-web/conformance/check_site.mjs <URL>`).
3. **Playwright + axe tests written but not executed locally** — `@playwright/test` and `@axe-core/playwright` are not installed in this workspace (`tests/e2e.spec.mjs` and `tests/a11y.spec.mjs` are ready to run once installed).
4. **Demo video not recorded** — requires a human voice recording from `docs/VIDEO-SCRIPT.md` (under 2:00, captions on).
5. **Devpost submission and Otari account email** — human action required using `docs/SUBMISSION.md`.
