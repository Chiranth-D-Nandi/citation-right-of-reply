import test from "node:test";
import assert from "node:assert/strict";
import {
  canonical,
  OutboundGate,
  checkSentence,
  outcome,
  slip,
  verifySlip,
  stale,
  question,
  validateReply
} from "../src/index.js";

const HALDEN = {
  source: "Halden Sleep Cohort",
  home: "https://record.example/",
  version: 3,
  status: "current",
  notice: "",
  design: "observational",
  population: "people",
  population_words: [],
  passages: [
    {
      id: "p1",
      text: "Among 4,210 adults followed for 6 years, a regular bedtime was associated with a 19% lower rate of reported heart events.",
      locator: "Results, para 2"
    },
    {
      id: "p2",
      text: "Because the cohort is observational, we wrote \"the design cannot establish whether bedtime regularity caused the difference.\"",
      locator: "Discussion, para 4"
    }
  ],
  limits: [
    { id: "l1", text: "The design cannot establish causation." },
    { id: "l2", text: "Heart events were self-reported." }
  ]
};

test("faithful sentence stands", () => {
  const s = "A regular bedtime was associated with a 19% lower rate of heart events in 4,210 adults.";
  const c = checkSentence(s, HALDEN, ["p1"]);
  assert.deepEqual(c.issues, []);
  assert.equal(outcome(c, "stands"), "stands");
});

test("causal claim from observational study is narrowed, even if the source agent says it stands", () => {
  const s = "A regular bedtime prevents heart events, with a 19% drop in 4,210 adults.";
  const c = checkSentence(s, HALDEN, ["p1"]);
  assert.ok(c.issues.some((i) => i.code === "causal_claim"));
  assert.equal(outcome(c, "stands"), "narrower");
});

test("wrong number", () => {
  const s = "A regular bedtime was associated with a 29% lower rate of heart events.";
  const c = checkSentence(s, HALDEN, ["p1"]);
  assert.ok(c.issues.some((i) => i.code === "number_not_found" && i.detail === "29"));
  assert.equal(outcome(c, "stands"), "narrower");
});

test("invented quotation is a conflict", () => {
  const s = "The authors said \"bedtime regularity definitely stops heart attacks\" in the study.";
  const c = checkSentence(s, HALDEN, ["p2"]);
  assert.ok(c.issues.some((i) => i.code === "quote_not_found"));
  assert.equal(outcome(c, "stands"), "conflict");
});

test("real quotation passes", () => {
  const s = "The authors wrote \"the design cannot establish whether bedtime regularity caused the difference.\"";
  const c = checkSentence(s, HALDEN, ["p2"]);
  assert.deepEqual(c.issues, []);
  assert.equal(outcome(c, "stands"), "stands");
});

test("animal study must say so", () => {
  const mouseRecord = {
    ...HALDEN,
    population: "mice",
    population_words: ["mouse", "rodent"]
  };
  const missing = "A regular bedtime was associated with a 19% lower rate of heart events.";
  const c1 = checkSentence(missing, mouseRecord, ["p1"]);
  assert.ok(c1.issues.some((i) => i.code === "population_missing"));
  assert.equal(outcome(c1, "stands"), "narrower");

  const present = "In mice, a regular bedtime was associated with a 19% lower rate of heart events.";
  const c2 = checkSentence(present, mouseRecord, ["p1"]);
  assert.ok(!c2.issues.some((i) => i.code === "population_missing"));
});

test("a source cannot cite an unpublished passage", () => {
  const s = "A regular bedtime was associated with a 19% lower rate.";
  const c = checkSentence(s, HALDEN, ["zz9"]);
  assert.ok(c.issues.some((i) => i.code === "unknown_passage"));
  assert.equal(outcome(c, "stands"), "conflict");
});

test("retraction", () => {
  const retracted = { ...HALDEN, status: "retracted", notice: "Retracted by the editors." };
  const s = "A regular bedtime was associated with a 19% lower rate of heart events.";
  const c = checkSentence(s, retracted, ["p1"]);
  assert.ok(c.issues.some((i) => i.code === "retracted"));
  assert.equal(outcome(c, "stands"), "conflict");
});

