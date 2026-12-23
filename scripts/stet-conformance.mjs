#!/usr/bin/env node
/**
 * Stet protocol conformance checker for a source desk (Origin B).
 * Usage: node scripts/stet-conformance.mjs <https://source-origin.example>
 */
const rawUrl = process.argv[2];
if (!rawUrl) {
  console.error("Usage: node scripts/stet-conformance.mjs <source-origin-url>");
  process.exit(1);
}
const base = rawUrl.replace(/\/+$/, "");

const results = [];
function record(id, ok, msg) {
  results.push({ id, ok, msg });
  console.log(`${ok ? "PASS" : "FAIL"}  ${id.padEnd(20)} ${msg}`);
}

async function checkJson(id, path, validate) {
  const url = `${base}${path}`;
  try {
    const res = await fetch(url, { cache: "no-store" });
    const acao = res.headers.get("access-control-allow-origin");
    record(`${id}.http`, res.ok, `${path} -> HTTP ${res.status}`);
    record(`${id}.cors`, acao === "*" || Boolean(acao), `ACAO=${acao || "missing"}`);
    if (!res.ok) return null;
    const json = await res.json();
    const err = validate ? validate(json) : null;
    record(`${id}.schema`, !err, err || "valid");
    return json;
  } catch (err) {
    record(`${id}.http`, false, `${path} failed: ${err.message}`);
    return null;
  }
}

await checkJson("manifest", "/agent-manifest.json", (m) => {
  if (!Array.isArray(m.networks) || !m.networks.length) return "missing networks[]";
  if (!m.linking || !m.agent_mcp) return "missing linking or agent_mcp";
  return null;
});

await checkJson("record", "/record.json", (r) => {
  if (!r.source || r.version === undefined) return "missing source or version";
  if (!Array.isArray(r.passages) || r.passages.length < 1) return "missing passages[]";
  if (!Array.isArray(r.limits) || r.limits.length < 1) return "missing limits[]";
  return null;
});

await checkJson("policy", "/.well-known/stet-policy.json", (p) => {
  if (p.protocol !== "stet-policy/v1") return `unexpected protocol ${p.protocol}`;
  if (typeof p.advisoryOnly !== "boolean" || typeof p.oneQuestionPerSentence !== "boolean") return "missing boolean policy flags";
  return null;
});

// Check framability (no X-Frame-Options: DENY)
try {
  const res = await fetch(`${base}/`, { cache: "no-store" });
  const xfo = res.headers.get("x-frame-options");
  record("origin.frameable", !xfo || !/deny/i.test(xfo), xfo ? `X-Frame-Options=${xfo}` : "no X-Frame-Options (framable)");
} catch (err) {
  record("origin.frameable", false, err.message);
}

const failed = results.filter((r) => !r.ok).length;
console.log(`\nResult: ${failed === 0 ? "PASS" : "FAIL"} (${results.length - failed}/${results.length} checks passed)`);
process.exitCode = failed === 0 ? 0 : 1;
