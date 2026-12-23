# Conformance Report

## Live Origins

- **Writer (Origin A):** `https://citation-right-of-reply-writer.vercel.app/`
- **Source (Origin B : demonstration record, not operated by authors or BMJ):** `https://citation-right-of-reply-source.vercel.app/`

## Profile Note

- `.well-known/agent-card.json` and `.well-known/nsdeploy/agent-manifest.json` are **optional / not required** for this Open Agentic Web profile, so their absence is not a conformance failure.
- Both origins publish `agent-manifest.json`, compiled `*.network.json`, `links.json`, `agent-mcp.json`, and `/.well-known/stet-policy.json` with `Access-Control-Allow-Origin: *`. Origin B also serves `record.json` with CORS `*` and `Content-Security-Policy: frame-ancestors *` (no `X-Frame-Options`).

## Latest Verified Outputs

### 1. Stet Protocol Conformance (`node scripts/stet-conformance.mjs`)

```text
Checking https://citation-right-of-reply-writer.vercel.app as role=writer

PASS  manifest.http        /agent-manifest.json -> HTTP 200
PASS  manifest.cors        ACAO=*
PASS  manifest.schema      valid
PASS  policy.http          /.well-known/stet-policy.json -> HTTP 200
PASS  policy.cors          ACAO=*
PASS  policy.schema        valid
PASS  links.http           /links.json -> HTTP 200
PASS  links.cors           ACAO=*
PASS  links.schema         valid
PASS  actions.module       /site-actions.js -> HTTP 200

Result (writer): PASS (10/10 checks passed)
```

```text
Checking https://citation-right-of-reply-source.vercel.app as role=source

PASS  manifest.http        /agent-manifest.json -> HTTP 200
PASS  manifest.cors        ACAO=*
PASS  manifest.schema      valid
PASS  policy.http          /.well-known/stet-policy.json -> HTTP 200
PASS  policy.cors          ACAO=*
PASS  policy.schema        valid
PASS  record.http          /record.json -> HTTP 200
PASS  record.cors          ACAO=*
PASS  record.schema        valid
PASS  origin.frameable     no X-Frame-Options (framable)

Result (source): PASS (10/10 checks passed)
```

### 2. Official Open Agentic Web Stage-1 Checker (`conformance/check_site.mjs`)

- **Origin A (`https://citation-right-of-reply-writer.vercel.app/`):** `Result: PASS` (`S1, S2, M1–M5, L1, N1–N12, F1, R1, P1, P2, P3, P4, P5, P6 PASS` : verified with `CONFORMANCE_GROQ_API_KEY`; 0 WARN, 0 FAIL).
- **Origin B (`https://citation-right-of-reply-source.vercel.app/`):** `Result: PASS` (`S1, S2, M1–M5, L1, N1–N12, F1, R1, P1, P2, P3, P5, P6 PASS`; `INFO P4` : no irreversible actions on Origin B).

### 3. Latest `P2` Real-Model Verification (`2026-12-23`)

- Origin A (`https://citation-right-of-reply-writer.vercel.app/`): `PASS    P2 page.model: A real model accepts the page's request (§3, §6)`
- Origin B (`https://citation-right-of-reply-source.vercel.app/`): `PASS    P2 page.model: A real model accepts the page's request (§3, §6)`
