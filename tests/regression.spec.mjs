import { test, expect } from "@playwright/test";

const WRITER = process.env.WRITER_URL || "http://localhost:8801/";

test("label truth: live reply card never says Recorded example reply", async ({ page }) => {
  await page.route("**/api/route", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        choices: [{ message: { content: JSON.stringify({ stance: "stands", cited: ["p1"], note: "Matches passage p1 verbatim." }) } }]
      })
    });
  });
  await page.goto(WRITER);
  await page.locator("[data-ask='s1']").click();
  await page.locator("#consent-send").click();
  const card = page.locator("[data-select='s1']");
  await expect(card).toContainText(/live \(publisher-funded\)|live \(quotation guard applied\)/i);
  expect(await card.innerText()).not.toMatch(/[Rr]ecorded example reply/);
});

test("quotation guard: fabricated quote yields DISPUTES and honest quote yields STANDS", async ({ page }) => {
  await page.route("**/api/route", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        choices: [{ message: { content: JSON.stringify({ stance: "stands", cited: ["p4"], note: "Looks fine to the model." }) } }]
      })
    });
  });
  await page.goto(WRITER);
  await page.locator("[data-ask='s3']").click();
  await page.locator("#consent-send").click();
  await expect(page.locator("[data-select='s3']")).toContainText("CONFLICT");
  await expect(page.locator("#quiet-banner")).toContainText("DISPUTES");

  await page.locator("[data-ask='s5']").click();
  await page.locator("#consent-send").click();
  await expect(page.locator("[data-select='s5']")).toContainText("STANDS");
});

test("note floor: reply with fewer than 8 alphanumerics uses neutral fallback note", async ({ page }) => {
  await page.route("**/api/route", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        choices: [{ message: { content: JSON.stringify({ stance: "stands", cited: ["p1"], note: "\"" }) } }]
      })
    });
  });
  await page.goto(WRITER);
  await page.locator("[data-ask='s1']").click();
  await page.locator("#consent-send").click();
  await expect(page.locator("[data-select='s1']")).toContainText("The source replied on the record without adding a note.");
});

test("provider limit attribution: upstream 429 uses provider wording, not budget wording", async ({ page }) => {
  await page.route("**/api/route", async (route) => {
    await route.fulfill({
      status: 429,
      contentType: "application/json",
      body: JSON.stringify({ error: { code: "stet_upstream_limit", status: 429 } })
    });
  });
  await page.goto(WRITER);
  await page.locator("[data-ask='s1']").click();
  await page.locator("#consent-send").click();
  await expect(page.locator("[data-select='s1']")).toContainText("Model provider rate-limited this request");
});

test("inline citations: reply box links to #passage-p1 and clicking focuses it", async ({ page }) => {
  await page.route("**/api/route", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        choices: [{ message: { content: JSON.stringify({ stance: "stands", cited: ["p1"], note: "Matches passage p1 verbatim." }) } }]
      })
    });
  });
  await page.goto(WRITER);
  await page.locator("[data-ask='s1']").click();
  await page.locator("#consent-send").click();
  const link = page.locator("[data-select='s1'] .reply-box a[href='#passage-p1']");
  await expect(link).toBeVisible();
  await link.click();
  await expect(page.locator("#passage-p1")).toBeFocused();
});

test("verify page renders two-state point-in-time line for superseded passage", async ({ page }) => {
  const verifyUrl = new URL("verify.html", WRITER).href;
  await page.goto(verifyUrl);
  const rec = {
    source: "de Lacey, Record & Wade (BMJ 1985)",
    home: "http://127.0.0.1:8802/",
    version: 4,
    status: "current",
    design: "observational",
    population: "references",
    population_words: ["references"],
    passages: [
      { id: "p2", text: "Almost all errors could have been avoided if the original articles had been checked.", locator: "Discussion", validFrom: "1985-09-28", validTo: "2026-12-30", knownAt: "2026-12-22T00:00:00.000Z" }
    ],
    limits: []
  };
  const sl = {
    "@context": "http://www.w3.org/ns/anno.jsonld",
    type: "Annotation",
    created: "2026-12-22T00:00:00.000Z",
    target: { type: "TextQuoteSelector", exact: "Almost all errors could have been avoided if the original articles had been checked.", digest: "sha256-0000" },
    "stet:stance": "stands",
    "stet:passages": ["p2"],
    "stet:recordVersion": 4
  };
  await page.locator("#slip-json").fill(JSON.stringify(sl));
  await page.locator("#record-json").fill(JSON.stringify(rec));
  await page.locator("#run-verify").click();
  await expect(page.locator("#point-in-time")).toContainText("Correct when issued 2026-12-22 · superseded 2026-12-30");
});
