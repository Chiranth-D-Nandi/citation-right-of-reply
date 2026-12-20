import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const target = path.join(ROOT, "apps", "source", "record.json");
const args = process.argv.slice(2);
const isReset = args.includes("--reset");
const isRetract = args.includes("--retract");

async function main() {
  if (isReset) {
    const base = await readFile(path.join(ROOT, "records", "exaggeration", "record.json"), "utf8");
    await writeFile(target, base, "utf8");
    console.log("Reset apps/source/record.json back to records/exaggeration/record.json (v3, current).");
    return;
  }

  const record = JSON.parse(await readFile(target, "utf8"));
  const nextVersion = Number(record.version || 0) + 1;
  const today = new Date().toISOString().slice(0, 10);

  record.version = nextVersion;
  if (isRetract) {
    record.status = "retracted";
    record.notice = `Retracted in simulated update v${nextVersion} on ${today}: editors withdrew the primary finding pending re-analysis.`;
  } else {
    record.status = "corrected";
    record.notice = `Simulated correction v${nextVersion} (${today}): passage p1 revised from 40% to 35% exaggerated advice after re-coding of press releases.`;
    if (Array.isArray(record.passages) && record.passages[0]) {
      record.passages[0].text = record.passages[0].text.replace(/\b40%\b/, "35%");
    }
  }
  record.changelog = Array.isArray(record.changelog) ? record.changelog : [];
  record.changelog.push({
    version: nextVersion,
    date: today,
    change: record.notice
  });

  await writeFile(target, JSON.stringify(record, null, 2) + "\n", "utf8");
  console.log(`Updated apps/source/record.json -> v${nextVersion} (${record.status})`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
