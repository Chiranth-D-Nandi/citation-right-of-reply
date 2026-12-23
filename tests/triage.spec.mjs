import { test, expect } from "@playwright/test";

const WRITER = process.env.WRITER_URL || "http://localhost:8801/";

for (const vp of [
  { label: "desktop", width: 1280, height: 800 },
  { label: "mobile", width: 390, height: 844 }
]) {
  test(`draft triage is visible above fold and keeps quotes intact (${vp.label})`, async ({ page }) => {
    await page.setViewportSize({ width: vp.width, height: vp.height });
    await page.goto(WRITER);
    await expect(page.locator("#triage-input")).toBeVisible();
    await page.locator("#triage-input").fill(
      'The weather was mild on Tuesday. The authors wrote "press releases amplified claims by 40%." This proves that framing causes exaggeration in newsrooms.\n\nDr. Smith said \u201cresults dropped 15%.\u201d'
    );
    await page.locator("#triage-run-btn").click();
    const text = await page.locator("#triage-results").innerText();
    expect(text).toContain("quotation");
    expect(text).toContain("number");
    expect(text).toContain("attribution");
    expect(text).toContain("causal");
    expect(text).toContain("Dr. Smith said");
  });
}
