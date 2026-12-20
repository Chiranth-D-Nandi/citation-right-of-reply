#!/usr/bin/env bash
set -euo pipefail

echo "== 1. unit + adversarial =="
node --test tests/unit.test.mjs tests/adversarial.test.mjs | tee /tmp/stet-t1
grep -q "fail 0" /tmp/stet-t1

echo "== 2. evaluation =="
node eval/run_eval.mjs | tee /tmp/stet-t2

echo "== 3. build + two origins =="
node scripts/build.mjs
node scripts/serve.mjs &
SERVE=$!
trap 'kill $SERVE' EXIT
sleep 2

echo "== 4. Stage-1 conformance, both origins =="
CHROME="${CHROME:-./scripts/chrome-wrapper.sh}"
node vendor/agentic-web/conformance/check_site.mjs http://localhost:8801/ \
  --scripted-only --local-site --chrome "$CHROME" | tee /tmp/stet-a
node vendor/agentic-web/conformance/check_site.mjs http://127.0.0.1:8802/ \
  --scripted-only --local-site --chrome "$CHROME" | tee /tmp/stet-b
grep -q "Result: PASS" /tmp/stet-a
grep -q "Result: PASS" /tmp/stet-b
grep -q "PASS    P4" /tmp/stet-a

echo "== 5. end-to-end + a11y =="
if command -v npx >/dev/null 2>&1 && [ -d node_modules/@playwright/test ]; then
  npx playwright test tests/e2e.spec.mjs tests/a11y.spec.mjs
else
  echo "SKIP: Playwright not installed locally; install @playwright/test to run e2e/a11y."
fi

echo "== 6. no secrets in public files =="
! grep -RIn --include="*.json" -E "(sk-[A-Za-z0-9]{16,}|eyJ[A-Za-z0-9_-]{20,}\.)" \
  apps/*/agent-manifest.json apps/*/*.network.json apps/*/links.json

echo "ALL GATES PASSED"
