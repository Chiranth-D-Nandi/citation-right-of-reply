import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const target = process.argv[2] || path.join(ROOT, "research/relay/citing-sites.json");

if (!fs.existsSync(target)) {
  console.error(`Missing citing-sites file: ${target}`);
  process.exit(1);
}

const data = JSON.parse(fs.readFileSync(target, "utf8"));
const citing = Array.isArray(data.citing) ? data.citing : [];
const errors = [];

for (let i = 0; i < citing.length; i++) {
  const c = citing[i];
  let parsed;
  try {
    parsed = new URL(c.origin);
    if (parsed.protocol !== "https:") errors.push(`citing[${i}]: origin must be https: (${c.origin})`);
  } catch {
    errors.push(`citing[${i}]: invalid origin URI (${c.origin})`);
  }
  if (!c.capabilityEvidence) {
    errors.push(`citing[${i}]: missing capabilityEvidence`);
  }
  if (c.acceptsReply === true && !/https?:\/\//.test(String(c.capabilityEvidence || ""))) {
    errors.push(`citing[${i}]: acceptsReply=true requires descriptor URL in capabilityEvidence`);
  }
}

if (data.counts && typeof data.counts.thirdPartyCitingPages === "number") {
  const actualThirdParty = citing.filter((c) => !c.selfCiting).length;
  if (data.counts.thirdPartyCitingPages !== actualThirdParty) {
    errors.push(`counts.thirdPartyCitingPages (${data.counts.thirdPartyCitingPages}) !== actual (${actualThirdParty})`);
  }
}

if (errors.length) {
  for (const e of errors) console.error("ERROR:", e);
  process.exit(1);
}

console.log(`validate-citing OK: ${citing.length} citing entries validated (${target})`);
