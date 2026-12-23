import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

for (const [name, url] of [
  ["writer", process.env.WRITER_URL || "http://localhost:8801/"],
  ["source", process.env.SOURCE_URL || "http://127.0.0.1:8802/"]
]) {
  for (const vp of [
    { label: "desktop", width: 1280, height: 800 },
    { label: "mobile", width: 390, height: 844 }
  ]) {
    test(`axe clean: ${name} (${vp.label})`, async ({ page }) => {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await page.goto(url);
      await page.locator(".ns-agents").waitFor({ state: "visible", timeout: 10000 }).catch(() => {});
      const results = await new AxeBuilder({ page }).analyze();
      const serious = results.violations.filter(
        (v) => v.impact === "critical" || v.impact === "serious"
      );
      expect(serious).toEqual([]);
    });
  }
}
