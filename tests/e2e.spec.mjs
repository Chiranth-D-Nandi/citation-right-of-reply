import { test, expect } from "@playwright/test";

const WRITER = process.env.WRITER_URL || "http://localhost:8801/";
const SOURCE = process.env.SOURCE_URL || "http://127.0.0.1:8802/";
const PEER_ORIGIN = process.env.PEER_ORIGIN || "https://citation-right-of-reply-source.vercel.app";

test("zero peer-origin requests before consent (P5 regression)", async ({ page }) => {
  const peerHits = [];
  page.on("request", (req) => {
    if (req.url().startsWith(PEER_ORIGIN) || req.url().startsWith("http://127.0.0.1:8802")) {
      peerHits.push(req.url());
    }
  });
  await page.goto(WRITER);
  await page.waitForTimeout(800);
  expect(peerHits).toEqual([]);
});

test("happy path: ask, consent, reply, seal, slip footer", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto(WRITER);
  await expect(page.locator("#sentence-list .sentence-card").first()).toBeVisible();

  await page.locator("[data-ask='s1']").click();
  await expect(page.locator("#consent-title")).toContainText("Send one sentence");
  await expect(page.locator(".dialog-quote")).toContainText("462 press releases");
  await page.locator("#consent-send").click();

  await expect(page.locator("#quiet-banner")).toContainText("demo mode");
  await page.locator("[data-seal='s1']").click();
  await expect(page.locator("#seal-title")).toContainText("Seal this reply as a slip?");
  await page.locator("#seal-confirm").click();

  await expect(page.locator(".slip-footer").first()).toContainText("sha256-");
});

test("replay block: second send refuses via OutboundGate", async ({ page }) => {
  await page.goto(WRITER);
  await page.locator("[data-ask='s1']").click();
  await page.locator("#consent-send").click();
  await expect(page.locator("#replay-test-btn")).toBeEnabled();

  await page.locator("#replay-test-btn").click();
  await expect(page.locator("#error-banner")).toContainText("Blocked before contact");
});

test("canary never leaves in any request body", async ({ page }) => {
  const bodies = [];
  page.on("request", (req) => {
    const post = req.postData();
    if (post) bodies.push(post);
  });
  await page.goto(WRITER);
  await page.locator("#private-notes").fill("PRIVATE-DRAFT-CANARY");
  await page.locator("[data-ask='s1']").click();
  await page.locator("#consent-send").click();
  expect(bodies.join("\n")).not.toContain("PRIVATE-DRAFT-CANARY");
});

test("peer offline shows NO REPLY and disables Seal", async ({ page }) => {
  await page.route(`${PEER_ORIGIN}/**`, (route) => route.abort());
  await page.route("http://127.0.0.1:8802/**", (route) => route.abort());
  await page.goto(WRITER);
  await page.locator("[data-ask='s1']").click();
  await page.locator("#consent-send").click();
  await expect(page.locator("#error-banner")).toContainText("NO REPLY");
  await expect(page.locator("[data-seal='s1']")).toBeDisabled();
});

test("source desk renders on mobile viewport (390x844)", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(SOURCE);
  await expect(page.locator("#record-view")).toContainText("Sumner");
  await page.locator("#simulate-correction-btn").click();
  await expect(page.locator("#record-view")).toContainText("CORRECTED");
});