test("a dispute is the source's view, kept apart from the checks", () => {
  const s = "A regular bedtime was associated with a 19% lower rate of heart events.";
  const c = checkSentence(s, HALDEN, ["p1"]);
  assert.deepEqual(c.issues, []);
  assert.equal(outcome(c, "disputes"), "disputed");
});

test("no reply never becomes a pass", () => {
  const s = "A regular bedtime was associated with a 19% lower rate of heart events.";
  const c = checkSentence(s, HALDEN, []);
  assert.equal(outcome(c, "cannot_say"), "cannot_say");
  assert.equal(outcome(c, "none"), "no_reply");
  assert.equal(outcome(c, "stands"), "no_reply");
  const bad = validateReply("not json at all");
  assert.equal(bad.ok, false);
  assert.equal(bad.reason, "unreadable reply");
});

test("gate lets out only the approved sentence, once, to that host", () => {
  const gate = new OutboundGate();
  const s = "A regular bedtime was associated with a 19% lower rate.";
  const q = gate.approve("https://record.example", s);
  assert.equal(q, question(s));
  assert.equal(gate.check({ peerOrigin: "https://record.example", requestText: q }), true);
  assert.throws(() => gate.check({ peerOrigin: "https://record.example", requestText: q }), /Blocked before contact/);
});

test("correction makes an old slip stale and re-checks it", async () => {
  const s = "A regular bedtime was associated with a 19% lower rate of heart events.";
  const c = checkSentence(s, HALDEN, ["p1"]);
  const oldSlip = await slip({
    sentence: s,
    record: HALDEN,
    check: c,
    stance: "stands",
    note: "Matches passage p1.",
    when: "2026-12-22T00:00:00.000Z"
  });
  const v3Check = await verifySlip(oldSlip, HALDEN);
  assert.equal(v3Check.ok, true);
  assert.equal(v3Check.stale, false);

  const v4Record = {
    ...HALDEN,
    version: 4,
    status: "corrected",
    notice: "Corrected: the rate is 14%, not 19%.",
    passages: [
      { ...HALDEN.passages[0], text: "Among 4,210 adults followed for 6 years, a regular bedtime was associated with a 14% lower rate of reported heart events." },
      HALDEN.passages[1]
    ]
  };
  const staleList = stale([oldSlip], v4Record);
  assert.equal(staleList.length, 1);
  assert.ok(staleList[0].now.issues.some((i) => i.code === "number_not_found" && i.detail === "19"));

  const v4Verify = await verifySlip(oldSlip, v4Record);
  assert.equal(v4Verify.digestOk, true);
  assert.equal(v4Verify.versionOk, false);
  assert.equal(v4Verify.stale, true);
  assert.equal(v4Verify.ok, false);
  assert.equal(v4Verify.outcomeNow, "narrower");
});

test("negated causal wording does not trigger a false-positive causal_claim", () => {
  const s1 = "The study does not prevent heart events in 4,210 adults.";
  assert.ok(!checkSentence(s1, HALDEN, ["p1"]).issues.some((i) => i.code === "causal_claim"));
  const s2 = "There is no evidence that a regular bedtime causes heart events in 4,210 adults.";
  assert.ok(!checkSentence(s2, HALDEN, ["p1"]).issues.some((i) => i.code === "causal_claim"));
});

test("time and currency unit swaps are flagged as unit_mismatch", () => {
  const rec = {
    ...HALDEN,
    passages: [{ id: "p1", text: "In 4,210 adults, improvement appeared after 6 weeks at a cost of $980.", locator: "Results" }]
  };
  const badTime = checkSentence("In 4,210 adults, improvement appeared after 6 days.", rec, ["p1"]);
  assert.ok(badTime.issues.some((i) => i.code === "unit_mismatch"));
  const badCurr = checkSentence("In 4,210 adults, the cost was €980.", rec, ["p1"]);
  assert.ok(badCurr.issues.some((i) => i.code === "unit_mismatch"));
});

