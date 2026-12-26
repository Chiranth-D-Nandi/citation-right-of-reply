import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const receiptsPath = path.join(ROOT, "research/relay/receipts.json");

if (!fs.existsSync(receiptsPath)) {
  console.error("Missing research/relay/receipts.json");
  process.exit(1);
}

const receipts = JSON.parse(fs.readFileSync(receiptsPath, "utf8"));
let drifted = 0;
let checked = 0;

for (const r of receipts) {
  if (r.outcome !== "updated") continue;
  checked++;
  try {
    const res = await fetch(`${r.origin.replace(/\/+$/, "")}/api/deliver`, { cache: "no-store" });
    const text = await res.text();
    if (!text.includes(r.replyHash)) {
      console.error(`DRIFT: ${r.origin} does not return replyHash ${r.replyHash} on re-GET`);
      drifted++;
    } else {
      console.log(`VERIFIED: ${r.origin} serves ${r.replyHash.slice(0, 20)}...`);
    }
  } catch (err) {
    console.error(`UNREACHABLE: ${r.origin} (${err.message})`);
    drifted++;
  }
}

console.log(`verify-receipts: checked=${checked} drifted=${drifted}`);
process.exit(drifted === 0 ? 0 : 1);
