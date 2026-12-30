// POST /api/sign on the source origin.
// Delegates to the shared handler so the signer under test is the signer in production,
// and adapts the envelope so existing clients that read `reply` keep working.
import { createSignHandler } from "../stet-check/sign-endpoint.js";

const inner = createSignHandler({ origin: "https://citation-right-of-reply-source.vercel.app" });

export default function handler(req, res) {
  const wrap = {
    statusCode: 200,
    setHeader(name, value) { res.setHeader(name, value); return this; },
    status(code) { this.statusCode = code; return this; },
    json(body) {
      const shaped = body && body.ok && body.slip ? { ...body, reply: body.slip } : body;
      return res.status(this.statusCode).json(shaped);
    },
    end(chunk) { return res.status(this.statusCode).end(chunk); }
  };
  return inner(req, wrap);
}
