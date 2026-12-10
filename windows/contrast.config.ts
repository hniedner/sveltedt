import { defineConfig, devices } from "@playwright/test";

// A11Y-11's checks under a real Windows contrast theme (PRD-A8, decision 012), on a hosted Windows runner only (the
// Windows workflow's contrast job, after its theme step). Headed, as the spike measured. The three media options are
// null: Playwright's defaults emulate forced-colors none, which hides the theme from Chrome (MEASURED; Edge, the same
// engine, INFERRED), and prefers-color-scheme light, under which Playwright's Firefox paints its stand-in colours
// unless its pref ui.use_standins_for_native_colors is off. No retries: a check that does not repeat is a finding. The
// file is not named .spec or .test, so the repository's own test runs and its trace never take it for one of theirs.
// The trace has no screenshots: stopping their screencast on a live page at the end of a test (Page.stopScreencast)
// went unanswered in 3 of 312 Firefox tests on the runner, and Firefox answered nothing after it until it was killed
// (MEASURED, #497). A failed shot pair is attached to the report on its own (expectShots). Firefox's overlay
// scrollbars stay drawn (layout.testing.overlay-scrollbars.always-visible): a pair's crop can take in a scrolled
// region's scrollbar, whose thumb changed shade between the two shots and failed a planted break (MEASURED, run
// 48623055934; that it was the overlay fading is INFERRED).
const theme = {
  forcedColors: null,
  contrast: null,
  colorScheme: null,
} as const;

export default defineConfig({
  testDir: ".",
  testMatch: "contrast.ts",
  forbidOnly: true,
  retries: 0,
  workers: 1,
  reporter: "list",
  use: {
    baseURL: "http://127.0.0.1:4173",
    headless: false,
    trace: { mode: "retain-on-failure", screenshots: false },
  },
  projects: [
    {
      name: "firefox",
      use: {
        ...devices["Desktop Firefox"],
        ...theme,
        launchOptions: {
          firefoxUserPrefs: {
            "ui.use_standins_for_native_colors": false,
            "layout.testing.overlay-scrollbars.always-visible": true,
          },
        },
      },
    },
    // The runner image's own Chrome and Edge, not Playwright's builds (decision 010)
    {
      name: "chrome",
      use: { ...devices["Desktop Chrome"], ...theme, channel: "chrome" },
    },
    {
      name: "msedge",
      use: { ...devices["Desktop Edge"], ...theme, channel: "msedge" },
    },
  ],
  webServer: {
    command: "node ../site/server.ts",
    url: "http://127.0.0.1:4173/",
    reuseExistingServer: false,
  },
});
