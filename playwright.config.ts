import { defineConfig, devices } from "@playwright/test";

// End-to-end tests (e2e/README.md). The app runs in dev mode with mocked models against its own
// local database (.cloudflare/e2e), seeded by e2e/global-setup.ts. Every flow runs at 375px and 1280px.
// E2E_PORT lets a second checkout run its own server instead of reusing one on 3100.
const PORT = Number(process.env.E2E_PORT ?? 3100);

export default defineConfig({
  testDir: "./e2e",
  timeout: 60_000,
  expect: { timeout: 10_000 },
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: process.env.CI ? [["github"], ["html", { open: "never" }]] : [["list"]],
  globalSetup: "./e2e/global-setup.ts",
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  projects: [
    { name: "mobile", use: { ...devices["Pixel 7"], viewport: { width: 375, height: 812 }, browserName: "chromium" } },
    { name: "desktop", use: { ...devices["Desktop Chrome"], viewport: { width: 1280, height: 860 } } },
  ],
  webServer: {
    command: `HOSTLESS_STATE_DIR=.cloudflare/e2e/v3 npx tsx --conditions=react-server scripts/e2e-world.mts migrate && HOSTLESS_E2E=1 BETTER_AUTH_URL=http://localhost:${PORT} npx vite dev --port ${PORT} --strictPort --mode e2e`,
    url: `http://localhost:${PORT}/login`,
    reuseExistingServer: !process.env.CI,
    timeout: 180_000,
    stdout: "pipe",
    stderr: "pipe",
  },
});
