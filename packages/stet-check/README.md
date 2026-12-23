# @stet/check

MIT-licensed, zero-dependency deterministic checks for **Stet** : a right-of-reply desk for the source of a sentence.

Runs unchanged in Node 20+ and in modern browsers (ESM).

## What it provides

- **One-use `OutboundGate`**: enforces that only a single, human-approved question (`Reply on the record. Sentence: "..."`) leaves for a specific peer origin, and deletes the approval after one use.
- **Four deterministic lexical checks (`checkSentence` + `outcome`)**:
  1. `unknown_passage` : the reply cites a passage id not in the published (non-withdrawn) record.
  2. `quote_not_found` : a quoted phrase (≥ 8 chars) does not appear verbatim (normalised) in the published passages.
  3. `number_not_found` : a number (or word number like `half`, `twice`, `double`) outside quotes is missing from the cited passages (or all published passages when none are cited).
  4. `causal_claim` : an observational record paired with causal language without a hedge word (`associated`, `linked`, `may`, `might`, `could`, etc.).
  5. `population_missing` : a non-`"people"` study population omitted from the sentence.
  6. `retracted` : record status is `"retracted"`.
- **Portable W3C Web Annotation reply slips (`slip`, `digest`, `verifySlip`, `stale`)**: SHA-256 digest of the normalised sentence, `stet:recordVersion`, and offline verification.
- **Crossref/Crossmark helper (`fetchCrossref`, `statusFromCrossref`)**: detects corrections and retractions via `https://api.crossref.org/works/<doi>`.
- **CLI (`stet-check`)**:
  - `stet-check verify <slip.json> <record.json>`
  - `stet-check record <paper.pdf|press.html> --source "<Name>" --doi <doi> -o record.json`

## Adopt it in 10 lines

```js
import { checkSentence, outcome, slip, verifySlip } from "@stet/check";

const check = checkSentence(sentence, record, ["p1"]);
const result = outcome(check, "stands");
const annotation = await slip({
  sentence, record, check,
  stance: "stands",
  note: "Passage p1 matches the wording.",
  when: new Date().toISOString()
});
console.log(result, await verifySlip(annotation, record));
```

## Limitations

Matching is strictly lexical. Synonyms, paraphrases, and context shifts escape these checks. The check never decides truth: the source's stance, the cited passages, and the writer's judgement are the authority. A missing reply (`no_reply`) is never an approval.

## License

MIT
