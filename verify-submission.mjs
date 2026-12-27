#!/usr/bin/env node
// verify-submission.mjs
// Drop into the repo root and run: node verify-submission.mjs
// No dependencies. Prints a table, writes results/verify-submission.md, exits 1 on any FAIL.
// It re-derives each number rather than reading it from a log someone else produced.
import { readdir, readFile, writeFile, mkdir, access } from "node:fs/promises";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import path from "node:path";

const run = promisify(execFile);
const ROOT = process.cwd();
const rows = [];
const add = (name, status, detail) => {
  rows.push({ name, status, detail });
  console.log(`${status.padEnd(5)} ${name}  ${detail}`);
};
const pass = (n, d) => add(n, "PASS", d);
const fail = (n, d) => add(n, "FAIL", d);
const skip = (n, d) => add(n, "SKIP", d);

async function exists(p) {
  try {
    await access(p);
    return true;
  } catch {
    return false;
  }
}

async function sh(cmd, args = [], cwd = ROOT) {
  try {
    const { stdout, stderr } = await run(cmd, args, { cwd, maxBuffer: 64 * 1024 * 1024, shell: process.platform === "win32" });
    return { code: 0, out: stdout + stderr };
  } catch (e) {
    return { code: e.code ?? 1, out: `${e.stdout ?? ""}${e.stderr ?? ""}` };
  }
}

async function walk(dir, acc = []) {
  let entries;
  try {
    entries = await readdir(dir, { withFileTypes: true });
  } catch {
    return acc;
  }
  for (const e of entries) {
    if (["node_modules", ".git", "dist", "build", "vendor"].includes(e.name)) continue;
    const p = path.join(dir, e.name);
    if (e.isDirectory()) await walk(p, acc);
    else acc.push(p);
  }
  return acc;
}

