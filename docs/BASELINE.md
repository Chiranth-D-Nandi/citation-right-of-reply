# Baseline Verification

- **Date:** `2026-12-23`
- **Commit:** `860f51a` (branch `submission/phase-1-video`)

## Live HTTP status codes

```text
https://registry.npmjs.org/@chiranth_nandi%2fstet-check   -> 200
https://citation-right-of-reply-writer.vercel.app/        -> 200
https://citation-right-of-reply-source.vercel.app/        -> 200
```

## Full gate results

```text
node scripts/build.mjs                  -> BUILD OK
npm run check:sync                      -> check:sync OK (4 files identical across package, writer, and source)
npm test                                -> 23 pass, 0 fail (tests/unit.test.mjs, tests/adversarial.test.mjs)
npm test --prefix packages/stet-check   -> 23 pass, 0 fail
node eval/run_eval.mjs                  -> agreement: 23/24 (95.8%)
                                           Miss: C21 (quotation): expected [unknown_passage] / conflict, got [number_not_found,unknown_passage] / conflict
node --test tests/readme.test.mjs       -> 10 pass, 0 fail
npx playwright test tests/ --reporter=line -> 16 passed (11.0s)
```

## Note on Playwright config

`tests/*.spec.mjs` expect the local dual-origin server (`node scripts/serve.mjs`, serving `http://localhost:8801/` and `http://127.0.0.1:8802/`). In CI (`.github/workflows/ci.yml`), `node scripts/serve.mjs &` is started before `npx playwright test tests/ --reporter=line`.
