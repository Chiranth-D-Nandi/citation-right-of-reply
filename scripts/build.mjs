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

  console.log("1. Copying unmodified reference runtime and bridge...");
  await copyFresh(RUNTIME_SRC, path.join(WRITER_DIR, "runtime"));
  await copyFresh(RUNTIME_SRC, path.join(SOURCE_DIR, "runtime"));
  await copyFresh(BRIDGE_SRC, path.join(WRITER_DIR, "bridge"));
  await copyFresh(BRIDGE_SRC, path.join(SOURCE_DIR, "bridge"));

  console.log("2. Copying @stet/check ESM modules into both static bundles...");
  await copyFresh(STET_CHECK_SRC, path.join(WRITER_DIR, "stet-check"));
  await copyFresh(STET_CHECK_SRC, path.join(SOURCE_DIR, "stet-check"));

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

  console.log("4. Writing _headers for Cloudflare Pages / Netlify...");
  await writeHeaders(WRITER_DIR, "stet_desk.network.json", { isSource: false });
  await writeHeaders(SOURCE_DIR, "source_desk.network.json", { isSource: true });

  console.log("5. Syncing default record.json to source bundle...");
  const defaultRecord = path.join(ROOT, "records", "exaggeration", "record.json");
  if (await exists(defaultRecord)) {
    const recordsDest = path.join(SOURCE_DIR, "records");
    await copyFresh(path.join(ROOT, "records"), recordsDest);
    await cp(defaultRecord, path.join(SOURCE_DIR, "record.json"));
    // Also copy records into writer bundle for offline demo mode fallback
    await copyFresh(path.join(ROOT, "records"), path.join(WRITER_DIR, "records"));
    console.log("   Synced records/ and apps/source/record.json");
  } else {
    console.log("   (records/ not created yet — skipping record sync)");
  }

  console.log("BUILD OK");
}

main().catch((err) => {
  console.error("BUILD FAILED:", err.message);
  process.exit(1);
});
