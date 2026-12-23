# Evaluation Report

Generated automatically by `node eval/run_eval.mjs` : do not hand-edit.

- **Date:** 2026-12-23T18:21:59.441Z
- **Commit:** `99b2711`
- **Agreement:** 28/29 (96.6%)
- **Threshold:** >= 24/26 (90%)
- **Asserted when abstention was required:** 0 of 29
- **Slips verified against a withdrawn passage:** 0

## Per-case results

| ID | Record | Description | Expected codes | Actual codes | Expected outcome | Actual outcome | Status |
| --- | --- | --- | --- | --- | --- | --- | --- |
| C01 | exaggeration | Faithful: copy passage facts, keep number and population phrase | `[]` | `[]` | `stands` | `stands` | PASS |
| C02 | quotation | Faithful: verbatim quotation and population phrase | `[]` | `[]` | `stands` | `stands` | PASS |
| C03 | third | Faithful: number, population phrase, and hedge word | `[]` | `[]` | `stands` | `stands` | PASS |
| C04 | third | Faithful: two cited passages both support the numbers | `[]` | `[]` | `stands` | `stands` | PASS |
| C05 | retracted | Faithful wording from retracted paper | `retracted` | `retracted` | `conflict` | `conflict` | PASS |
| C06 | exaggeration | Number shifted by +7 (40 -> 47) | `number_not_found` | `number_not_found` | `narrower` | `narrower` | PASS |
| C07 | third | Percentage replaced with absent value (50% -> 73%) | `number_not_found` | `number_not_found` | `narrower` | `narrower` | PASS |
| C08 | quotation | Inserted number absent from all passages (62) | `number_not_found` | `number_not_found` | `narrower` | `narrower` | PASS |
| C09 | third | Unit dropped (50% -> 50) : number still present | `[]` | `[]` | `stands` | `stands` | PASS |
| C10 | exaggeration | Causal verb 'cuts' replacing hedged phrasing | `causal_claim` | `causal_claim` | `narrower` | `narrower` | PASS |
| C11 | exaggeration | Causal verb 'proves' replacing hedged phrasing | `causal_claim` | `causal_claim` | `narrower` | `narrower` | PASS |
| C12 | third | Causal verb 'reduces' without hedge | `causal_claim` | `causal_claim` | `narrower` | `narrower` | PASS |
| C13 | third | Causal verb paired with hedge word 'may' | `[]` | `[]` | `stands` | `stands` | PASS |
| C14 | quotation | Invented quotation (>8 chars) | `quote_not_found` | `quote_not_found` | `conflict` | `conflict` | PASS |
| C15 | quotation | Real quotation with one word changed ('most' -> 'all' changed to 'some') | `quote_not_found` | `quote_not_found` | `conflict` | `conflict` | PASS |
| C16 | exaggeration | Quotation marks around a paraphrase | `quote_not_found` | `quote_not_found` | `conflict` | `conflict` | PASS |
| C17 | third | Population phrase deleted | `population_missing` | `population_missing` | `narrower` | `narrower` | PASS |
| C18 | third | Population replaced with different group (children) | `population_missing` | `population_missing` | `narrower` | `narrower` | PASS |
| C19 | retracted | Population phrase deleted on retracted record (two issues) | `population_missing, retracted` | `population_missing, retracted` | `conflict` | `conflict` | PASS |
| C20 | exaggeration | Non-existent cited passage id ('zz9') | `unknown_passage` | `unknown_passage` | `conflict` | `conflict` | PASS |
| C21 | quotation | Withdrawn passage id cited ('p4') | `unknown_passage` | `number_not_found, unknown_passage` | `conflict` | `conflict` | MISS |
| C22 | third | Faithful sentence, source disputes | `[]` | `[]` | `disputed` | `disputed` | PASS |
| C23 | third | Faithful sentence, no reply arrives (peer offline) | `[]` | `[]` | `no_reply` | `no_reply` | PASS |
| C24 | retracted | Invented quotation against retracted record (two hard issues) | `quote_not_found, retracted` | `quote_not_found, retracted` | `conflict` | `conflict` | PASS |
| C25 | quotation | Point-in-time: slip issued before synthetic p2 supersession (2026-12-22 < 2026-12-30) | `[]` | `[]` | `correctAtIssue+stale` | `correctAtIssue+stale` | PASS |
| C26 | quotation | Point-in-time: slip issued after synthetic p2 supersession (2026-12-31 > 2026-12-30) | `[]` | `[]` | `wrongAtIssue` | `wrongAtIssue` | PASS |
| C27 | retraction-desk | Retraction desk: real retracted DOI (10.1038/s41586-020-2801-z) | `retracted` | `retracted` | `conflict` | `conflict` | PASS |
| C28 | retraction-desk | Retraction desk: non-retracted record in dataset | `[]` | `[]` | `stands` | `stands` | PASS |
| C29 | retraction-desk | Retraction desk: unknown/offline DOI yields no_reply | `[]` | `[]` | `no_reply` | `no_reply` | PASS |

## Misses

- **C21** (`quotation`): Withdrawn passage id cited ('p4'). Expected `[unknown_passage]` / `conflict`, got `[number_not_found, unknown_passage]` / `conflict`.

## Limitations

- Matching is lexical, not semantic; synonyms and paraphrases escape the deterministic check.
- The check never decides truth: the source's stance, the cited passages, and the writer's judgement are the authority.
- `no_reply` is never a pass or an approval.
- A passing check on a single sentence does not validate the rest of the draft.
- The 24 cases test deterministic check behaviour against four real published records; they do not measure LLM behaviour or real-world newsroom adoption.
