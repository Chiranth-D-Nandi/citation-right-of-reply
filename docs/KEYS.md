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

1. Generate a new Ed25519 keypair offline with `node scripts/gen-key.mjs --kid stet-source-2` (writes public `stet-key.json` and gitignored `stet-key.private.json`; never prints the private key).
2. Move the previous public key into the `previous` array inside the published `stet.key/1` document with its public `jwk` and a `retiredAt` ISO date:
   ```json
   "previous": [{ "kid": "stet-source-1", "jwk": { "kty": "OKP", "crv": "Ed25519", "x": "..." }, "retiredAt": "2027-01-01T00:00:00.000Z" }]
   ```
3. Add the old `kid` to `STET_RETIRED_KIDS` in the host environment so the origin refuses to mint new slips with the retired key (`403 kid_retired`).
4. Update `STET_SOURCE_PRIVATE_JWK`, `STET_SIGNING_KID`, and `STET_SIGNING_CREATED` in the host environment. Keep `previous` published for at least a **24-hour grace window** after rotation (and permanently for archived auditability) so cached key documents (`Cache-Control: public, max-age=60`) never cause live verification races and archived slips from 2027 keep verifying in 2030 and beyond.

## Signer scope

- This demonstration uses a single active signer key (`stet-source-1`) stored in Vercel environment settings as `STET_SOURCE_PRIVATE_JWK`.

## Revocation

- If a private key is suspected compromised, set its published `"status"` to `"revoked"` immediately, rotate to a new `kid`, and remove the compromised key from active signing.
- Verifying origins reject any `retired` or `revoked` key on new reply delivery (`POST /api/deliver`).
- Existing offline snapshots remain committed as historical evidence and are never deleted.
