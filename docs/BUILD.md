# Build Notes

- **Reference repository:** `https://github.com/cognizant-ai-labs/agentic-web.git`
- **Reference commit:** `a54a1e499ad0f8166752795cb13210b87b4eb0e9`
- **Node version:** `v22.18.0` (Node 20+ required)

## Fresh Clone Build and Test

```bash
# 0. Clone pinned reference runtime (vendor/agentic-web @ a54a1e4)
npm run setup

# 1. Build both static bundles (copies unmodified runtime, writes clean bridge, copies @stet/check, compiles HOCON, syncs records)
node scripts/build.mjs

# 2. Check package/app copies are byte-identical
npm run check:sync

# 3. Run unit + adversarial tests
npm test --prefix packages/stet-check

# 4. Run 24-case deterministic evaluation
node eval/run_eval.mjs

# 5. Serve both origins locally (localhost:8801 and 127.0.0.1:8802)
node scripts/serve.mjs
```

## Production Deployment (Vercel)

Both origins deploy directly from GitHub as separate free Vercel static projects (using `apps/writer/vercel.json` and `apps/source/vercel.json` for CORS and framing headers):

- Origin A (`apps/writer/`): `https://citation-right-of-reply-writer.vercel.app/`
- Origin B (`apps/source/`): `https://citation-right-of-reply-source.vercel.app/`

To rebuild with custom peer or router URLs:

```bash
node scripts/build.mjs \
  --peer-origin https://citation-right-of-reply-source.vercel.app \
  --router-url https://api.groq.com/openai/v1
```
