import { defineConfig, devices } from "@playwright/test";

// The real-browser layer (spec/site.md): the site's build served by its own server on its one address, in the three
// engines (the browser step runs these three names). A test that needs another setting (reduced motion, say) sets
// it for its describe with `test.use`, in each of the three engines.
const ENGINES = [
  { name: "chromium", use: devices["Desktop Chrome"] },
  { name: "firefox", use: devices["Desktop Firefox"] },
  { name: "webkit", use: devices["Desktop Safari"] },
];
// The shipped Chrome and Edge, installed on the machine (PRD-E1): CI's branded step runs these two names. Run the specs
// through check-repo's steps, which pick the projects; a bare `playwright test` also needs both browsers installed.
const BRANDED = [
  { name: "chrome", use: { ...devices["Desktop Chrome"], channel: "chrome" } },
  { name: "msedge", use: { ...devices["Desktop Edge"], channel: "msedge" } },
];

export default defineConfig({
  testDir: "site/browser",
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
    {
      command: "node scripts/consumer-serve.ts",
      url: "http://127.0.0.1:4174/",
      reuseExistingServer: false,
      timeout: 180_000,
      gracefulShutdown: { signal: "SIGTERM", timeout: 10_000 },
    },
  ],
});
