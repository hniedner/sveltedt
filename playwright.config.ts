import { defineConfig, devices } from "@playwright/test";

// The real-browser layer (spec/site.md): the site's build served by its own server on its one address, in the three
// engines (the browser step runs these three names; the chromium, firefox and webkit steps one each). A test that
// needs another setting (reduced motion, say) sets it for its describe with `test.use`, in each of the three engines.
// Chromium's forced-colours emulation is the only one that paints (A11Y-11's stated limits: Firefox's flips the media
// query only, WebKit has none, headed branded Chrome leaves the paint unchanged), so its spec runs in Chromium alone
const FORCED_ONLY_IN_CHROMIUM = ["**/full-forced.spec.ts"];
const ENGINES = [
  { name: "chromium", use: devices["Desktop Chrome"] },
  {
    name: "firefox",
    use: devices["Desktop Firefox"],
    testIgnore: FORCED_ONLY_IN_CHROMIUM,
  },
  {
    name: "webkit",
    use: devices["Desktop Safari"],
    testIgnore: FORCED_ONLY_IN_CHROMIUM,
  },
];
// The shipped Chrome, installed on the machine (PRD-E1): CI's branded step runs this name. Run the specs through
// check-repo's steps, which pick the projects; a bare `playwright test` also needs Chrome installed.
const BRANDED = [
  {
    name: "chrome",
    use: { ...devices["Desktop Chrome"], channel: "chrome" },
    testIgnore: FORCED_ONLY_IN_CHROMIUM,
  },
];

// SDT_SITE_ONLY=1 (#475): only the site's server, for a local run of one spec; the consumer's spec and its servers
// (three installed apps) are left out. The gate's steps never see it: childEnv() strips it (GATE_VARS).
const SITE_ONLY = process.env.SDT_SITE_ONLY === "1";

export default defineConfig({
  testDir: "site/browser",
  // budget/: the time budgets' own step and configuration (playwright.budget.config.ts), in Chromium only
  testIgnore: [
    "**/site/browser/budget/**",
    ...(SITE_ONLY ? ["consumer.spec.ts"] : []),
  ],
  // A focused test must not pass for the whole run; a flaky test is a defect to find, not to retry (decision 001)
  forbidOnly: true,
  retries: 0,
  workers: 1,
  // A failed test keeps its trace (#217): its page, requests and console, the only evidence of a rare failure
  use: { baseURL: "http://127.0.0.1:4173", trace: "retain-on-failure" },
  projects: [...ENGINES, ...BRANDED],
  // Never a server already listening: it would test whatever holds the port, not this build. The consumer's servers
  // (the Tailwind 4 app's 4174 production and 4175 development, the plain app's 4176 and 4177, its control 4178, the
  // Bootstrap app's 4179) come from one copy the command prepares itself (Playwright starts a webServer before any
  // global setup); 4174 starts last, so Playwright's wait on it covers the others, and the command refuses a port that
  // already answers.
  webServer: [
    {
      command: "node site/server.ts",
      url: "http://127.0.0.1:4173/",
      reuseExistingServer: false,
    },
    ...(SITE_ONLY
      ? []
      : [
          {
            command: "node scripts/consumer-serve.ts",
            url: "http://127.0.0.1:4174/",
            reuseExistingServer: false,
            timeout: 180_000,
            gracefulShutdown: { signal: "SIGTERM" as const, timeout: 10_000 },
          },
        ]),
  ],
});
