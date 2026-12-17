import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./e2e",
  workers: 1,
  timeout: 45000,
  expect: { timeout: 10000 },
  use: {
    baseURL: process.env.READER_BASE_URL || "http://127.0.0.1:3000",
    channel: process.env.READER_BROWSER || "chromium",
    colorScheme: "dark",
    viewport: { width: 1366, height: 880 },
  },
});
