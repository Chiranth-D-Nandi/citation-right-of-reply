# Upstream Contributions Plan (`cognizant-ai-labs/agentic-web`)

`gh` CLI is not installed in this environment, and upstream PR etiquette requires human review before posting under your GitHub account. Below are the five high-signal target issues mapped directly to working code already shipped in this repository.

| Issue | Problem | Reference implementation in Stet | Proposed upstream PR / comment | State |
| --- | --- | --- | --- | --- |
| `#322` | Tell the page when a turn's answer has been drawn so a site can inspect/check it | `apps/writer/desk.js` (extracts JSON, validates stance enum, runs quotation guard and deterministic checks, renders verdict) | Add a runtime callback/event fired when a turn's answer is final, carrying `{ turnId, rawText }`, plus a fixture test | Ready for human review / PR |
| `#63` | Browser runtime does not consistently enforce peer policy or report failed turns | `packages/stet-check/src/core.js` (`OutboundGate` — one-use token bound to `peerOrigin` + exact text) + `tests/adversarial.test.mjs` | Enforce peer allowlist/consent gate before dispatch and return explicit error state on failed turns, with unit tests | Ready for human review / PR |
| `#300` | Consent card shown for a peer that the caller's own `allowed_peers` refuses | `apps/writer/site.js` (`engine.onConsent` override + `Desk.gate.check`) | Reject disallowed peers against `allowed_peers` before invoking `onConsent`, with a regression test | Ready for human review / PR |
| `#281` | Conformance page check: behavior of real-model step (`P2`) when no key is set | `docs/CONFORMANCE.md` + `apps/writer/api/route.js` (measured publisher-funded proxy & `CONFORMANCE_GROQ_API_KEY` runs) | Comment with measured `P2` behavior (skipped without key vs `PASS` with key) and clarify docs in `conformance/README.md` | Ready for human review / comment |
| `#135` | Chat widget keyboard/focus/live-region accessibility gaps including consent card | `tests/a11y.spec.mjs` (`@axe-core/playwright`, 0 violations across 4 viewport runs) + `apps/writer/styles/desk.css` contrast overrides | Add focus management, `aria-live` status announcements, and WCAG AA contrast fixes with axe assertions | Ready for human review / PR |

## Rules before opening each PR
- Reproduce the issue cleanly against the latest `cognizant-ai-labs/agentic-web` commit.
- Keep the diff minimal, add a test in the upstream repo's own test suite, and run their tests.
- Open as a normal contributor without mentioning the challenge or contest.
