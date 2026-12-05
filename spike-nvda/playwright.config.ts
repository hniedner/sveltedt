import { withGuidepup } from "@guidepup/playwright";
import { defineConfig, devices } from "@playwright/test";

// The screen-reader spikes: NVDA on a hosted Windows runner (#179), VoiceOver on a hosted macOS runner (#429).
// withGuidepup sets one worker and a headed browser: one screen reader runs at a time, and it cannot read a headless
// browser. No retries: a phrase that does not repeat is the finding, not noise to hide. The site is the build the
// ubuntu job made, served by the site's own server.
export default defineConfig(
  withGuidepup({
    testDir: ".",
    forbidOnly: true,
    retries: 0,
    timeout: 5 * 60_000,
    reporter: "list",
    use: { baseURL: "http://127.0.0.1:4173", trace: "retain-on-failure" },
    projects: [
      { name: "firefox", use: devices["Desktop Firefox"] },
      { name: "chromium", use: devices["Desktop Chrome"] },
      { name: "webkit", use: devices["Desktop Safari"] },
    ],
    webServer: {
      command: "node ../site/server.ts",
      url: "http://127.0.0.1:4173/",
      reuseExistingServer: false,
    },
  }),
);
