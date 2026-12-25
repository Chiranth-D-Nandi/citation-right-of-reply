# @chiranth_nandi/verify-slip

Standalone Ed25519 verifier for `stet.reply/1` slips.

```bash
npx @chiranth_nandi/verify-slip reply.json --key https://source-origin/.well-known/stet-key.json
```
Exit codes: `0` VALID, `2` TAMPERED, `3` UNKNOWN_KEY.
