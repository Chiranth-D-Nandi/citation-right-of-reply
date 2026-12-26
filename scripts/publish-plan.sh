#!/usr/bin/env bash
set -euo pipefail

cat <<'EOF'
Publish plan (run manually with npm 2FA — nothing is published by this script):

  1. cd packages/contracts       && npm publish --access public
  2. cd packages/outbound-gate   && npm publish --access public
  3. cd packages/relay-scan      && npm publish --access public
  4. cd packages/verify-slip     && npm publish --access public
  5. cd packages/create-stet-source && npm publish --access public

Already published:
  npm view @chiranth_nandi/stet-check version

Verify after publishing:
  npm view @chiranth_nandi/relay-scan version
  npm view @chiranth_nandi/verify-slip version
  npm view @chiranth_nandi/create-stet-source version
EOF
