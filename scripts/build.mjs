import { cp, mkdir, readFile, writeFile, rm, access } from "node:fs/promises";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import path from "node:path";
import { fileURLToPath } from "node:url";

const execFileAsync = promisify(execFile);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const VENDOR = path.join(ROOT, "vendor", "agentic-web", "skills", "agentify-website");
const BUILD_SCRIPT = path.join(VENDOR, "scripts", "build_network.mjs");
const RUNTIME_SRC = path.join(VENDOR, "runtime");
const BRIDGE_SRC = path.join(VENDOR, "templates", "bridge");

const WRITER_DIR = path.join(ROOT, "apps", "writer");
const SOURCE_DIR = path.join(ROOT, "apps", "source");
const REPRINT_DIR = path.join(ROOT, "apps", "reprint");
const STET_CHECK_SRC = path.join(ROOT, "packages", "stet-check", "src");

async function exists(p) {
  try { await access(p); return true; } catch { return false; }
}

async function copyFresh(src, dst) {
  await rm(dst, { recursive: true, force: true });
  await mkdir(path.dirname(dst), { recursive: true });
  await cp(src, dst, { recursive: true });
}

async function writeHeaders(dir, networkFile, { isSource = false } = {}) {
  const lines = [
    "/agent-manifest.json",
    "  Access-Control-Allow-Origin: *",
    `/${networkFile}`,
    "  Access-Control-Allow-Origin: *",
    "/links.json",
    "  Access-Control-Allow-Origin: *",
    "/agent-mcp.json",
    "  Access-Control-Allow-Origin: *",
    "/.well-known/*",
    "  Access-Control-Allow-Origin: *"
  ];
  if (isSource) {
    lines.push("/record.json", "  Access-Control-Allow-Origin: *");
  }
  lines.push(
    "",
    "/*",
    "  Cache-Control: no-store"
  );
  if (isSource) {
    lines.push("  Content-Security-Policy: frame-ancestors *");
  }
  await writeFile(path.join(dir, "_headers"), lines.join("\n") + "\n", "utf8");
}

async function compileNetwork(hoconPath, manifestPath, outPath, runtimeDir) {
  const args = [
    BUILD_SCRIPT,
    hoconPath,
    "--manifest", manifestPath,
    "--runtime", runtimeDir,
    "--out", outPath
  ];
  const { stdout, stderr } = await execFileAsync(process.execPath, args, { cwd: ROOT });
  const combined = `${stdout}\n${stderr}`;
  process.stdout.write(stdout);
  if (stderr) process.stderr.write(stderr);
  if (/^ERROR:/m.test(combined)) {
    throw new Error(`build_network.mjs reported ERROR for ${path.basename(hoconPath)}`);
  }
}

