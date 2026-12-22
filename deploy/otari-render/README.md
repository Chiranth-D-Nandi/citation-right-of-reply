# Self-Hosted Open-Source Otari Gateway (Render + UptimeRobot)

This configuration implements **Option B** from the router decision: self-hosting the open-source [Otari](https://github.com/mozilla-ai/otari) gateway on Render's free tier, backed by a free-tier upstream provider key (e.g. Groq or Google Gemini), with UptimeRobot pinging it every 5 minutes to avoid cold starts.

## 1. Deploy Otari on Render

1. Fork `https://github.com/mozilla-ai/otari` (or create a **New Web Service → Public Git repository** pointing to it).
2. Use the Blueprint in [render.yaml](./render.yaml) (or choose **Docker**, **Free** plan).
3. In the Render dashboard **Environment** tab, add your upstream free-tier key (e.g. `GROQ_API_KEY` or `GEMINI_API_KEY`) and any CORS allowed origins matching your two Vercel URLs. **Never commit any API key to Git.**
4. Once deployed, note your gateway URL: `https://<your-otari-service>.onrender.com`.

## 2. Keep it warm with UptimeRobot (free)

Create three HTTP(S) monitors (5-minute interval):
1. `https://<your-otari-service>.onrender.com/health` (prevents Render free-tier sleep)
2. `https://<writer>.vercel.app/agent-manifest.json` (checks Origin A discovery)
3. `https://<source>.vercel.app/agent-manifest.json` (checks Origin B discovery)

## 3. Point Stet at your self-hosted Otari gateway

```bash
node scripts/build.mjs \
  --peer-origin https://<source>.vercel.app \
  --router-url https://<your-otari-service>.onrender.com/api/v1
```

Then deploy `apps/writer/` and `apps/source/` to Vercel, and run Stage-1 conformance against both live URLs:

```bash
node vendor/agentic-web/conformance/check_site.mjs https://<writer>.vercel.app/
node vendor/agentic-web/conformance/check_site.mjs https://<source>.vercel.app/
```

## Notes on Cold Starts & 429s

- If the Render free service ever sleeps despite UptimeRobot, the first request can take ~50s.
- Stet's disclosed **demo mode** stays available with zero key and never shows a fake `stands` approval on failure or timeout (`no_reply` is always explicit).
