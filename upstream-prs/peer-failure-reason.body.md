# Preserve diagnostic text when a peer fetch ends with no status or error

In `conformance/public_fetch.mjs`, `PublicFetch.endText(file)` returns `file.error` directly when `file.status === null`. If a fetch fails without populating `file.error`, diagnostics lose the failure reason and print an empty or undefined value.

This patch adds a concise fallback string (`"no response (network error or CORS block)"`) so reports always state why the request did not receive an HTTP response.
