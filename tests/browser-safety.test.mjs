import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(import.meta.dirname, "..");

function walkImports(entryPath, visited = new Set(), violations = []) {
  const abs = path.resolve(entryPath);
  if (visited.has(abs) || !fs.existsSync(abs)) return violations;
  visited.add(abs);
  const src = fs.readFileSync(abs, "utf8");
  const re = /(?:import|export)\s+(?:[^"']*?\s+from\s+)?["']([^"']+)["']/g;
  for (const m of src.matchAll(re)) {
    const spec = m[1];
    if (spec.startsWith("node:")) {
      violations.push(`${path.relative(ROOT, abs)} -> ${spec}`);
      continue;
    }
    if (spec.startsWith(".")) {
      const next = path.resolve(path.dirname(abs), spec);
      if (fs.existsSync(next) && fs.statSync(next).isFile()) {
        walkImports(next, visited, violations);
      }
    }
  }
  return violations;
}

for (const entry of [
  "apps/writer/site.js",
  "apps/writer/composer.js",
  "apps/writer/proof.js",
  "apps/source/site.js"
]) {
  test(`browser safety: no node: imports reachable from ${entry}`, () => {
    const violations = walkImports(path.join(ROOT, entry));
    assert.deepEqual(violations, [], `Node-only import reachable in browser bundle:\n${violations.join("\n")}`);
  });
}