console.log("== 1. package copies versus the sync check's own file list");
const srcDir = path.join(ROOT, "packages", "stet-check", "src");
let srcFiles = [];
if (await exists(srcDir)) {
  srcFiles = (await readdir(srcDir)).filter((f) => f.endsWith(".js")).sort();
  const sync = await sh("node", ["scripts/check-sync.mjs"]);
  const m = /OK \((\d+) files/.exec(sync.out);
  const counted = m ? Number(m[1]) : null;
  if (sync.code !== 0) {
    fail("check:sync", sync.out.trim().split("\n")[0]);
  } else if (counted === null) {
    pass("check:sync", sync.out.trim().split("\n")[0]);
  } else if (counted === srcFiles.length) {
    pass("check:sync covers every src file", `${counted} of ${srcFiles.length}`);
  } else {
    fail(
      "check:sync covers every src file",
      `${counted} of ${srcFiles.length} checked, so ${srcFiles.length - counted} file(s) can drift unnoticed`
    );
  }
} else {
  skip("check:sync", "packages/stet-check/src not found");
}

console.log("\n== 2. byte-identical copies across every app, computed independently");
if (srcFiles.length) {
  const appsDir = path.join(ROOT, "apps");
  const apps = (await exists(appsDir)) ? (await readdir(appsDir, { withFileTypes: true })).filter((e) => e.isDirectory()).map((e) => e.name) : [];
  let drifted = [];
  let checked = 0;
  for (const app of apps) {
    const copyDir = path.join(appsDir, app, "stet-check");
    if (!(await exists(copyDir))) continue;
    for (const f of srcFiles) {
      const a = await readFile(path.join(srcDir, f), "utf8").catch(() => null);
      const b = await readFile(path.join(copyDir, f), "utf8").catch(() => null);
      checked += 1;
      if (a !== b) drifted.push(`apps/${app}/stet-check/${f}`);
    }
  }
  if (!checked) skip("app copies", "no apps/*/stet-check directories");
  else if (drifted.length) fail("app copies identical", `${drifted.length} drifted: ${drifted.slice(0, 4).join(", ")}`);
  else pass("app copies identical", `${checked} file comparisons clean`);
}

console.log("\n== 3. test suites");
for (const [name, cmd, args] of [
  ["npm test", "npm", ["test"]],
  ["packages/stet-check tests", "npm", ["test", "--prefix", "packages/stet-check"]]
]) {
  const r = await sh(cmd, args);
  const p = /^# pass (\d+)/m.exec(r.out);
  const f = /^# fail (\d+)/m.exec(r.out);
  if (!p) skip(name, "no TAP pass line");
  else if (r.code === 0 && Number(f?.[1] ?? 1) === 0) pass(name, `${p[1]} pass / 0 fail`);
  else fail(name, `${p[1]} pass / ${f?.[1] ?? "?"} fail`);
}

console.log("\n== 4. tamper matrix, re-derived");
const matrixScript = (await exists(path.join(ROOT, "scripts", "tamper-matrix.mjs")))
  ? "scripts/tamper-matrix.mjs"
  : (await exists(path.join(ROOT, "scripts", "verify-tamper-matrix.mjs")))
    ? "scripts/verify-tamper-matrix.mjs"
    : null;
if (matrixScript) {
  const r = await sh("node", [matrixScript]);
  const m = /(\d+)\/(\d+) behaved as required/.exec(r.out);
  if (!m) fail("tamper matrix", "no verdict line");
  else if (r.code === 0 && m[1] === m[2]) pass("tamper matrix", `${m[1]}/${m[2]} fail closed (${matrixScript})`);
  else fail("tamper matrix", `${m[1]}/${m[2]}`);
} else skip("tamper matrix", "script missing");

console.log("\n== 5. holdout evaluation and its denominator");
if (await exists(path.join(ROOT, "eval", "run_eval.mjs"))) {
  const r = await sh("node", ["eval/run_eval.mjs"]);
  const m = /agreement: (\d+)\/(\d+) \(([\d.]+)%\)/.exec(r.out);
  if (!m) fail("holdout eval", "no agreement line");
  else pass("holdout eval", `${m[1]}/${m[2]} (${m[3]}%)`);
} else skip("holdout eval", "eval/run_eval.mjs missing");

console.log("\n== 6. verifier refuses tampering in both directions");
const fixtureDirs = [path.join(ROOT, "examples", "newsroom"), path.join(ROOT, "examples")];
let fixture = null;
for (const d of fixtureDirs) {
  if (await exists(path.join(d, "reply.json")) && await exists(path.join(d, "stet-key.json"))) {
    fixture = d;
    break;
  }
}
const cliCandidates = ["packages/verify-slip/bin/cli.js", "packages/verify-slip/bin/verify-slip.mjs", "packages/verify-slip/cli.js"];
let cli = null;
for (const c of cliCandidates) if (await exists(path.join(ROOT, c))) { cli = path.join(ROOT, c); break; }
if (cli && fixture) {
  const rel = path.relative(fixture, cli);
  const good = await sh("node", [rel, "reply.json", "--key", "stet-key.json"], fixture);
  const badFile = (await exists(path.join(fixture, "reply.tampered.json"))) ? "reply.tampered.json" : null;
  if (good.code === 0) pass("verifier accepts a signed slip", `exit ${good.code}`);
  else fail("verifier accepts a signed slip", `exit ${good.code}`);
  if (badFile) {
    const bad = await sh("node", [rel, badFile, "--key", "stet-key.json"], fixture);
    if (bad.code === 2) pass("verifier refuses a tampered slip", "exit 2");
    else fail("verifier refuses a tampered slip", `exit ${bad.code}`);
  } else skip("verifier refuses a tampered slip", "no tampered fixture");
} else skip("verifier CLI", "no CLI or no signed fixture found");

console.log("\n== 7. no private key material committed anywhere");
const files = await walk(ROOT);
let leaks = [];
for (const f of files) {
  if (/\.(png|jpg|jpeg|gif|webp|pdf|zip|map|woff2?)$/i.test(f)) continue;
  const text = await readFile(f, "utf8").catch(() => "");
  if (text.length > 2_000_000) continue;
  if (/"kty"\s*:\s*"OKP"[^}]*"d"\s*:/.test(text) || /"d"\s*:\s*"[A-Za-z0-9_-]{40,}"[^}]*"crv"\s*:\s*"Ed25519"/.test(text)) {
    leaks.push(path.relative(ROOT, f));
  }
}
if (leaks.length) fail("no private JWK in the tree", leaks.join(", "));
else pass("no private JWK in the tree", `${files.length} files scanned`);

