import { execFileSync } from "node:child_process";
import { access } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const PINNED_REPO = "https://github.com/cognizant-ai-labs/agentic-web.git";
const PINNED_COMMIT = "a54a1e499ad0f8166752795cb13210b87b4eb0e9";
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const DEST = path.join(ROOT, "vendor", "agentic-web");

async function exists(p) {
  try { await access(p); return true; } catch { return false; }
}

async function main() {
  if (!(await exists(DEST))) {
    console.log(`Cloning ${PINNED_REPO} into vendor/agentic-web...`);
    execFileSync("git", ["clone", "--no-checkout", PINNED_REPO, DEST], { stdio: "inherit" });
    execFileSync("git", ["-C", DEST, "checkout", PINNED_COMMIT], { stdio: "inherit" });
  }
  const head = execFileSync("git", ["-C", DEST, "rev-parse", "HEAD"], { encoding: "utf8" }).trim();
  if (head !== PINNED_COMMIT) {
    console.error(`ERROR: vendor/agentic-web is at ${head}, expected pinned commit ${PINNED_COMMIT}`);
    process.exit(1);
  }
  console.log(`OK: vendor/agentic-web verified at ${head}`);
}

main().catch((err) => {
  console.error("VENDOR SETUP FAILED:", err.message);
  process.exit(1);
});
