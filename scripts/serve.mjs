import http from "node:http";
import { readFile, stat } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const WRITER_DIR = path.join(ROOT, "apps", "writer");
const SOURCE_DIR = path.join(ROOT, "apps", "source");

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".ico": "image/x-icon",
  ".txt": "text/plain; charset=utf-8"
};

const CORS_FILES = new Set([
  "/agent-manifest.json",
  "/stet_desk.network.json",
  "/source_desk.network.json",
  "/links.json",
  "/agent-mcp.json",
  "/record.json"
]);

function makeServer(rootDir, { isSource = false } = {}) {
  return http.createServer(async (req, res) => {
    try {
      const urlPath = new URL(req.url || "/", "http://localhost").pathname;
      const decoded = decodeURIComponent(urlPath);
      const isCors = CORS_FILES.has(decoded) || decoded.startsWith("/.well-known/") || decoded.startsWith("/records/");

      const headers = {
        "Cache-Control": "no-store"
      };
      if (isCors) {
        headers["Access-Control-Allow-Origin"] = "*";
        headers["Access-Control-Allow-Methods"] = "GET, HEAD, OPTIONS";
        headers["Access-Control-Allow-Headers"] = "Content-Type, Authorization";
      }
      if (isSource) {
        // Explicitly allow framing from Origin A (and no X-Frame-Options)
        headers["Content-Security-Policy"] = "frame-ancestors *";
      }

      if (req.method === "OPTIONS") {
        res.writeHead(204, headers);
        res.end();
        return;
      }

      let rel = decoded.replace(/^\/+/, "");
      if (!rel || rel.endsWith("/")) rel += "index.html";
      const filePath = path.resolve(rootDir, rel);
      if (!filePath.startsWith(rootDir)) {
        res.writeHead(403, headers);
        res.end("Forbidden");
        return;
      }

      let info;
      try { info = await stat(filePath); } catch {
        // Network URLs like /stet_desk or /source_desk resolve cleanly to index.html if no file exists
        if (!path.extname(rel)) {
          const fallback = path.join(rootDir, "index.html");
          const data = await readFile(fallback);
          res.writeHead(200, { ...headers, "Content-Type": MIME[".html"] });
          res.end(data);
          return;
        }
        res.writeHead(404, headers);
        res.end("Not found");
        return;
      }
      if (info.isDirectory()) {
        const fallback = path.join(filePath, "index.html");
        const data = await readFile(fallback);
        res.writeHead(200, { ...headers, "Content-Type": MIME[".html"] });
        res.end(data);
        return;
      }

      const ext = path.extname(filePath).toLowerCase();
      const data = await readFile(filePath);
      res.writeHead(200, { ...headers, "Content-Type": MIME[ext] || "application/octet-stream" });
      res.end(data);
    } catch (err) {
      res.writeHead(500, { "Cache-Control": "no-store" });
      res.end(String(err.message || err));
    }
  });
}

const writerPort = Number(process.env.WRITER_PORT || 8801);
const sourcePort = Number(process.env.SOURCE_PORT || 8802);

makeServer(WRITER_DIR, { isSource: false }).listen(writerPort, "localhost", () => {
  console.log(`Origin A (Writer Desk):  http://localhost:${writerPort}/`);
});
makeServer(SOURCE_DIR, { isSource: true }).listen(sourcePort, "127.0.0.1", () => {
  console.log(`Origin B (Source Desk):  http://127.0.0.1:${sourcePort}/`);
});
