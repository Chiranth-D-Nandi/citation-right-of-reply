import test from "node:test";
import assert from "node:assert/strict";
import { gateCall, createGateState } from "../index.mjs";

const OK_FETCH = async () => new Response(JSON.stringify({ ok: true }), { status: 200 });

test("allows allowlisted origin with fresh one-use token", async () => {
  const state = createGateState();
  const r = await gateCall({
    url: "https://source.example/deliver",
    payload: { sentence: "Hello." },
    consentToken: { nonce: "n1", origin: "https://source.example" },
    allowlist: ["https://source.example"],
    state,
    fetchImpl: OK_FETCH
  });
  assert.equal(r.ok, true);
  assert.equal(r.status, 200);
  assert.ok(r.payloadHash.startsWith("sha256:"));
});

test("denies unlisted origin", async () => {
  const r = await gateCall({
    url: "https://evil.example/steal",
    payload: { sentence: "Hello." },
    consentToken: { nonce: "n2", origin: "https://evil.example" },
    allowlist: ["https://source.example"],
    state: createGateState(),
    fetchImpl: OK_FETCH
  });
  assert.equal(r.ok, false);
  assert.equal(r.reason, "origin_not_allowed");
  assert.equal(r.status, 403);
});

test("blocks replayed token with 409 token_spent", async () => {
  const state = createGateState();
  const token = { nonce: "n3", origin: "https://source.example" };
  const first = await gateCall({ url: "https://source.example/deliver", payload: {}, consentToken: token, allowlist: ["https://source.example"], state, fetchImpl: OK_FETCH });
  const second = await gateCall({ url: "https://source.example/deliver", payload: {}, consentToken: token, allowlist: ["https://source.example"], state, fetchImpl: OK_FETCH });
  assert.equal(first.ok, true);
  assert.equal(second.ok, false);
  assert.equal(second.status, 409);
  assert.equal(second.reason, "token_spent");
});

test("blocks oversize payload (>32KB)", async () => {
  const r = await gateCall({
    url: "https://source.example/deliver",
    payload: "x".repeat(33 * 1024),
    consentToken: { nonce: "n4", origin: "https://source.example" },
    allowlist: ["https://source.example"],
    state: createGateState(),
    fetchImpl: OK_FETCH
  });
  assert.equal(r.ok, false);
  assert.equal(r.status, 413);
  assert.equal(r.reason, "payload_too_large");
});

test("refuses 302 redirect and requires re-consent", async () => {
  const redirectFetch = async () => new Response("", { status: 302, headers: { location: "https://other.example/" } });
  const r = await gateCall({
    url: "https://source.example/deliver",
    payload: {},
    consentToken: { nonce: "n5", origin: "https://source.example" },
    allowlist: ["https://source.example"],
    state: createGateState(),
    fetchImpl: redirectFetch
  });
  assert.equal(r.ok, false);
  assert.equal(r.reason, "redirect_requires_reconsent");
  assert.equal(r.redirectTo, "https://other.example/");
});

test("blocks canary token in outbound payload", async () => {
  const r = await gateCall({
    url: "https://source.example/deliver",
    payload: { text: "oops PRIVATE-DRAFT-CANARY" },
    consentToken: { nonce: "n6", origin: "https://source.example" },
    allowlist: ["https://source.example"],
    canary: "PRIVATE-DRAFT-CANARY",
    state: createGateState(),
    fetchImpl: OK_FETCH
  });
  assert.equal(r.ok, false);
  assert.equal(r.reason, "canary_detected");
});

test("concurrent double-submit burns nonce exactly once", async () => {
  const state = createGateState();
  const token = { nonce: "n7", origin: "https://source.example" };
  const [a, b] = await Promise.all([
    gateCall({ url: "https://source.example/deliver", payload: {}, consentToken: token, allowlist: ["https://source.example"], state, fetchImpl: OK_FETCH }),
    gateCall({ url: "https://source.example/deliver", payload: {}, consentToken: token, allowlist: ["https://source.example"], state, fetchImpl: OK_FETCH })
  ]);
  const oks = [a.ok, b.ok].filter(Boolean).length;
  assert.equal(oks, 1);
});
