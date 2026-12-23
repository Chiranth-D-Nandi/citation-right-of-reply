import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";

const ROOT = path.resolve(import.meta.dirname, "..");
const OUT_DIR = path.join(ROOT, "docs", "images");
const WRITER_URL = process.env.STET_WRITER_URL || "https://citation-right-of-reply-writer.vercel.app/";
const SOURCE_URL = process.env.STET_SOURCE_URL || "https://citation-right-of-reply-source.vercel.app/";

fs.mkdirSync(OUT_DIR, { recursive: true });

let chromium;
try {
  ({ chromium } = await import("playwright"));
} catch {
  console.error("Playwright is not installed. Run: npm install -D playwright");
  process.exit(1);
}

const browser = await chromium.launch({ headless: true });
try {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });

  // 1. Writer page after clicking s3 (showing CONFLICT)
  const writerPage = await ctx.newPage();
  await writerPage.goto(WRITER_URL, { waitUntil: "networkidle" });
  const s3 = writerPage.locator("[data-select='s3']");
  await s3.waitFor({ state: "visible", timeout: 15000 });
  await s3.click();
  await writerPage.waitForTimeout(800);
  await writerPage.screenshot({ path: path.join(OUT_DIR, "writer-triaged.png"), fullPage: false });
  await writerPage.close();

  // 2. Source desk with the record and its limits
  const sourcePage = await ctx.newPage();
  await sourcePage.goto(SOURCE_URL, { waitUntil: "networkidle" });
  await sourcePage.waitForTimeout(800);
  await sourcePage.screenshot({ path: path.join(OUT_DIR, "source-reply.png"), fullPage: false });
  await sourcePage.close();

  // 3. Offline CLI verify output rendered in a terminal-styled page
  const cliOut = execFileSync(
    process.execPath,
    [
      path.join(ROOT, "packages/stet-check/bin/cli.js"),
      "verify",
      path.join(ROOT, "examples/slips/valid.json"),
      path.join(ROOT, "apps/source/record.json")
    ],
    { encoding: "utf8" }
  ).trim();

  const escaped = cliOut
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");

  const verifyPage = await ctx.newPage();
  await verifyPage.setContent(`
    <!doctype html>
    <html>
      <head>
        <meta charset="utf-8" />
        <style>
          body { margin: 0; background: #111315; color: #e8ecef; font: 16px/1.6 ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; padding: 48px; }
          .prompt { color: #7ee787; }
          .out { white-space: pre-wrap; margin-top: 16px; }
        </style>
      </head>
      <body>
        <div class="prompt">$ node packages/stet-check/bin/cli.js verify examples/slips/valid.json apps/source/record.json</div>
        <div class="out">${escaped}</div>
      </body>
    </html>
  `);
  await verifyPage.screenshot({ path: path.join(OUT_DIR, "slip-verified.png"), fullPage: false });
  await verifyPage.close();

  console.log("Wrote 3 screenshots to docs/images/");
} finally {
  await browser.close();
}
