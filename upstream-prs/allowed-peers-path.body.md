# Warn when allowed_peers contains a path component

In `conformance/manifest_rules.mjs`, `ManifestRules.peerPolicy` calls `ManifestRules.originOf(peer)` which strips any path/query/hash silently. An entry such as `https://partner.example/api` therefore passes without warning, even though origin-matching runtimes only compare scheme, host, and port.

This patch checks whether the parsed URL includes a non-root pathname, search string, or hash, and emits a `warn` diagnostic naming the offending entry so manifest authors notice before deployment.