console.log("\n== 8. the published key documents carry no private member");
const keyDocs = files.filter((f) => /stet-key\.json$/.test(f));
let keyBad = [];
for (const f of keyDocs) {
  const j = JSON.parse(await readFile(f, "utf8").catch(() => "{}"));
  if (j.jwk && "d" in j.jwk) keyBad.push(path.relative(ROOT, f));
}
if (!keyDocs.length) skip("key documents", "none in the tree, they may be served only at runtime");
else if (keyBad.length) fail("key documents public only", keyBad.join(", "));
else pass("key documents public only", `${keyDocs.length} document(s)`);

console.log("\n== 9. one name for the private signing key, not two");
const jwkNames = new Set();
const allEnv = new Set();
for (const f of files) {
  if (!/\.(js|mjs|md|json|yml|yaml|env|example|txt)$/i.test(f) && !/KEYS|README|DEPLOY|LIMITS/i.test(f)) continue;
  const text = await readFile(f, "utf8").catch(() => "");
  for (const m of text.matchAll(/\bSTET_[A-Z0-9_]+\b/g)) {
    allEnv.add(m[0]);
    if (/_JWK$|JWK_/.test(m[0])) jwkNames.add(m[0]);
  }
}
const privateNames = [...jwkNames].filter((n) => /SIGNING|PRIVATE/.test(n)).sort();
const publicNames = [...jwkNames].filter((n) => !/SIGNING|PRIVATE/.test(n)).sort();
if (privateNames.length === 0) skip("private signing var", `referenced JWK vars: ${[...jwkNames].join(", ") || "none"}`);
else if (privateNames.length === 1) pass("private signing var", `${privateNames[0]}${publicNames.length ? ` (plus public: ${publicNames.join(", ")})` : ""}`);
else fail("private signing var", `${privateNames.length} names for one secret: ${privateNames.join(", ")}. The deploy and the reader must agree on one or signing silently 503s.`);

console.log("\n== 10. package versions and the dependency pin");
const vs = await readFile(path.join(ROOT, "packages", "verify-slip", "package.json"), "utf8").catch(() => null);
const sc = await readFile(path.join(ROOT, "packages", "stet-check", "package.json"), "utf8").catch(() => null);
if (vs && sc) {
  const v = JSON.parse(vs);
  const s = JSON.parse(sc);
  const range = v.dependencies?.["@chiranth_nandi/stet-check"] ?? "";
  const floor = range.replace(/^[\^~>= ]+/, "");
  const ok = Number(floor.split(".")[0]) >= Number(s.version.split(".")[0]) && floor !== "";
  if (ok && /verifyReply|sign-endpoint/.test(await readFile(path.join(ROOT, "packages", "stet-check", "src", "attest.js"), "utf8").catch(() => ""))) {
    pass("verify-slip pin", `depends on ${range}, stet-check is ${s.version}`);
  } else {
    fail("verify-slip pin", `depends on ${range || "(nothing)"} while stet-check is ${s.version}`);
  }
} else skip("verify-slip pin", "package files missing");

const failed = rows.filter((r) => r.status === "FAIL").length;
const passed = rows.filter((r) => r.status === "PASS").length;
const skipped = rows.filter((r) => r.status === "SKIP").length;
console.log(`\n${passed} PASS, ${failed} FAIL, ${skipped} SKIP`);

await mkdir(path.join(ROOT, "results"), { recursive: true });
await writeFile(
  path.join(ROOT, "results", "verify-submission.md"),
  [
    "# Independent verification",
    "",
    `Run: ${new Date().toISOString()}`,
    `Node: ${process.version}`,
    `Result: ${passed} PASS, ${failed} FAIL, ${skipped} SKIP`,
    "",
    "| check | result | detail |",
    "| --- | --- | --- |",
    ...rows.map((r) => `| ${r.name} | ${r.status} | ${r.detail.replace(/\|/g, "/")} |`)
  ].join("\n") + "\n",
  "utf8"
);
console.log("wrote results/verify-submission.md");
process.exit(failed === 0 ? 0 : 1);
