# Build Notes

- **Reference repository:** `https://github.com/cognizant-ai-labs/agentic-web.git`
- **Reference commit:** `a54a1e499ad0f8166752795cb13210b87b4eb0e9`
- **Node version:** `v22.18.0` (Node 20+ required)
- **Package manager:** `npm 10.9.3`

## Local Build and Run

```bash
# 1. Copy unmodified runtime + bridge, copy @stet/check ESM modules, compile both HOCON networks, write _headers, sync records/
node scripts/build.mjs

# 2. Run unit + adversarial tests (12 unit + 4 adversarial)
node --test tests/unit.test.mjs tests/adversarial.test.mjs

# 3. Run 24-case deterministic evaluation and regenerate docs/EVALUATION.md
node eval/run_eval.mjs

# 4. Serve both origins locally (localhost:8801 and 127.0.0.1:8802)
node scripts/serve.mjs

# 5. Simulate a source correction (v3 -> v4) or reset
node scripts/simulate-correction.mjs
node scripts/simulate-correction.mjs --retract
node scripts/simulate-correction.mjs --reset
```

## Production Build

Override the peer origin before deploying both static bundles (`apps/writer/` and `apps/source/`):

```bash
node scripts/build.mjs --peer-origin https://record.<your-domain>
```

Deploy `apps/writer/` to `https://stet.<your-domain>/` and `apps/source/` to `https://record.<your-domain>/` on Cloudflare Pages or Netlify so `_headers` applies CORS on public discovery files and `frame-ancestors *` on Origin B.
