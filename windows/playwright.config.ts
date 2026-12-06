import { withGuidepup } from "@guidepup/playwright";
import { defineConfig, devices } from "@playwright/test";

// The NVDA task script (PRD-A5, docs/screen-reader-tasks.md), on a hosted Windows runner only (the Windows workflow).
// withGuidepup sets one worker and a headed browser: one screen reader runs at a time, and it cannot read a headless
// browser. No retries: a phrase that does not repeat is a finding, not noise to hide. The file is not named .spec or
// .test, so the repository's own test runs and its trace never take it for one of theirs. The site is the build the
// ubuntu job made, served by the site's own server. The trace has no screenshots: stopping their screencast hangs
// Firefox on the runner at a test's end (contrast.config.ts, #497); NVDA's phrases are in spoken.json.
export default defineConfig(
  withGuidepup({
    testDir: ".",
    testMatch: "nvda-tasks.ts",
    forbidOnly: true,
    retries: 0,
    timeout: 5 * 60_000,
    reporter: "list",
    use: {
      baseURL: "http://127.0.0.1:4173",
      trace: { mode: "retain-on-failure", screenshots: false },
    },
    projects: [
      { name: "firefox", use: devices["Desktop Firefox"] },
      // The runner image's own Chrome and Edge, not Playwright's builds (decision 010)
      {
        name: "chrome",
        use: { ...devices["Desktop Chrome"], channel: "chrome" },
      },
      {
        name: "msedge",
        use: { ...devices["Desktop Edge"], channel: "msedge" },
      },
    ],
    webServer: {
      command: "node ../site/server.ts",
      url: "http://127.0.0.1:4173/",
      reuseExistingServer: false,
    },
  }),
);