test("amplifying 'not only/just/merely' is still flagged as causal_claim", () => {
  const s1 = "The supplement not only prevents infection in 4,210 adults.";
  assert.ok(checkSentence(s1, HALDEN, ["p1"]).issues.some((i) => i.code === "causal_claim"));
  const s2 = "The bedtime rule not just reduces heart events in 4,210 adults.";
  assert.ok(checkSentence(s2, HALDEN, ["p1"]).issues.some((i) => i.code === "causal_claim"));
  const s3 = "The bedtime rule not merely lowers heart events in 4,210 adults.";
  assert.ok(checkSentence(s3, HALDEN, ["p1"]).issues.some((i) => i.code === "causal_claim"));
});

test("direction flip against cited passage is flagged as direction_mismatch", () => {
  const rec = {
    ...HALDEN,
    passages: [{ id: "p1", text: "Cost fell from $1,240 to $980 in 4,210 adults.", locator: "Results" }]
  };
  const flipped = checkSentence("Cost rose to $980 in 4,210 adults.", rec, ["p1"]);
  assert.ok(flipped.issues.some((i) => i.code === "direction_mismatch"));
  assert.equal(outcome(flipped, "stands"), "narrower");
});

test("slip verification detects tampered record content under the same version", async () => {
  const s = "A regular bedtime was associated with a 19% lower rate of heart events.";
  const c = checkSentence(s, HALDEN, ["p1"]);
  const sl = await slip({ sentence: s, record: HALDEN, check: c, stance: "stands", note: "Matches p1.", when: "2026-12-22T00:00:00.000Z" });
  const tamperedRecord = {
    ...HALDEN,
    passages: [
      { ...HALDEN.passages[0], text: HALDEN.passages[0].text.replace("lower rate", "higher rate") },
      HALDEN.passages[1]
    ]
  };
  const v = await verifySlip(sl, tamperedRecord);
  assert.equal(v.digestOk, true);
  assert.equal(v.versionOk, true);
  assert.equal(v.recordDigestOk, false);
  assert.equal(v.ok, false);

  // Stripping stet:recordDigest must ALSO fail unless allowUnbound is explicitly set (E3).
  const unbound = { ...sl };
  delete unbound["stet:recordDigest"];
  delete unbound["stet:verifiedAgainst"];
  const vUnbound = await verifySlip(unbound, tamperedRecord);
  assert.equal(vUnbound.recordDigestOk, null);
  assert.equal(vUnbound.ok, false);
  const vAllowed = await verifySlip(unbound, tamperedRecord, { allowUnbound: true });
  assert.equal(vAllowed.ok, true);
});

test("percent->count loss flags unit_unconfirmed and intransitive 'improved' does not trigger causal_claim", () => {
  const rec = {
    ...HALDEN,
    passages: [{ id: "p1", text: "In 4,210 adults, 50% improved after 6 weeks.", locator: "Results" }]
  };
  const loss = checkSentence("In 4,210 adults, 50 adults reported symptoms after 6 weeks.", rec, ["p1"]);
  assert.ok(loss.issues.some((i) => i.code === "unit_unconfirmed"));

  const intrans = checkSentence("In 4,210 adults, 50% improved after 6 weeks.", rec, ["p1"]);
  assert.ok(!intrans.issues.some((i) => i.code === "causal_claim"));
});

test("slip carries canonical stet:sourceId from DOI and legacy slips without it still verify", async () => {
  const recWithDoi = { ...HALDEN, meta: { doi: "10.1136/bmj.g7015" } };
  const s = "A regular bedtime was associated with a 19% lower rate of heart events.";
  const c = checkSentence(s, recWithDoi, ["p1"]);
  const sl = await slip({ sentence: s, record: recWithDoi, check: c, stance: "stands", note: "Matches p1.", when: "2026-12-23T00:00:00.000Z" });
  assert.equal(sl["stet:sourceId"], "doi:10.1136/bmj.g7015");

  const slNoDoi = await slip({ sentence: s, record: HALDEN, check: c, stance: "stands", note: "Matches p1.", when: "2026-12-23T00:00:00.000Z" });
  assert.equal(slNoDoi["stet:sourceId"], HALDEN.source);

  const legacy = { ...sl };
  delete legacy["stet:sourceId"];
  const v = await verifySlip(legacy, recWithDoi);
  assert.equal(v.ok, true);
});

