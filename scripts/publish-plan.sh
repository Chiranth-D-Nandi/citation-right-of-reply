#!/usr/bin/env bash
set -euo pipefail

cat <<'EOF'
Publish plan (run manually with npm 2FA — nothing is published by this script):

Already live:
  npm view @chiranth_nandi/stet-check version       # 0.2.3

Publish now (3 standalone tools):
  1. cd packages/reply-endpoint     && npm publish --access public
  2. cd packages/verify-slip        && npm publish --access public
  3. cd packages/create-stet-source && npm publish --access public

Held until matcher matches the citing-sites.json methodology:
  - packages/relay-scan (needs fragment matching, local-window correction notice check, and replyCapability probe)

Internal / private (do not publish, marked "private": true):
  - packages/contracts     (internal schemas and canonical helper)
  - packages/outbound-gate (internal writer-desk gate)

Verify after publishing:
  npm view @chiranth_nandi/reply-endpoint version
  npm view @chiranth_nandi/verify-slip version
  npm view @chiranth_nandi/create-stet-source version

One-line check for any page:
  npx @chiranth_nandi/reply-endpoint-check https://example.org
EOF
