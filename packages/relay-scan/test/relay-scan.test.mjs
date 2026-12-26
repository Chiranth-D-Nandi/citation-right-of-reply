import test from "node:test";
import assert from "node:assert/strict";
import { extractNeedles, matchPage, classifyReplyCapability, probeReplyCapability } from "../index.mjs";

const RECORD = {
  meta: { doi: "10.1136/bmj.g7015" },
  passages: [
    {
      id: "p1",
      text: "They found that 40% of press releases contained exaggerated advice, 33% contained exaggerated causal claims, and 36% contained exaggerated inference to humans from animal research."
    },
    {
      id: "p2",
      withdrawn: true,
      text: "This passage was withdrawn and must never be used to generate matching needles for scanning."
    }
  ]
};

test("extractNeedles generates 8-word fragments and skips withdrawn passages", () => {
  const needles = extractNeedles(RECORD);
  assert.ok(needles.some((n) => n.passageId === "doi" && n.text === "10.1136/bmj.g7015"));
  assert.ok(needles.some((n) => n.passageId === "p1" && n.text.split(" ").length === 8));
  assert.ok(!needles.some((n) => n.passageId === "p2"));
});

test("matchPage matches 8-word fragment and ignores distant nav corrections policy (medicalxpress case)", () => {
  const needles = extractNeedles(RECORD);
  const filler = "background context sentence about science communication and journalism. ".repeat(30);
  const html = `
    <html>
      <body>
        <nav><a href="https://sciencex.com/help/corrections/">Corrections policy</a></nav>
        <header>Site Header with retraction archive link</header>
        <article>
          <p>${filler}</p>
          <p>In the report, 40% of press releases contained exaggerated advice, 33% contained exaggerated causal claims in this sample.</p>
          <p>${filler}</p>
        </article>
        <footer><a href="/corrections">Corrections</a></footer>
      </body>
    </html>
  `;
  const res = matchPage(html, needles);
  assert.ok(res.needlesMatched.includes("p1"));
  assert.ok(res.matchedFragments >= 1);
  assert.equal(res.hasCorrectionNotice, false);
});

test("matchPage flags hasCorrectionNotice when correction notice sits within local window of quote", () => {
  const needles = extractNeedles(RECORD);
  const html = `
    <article>
      <p><strong>Correction notice:</strong> This study was corrected on 12 December 2014.</p>
      <p>They found that 40% of press releases contained exaggerated advice, 33% contained exaggerated causal claims.</p>
    </article>
  `;
  const res = matchPage(html, needles);
  assert.ok(res.needlesMatched.includes("p1"));
  assert.equal(res.hasCorrectionNotice, true);
});

test("classifyReplyCapability distinguishes stet-reply, correction-policy, comment-form, contact-only, and none", () => {
  assert.equal(classifyReplyCapability("<p>hi</p>", 200, { schema: "stet.reply-endpoint/1" }).replyCapability, "stet-reply");
  assert.equal(classifyReplyCapability("<a href='https://sciencex.com/help/corrections/'>Corrections</a>", 404).replyCapability, "correction-policy");
  assert.equal(classifyReplyCapability("<div id='commentform'>Leave a comment</div>", 404).replyCapability, "comment-form");
  assert.equal(classifyReplyCapability("<a href='/contact'>Contact us</a>", 404).replyCapability, "contact-only");
  assert.equal(classifyReplyCapability("<article><p>Just text.</p></article>", 404).replyCapability, "none");
});

test("probeReplyCapability uses descriptor fetch status and falls back to HTML classification on 404", async () => {
  const r404 = await probeReplyCapability("https://medicalxpress.com", "<a href='https://sciencex.com/help/corrections/'>Corrections</a>", {
    fetchImpl: async () => ({ status: 404, ok: false })
  });
  assert.equal(r404.acceptsReply, false);
  assert.equal(r404.replyCapability, "correction-policy");
  assert.match(r404.capabilityEvidence, /returned 404/);

  const r200 = await probeReplyCapability("https://reprint.example", "<p>hi</p>", {
    fetchImpl: async () => ({ status: 200, ok: true, json: async () => ({ schema: "stet.reply-endpoint/1" }) })
  });
  assert.equal(r200.acceptsReply, true);
  assert.equal(r200.replyCapability, "stet-reply");
});
