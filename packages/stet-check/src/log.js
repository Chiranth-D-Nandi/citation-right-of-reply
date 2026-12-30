/**
 * Append-only SHA-256 Merkle tree log for slip signatures (K2 / SCITT-style receipt).
 * Works in Node and browsers via WebCrypto. Never returns a fake root hash.
 */

function toHex(buf) {
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

function fromHex(hex) {
  const clean = String(hex).replace(/^sha256:/, "");
  const out = new Uint8Array(clean.length / 2);
  for (let i = 0; i < out.length; i++) out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  return out;
}

async function sha256Pair(leftHex, rightHex) {
  const a = fromHex(leftHex);
  const b = fromHex(rightHex);
  const merged = new Uint8Array(a.length + b.length);
  merged.set(a, 0);
  merged.set(b, a.length);
  return toHex(await crypto.subtle.digest("SHA-256", merged));
}

export async function leafHash(sig) {
  const data = new TextEncoder().encode(`leaf:${String(sig)}`);
  return toHex(await crypto.subtle.digest("SHA-256", data));
}

export async function buildMerkleTree(leaves) {
  if (!leaves.length) return { rootHash: null, levels: [] };
  const levels = [leaves.slice()];
  while (levels[levels.length - 1].length > 1) {
    const cur = levels[levels.length - 1];
    const next = [];
    for (let i = 0; i < cur.length; i += 2) {
      const left = cur[i];
      const right = i + 1 < cur.length ? cur[i + 1] : cur[i];
      next.push(await sha256Pair(left, right));
    }
    levels.push(next);
  }
  return { rootHash: `sha256:${levels[levels.length - 1][0]}`, levels };
}

export async function inclusionProof(leaves, index) {
  if (index < 0 || index >= leaves.length) return null;
  const { rootHash, levels } = await buildMerkleTree(leaves);
  const inclusion = [];
  let idx = index;
  for (let lvl = 0; lvl < levels.length - 1; lvl++) {
    const row = levels[lvl];
    const isRight = idx % 2 === 1;
    const siblingIdx = isRight ? idx - 1 : Math.min(idx + 1, row.length - 1);
    inclusion.push({ position: isRight ? "left" : "right", hash: `sha256:${row[siblingIdx]}` });
    idx = Math.floor(idx / 2);
  }
  return { index, rootHash, size: leaves.length, inclusion };
}

export async function verifyInclusion(sig, receipt) {
  if (!receipt?.rootHash || !Array.isArray(receipt.inclusion)) return false;
  let cur = await leafHash(sig);
  for (const step of receipt.inclusion) {
    const sib = String(step.hash || "").replace(/^sha256:/, "");
    if (!sib) return false;
    cur = step.position === "left" ? await sha256Pair(sib, cur) : await sha256Pair(cur, sib);
  }
  return `sha256:${cur}` === receipt.rootHash;
}