test("point-in-time verifySlip handles asOf before, after, and v3 records without validTo", async () => {
  const s = "A regular bedtime was associated with a 19% lower rate of heart events.";
  const v4Rec = {
    ...HALDEN,
    version: 4,
    passages: [
      { ...HALDEN.passages[0], validFrom: "2020-01-01", validTo: "2026-12-30", knownAt: "2026-12-22T00:00:00.000Z" },
      { ...HALDEN.passages[1], validFrom: "2020-01-01", validTo: null, knownAt: "2026-12-22T00:00:00.000Z" }
    ]
  };
  const c = checkSentence(s, v4Rec, ["p1"]);
  const beforeSlip = await slip({ sentence: s, record: v4Rec, check: c, stance: "stands", note: "Matches p1.", when: "2026-12-22T00:00:00.000Z" });
  const vBefore = await verifySlip(beforeSlip, v4Rec, { asOf: "2026-12-22" });
  assert.equal(vBefore.correctAtIssue, true);
  assert.equal(vBefore.stale, true);
  assert.equal(vBefore.supersededOn, "2026-12-30");

  const vAfter = await verifySlip(beforeSlip, v4Rec, { asOf: "2026-12-31" });
  assert.equal(vAfter.correctAtIssue, false);
  assert.equal(vAfter.supersededOn, "2026-12-30");

  const v3Rec = { ...HALDEN, version: 3 };
  const v3Slip = await slip({ sentence: s, record: v3Rec, check: c, stance: "stands", note: "Matches p1.", when: "2026-12-22T00:00:00.000Z" });
  const vLegacy = await verifySlip(v3Slip, v3Rec);
  assert.equal(vLegacy.correctAtIssue, true);
  assert.equal(vLegacy.stale, false);
  assert.equal(vLegacy.supersededOn, null);
  assert.equal(vLegacy.ok, true);
});

test("verbatim quotation of 15+ chars carries population and skips population_missing", () => {
  const rec = {
    ...HALDEN,
    population: "UK adults",
    population_words: ["uk adults"],
    passages: [
      { id: "p4", text: "The odds of exaggeration in news were substantially higher when the academic press releases issued by universities were exaggerated.", locator: "Conclusions" }
    ]
  };
  const verbatim = "The authors wrote, \"The odds of exaggeration in news were substantially higher when the academic press releases issued by universities were exaggerated.\"";
  const r1 = checkSentence(verbatim, rec, ["p4"]);
  assert.ok(!r1.issues.some((i) => i.code === "population_missing"));
  assert.equal(outcome(r1, "stands"), "stands");

  const paraphrase = "The authors said exaggeration was much higher when university announcements were overstated.";
  const r2 = checkSentence(paraphrase, rec, ["p4"]);
  assert.ok(r2.issues.some((i) => i.code === "population_missing"));
});

test("canonical is single-source across stet-check and contracts and verifies Ed25519 signatures on identical bytes", async () => {
  const { canonical: contractsCanonical } = await import("../../contracts/canonical.mjs");
  assert.equal(contractsCanonical, canonical);

  const pair = await crypto.subtle.generateKey({ name: "Ed25519" }, true, ["sign", "verify"]);
  const nfcText = "caf\u00e9";
  const nfdText = "cafe\u0301";
  const signPayload = { schema: "stet.reply/1", note: nfcText, nested: { b: 2, a: 1 } };
  const signBytes = new TextEncoder().encode(canonical(signPayload));
  const sig = await crypto.subtle.sign({ name: "Ed25519" }, pair.privateKey, signBytes);

  // Shuffled key order and NFD-decomposed Unicode must produce identical bytes on verify side
  const verifyPayload = { nested: { a: 1, b: 2 }, note: nfdText, schema: "stet.reply/1" };
  const verifyBytes = new TextEncoder().encode(contractsCanonical(verifyPayload));
  assert.deepEqual(verifyBytes, signBytes);
  const ok = await crypto.subtle.verify({ name: "Ed25519" }, pair.publicKey, sig, verifyBytes);
  assert.equal(ok, true);

  // Tampering a single field must fail verification
  const tamperedBytes = new TextEncoder().encode(contractsCanonical({ ...verifyPayload, note: "changed" }));
  const bad = await crypto.subtle.verify({ name: "Ed25519" }, pair.publicKey, sig, tamperedBytes);
  assert.equal(bad, false);
});