async function main() {
  // Optional production overrides:
  //   node scripts/build.mjs --peer-origin https://record.example.com --router-url https://otari.onrender.com/api/v1
  const args = process.argv.slice(2);
  let peerOrigin = process.env.STET_PEER_ORIGIN || "";
  let routerUrl = process.env.STET_ROUTER_URL || "";
  for (let i = 0; i < args.length; i++) {
    if (args[i] === "--peer-origin" && args[i + 1]) peerOrigin = args[++i].replace(/\/+$/, "");
    if (args[i] === "--router-url" && args[i + 1]) routerUrl = args[++i].replace(/\/+$/, "");
  }

  if (!(await exists(BUILD_SCRIPT))) {
    console.log("0. vendor/agentic-web missing : running scripts/vendor.mjs...");
    await execFileAsync(process.execPath, [path.join(ROOT, "scripts", "vendor.mjs")], { cwd: ROOT });
  }

  console.log("1. Copying unmodified reference runtime and bridge...");
  await copyFresh(RUNTIME_SRC, path.join(WRITER_DIR, "runtime"));
  await copyFresh(RUNTIME_SRC, path.join(SOURCE_DIR, "runtime"));
  await copyFresh(RUNTIME_SRC, path.join(REPRINT_DIR, "runtime"));
  await copyFresh(BRIDGE_SRC, path.join(WRITER_DIR, "bridge"));
  await copyFresh(BRIDGE_SRC, path.join(SOURCE_DIR, "bridge"));
  await copyFresh(BRIDGE_SRC, path.join(REPRINT_DIR, "bridge"));

  // Replace upstream TODO bridge-actions.js scaffolding with clean, accurate bridge modules (D1).
  const writerOriginHint = process.env.STET_WRITER_ORIGIN || "https://citation-right-of-reply-writer.vercel.app";
  await writeFile(
    path.join(WRITER_DIR, "bridge", "bridge-actions.js"),
    `// Origin A shares no actions with external callers.\nexport function registerBridgeActions() {}\n`,
    "utf8"
  );
  await writeFile(
    path.join(SOURCE_DIR, "bridge", "bridge-actions.js"),
    `// Origin B read-only record bridge shared only with the configured writer origin.\nconst CALLERS = [${JSON.stringify(writerOriginHint)}];\n\nasync function loadRecord() {\n  const res = await fetch(new URL("../record.json", import.meta.url), { cache: "no-store" });\n  if (!res.ok) throw new Error(\`HTTP \${res.status}\`);\n  return res.json();\n}\n\nexport function registerBridgeActions(actions) {\n  actions.register({\n    name: "find_passages",\n    description: "Read published (non-withdrawn) passages from this demonstration source record.",\n    effect: "read",\n    callers: CALLERS,\n    inputSchema: { type: "object", properties: { query: { type: "string" } }, additionalProperties: false },\n    execute: async () => {\n      const rec = await loadRecord();\n      return { ok: true, version: rec.version, status: rec.status, passages: (rec.passages || []).filter((p) => !p.withdrawn) };\n    }\n  });\n  actions.register({\n    name: "get_limits",\n    description: "Read the authors' stated limitations from this demonstration source record.",\n    effect: "read",\n    callers: CALLERS,\n    inputSchema: { type: "object", properties: {}, additionalProperties: false },\n    execute: async () => {\n      const rec = await loadRecord();\n      return { ok: true, version: rec.version, status: rec.status, design: rec.design, population: rec.population, limits: rec.limits || [] };\n    }\n  });\n}\n`,
    "utf8"
  );

  await writeFile(
    path.join(REPRINT_DIR, "bridge", "bridge-actions.js"),
    `// Reprint origin shares no actions with external callers.\nexport function registerBridgeActions() {}\n`,
    "utf8"
  );
  console.log("2. Copying @stet/check ESM modules into all 5 static bundles...");
  for (const app of ["writer", "source", "relay", "reprint", "retraction-desk"]) {
    await copyFresh(STET_CHECK_SRC, path.join(ROOT, "apps", app, "stet-check"));
  }

  // Optionally patch peer origin and/or router URL in manifests + hocon
  let writerHocon = path.join(ROOT, "networks", "stet_desk.hocon");
  let writerManifest = path.join(WRITER_DIR, "agent-manifest.json");
  let sourceManifest = path.join(SOURCE_DIR, "agent-manifest.json");
  if (peerOrigin) {
    console.log(`   Using peer origin: ${peerOrigin}`);
    const manifestObj = JSON.parse(await readFile(writerManifest, "utf8"));
    manifestObj.allowed_peers = [peerOrigin];
    await writeFile(writerManifest, JSON.stringify(manifestObj, null, 2) + "\n", "utf8");

    const hoconText = (await readFile(writerHocon, "utf8"))
      .replaceAll("http://127.0.0.1:8802/source_desk", `${peerOrigin}/source_desk`);
    await writeFile(writerHocon, hoconText, "utf8");
  }
  if (routerUrl) {
    console.log(`   Using router URL: ${routerUrl}`);
    for (const mPath of [writerManifest, sourceManifest]) {
      const m = JSON.parse(await readFile(mPath, "utf8"));
      m.llm_router = { ...m.llm_router, base_url: routerUrl, byok_router: routerUrl };
      await writeFile(mPath, JSON.stringify(m, null, 2) + "\n", "utf8");
    }
  }

  console.log("3. Compiling stet_desk.hocon and source_desk.hocon...");
  await compileNetwork(
    writerHocon,
    writerManifest,
    path.join(WRITER_DIR, "stet_desk.network.json"),
    path.join(WRITER_DIR, "runtime")
  );
  await compileNetwork(
    path.join(ROOT, "networks", "source_desk.hocon"),
    path.join(SOURCE_DIR, "agent-manifest.json"),
    path.join(SOURCE_DIR, "source_desk.network.json"),
    path.join(SOURCE_DIR, "runtime")
  );

  console.log("4. Writing _headers for static hosting (Vercel uses vercel.json)...");
  await writeHeaders(WRITER_DIR, "stet_desk.network.json", { isSource: false });
  await writeHeaders(SOURCE_DIR, "source_desk.network.json", { isSource: true });

  console.log("5. Syncing default record.json to source bundle...");
  const defaultRecord = path.join(ROOT, "records", "exaggeration", "record.json");
  if (await exists(defaultRecord)) {
    const recordsDest = path.join(SOURCE_DIR, "records");
    await copyFresh(path.join(ROOT, "records"), recordsDest);
    await cp(defaultRecord, path.join(SOURCE_DIR, "record.json"));
    // Also copy records + stet-policy.json into writer bundle for offline demo & pre-consent policy display
    await copyFresh(path.join(ROOT, "records"), path.join(WRITER_DIR, "records"));
    const policySrc = path.join(ROOT, "records", "stet-policy.json");
    if (await exists(policySrc)) {
      await mkdir(path.join(SOURCE_DIR, ".well-known"), { recursive: true });
      await cp(policySrc, path.join(SOURCE_DIR, ".well-known", "stet-policy.json"));
      await mkdir(path.join(WRITER_DIR, ".well-known"), { recursive: true });
      await cp(policySrc, path.join(WRITER_DIR, ".well-known", "stet-policy.json"));
    }
    console.log("   Synced records/, stet-policy.json, and apps/source/record.json");
  } else {
    console.log("   (records/ not created yet : skipping record sync)");
  }

  console.log("5b. Syncing verified citing-sites.json to writer bundle...");
  const citingSrc = path.join(ROOT, "research", "relay", "citing-sites.json");
  if (await exists(citingSrc)) {
    await cp(citingSrc, path.join(WRITER_DIR, "citing-sites.json"));
    console.log("   Synced apps/writer/citing-sites.json");
  }

  console.log("BUILD OK");
}

main().catch((err) => {
  console.error("BUILD FAILED:", err.message);
  process.exit(1);
});
