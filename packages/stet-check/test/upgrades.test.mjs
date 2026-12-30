import test from "node:test";
import assert from "node:assert/strict";
import { canonical, recordDigest } from "../src/slip.js";
import { verifyReply, keyDocument } from "../src/attest.js";
import { createSignHandler } from "../src/sign-endpoint.js";
import { leafHash, inclusionProof, verifyInclusion } from "../src/log.js";
import { lookupDoiStatus } from "../src/retraction.js";
import { certaintyShift } from "../src/forensics.js";

function mkRes() {
  let code = 200;
  let body = null;
  return {
    setHeader() {},
    status(c) { code = c; return this; },
    json(b) { body = b; return this; },
    end() { return this; },
    get out() { return { code, body }; }
  };
}

test("K1: RFC 8785 JCS canonicalization sorts keys, normalizes -0, forbids NaN/Infinity", () => {
  assert.equal(canonical({ b: 2, a: 1, z: -0 }), '{"a":1,"b":2,"z":0}');
  assert.equal(canonical({ "\u00e9": 1, "e\u0301": 1 }), '{"\u00e9":1,"\u00e9":1}');
  assert.throws(() => canonical({ bad: NaN }), TypeError);
  assert.throws(() => canonical({ bad: Infinity }), TypeError);
});

test("Audit 1.5 & 1.6: envelope slip===reply, stance alias mapped, stanceAsSent signed", async () => {
  const kp = await crypto.subtle.generateKey({ name: "Ed25519" }, true, ["sign", "verify"]);
  const pub = await crypto.subtle.exportKey("jwk", kp.publicKey);
  const priv = await crypto.subtle.exportKey("jwk", kp.privateKey);
  const doc = keyDocument({ kid: "k-alias", jwk: pub });
  const sign = createSignHandler({
    env: { STET_SOURCE_PRIVATE_JWK: JSON.stringify(priv), STET_SIGNING_KID: "k-alias" }
  });

  const res = mkRes();
  await sign({
    method: "POST",
    headers: {},
    body: { recordId: "r1", passageId: "p1", stance: "disputes", body: "Testing alias stance." }
  }, res);

  assert.equal(res.out.code, 200);
  assert.deepEqual(res.out.body.slip, res.out.body.reply);
  assert.equal(res.out.body.slip.stance, "challenge");
  assert.equal(res.out.body.slip.stanceAsSent, "disputes");

  assert.equal((await verifyReply(res.out.body.slip, doc)).ok, true);
  const tampered = await verifyReply({ ...res.out.body.slip, stanceAsSent: "stands" }, doc);
  assert.equal(tampered.ok, false);
  assert.equal(tampered.reason, "tampered");
});

test("K2: Merkle tree inclusion proof verifies valid leaf and rejects wrong sig", async () => {
  const sigs = ["sig-a", "sig-b", "sig-c", "sig-d"];
  const leaves = await Promise.all(sigs.map((s) => leafHash(s)));
  const proof = await inclusionProof(leaves, 2);
  assert.equal(await verifyInclusion("sig-c", proof), true);
  assert.equal(await verifyInclusion("sig-x", proof), false);
});

test("K4: retraction oracle detects OpenAlex retraction and Crossref correction", async () => {
  const mockRetracted = async () => ({ ok: true, json: async () => ({ is_retracted: true }) });
  const r1 = await lookupDoiStatus("10.1000/retracted-test", { fetchImpl: mockRetracted });
  assert.equal(r1.retracted, true);
  assert.equal(r1.kind, "retraction");
  assert.equal(r1.source, "openalex");

  const mockCorrected = async (url) => url.includes("openalex")
    ? { ok: true, json: async () => ({ is_retracted: false }) }
    : { ok: true, json: async () => ({ message: { "updated-by": [{ type: "correction" }] } }) };
  const r2 = await lookupDoiStatus("10.1000/corrected-test", { fetchImpl: mockCorrected });
  assert.equal(r2.retracted, false);
  assert.equal(r2.kind, "correction");
  assert.equal(r2.source, "crossref");
});

test("K5: certaintyShift reports independent axes (hedge, aspect, strength)", () => {
  const res = certaintyShift(
    "This study proves that press releases strongly drive exaggerated health advice.",
    "This observational study suggests that press releases may be associated with exaggerated health advice."
  );
  assert.equal(res.fired, true);
  assert.equal(res.issue, "certainty_shift");
  assert.ok(res.movedAxes.includes("hedge"));
});

test("K9: recordDigest changes when one character changes in record", async () => {
  const r1 = { version: "1", status: "active", passages: [{ id: "p1", text: "40% exaggerated advice" }], limits: [] };
  const r2 = { version: "1", status: "active", passages: [{ id: "p1", text: "41% exaggerated advice" }], limits: [] };
  assert.notEqual(await recordDigest(r1), await recordDigest(r2));
});
