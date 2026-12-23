import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const DOI = process.argv[2] || "10.1038/s41586-020-2801-z";
const MAILTO = process.env.CROSSREF_MAILTO || "chiranth.nandi@gmail.com";

function isoDate(entry) {
  const parts = entry?.updated?.["date-parts"]?.[0];
  if (!parts || parts.length < 1) return null;
  const [y, m = 1, d = 1] = parts;
  return `${String(y).padStart(4, "0")}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

async function main() {
  const url = `https://api.crossref.org/works/${encodeURIComponent(DOI)}`;
  const res = await fetch(url, {
    headers: {
      "User-Agent": `StetRetractionDesk/0.1 (mailto:${MAILTO})`
    }
  });
  if (!res.ok) {
    throw new Error(`Crossref returned HTTP ${res.status} for ${DOI}`);
  }
  const json = await res.json();
  const msg = json.message;
  const updatedBy = msg["updated-by"] || [];
  const retractions = updatedBy.filter((u) => String(u.type).toLowerCase() === "retraction");
  const concerns = updatedBy.filter((u) => String(u.type).toLowerCase() === "expression_of_concern");
  const corrections = updatedBy.filter((u) => String(u.type).toLowerCase() === "correction");

  const firstRetraction = retractions[0] || null;
  const noticeDate = firstRetraction ? isoDate(firstRetraction) : null;
  const noticeDoi = firstRetraction?.DOI || "";
  const title = (msg.title && msg.title[0]) || DOI;
  const retrievedAt = new Date().toISOString();

  const passages = [];
  if (firstRetraction) {
    passages.push({
      id: "p1",
      text: `Crossref updated-by reports retraction of "${title}" (${DOI}) on ${noticeDate || "unknown date"} (notice DOI: ${noticeDoi}, sources: ${[...new Set(retractions.map((r) => r.source))].join(", ")}).`,
      locator: `Crossref updated-by (${noticeDoi})`,
      validFrom: noticeDate || retrievedAt.slice(0, 10),
      validTo: null,
      knownAt: retrievedAt
    });
  } else {
    passages.push({
      id: "p1",
      text: `No retraction entry was found in Crossref updated-by for "${title}" (${DOI}) as of ${retrievedAt.slice(0, 10)}.`,
      locator: "Crossref updated-by",
      validFrom: retrievedAt.slice(0, 10),
      validTo: null,
      knownAt: retrievedAt
    });
  }
  if (concerns.length) {
    const dates = [...new Set(concerns.map(isoDate).filter(Boolean))].sort();
    passages.push({
      id: "p2",
      text: `Expressions of concern recorded in Crossref updated-by on ${dates.join(", ")}.`,
      locator: "Crossref updated-by (expression_of_concern)",
      validFrom: dates[0] || retrievedAt.slice(0, 10),
      validTo: null,
      knownAt: retrievedAt
    });
  }

  const record = {
    source: `Crossref Retraction Desk (${DOI})`,
    home: "https://citation-right-of-reply-source.vercel.app/",
    version: 4,
    status: firstRetraction ? "retracted" : "current",
    notice: firstRetraction
      ? `Retracted per Crossref updated-by (notice ${noticeDoi}, ${noticeDate || "date unknown"}). Data: Crossref / Retraction Watch (CC0). Retrieved ${retrievedAt}.`
      : `Not retracted in Crossref updated-by as of ${retrievedAt}.`,
    design: "observational",
    population: "published article",
    population_words: ["article", "paper", "study", "superconductivity"],
    passages,
    limits: [
      {
        id: "l1",
        text: "Crossref and Retraction Watch data are CC0; coverage lags publication and papers without DOIs are not represented.",
        validFrom: retrievedAt.slice(0, 10),
        validTo: null,
        knownAt: retrievedAt
      },
      {
        id: "l2",
        text: "A paper under investigation but not yet formally retracted answers not retracted in this dataset.",
        validFrom: retrievedAt.slice(0, 10),
        validTo: null,
        knownAt: retrievedAt
      }
    ],
    meta: {
      doi: msg.DOI,
      title,
      container: (msg["container-title"] && msg["container-title"][0]) || "",
      published: noticeDate || "",
      url: `https://doi.org/${msg.DOI}`,
      licence: "CC0 (Crossref / Retraction Watch; citation requested)",
      retrievedAt,
      counts: {
        retractions: retractions.length,
        expressionsOfConcern: concerns.length,
        corrections: corrections.length
      }
    },
    changelog: [
      {
        version: 4,
        date: retrievedAt.slice(0, 10),
        change: `Fetched from Crossref REST API updated-by (polite pool) on ${retrievedAt}`
      }
    ]
  };

  const outPaths = [
    path.join(ROOT, "apps", "retraction-desk", "record.json"),
    path.join(ROOT, "records", "retraction-desk", "record.json")
  ];
  for (const p of outPaths) {
    fs.mkdirSync(path.dirname(p), { recursive: true });
    fs.writeFileSync(p, JSON.stringify(record, null, 2) + "\n", "utf8");
    console.log("Wrote", p);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
