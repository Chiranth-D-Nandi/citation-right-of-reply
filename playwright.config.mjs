import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./tests",
  testMatch: "**/*.spec.mjs",
  testIgnore: "**/*.test.mjs",
  use: {
    baseURL: "http://localhost:8801"
  }
});
