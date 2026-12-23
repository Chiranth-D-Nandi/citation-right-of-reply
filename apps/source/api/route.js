// Optional publisher-funded OpenAI-compatible proxy for keyless demo runs.
// Reads STET_ROUTER_KEY (and optional STET_ROUTER_KEY_FALLBACK for Gemini) from Vercel env only.
// Never logs keys, prompts, or IPs. Rate limits are in-memory per serverless instance and therefore approximate.
import { createHash } from "node:crypto";

const UPSTREAM = "https://api.groq.com/openai/v1/chat/completions";
const FALLBACK_UPSTREAM = "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions";
const FALLBACK_MODEL = "gemini-2.5-flash";
const MAX_BODY_BYTES = 32 * 1024;
const MAX_TOKENS_CAP = 900;
const PER_IP_PER_HOUR = 60;

const ipBuckets = new Map();
let dailyDay = new Date().toISOString().slice(0, 10);
let dailyCount = 0;

function checkBudget(key) {
  const today = new Date().toISOString().slice(0, 10);
  if (today !== dailyDay) {
    dailyDay = today;
    dailyCount = 0;
  }
  const dailyMax = Number(process.env.STET_DAILY_MAX || 400);
  if (dailyCount >= dailyMax) return false;

  const now = Date.now();
  const bucket = ipBuckets.get(key) || [];
  const recent = bucket.filter((ts) => now - ts < 3600_000);
  if (recent.length >= PER_IP_PER_HOUR) {
    ipBuckets.set(key, recent);
    return false;
  }
  recent.push(now);
  ipBuckets.set(key, recent);
  dailyCount += 1;
  return true;
}

export default async function handler(req, res) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: { message: "Method not allowed" } });
  }
  const key = process.env.STET_ROUTER_KEY;
  if (!key) {
    return res.status(503).json({ error: { code: "stet_demo_unconfigured", message: "Publisher-funded key not configured; use BYOK or demo mode." } });
  }
  const rawIp = String(req.headers["x-forwarded-for"] || "anon").split(",")[0].trim();
  const rawUa = String(req.headers["user-agent"] || "unknown");
  const bucketKey = createHash("sha256").update(`${rawIp}\n${rawUa}`).digest("hex").slice(0, 16);
  if (!checkBudget(bucketKey)) {
    return res.status(429).json({ error: { code: "stet_demo_budget", message: "Daily demo budget reached, so we are showing a recorded example instead." } });
  }

  let bodyObj;
  try {
    const raw = typeof req.body === "string" ? req.body : JSON.stringify(req.body || {});
    if (Buffer.byteLength(raw, "utf8") > MAX_BODY_BYTES) {
      return res.status(413).json({ error: { message: "Request body too large (max 32 KB)." } });
    }
    bodyObj = typeof req.body === "string" ? JSON.parse(req.body) : { ...(req.body || {}) };
  } catch {
    return res.status(400).json({ error: { message: "Invalid JSON body." } });
  }

  const requestedMax = Number(bodyObj.max_tokens ?? MAX_TOKENS_CAP);
  bodyObj.max_tokens = Number.isFinite(requestedMax) && requestedMax > 0
    ? Math.min(requestedMax, MAX_TOKENS_CAP)
    : MAX_TOKENS_CAP;

  try {
    const upstreamRes = await fetch(UPSTREAM, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${key}`
      },
      body: JSON.stringify(bodyObj)
    });
    if (upstreamRes.ok) {
      const text = await upstreamRes.text();
      res.setHeader("Content-Type", upstreamRes.headers.get("content-type") || "application/json");
      return res.status(upstreamRes.status).send(text);
    }

    // Retry once against Gemini OpenAI-compatible fallback on upstream 429 or 5xx if configured.
    const fallbackKey = process.env.STET_ROUTER_KEY_FALLBACK;
    if (fallbackKey && (upstreamRes.status === 429 || upstreamRes.status >= 500)) {
      try {
        const { reasoning_effort, ...fbBase } = bodyObj;
        const fbBody = { ...fbBase, model: FALLBACK_MODEL };
        const fbRes = await fetch(FALLBACK_UPSTREAM, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${fallbackKey}`
          },
          body: JSON.stringify(fbBody)
        });
        if (fbRes.ok) {
          const fbText = await fbRes.text();
          res.setHeader("Content-Type", fbRes.headers.get("content-type") || "application/json");
          return res.status(fbRes.status).send(fbText);
        }
      } catch {
        // Fall through to wrapped original upstream error.
      }
    }

    const code = upstreamRes.status === 429 ? "stet_upstream_limit" : "stet_upstream_error";
    return res.status(upstreamRes.status).json({ error: { code, status: upstreamRes.status } });
  } catch {
    return res.status(502).json({ error: { code: "stet_upstream_error", status: 502 } });
  }
}
