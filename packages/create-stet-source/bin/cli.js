#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";

const args = process.argv.slice(2);
if (args.includes("--help") || args.includes("-h")) {
  console.log(`Usage: create-stet-source <dir> [--name "Source Name"] [--doi "10.xxxx/yyy"] [--url "https://your-origin.example"]`);
  process.exit(0);
}

const targetDir = path.resolve(args[0] || "stet-source-origin");
const getFlag = (name, fallback) => {
  const idx = args.indexOf(name);
  return idx !== -1 && args[idx + 1] ? args[idx + 1] : fallback;
};

const sourceName = getFlag("--name", "Example Published Source");
const doi = getFlag("--doi", "");
const homeUrl = getFlag("--url", "https://example.org/").replace(/\/+$/, "") + "/";
const today = new Date().toISOString().slice(0, 10);

fs.mkdirSync(path.join(targetDir, ".well-known"), { recursive: true });

const manifest = {
  brand: sourceName,
  networks: [
    {
      name: "source_desk",
      front_man: "source_desk",
      hocon: "./source_desk.network.json",
      description: `Answers for ${sourceName} from its published record.`,
      tags: ["provenance", "source-record"],
      sample_queries: ["What does this published record say?", "What does it not show?"]
    }
  ],
  llm_router: {
    base_url: "https://api.groq.com/openai/v1",
    mock: false,
    byok_router: "https://api.groq.com/openai/v1"
  },
  allowed_peers: [],
  peer_policy: { mode: "closed", deny_origins: [] },
  linking: {
    protocol: "stet-link/v1",
    exports: [{ network: "source_desk", front_man: "source_desk", aliases: ["source_desk"], url: "source_desk" }],
    imports: [],
    link_updates: { mode: "browser-local" }
  },
  agent_mcp: {
    protocol: "stet-agent-mcp/v1",
    network: "source_desk",
    front_man: "source_desk",
    available: false,
    reason: "Static bundle."
  },
  deployment: { mode: "static", self_contained_runtime: true, direct_byok: true },
  actions: { version: 1, module: "./site-actions.js", bridge: "./bridge/action-bridge.html", agentTools: ["find_passages", "get_limits"] }
};

const policy = {
  protocol: "stet-policy/v1",
  version: 1,
  updatedAt: today,
  advisoryOnly: true,
  oneQuestionPerSentence: true,
  maxQuoteChars: 400,
  retainDays: 90,
  allowPublicSlip: true,
  noVeto: true,
  operator: sourceName
};

const record = {
  source: sourceName,
  home: homeUrl,
  version: 1,
  status: "current",
  notice: "",
  design: "observational",
  population: "study sample",
  population_words: ["sample", "participants"],
  passages: [
    {
      id: "p1",
      text: "Replace this passage with verbatim text from your published record.",
      locator: "Abstract",
      validFrom: today,
      validTo: null,
      knownAt: new Date().toISOString()
    }
  ],
  limits: [
    {
      id: "l1",
      text: "Replace with stated limitations of this published record.",
      validFrom: today,
      validTo: null,
      knownAt: new Date().toISOString()
    }
  ],
  meta: {
    doi,
    title: sourceName,
    published: today,
    url: doi ? `https://doi.org/${doi}` : homeUrl
  },
  changelog: [{ version: 1, date: today, change: "initial scaffolded record" }]
};

const network = {
  name: "source_desk",
  front_man: "source_desk",
  agents: [{ name: "source_desk", instructions: "Answer only from record.json passages and limits.", tools: ["website_find_passages", "website_get_limits"] }]
};

const links = { version: 1, networks: { source_desk: {} } };

const siteActions = `export async function find_passages({ query = "" } = {}) {
  const rec = await (await fetch("./record.json")).json();
  const q = String(query).toLowerCase();
  return (rec.passages || []).filter((p) => p.text.toLowerCase().includes(q));
}
export async function get_limits() {
  const rec = await (await fetch("./record.json")).json();
  return rec.limits || [];
}
`;

const vercelJson = {
  headers: [
    {
      source: "/(.*)",
      headers: [
        { key: "Access-Control-Allow-Origin", value: "*" },
        { key: "Cache-Control", value: "no-store" },
        { key: "Content-Security-Policy", value: "frame-ancestors *" }
      ]
    }
  ]
};

const indexHtml = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${sourceName} : Stet Source Desk</title>
</head>
<body>
  <h1>${sourceName}</h1>
  <p>Published source record for Stet. Advisory only; no veto.</p>
  <p><a href="./record.json">record.json</a> | <a href="./agent-manifest.json">agent-manifest.json</a> | <a href="./.well-known/stet-policy.json">stet-policy.json</a></p>
</body>
</html>
`;

const readme = `# ${sourceName} (Stet Source Origin)

Scaffolded with \`@chiranth_nandi/create-stet-source\`.

## Deploy to Vercel (3 steps)
1. Push this directory to a GitHub repository.
2. Import the repository in Vercel as a static project (no build command needed).
3. Verify conformance: \`node scripts/stet-conformance.mjs <your-vercel-url> --role=source\`.
`;

fs.writeFileSync(path.join(targetDir, "agent-manifest.json"), JSON.stringify(manifest, null, 2) + "\n");
fs.writeFileSync(path.join(targetDir, ".well-known", "stet-policy.json"), JSON.stringify(policy, null, 2) + "\n");
fs.writeFileSync(path.join(targetDir, "record.json"), JSON.stringify(record, null, 2) + "\n");
fs.writeFileSync(path.join(targetDir, "source_desk.network.json"), JSON.stringify(network, null, 2) + "\n");
fs.writeFileSync(path.join(targetDir, "links.json"), JSON.stringify(links, null, 2) + "\n");
fs.writeFileSync(path.join(targetDir, "site-actions.js"), siteActions);
fs.writeFileSync(path.join(targetDir, "vercel.json"), JSON.stringify(vercelJson, null, 2) + "\n");
fs.writeFileSync(path.join(targetDir, "index.html"), indexHtml);
fs.writeFileSync(path.join(targetDir, "README.md"), readme);

console.log(`Scaffolded Stet source origin at ${targetDir}`);
