# Devpost Form Fields

Paste each block verbatim into Devpost. No invented user counts, pilots, or future-tense promises.

## Project Name

Stet: a right-of-reply desk for the source of a sentence

## Elevator Pitch (<= 200 chars)

A two-origin right-of-reply desk. One sentence leaves the writer's page; the source's own origin answers on the record; deterministic code checks the reply; the writer decides.

## What it does

Stet gives the person or institution cited in a sentence a direct, structured channel to answer before publication. The writer's desk (Origin A) holds drafted sentences attributing claims, numbers, or quotations to a named source. After human approval of a single outbound sentence through a one-use `OutboundGate`, the source's own desk (Origin B, running a demonstration record of published studies) replies `stands`, `narrower`, `disputes`, or `cannot_say` with cited passage IDs. Deterministic lexical checks inspect the reply for missing quotes, missing numbers, causal wording on observational studies, missing population phrases, unknown passages, and retraction status. Every reply seals as a portable W3C Web Annotation with SHA-256 sentence and record digests, `stet:sourceId`, and point-in-time `validFrom`/`validTo` verification. Advisory only: the source has no veto, and `no_reply` is never approval.

## How we built it

- Two static web origins built on the unmodified Open Agentic Web reference runtime (`cognizant-ai-labs/agentic-web` pinned at `a54a1e4`).
- Zero-dependency MIT package `@chiranth_nandi/stet-check` (`packages/stet-check/`) published on npm, providing `OutboundGate`, `checkSentence`, `outcome`, `slip`, `verifySlip` (with `asOf` point-in-time checks), `stale`, `fetchCrossref`, and the `stet-check` CLI.
- Same-origin Vercel serverless router (`/api/route`) for keyless live demo replies with Groq (`openai/gpt-oss-20b`) and Gemini (`gemini-2.5-flash`) fallback, plus direct browser BYOK support.
- Automated verification: 23 + 25 unit/adversarial tests, 26-case evaluation (`25/26`, `96.2%`, sole miss `C21`), 10 README traceability tests, and 18 Playwright e2e/a11y/regression tests.

## What's next

Publishing additional real publisher records, extending `stet-conformance` adoption across independent origins, and improving lexical check precision against external citation-integrity corpora.

## Built with

`javascript`, `html`, `css`, `nodejs`, `vercel`, `w3c-web-annotation`, `sha256`, `crossref`, `playwright`, `axe-core`, `groq`, `gemini`

## URLs

- **Writer (Origin A):** `https://citation-right-of-reply-writer.vercel.app/`
- **Source (Origin B, demonstration record):** `https://citation-right-of-reply-source.vercel.app/`
- **Reprint / Relay (Origin C):** `https://citation-right-of-reply-relay.vercel.app/`
- **Retraction Desk (real Crossref `updated-by` data):** `https://citation-right-of-reply-retraction.vercel.app/`
- **GitHub Repository:** `https://github.com/Chiranth-D-Nandi/citation-right-of-reply`
- **npm Package:** `https://www.npmjs.com/package/@chiranth_nandi/stet-check`
- **Demo Video (Public YouTube, < 120s):** PENDING (record from `docs/VIDEO-FINAL.md`)

## Screenshots and Captions

1. `docs/images/writer-triaged.png`: Writer's Desk showing drafted sentences (`s1` to `s5`) and deterministic checks against the published record.
2. `docs/images/source-reply.png`: Source Record Desk (Origin B, demonstration record) displaying verbatim passages, locators, study limits, and record version.
3. `docs/images/slip-verified.png`: Offline CLI verification of a sealed W3C Web Annotation reply slip via `stet-check verify`.

## Otari Feedback

Not used; the publisher-funded router targets Groq with a Gemini fallback, so no Otari account exists for this entry.
