# Limits and Honest Disclosure

Stet is designed to be verifiable and honest about what it does not do.

## Interaction model

**Advisory only:** one sentence, after drafting; never copy review; the source has no veto; the writer can publish against a slip.

## Deterministic check limitations

- **Lexical matching only:** `checkSentence` inspects exact normalised quoted substrings, numeric tokens (plus `half`, `twice`, `double`, `doubles`, `doubled`), regex-matched causal verbs vs. hedge words, population phrases, published passage ids, and record retraction status. Synonyms, paraphrases, implied causation, and context shifts escape these checks.
- **Never decides truth:** A passing check means no coded lexical mismatch was detected against the cited passages : it does not prove the sentence or the underlying study is true.
- **Source's voice and writer's judgement remain authoritative:** A source can still reply `disputes` even when zero lexical issues fire, and a writer can still choose to keep their original wording.
- **`no_reply` is never approval:** If the source desk is offline, times out, returns invalid JSON, or fails validation, Stet records `no_reply`. Silence never counts as `stands`.

## Demo mode disclosure

When no visitor API key is configured, the writer's desk runs a **disclosed demo mode**: it fetches the live `record.json` from Origin B, enforces the exact same one-use `OutboundGate` and consent card, runs the real deterministic `checkSentence` / `outcome` checks, and displays a scripted source reply drawn from a recorded fixture. A persistent banner discloses this state. When a visitor provides an Otari BYOK key, the reference runtime executes the live network against the router.

## Security and optional shared store

- **No backend runs the agent network:** Both origins are static bundles executed in the visitor's browser.
- **BYOK key scoping:** A visitor's API key is stored only in browser storage and sent only to the configured LLM router. A visible **Delete my key** control clears it.
- **Optional Supabase store:** By default slips stay in `localStorage` (`stet.slips.v1`). If an optional Supabase project is configured in `apps/writer/config/optional-supabase.js`, only the **anon key** is used in page code : never in `agent-manifest.json`, `*.network.json`, `links.json`, or `agent-mcp.json`. The anon key is public by design; PostgreSQL row-level security (RLS) enforces the append-only policy (select allowed, insert allowed with length check, no update or delete). If a write is blocked or offline, Stet degrades cleanly to local storage (`durable: false`).

## Known unimplemented items

- Live public HTTPS deployment requires hosting credentials (Cloudflare Pages / Netlify) and a custom domain.
- Public YouTube demo video requires human voice recording from `docs/VIDEO-SCRIPT.md`.
- Real-model Stage-1 conformance check (`P2`) requires an active Otari API key (`CONFORMANCE_OTARI_API_KEY`).

## Trust Ladder (integrity vs. authorship)

1. **Tier 1 : Integrity hash (built today):** every reply slip carries a SHA-256 `digest` of the normalised sentence so offline verifiers detect tampering.
2. **Tier 2 : Origin-fetched record (built today):** the record is served via HTTPS CORS from the source origin (`record.json`).
3. **Tier 3 : Ed25519 signature (not yet built):** cryptographic signature verified against `/.well-known/stet-key.json`.
4. **Tier 4 : Named human approval (not yet built):** explicit sign-off by a named editor or author at the source.

Note: a SHA-256 digest proves **integrity** (the sentence matches the slip), not cryptographic authorship or truth. Origin B is a **demonstration record** hosted for this challenge : it is **not operated by the authors or BMJ**.
