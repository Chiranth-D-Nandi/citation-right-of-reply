# STET : Performance & Bundle Audit

Measured on `2026-12-22` (local Windows environment, Node `v22.18.0`, Chrome `159.0.8154.113`).

## Bundle sizes (uncompressed on disk)

### Origin A (`apps/writer/`)
| Extension | Total bytes | File count |
| --- | ---: | ---: |
| `.js` | 2,052,542 | 44 |
| `.json` | 17,930 | 12 |
| `.md` | 18,326 | 1 |
| `.mjs` | 12,604 | 4 |
| `.css` | 12,563 | 1 |
| `.txt` | 10,349 | 1 |
| `.html` | 6,831 | 2 |
| `.svg` | 686 | 2 |
| `_headers` | 283 | 1 |

### Origin B (`apps/source/`)
| Extension | Total bytes | File count |
| --- | ---: | ---: |
| `.js` | 2,020,080 | 42 |
| `.json` | 19,050 | 13 |
| `.md` | 18,326 | 1 |
| `.mjs` | 12,604 | 4 |
| `.css` | 12,563 | 1 |
| `.txt` | 10,349 | 1 |
| `.html` | 4,288 | 2 |
| `.svg` | 686 | 2 |
| `_headers` | 376 | 1 |

### Top 5 largest files (`apps/writer/`)
| Bytes | Path | Note |
| ---: | --- | --- |
| 1,574,315 | `apps/writer/runtime/generated/agent-runner.bundle.js` | Unmodified upstream reference runtime (`D3`) |
| 105,845 | `apps/writer/runtime/ui.js` | Unmodified upstream reference runtime |
| 43,677 | `apps/writer/runtime/runner.js` | Unmodified upstream reference runtime |
| 35,263 | `apps/writer/runtime/engine.js` | Unmodified upstream reference runtime |
| 23,505 | `apps/writer/site.js` | Stet app code |

## Budget comparison

| Metric | Budget | Measured | Verdict |
| --- | --- | --- | --- |
| Single file un-gzipped | <= 300 KB | `1,574,315 B` (`agent-runner.bundle.js`, upstream runtime) | FAIL (S1, waived by `D3`) |
| Stet's own largest file | <= 300 KB | `23,505 B` (`site.js`) | PASS |
| Third-party requests (CSS/fonts/CDNs) | 0 | 0 (`desk.css` has zero external URLs) | PASS |
| Runtime duplications | 1 copy, byte-identical | `39/39` files match pinned commit, `0` diffs | PASS |
| Assistant controls interactive (local `check_site.mjs`) | <= 15 s (P1) | PASS (local Chrome run completed within seconds) | PASS |
| LCP / CLS / INP / Heap / 3-region TTFB | see §8 | Not measured (`@playwright/test` & live URLs pending) | UNVERIFIED |
