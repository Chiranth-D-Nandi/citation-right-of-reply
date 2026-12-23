# Stet Protocol Specification (v1)

This document specifies the wire formats and conformance requirements for **Stet** — a right-of-reply protocol between a writer's origin (Origin A) and a source's origin (Origin B).

## 1. `stet-link/v1` — Outbound question format

Only a single human-approved attributed sentence may leave Origin A for a specific Origin B:

```text
Reply on the record. Sentence: "<trimmed sentence>"
```

- Approval is bound to `(peerOrigin, exactRequestText)` and **consumed on first use** (`OutboundGate`).
- Replays, appended text, instruction injections, and mismatched origins MUST throw before any network request.

## 2. `stet-reply/v1` — Untrusted source reply schema

Every reply from Origin B is validated strictly as untrusted data:

```json
{
  "stance": "stands | narrower | disputes | cannot_say",
  "cited": ["p1"],
  "note": "At most two sentences, max 600 chars, control characters stripped."
}
```

- `stance`: required enum in `{"stands","narrower","disputes","cannot_say"}`. Anything else MUST be rejected as `no_reply` (`"unreadable reply"`).
- `cited`: required array of 0–20 non-empty strings (each ≤ 64 chars). Resolved against the published (non-withdrawn) passages of the record.
- `note`: optional string ≤ 600 chars, ASCII control characters stripped, truncated to at most two sentences.
- A silent, offline, or unreadable peer MUST yield `no_reply` — never `stands`.

## 3. `stet-slip/v1` — Portable W3C Web Annotation reply slip

```json
{
  "@context": "http://www.w3.org/ns/anno.jsonld",
  "type": "Annotation",
  "motivation": "replying",
  "created": "<ISO-8601>",
  "creator": { "id": "<source origin>", "name": "<source name>" },
  "target": {
    "type": "TextQuoteSelector",
    "exact": "<sentence>",
    "digest": "sha256-<64 hex chars>"
  },
  "body": { "type": "TextualBody", "value": "<sanitised note>", "purpose": "commenting" },
  "stet:stance": "stands | narrower | disputes | cannot_say",
  "stet:outcome": "stands | narrower | disputed | cannot_say | conflict | no_reply",
  "stet:issues": [{ "code": "<issue_code>", "detail": "<string>" }],
  "stet:passages": ["p1"],
  "stet:recordVersion": 3,
  "stet:recordDigest": "sha256-<64 hex chars>",
  "stet:verifiedAgainst": {
    "recordDigest": "sha256-<64 hex chars>",
    "version": 3,
    "retrievedAt": "<ISO-8601>"
  }
}
```

- `verifySlip(slip, record)` recomputes both `target.digest` (normalised sentence) and `stet:recordDigest` (canonical `{version, status, passages, limits}`).
- `ok` MUST require `digestOk === true && versionOk === true && recordDigestOk === true && issues.length === 0` (unless an explicit `--allow-unbound` flag is passed for legacy slips).

## 4. `stet-policy/v1` — Published source consent terms

Served at `/.well-known/stet-policy.json` with `Access-Control-Allow-Origin: *`:

```json
{
  "protocol": "stet-policy/v1",
  "operator": "<who operates this desk>",
  "advisoryOnly": true,
  "oneQuestionPerSentence": true,
  "maxQuoteChars": 400,
  "retainDays": 90,
  "allowPublicSlip": true,
  "noVeto": true,
  "updatedAt": "2026-12-23"
}
```

## 5. Trust Ladder

1. **Tier 1 (built):** SHA-256 sentence + record integrity digests (`digest`, `stet:recordDigest`).
2. **Tier 2 (built):** Record served over HTTPS with CORS from the source origin (`record.json`).
3. **Tier 3 (planned):** Ed25519 signature verified against `/.well-known/stet-key.json`.
4. **Tier 4 (planned):** Named human approval at the source.

## 6. Origin roles & Conformance check

Stet defines two origin roles:
- **`--role=source` (Origin B):** MUST publish `agent-manifest.json`, `record.json`, and `/.well-known/stet-policy.json` with `Access-Control-Allow-Origin: *`, and MUST be framable (no `X-Frame-Options: DENY`).
- **`--role=writer` (Origin A):** MUST publish `agent-manifest.json`, `links.json`, `site-actions.js`, and `/.well-known/stet-policy.json` with `Access-Control-Allow-Origin: *`.

Run:
```bash
node scripts/stet-conformance.mjs <source-origin-url> --role=source
node scripts/stet-conformance.mjs <writer-origin-url> --role=writer
```
