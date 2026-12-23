# Security Policy

## Reporting a Vulnerability

Please report security issues privately through **GitHub Security Advisories** on this repository (`https://github.com/Chiranth-D-Nandi/citation-right-of-reply/security/advisories/new`).

Do not open public issues for suspected secrets exposure, cross-origin consent bypasses, or prompt-injection bugs.

## Scope & Guarantees

- **No backend holds visitor API keys:** visitor BYOK keys are stored only in the browser and sent only to the configured OpenAI-compatible router.
- **One-use outbound gate:** `OutboundGate` binds approval to `(peerOrigin, exactRequestText)` and deletes the token after first use.
- **Untrusted peer replies:** `validateReply` enforces the 4-stance enum and array/length bounds; `sanitiseNote` strips ASCII control characters and caps notes to two sentences / 600 characters.
- **Action input validation:** `action.yml` passes inputs via `env:` and rejects shell metacharacters and `..` traversal before invoking `cli.js`.
- **Optional Supabase store:** uses only the public anon key in page code; PostgreSQL row-level security enforces an append-only policy.

## Publisher-Funded Proxy Limits

- `STET_ROUTER_KEY`: primary upstream Groq key (Vercel Environment Variables only).
- `STET_ROUTER_KEY_FALLBACK`: optional secondary Gemini OpenAI-compatible key (`gemini-2.5-flash`) used only on upstream `429` or `5xx`.
- `MAX_TOKENS_CAP`: `900` tokens per request.
- `PER_IP_PER_HOUR`: `60` requests per hour per `sha256(IP + User-Agent)` bucket.
- `STET_DAILY_MAX`: default `400` requests per day (in-memory per serverless instance and therefore approximate).
