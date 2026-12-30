export default async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Cache-Control", "no-store");
  if (req.method === "OPTIONS") {
    res.status(204).end();
    return;
  }
  // Honest empty log when no external KV/blob store is configured; never returns a fake root hash.
  res.status(200).json({
    logId: "stet-writer-log",
    alg: "SHA-256",
    rootHash: null,
    size: 0,
    storeConfigured: false,
    note: "No durable KV/blob store configured; signing returns receipt: null.",
    updatedAt: new Date().toISOString()
  });
}
