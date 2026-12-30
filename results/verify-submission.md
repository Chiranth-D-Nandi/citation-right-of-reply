# Independent verification

Run: 2026-12-30T10:08:50.267Z
Node: v22.18.0
Result: 12 PASS, 0 FAIL, 0 SKIP

| check | result | detail |
| --- | --- | --- |
| check:sync covers every src file | PASS | 9 of 9 |
| app copies identical | PASS | 45 file comparisons clean |
| npm test | PASS | 27 pass / 0 fail |
| packages/stet-check tests | PASS | 39 pass / 0 fail |
| tamper matrix | PASS | 12/12 fail closed (scripts/verify-tamper-matrix.mjs) |
| holdout eval | PASS | 28/29 (96.6%) |
| verifier accepts a signed slip | PASS | exit 0 |
| verifier refuses a tampered slip | PASS | exit 2 |
| no private JWK in the tree | PASS | 646 files scanned |
| key documents public only | PASS | 2 document(s) |
| private signing var | PASS | STET_SOURCE_PRIVATE_JWK |
| verify-slip pin | PASS | depends on ^0.3.0, stet-check is 0.3.0 |
