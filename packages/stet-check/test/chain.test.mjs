import test from "node:test";
import assert from "node:assert/strict";
import { signPayload, verifyReply, verifyChain, keyDocument } from "../src/attest.js";
import { createSignHandler, createAckHandler } from "../src/sign-endpoint.js";
import { nearQuoteDrift, unitMismatch, negationFlip, causalLeap } from "../src/forensics.js";
import { computeSilenceList } from "../../../apps/writer/api/silence.js";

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

async function mkKey(kid = "k1") {
  const kp = await crypto.subtle.generateKey({ name: "Ed25519" }, true, ["sign", "verify"]);
  const pub = await crypto.subtle.exportKey("jwk", kp.publicKey);
  const priv = await crypto.subtle.exportKey("jwk", kp.privateKey);
  return { pub, priv, doc: keyDocument({ kid, jwk: pub, created: "2026-12-27T00:00:00.000Z" }) };
}

test("parent is covered by signature: editing parent fails verification", async () => {
  const { priv, doc } = await mkKey("stet-test-1");
  const signed = await signPayload(
    { schema: "stet.reply/1", recordId: "r1", passageId: "p1", stance: "clarify", body: "Original reply.", parent: null },
    priv,
    { domain: "stet.reply/1", kid: "stet-test-1" }
  );
  assert.equal((await verifyReply(signed, doc)).ok, true);
  const tampered = await verifyReply({ ...signed, parent: "forged_parent_sig" }, doc);
  assert.equal(tampered.ok, false);
  assert.equal(tampered.reason, "tampered");
});

test("verifyChain accepts valid chain and rejects swapped parent, reorder, depth 9, repeated hop", async () => {
  const { priv, doc } = await mkKey("stet-chain-1");
  const chain = [];
  let prev = null;
  for (let i = 0; i < 3; i++) {
    const hop = await signPayload(
      { schema: "stet.reply/1", recordId: "r1", passageId: "p1", stance: "clarify", body: `Hop ${i}`, parent: prev },
      priv,
      { domain: "stet.reply/1", kid: "stet-chain-1" }
    );
    chain.push(hop);
    prev = hop.signature.sig;
  }
  const ok = await verifyChain(chain, { keyFor: () => doc });
  assert.equal(ok.ok, true);
  assert.equal(ok.depth, 3);

  assert.equal((await verifyChain([chain[0], { ...chain[1], parent: "bad" }, chain[2]], { keyFor: () => doc })).ok, false);
  assert.equal((await verifyChain([chain[0], chain[2], chain[1]], { keyFor: () => doc })).ok, false);
  assert.equal((await verifyChain([chain[0], chain[1], chain[1]], { keyFor: () => doc })).ok, false);

  const nine = [];
  let p = null;
  for (let i = 0; i < 9; i++) {
    const hop = await signPayload(
      { schema: "stet.reply/1", recordId: "r1", passageId: "p1", stance: "clarify", body: `H${i}`, parent: p },
      priv,
      { domain: "stet.reply/1", kid: "stet-chain-1" }
    );
    nine.push(hop);
    p = hop.signature.sig;
  }
  assert.equal((await verifyChain(nine, { keyFor: () => doc })).reason, "max_depth_exceeded");
});

test("createAckHandler returns stet.receipt/1 rejected as stet.reply/1", async () => {
  const { priv, doc } = await mkKey("stet-ack-1");
  const env = { STET_SOURCE_PRIVATE_JWK: JSON.stringify(priv), STET_SIGNING_KID: "stet-ack-1" };
  const sign = createSignHandler({ origin: "https://example.test", env });
  const ack = createAckHandler({ origin: "https://example.test", env, keyDoc: doc });

  const sr = mkRes();
  await sign({ method: "POST", headers: {}, body: { recordId: "r1", passageId: "p1", stance: "agree", body: "Supported." } }, sr);
  assert.equal(sr.out.code, 200);

  const ar = mkRes();
  await ack({ method: "POST", headers: {}, body: { slip: sr.out.body.slip } }, ar);
  assert.equal(ar.out.code, 200);

  const receipt = ar.out.body.receipt;
  assert.equal((await verifyReply(receipt, doc, { domain: "stet.receipt/1" })).ok, true);
  const cross = await verifyReply(receipt, doc, { domain: "stet.reply/1" });
  assert.equal(cross.ok, false);
  assert.equal(cross.reason, "tampered");
});

test("retired kid stops minting while previous key still verifies archived slip", async () => {
  const oldK = await mkKey("old-1");
  const newK = await mkKey("new-2");
  const archived = await signPayload(
    { schema: "stet.reply/1", recordId: "r1", passageId: "p1", stance: "clarify", body: "Archived slip.", parent: null },
    oldK.priv,
    { domain: "stet.reply/1", kid: "old-1" }
  );
  const rotatedDoc = keyDocument({
    kid: "new-2",
    jwk: newK.pub,
    previous: [{ kid: "old-1", jwk: oldK.pub, retiredAt: "2027-01-01T00:00:00.000Z" }]
  });
  assert.equal((await verifyReply(archived, rotatedDoc, { allowRetired: true })).ok, true);

  const sign = createSignHandler({
    env: { STET_SOURCE_PRIVATE_JWK: JSON.stringify(oldK.priv), STET_SIGNING_KID: "old-1", STET_RETIRED_KIDS: "old-1" }
  });
  const res = mkRes();
  await sign({ method: "POST", headers: {}, body: { recordId: "r1", passageId: "p1", stance: "clarify", body: "No mint." } }, res);
  assert.equal(res.out.code, 403);
  assert.equal(res.out.body.reason, "kid_retired");
});

test("computeSilenceList returns only unanswered DOI records", () => {
  const records = [
    { id: "answered", meta: { doi: "10.1000/a", published: "2020-01-01" } },
    { id: "silent", meta: { doi: "10.1000/b", published: "2020-01-01" } },
    { id: "no-doi", meta: { published: "2020-01-01" } }
  ];
  const replies = [{ recordId: "answered", createdAt: "2026-01-01T00:00:00.000Z" }];
  const list = computeSilenceList(records, replies, "2026-12-27T00:00:00.000Z");
  assert.equal(list.length, 1);
  assert.equal(list[0].recordId, "silent");
});

test("forensics detectors flag near-quote drift, unit mismatch, negation flip, causal leap", () => {
  const passages = [{ id: "p1", text: "In 462 press releases on health related science 40% contained exaggerated advice." }];
  assert.deepEqual(
    nearQuoteDrift('The study said "In 462 press releases on health related science 45% contained exaggerated advice."', passages),
    ["near_quote_drift"]
  );
  assert.deepEqual(unitMismatch("About 40 in 100 press releases exaggerated advice.", passages), ["unit_mismatch"]);
  assert.deepEqual(negationFlip("Press releases did not contain exaggerated advice in health related science.", passages), ["negation_flip"]);
  assert.deepEqual(causalLeap("Press releases caused exaggerated advice.", { design: "retrospective observational study" }), ["causal_claim"]);
});
