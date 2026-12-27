# Signing Keys (`stet.key/1`)

This document describes the Ed25519 signing key published by the Stet demonstration source origin (`https://citation-right-of-reply-source.vercel.app/.well-known/stet-key.json`).

## What the key attests

- The key attests **origin authorship only**: that a `stet.reply/1` slip was signed by the holder of the private key matching `kid` (`stet-source-1`).
- It does **not** attest truth, scientific consensus, peer review, or endorsement by BMJ or the paper's authors. The source origin is a demonstration record operated by Stet.
- Signed bytes are domain-separated: `utf8("stet.reply/1\n" + canonical(unsignedSlip))`, where `canonical()` is the single NFC-normalised, recursively key-sorted JSON serialiser in `@chiranth_nandi/stet-check`.

## Published key location

- Primary URL: `https://citation-right-of-reply-source.vercel.app/.well-known/stet-key.json`
- Headers: `Cache-Control: public, max-age=300` and `Access-Control-Allow-Origin: *`
- Offline snapshot: `research/relay/verified-key.json`

## Private key storage

- Stored only in the Vercel environment variable `STET_SOURCE_PRIVATE_JWK` on the source project.
- Never committed to Git, never logged, never returned in API responses or build artefacts.
- When `STET_SOURCE_PRIVATE_JWK` is absent at runtime, `POST /api/sign` refuses with HTTP `503` and `{ "ok": false, "reason": "key_unconfigured" }`.

## Rotation

1. Generate a new Ed25519 keypair offline with the next sequential key id (for example, `stet-source-2`).
2. Update `STET_SOURCE_PRIVATE_JWK` in Vercel to the new private JWK.
3. Publish the new key at `/.well-known/stet-key.json` with `"status": "active"`.
4. Keep the previous public key published (in a `retired` list or under its `kid` endpoint) with `"status": "retired"` for at least **12 months** so older receipts can still be audited offline while new deliveries refuse retired keys.

## Revocation

- If a private key is suspected compromised, set its published `"status"` to `"revoked"` immediately, rotate to a new `kid`, and remove the compromised key from active signing.
- Verifying origins reject any `retired` or `revoked` key on new reply delivery (`POST /api/deliver`).
- Existing offline snapshots remain committed as historical evidence and are never deleted.
