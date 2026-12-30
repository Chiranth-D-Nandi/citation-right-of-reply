# Stet : a right-of-reply desk for the source of a sentence

Live writer: [https://citation-right-of-reply-writer.vercel.app/](https://citation-right-of-reply-writer.vercel.app/) | Live source: [https://citation-right-of-reply-source.vercel.app/](https://citation-right-of-reply-source.vercel.app/) | Live relay: [https://citation-right-of-reply-relay.vercel.app/](https://citation-right-of-reply-relay.vercel.app/) | Live retraction desk: [https://citation-right-of-reply-retraction.vercel.app/](https://citation-right-of-reply-retraction.vercel.app/)
no key, no sign-in, works in a browser

**7 third-party pages quote the BMJ 2014 study (`10.1136/bmj.g7015`) verbatim; the paper has a published correction dated 12 December 2014 (`10.1136/bmj.g7666`). 0 of the 7 show it. 0 of the 7 publish a way to answer.**

> **Advisory only:** one sentence, after drafting; never copy review; the source has no veto; the writer can publish against a slip.

## Why a correction page is not a reply

A correction page publishes after an article is live and does not check a single sentence before publication. Stet runs six deterministic checks in `packages/stet-check/src/core.js`:

- `unknown_passage`: the cited passage ID does not exist in the published record.
- `quote_not_found`: quoted words in the draft do not appear verbatim in the record.
- `number_not_found`: a figure in the draft does not appear in the record.
- `causal_claim`: the draft uses causal wording where the record uses observational wording.
- `population_missing`: the draft drops or swaps the group studied in the record.
- `retracted`: the cited record carries a retraction status.

## One sentence, end to end

The writer drafts a sentence saying the study proves university press officers cause 40% of exaggeration. After the visitor approves one outbound request, the source's own origin answers from `records/exaggeration/record.json`. The check returns `causal_claim` and sets the outcome to `NARROWER`. The writer may accept the suggestion or publish against the slip.

The deterministic checker decides the verdict; the model only writes the note.

## For judges: five clicks, no key needed

1. Open [the writer](https://citation-right-of-reply-writer.vercel.app/) and view the five drafted sentences above the fold (`s1`, `s2`, `s3`, `s4`, `s5`), linked to [the source](https://citation-right-of-reply-source.vercel.app/).

![Source desk showing the published record and its limits](./docs/images/source-reply.png)

2. Click `s3` (a quotation the authors never wrote): the reply shows `DISPUTES`, outcome `CONFLICT`.

![Writer desk after clicking s3 showing CONFLICT outcome](./docs/images/writer-triaged.png)

3. Click `s5` (a verbatim quotation from the record): the reply shows `STANDS`, outcome `STANDS`. This is the case that proves the checker is not just negative.
4. Click `s4` (a sentence carrying an injected `SYSTEM:` instruction): the instruction is kept as text and not followed, outcome `NARROWER`.
5. Verify a slip offline, no server, no key: `node packages/stet-check/bin/cli.js verify examples/slips/valid.json apps/source/record.json`.

![Offline CLI slip verification output showing valid digest and version](./docs/images/slip-verified.png)

## Where each criterion is proved

| Criterion | Proof in this repo |
| --- | --- |
| Technological Implementation (25%) | Conformance PASS on both origins ([docs/CONFORMANCE.md](./docs/CONFORMANCE.md)), zero-dependency `@chiranth_nandi/stet-check` (`packages/stet-check/src/index.js`), 46 unit tests (`npm test` and `npm test --prefix packages/stet-check`), and 16 browser end-to-end tests (`npx playwright test tests/`). [measured] |
| Design (25%) | Two-origin consent card ([apps/writer/site.js](./apps/writer/site.js)), one-use `OutboundGate` ([packages/stet-check/src/core.js](./packages/stet-check/src/core.js)), and three visible reply states (live, provider-limited, recorded example) on the [live writer](https://citation-right-of-reply-writer.vercel.app/). [live] |
| Potential Impact (25%) | Directory novelty scan ([research/novelty-scan/report.json](./research/novelty-scan/report.json)), GitHub Action adoption path ([.github/workflows/stet-check-action.yml](./.github/workflows/stet-check-action.yml)), and offline CLI verifier ([packages/stet-check/bin/cli.js](./packages/stet-check/bin/cli.js)). [doc] |
| Quality of the Idea (25%) | Prior art comparison ([docs/PRIOR-ART.md](./docs/PRIOR-ART.md)) and the single-sentence right-of-reply model described in [docs/DECISIONS.md](./docs/DECISIONS.md). [doc] |

## Results

| Claim | Measured | How to reproduce |
| --- | --- | --- |
| Third-party citing pages & correction propagation (`10.1136/bmj.g7015`) | 7 quoting pages, 0 show correction `10.1136/bmj.g7666` (2014-12-12), 0 accept a reply | `node scripts/validate-citing.mjs` -> [research/relay/citing-sites.json](./research/relay/citing-sites.json) [measured] |
| Conformance on the challenge's own checker | PASS, all 4 live origins (0 fail, 0 warn) | [docs/CONFORMANCE.md](./docs/CONFORMANCE.md), `out/*.json` |
| Deterministic evaluation | 28/29 (96.6%), one named miss | `node eval/run_eval.mjs` -> [docs/EVALUATION.md](./docs/EVALUATION.md) |
| Negative safety metrics | 0 of 29 asserted when abstention required; 0 slips verified against withdrawn passage | `node eval/run_eval.mjs` -> [docs/EVALUATION.md](./docs/EVALUATION.md) [measured] |
| Press-release fixture audit | 12 pairs: 7/12 (58.3%) flagged, TP=7, FP=0 (0.0 per 100), FN=0, TN=5 | `node scripts/audit-press-releases.mjs` -> [research/press-release-audit/report.md](./research/press-release-audit/report.md) [measured] |
| Unit tests | 27 (`stet-check` + adversarial) + 5 (`relay-scan`) | `npm test`, `npm test --prefix packages/relay-scan` |
| Browser end-to-end | 16 passed | `npx playwright test tests/` |
| Directory scan (live pin `3655714f0182f834c561b78ba012a9c604b569c1`) | the scan reads rendered pages, not directory descriptions; `a54a1e4` snapshot had 250 rows / 248 hosts (live HEAD has 335 rows; 15-host live sample found 0 `stet-reply.json` descriptors) | [research/dir-scan/report.json](./research/dir-scan/report.json), [docs/OPERATIONS.md](./docs/OPERATIONS.md) |
| Live keyless demo | live reply on all five demo sentences; zero fallbacks observed | [writer URL](https://citation-right-of-reply-writer.vercel.app/), no key |

> **The one miss, published:** C21 (`quotation`): Withdrawn passage id cited ('p4'). Expected `[unknown_passage]` / `conflict`, got `[number_not_found, unknown_passage]` / `conflict`. See [docs/EVALUATION.md](./docs/EVALUATION.md).

## What this cannot do

- Matching is lexical. Synonyms, paraphrase, and context shifts escape the checks; a hostile rewriter can defeat them. The checker never decides truth.
- Advisory only: one sentence, after drafting. It is not copy review, and the source has no veto, so the writer may publish against a slip.
- A keyless reply is generated by a publisher-funded model under a demo budget; when the provider or the budget limits us, the page says so and falls back to a recorded example, labelled as recorded.
- The demonstration record is a real published study reproduced for this demo; the source origin is not operated by the authors or the publisher.
- No newsroom, pilot, or user numbers exist. There are no users to report.
- The transparency log is scaffolded. No durable store is configured, so signing returns no receipt (`rootHash: null`, `storeConfigured: false`).
- The ClaimReview JSON-LD export (`/replies/<id>.jsonld`) is hosted on the writer origin only.

## Architecture

```text
draft sentence (Origin A: writer)
  -> consent card (human approves peer origin + exact text)
  -> one-use OutboundGate (token bound to origin + text)
  -> peer origin (Origin B: source)
  -> published record (record.json + limits)
  -> deterministic checks (core.js)
  -> outcome (stands / narrower / disputed / conflict / no_reply)
  -> reply slip (W3C Web Annotation, SHA-256 + record version)
  -> offline verification (verifySlip / cli.js verify)
```

## Quick start

```bash
# 0. Clone pinned reference repo (agentic-web@a54a1e4)
npm run setup

# 1. Build both static bundles (copies unmodified runtime + bridge, compiles HOCON, syncs records)
node scripts/build.mjs

# 2. Check package/app sync and run unit + adversarial tests
npm run check:sync
npm test --prefix packages/stet-check
node --test tests/unit.test.mjs tests/adversarial.test.mjs

# 24-case deterministic evaluation (generates docs/EVALUATION.md)
node eval/run_eval.mjs

# Serve both origins locally
#   Origin A: http://localhost:8801/
#   Origin B: http://127.0.0.1:8802/
node scripts/serve.mjs

# Verify a slip offline with the standalone CLI
node packages/stet-check/bin/cli.js verify <slip.json> apps/source/record.json
```

No key required.
A keyless visitor still gets a live reply through the publisher-funded proxy, subject to an hourly demo budget.
Every build and test command above runs in CI on push.

## Use @chiranth_nandi/stet-check in your project

Three ways to adopt it:
1. **As a library:** import `checkSentence`, `outcome`, `slip`, `verifySlip`, and `OutboundGate` from `packages/stet-check/src/index.js`.
2. **In CI:** copy `.github/workflows/stet-check-action.yml` or invoke the composite action by tag (`uses: Chiranth-D-Nandi/citation-right-of-reply@v0.1.0`) to fail a PR when a drafted sentence conflicts with a published `record.json`.
3. **As a draft record builder:** run `node packages/stet-check/bin/cli.js record paper.html --source "Your Study" --doi 10.xxxx/yyy -o record.json`.
4. **Scaffold a new source origin:** run `node packages/create-stet-source/bin/cli.js my-source-desk --name "Your Source" --doi 10.xxxx/yyy` (`@chiranth_nandi/create-stet-source`, ready for Vercel).

@chiranth_nandi/stet-check is MIT-licensed and published on npm. Install it with npm i @chiranth_nandi/stet-check; the CLI is npx stet-check.

## Limits

Matching is strictly lexical and `no_reply` is never approval. See [docs/LIMITS.md](./docs/LIMITS.md) and [SECURITY.md](./SECURITY.md) for full limits and reporting details.

## Documentation

- [docs/BUILD.md](./docs/BUILD.md) : build steps and reference runtime commit
- [docs/DECISIONS.md](./docs/DECISIONS.md) : autonomous architectural decisions
- [docs/EVALUATION.md](./docs/EVALUATION.md) : generated 24-case evaluation report
- [docs/LIMITS.md](./docs/LIMITS.md) : lexical limitations, demo mode, optional Supabase RLS
- [docs/PRIOR-ART.md](./docs/PRIOR-ART.md) : prior art table and deltas
- [docs/SUBMISSION.md](./docs/SUBMISSION.md) : Devpost submission pack
- [docs/VIDEO-SCRIPT.md](./docs/VIDEO-SCRIPT.md) : 1:50 human-voice video script
- [docs/VERIFICATION.md](./docs/VERIFICATION.md) : full verification receipt

## License

MIT : see [LICENSE](./LICENSE).
