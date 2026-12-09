import { defineConfig, devices } from "@playwright/test";

// The time budgets of PRD-P2 (spec/table.md section 21): the specs under site/browser/budget/ in Playwright's pinned
// Chromium, against the site's build served by its own server. Run by check-repo's `budget` step, which CI runs in a
// job of its own on the runner class the budgets are calibrated on (docs/engineering/gates.md). No consumer servers:
// they would run beside the measurement. 30 runs per test, a planted one holding 30 times its budget of busy work, so
// a test may take minutes on the runner.
export default defineConfig({
  testDir: "site/browser/budget",
  testMatch: "*.spec.ts",
  forbidOnly: true,
  retries: 0,
  workers: 1,
  timeout: 180_000,
  // No trace: recording one takes snapshots during the runs it would measure. A wait that never ends (a frame or a
  // press never logged) fails its test after 30 s, so the job ends with a named failure and keeps the other figures
  use: {
    baseURL: "http://127.0.0.1:4173",
    trace: "off",
    actionTimeout: 30_000,
  },
  projects: [{ name: "budget", use: devices["Desktop Chrome"] }],
  webServer: {
    command: "node site/server.ts",
    url: "http://127.0.0.1:4173/",
    reuseExistingServer: false,
  },
});
