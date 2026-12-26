# Open Agentic Web Challenge : Submission Pack

Paste the fields below directly into Devpost.

## Name

Stet : let the source answer

## Pitch (<= 200 chars)

A right-of-reply desk that runs on the source's own website. One sentence leaves the writer's page; the source answers on the record; code checks the answer; the writer decides.

## Build option

Problem area: trust, discovery, and provenance : the challenge's second build option, "a tool that helps agents find or trust each other."

## Try it

No key is needed: with no key the page runs in demo mode and says so, replaying a recorded reply from the same record while running the real deterministic checks; paste a free Groq key in the panel below to see the source's agent answer live.

Open `https://citation-right-of-reply-writer.vercel.app/`, click **Ask the source** on the first sentence, approve the consent card : it names the origin, the purpose, and the exact sentence, and it allows one send. The source's desk is a second origin and also opens on its own at `https://citation-right-of-reply-source.vercel.app/`. Press **Attempt replay (must block)** to watch the gate refuse. Click **Simulate a correction** on the source's desk (or run `node scripts/simulate-correction.mjs`) to trigger **Correction Watch**.

## Description

In February 2026 Ars Technica retracted an article containing fabricated quotations; the publication's own process did not catch it : the person being quoted had to register on the site and post a comment to flag it. This is a general failure, not one case: the EBU/BBC study of 22 October 2025 found 45% of AI news answers had a significant issue; the Tow Center at Columbia found inaccurate citations in more than 60% of AI search tests across eight engines. The web now has agent registries, signed media credentials and crawler preference files, and still no channel for the person a sentence is about.

Stet is that channel: two static websites running in the visitor's browser. A writer's desk holds drafted sentences attributing claims, numbers, or quotations to a named source. A source's desk : a second origin, running that source's own published record : answers on the record whether it stands, is narrower, disputes, or cannot say. Code checks the answer; the writer decides; the reply is sealed as a portable W3C Web Annotation with a record version and a SHA-256 digest, and re-flagged by Correction Watch when the source corrects its record or Crossref reports an update.

The source desk is a **demonstration record** hosted for this challenge : it is **not operated by the authors or BMJ**.

**Four core components (MIT-licensed `@chiranth_nandi/stet-check`, in `packages/stet-check/`, published on npm):**
1. **One-use `OutboundGate`** : breaks the lethal trifecta in code: only one human-approved sentence leaves the page, once, to one origin.
2. **Deterministic lexical checks** : `unknown_passage`, `quote_not_found`, `number_not_found`, `causal_claim`, `population_missing`, and `retracted`.
3. **Portable W3C Web Annotation reply slip** : SHA-256 digest of the normalised sentence, `stet:recordVersion`, offline verifier (`verifySlip` + `stet-check verify`).
4. **Correction Watch** : flags stale slips when the source updates `record.json` or Crossref/Crossmark reports a correction/retraction.

Install from npm (`https://www.npmjs.com/package/@chiranth_nandi/stet-check`, HTTP `200`; `0.2.1` remains published and installable while `0.2.2` adds `stet:sourceId`):

```text
npm i @chiranth_nandi/stet-check
added 1 package, and audited 2 packages in 4s

found 0 vulnerabilities
npx stet-check --help
Usage:
  stet-check verify <slip.json> [<slip2.json> ...] <record.json>
  stet-check record <paper.pdf|press.html> --source "<Name>" [--doi <doi>] [-o record.json]
```

**Advisory only: one sentence, after drafting; the source has no veto; the writer can publish against a slip; the lexical check never decides truth.**

- **Evaluation:** `25/26 (96.2%)` deterministic and point-in-time evaluation (sole miss: `C21`; `0 of 24` asserted when abstention required; `0` slips verified against a withdrawn passage). See [EVALUATION.md](./EVALUATION.md).
- **Conformance:** Stage-1 `Result: PASS` on both live origins (with `P2` real-model check verified on `2026-12-23`). See [CONFORMANCE.md](./CONFORMANCE.md).

## Prior art

See [PRIOR-ART.md](./PRIOR-ART.md) for the full table comparing Stet to CommonTable, Ask the Sender (PR #286), Brief Desk, Memory Court, Agent Customs, Plainly, RSL 1.0 / IETF AIPREF / Web Bot Auth, and `jdzhrch/source-agent-benchmark`.

## Built with

HTML/CSS/JS, the unmodified reference runtime (`skills/agentify-website`), data-only HOCON compiled with `build_network.mjs`, W3C Web Annotation slips with SHA-256 sentence and record digests, Groq free tier (OpenAI-compatible direct BYOK) as the default router, Otari evaluated during development (self-hosted on Render, hit 512 MB free-tier OOM), Crossref REST API / Crossmark, optional Supabase with row-level security.

## Otari feedback

- **Account email:** `chiranth.nandi@gmail.com`
- **One problem observed:** Hosted Otari requires paid credit ($0.00 balance returns HTTP 402), a wrong base-URL suffix fails as a bare 404 without hinting at `/api/v1`, and the self-hosted open-source Otari Docker container exceeded Render's 512 MB free-tier RAM limit (`Out of memory (used over 512Mi)`) within 5 seconds of startup.
- **One improvement:** Expose the resolved model ID, an endpoint hint on 404, and remaining per-key budget in error bodies; also document/reduce minimum RAM footprint for self-hosted deployments.

## Screenshots to attach (4)

1. Draft with a **NARROWER** stance and the source's own words.
2. The consent card showing the full sentence and origin (`Send once`).
3. The issue checklist with `causal_claim` flagged and passing checks marked.
4. The **Correction Watch** banner after `v3 → v4`.

## Shared with the community

- **Live on npm (verified by `npm view`):** `https://www.npmjs.com/package/@chiranth_nandi/stet-check` (`0.2.3`, MIT, zero dependencies)
- **Ready to publish (3 standalone tools, `npm pack --dry-run` verified):**
  - `@chiranth_nandi/reply-endpoint` (`packages/reply-endpoint/`, `0.1.0`) : portable reply delivery handler and `reply-endpoint-check` CLI
  - `@chiranth_nandi/verify-slip` (`packages/verify-slip/`, `0.1.0`) : offline receipt verifier CLI
  - `@chiranth_nandi/create-stet-source` (`packages/create-stet-source/`, `0.1.0`) : scaffold a conformant source origin
- **Held before publishing:** `@chiranth_nandi/relay-scan` (`packages/relay-scan/`, `0.1.0`) until its matcher uses fragment matching, a local-window correction-notice check, and the `replyCapability` probe so it matches `research/relay/citing-sites.json`
- **Internal only (`private: true`, not published):** `@chiranth_nandi/stet-contracts` (`packages/contracts/`) and `@chiranth_nandi/outbound-gate` (`packages/outbound-gate/`)
- **One-line judge check:** `npx @chiranth_nandi/reply-endpoint-check https://example.org` tells you whether any page in the network can accept a reply. Today, for the 7 pages that quote `10.1136/bmj.g7015` verbatim, it says no.
- **Composite GitHub Action:** `Chiranth-D-Nandi/citation-right-of-reply` (`action.yml`, `.github/workflows/stet-check-action.yml`)
- **Protocol specification:** `SPEC.md` and official vendored `conformance/check_site.mjs`
- **Upstream contribution plan:** [CONTRIBUTIONS.md](./CONTRIBUTIONS.md) (`#322`, `#63`, `#300`, `#281`, `#135`: ready for human review)
- **Awesome-list PR / technical post:** Ready for human submission (include the documented `C21` miss).
