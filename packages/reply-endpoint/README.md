# `@chiranth_nandi/reply-endpoint`

Portable Stet reply delivery handler with strict **refuse-by-default** Ed25519 signature verification (`stet.reply/1\n` domain separation), exported `verifySlip()`, deduplication, and `stet.receipt/1` receipts.

## Usage

```js
import { createReplyHandler, verifySlip } from "@chiranth_nandi/reply-endpoint";

const handleDeliver = createReplyHandler({
  store,
  resolveKey: async (origin, kid) => fetchAllowlistedKey(origin, kid),
  expectedRecordId: "sumner-bmj-2014",
  expectedPassageId: "p1"
});
```

If neither `publicKey` nor `resolveKey` is configured, every `POST` is refused with HTTP `401` (`key_unconfigured`). It never falls back to accepting unsigned input.

## Two-button demo

Live on the reprint origin (`https://citation-right-of-reply-reprint.vercel.app/`):

- **Verify this receipt**: calls `POST /api/verify` with the stored slip `id`, re-verifies the Ed25519 signature and hashes, and displays `PASS`.
- **Tamper with the reply and check again**: calls `POST /api/verify` with `{ id, tamper: true }` (flipping one character server-side without mutating the stored slip) and displays `FAIL`.

## Tamper matrix

| Case | Expected | Actual | Result |
| --- | --- | --- | --- |
| unmodified slip | PASS, exit 0 | PASS, exit 0 | MATCH |
| one character changed in body | TAMPERED, exit 2 | TAMPERED, exit 2 | MATCH |
| one byte changed in sig | TAMPERED, exit 2 | TAMPERED, exit 2 | MATCH |
| signature removed | TAMPERED, exit 2 | TAMPERED, exit 2 | MATCH |
| kid swapped | UNKNOWN_KEY, exit 3 | UNKNOWN_KEY, exit 3 | MATCH |
| key file replaced with another origin's key | TAMPERED, exit 2 | TAMPERED, exit 2 | MATCH |
| stance changed | TAMPERED, exit 2 | TAMPERED, exit 2 | MATCH |
