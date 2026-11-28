import { defineConfig } from "@playwright/test";

// Runs against the dev server (pnpm dev on port 3100, with NEXT_PUBLIC_DEV_WALLET=1).
// Uses the installed Google Chrome, so no browser download is needed.
export default defineConfig({
  testDir: "tests/e2e",
  timeout: 60_000,
  // One at a time: the tests read the public devnet RPC, which rate-limits bursts.
  workers: 1,
  fullyParallel: false,
  expect: { timeout: 15_000 },
  use: {
    baseURL: process.env.E2E_BASE_URL ?? "http://localhost:3100",
    channel: "chrome",
    headless: true,
  },
  projects: [
    { name: "phone", use: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, userAgent: "Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36" } },
    { name: "desktop", use: { viewport: { width: 1440, height: 900 } } },
  ],
  webServer: {
    command: "pnpm exec next dev --port 3100",
    url: "http://localhost:3100",
    reuseExistingServer: true,
    timeout: 120_000,
  },
});
