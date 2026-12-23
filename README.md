# Stet — a right-of-reply desk for the source of a sentence

Stet is a two-origin website built for the **Open Agentic Web Challenge** (*problem area: trust, discovery, and provenance — the challenge's second build option, "a tool that helps agents find or trust each other"*).

A writer's desk (`apps/writer/`, Origin A) holds drafted sentences that attribute claims, numbers, or quotations to a named source. A source's desk (`apps/source/`, Origin B) is an independent origin running that source's own published record. One human-approved sentence leaves the writer's page; the source answers on the record; code checks the answer; the writer decides; the reply is sealed as a portable W3C Web Annotation with a SHA-256 digest and record version.

> **Advisory only:** one sentence, after drafting; never copy review; the source has no veto; the writer can publish against a slip.

## The four checks in `@stet/check` (MIT)

1. **One-use `OutboundGate`** — breaks the lethal trifecta in code: only one exact, human-approved question leaves for a specific peer origin, once.
2. **Deterministic lexical checks (`checkSentence` + `outcome`)** — checks `unknown_passage`, `quote_not_found`, `number_not_found`, `causal_claim`, `population_missing`, and `retracted`.
3. **Portable W3C Web Annotation reply slip (`slip`, `verifySlip`)** — SHA-256 digest of the normalised sentence, `stet:recordVersion`, and offline third-party verification.
4. **Correction Watch (`stale`, `fetchCrossref`)** — flags slips pinned to older record versions when the source publishes a correction or Crossref/Crossmark reports an update.

## Limitations

Matching is strictly lexical. Synonyms, paraphrases, and context shifts escape these checks. The check never decides truth. `no_reply` is never an approval. See [docs/LIMITS.md](./docs/LIMITS.md).

## Use `@stet/check` in your project

Install from this repo (MIT, zero dependencies, Node 20+ and browsers):

```bash
# Pack & install locally (or use directly from packages/stet-check/)
npm pack ./packages/stet-check
node packages/stet-check/bin/cli.js verify examples/slips/valid.json apps/source/record.json
```

Three ways to adopt it:
1. **As a library:** import `checkSentence`, `outcome`, `slip`, `verifySlip`, and `OutboundGate` from `packages/stet-check/src/index.js` (`@stet/check`).
2. **In CI:** copy `.github/workflows/stet-check-action.yml` or invoke the composite action by tag (`uses: Chiranth-D-Nandi/citation-right-of-reply@v0.1.0`) to fail a PR when a drafted sentence conflicts with a published `record.json`.
3. **As a draft record builder:** run `node packages/stet-check/bin/cli.js record paper.html --source "Your Study" --doi 10.xxxx/yyy -o record.json`.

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

## Documentation

- [docs/BUILD.md](./docs/BUILD.md) — build steps and reference runtime commit
- [docs/DECISIONS.md](./docs/DECISIONS.md) — autonomous architectural decisions
- [docs/EVALUATION.md](./docs/EVALUATION.md) — generated 24-case evaluation report
- [docs/LIMITS.md](./docs/LIMITS.md) — lexical limitations, demo mode, optional Supabase RLS
- [docs/PRIOR-ART.md](./docs/PRIOR-ART.md) — prior art table and deltas
- [docs/SUBMISSION.md](./docs/SUBMISSION.md) — Devpost submission pack
- [docs/VIDEO-SCRIPT.md](./docs/VIDEO-SCRIPT.md) — 1:50 human-voice video script
- [docs/VERIFICATION.md](./docs/VERIFICATION.md) — full verification receipt

## License

MIT — see [LICENSE](./LICENSE).
