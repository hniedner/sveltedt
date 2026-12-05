import { defineConfig, devices } from "@playwright/test";

// A11Y-11's checks under a real Windows contrast theme (PRD-A8, decision 012), on a hosted Windows runner only (the
// Windows workflow's contrast job, after its theme step). Headed, as the spike measured. The three media options are
// null: Playwright's defaults emulate forced-colors none, which hides the theme from Chrome (MEASURED; Edge, the same
// engine, INFERRED), and prefers-color-scheme light, under which Playwright's Firefox paints its stand-in colours
// unless its pref ui.use_standins_for_native_colors is off. No retries: a check that does not repeat is a finding. The
// file is not named .spec or .test, so the repository's own test runs and its trace never take it for one of theirs.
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
    trace: "retain-on-failure",
  },
  projects: [
    {
      name: "firefox",
      use: {
        ...devices["Desktop Firefox"],
        ...theme,
        launchOptions: {
          firefoxUserPrefs: { "ui.use_standins_for_native_colors": false },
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
