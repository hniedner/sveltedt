import { defineConfig, devices } from "@playwright/test";
import { existsSync } from "node:fs";
import { join, resolve } from "node:path";

// The real-browser layer (spec/site.md): the site's build served by its own server on its one address, in the three
// engines (the browser step runs these three names; the chromium, firefox and webkit steps one each). A test that
// needs another setting (reduced motion, say) sets it for its describe with `test.use`, in each of the three engines.
const ENGINES = [
  { name: "chromium", use: devices["Desktop Chrome"] },
  { name: "firefox", use: devices["Desktop Firefox"] },
  { name: "webkit", use: devices["Desktop Safari"] },
];
// The shipped Chrome, installed on the machine (PRD-E1): CI's branded step runs this name. Run the specs through
// check-repo's steps, which pick the projects; a bare `playwright test` also needs Chrome installed.
const BRANDED = [
  { name: "chrome", use: { ...devices["Desktop Chrome"], channel: "chrome" } },
];

// The consumer's copy that scripts/consumer.sh prepared (`pnpm run consumer` writes reports/consumer/, which CI's jobs
// use too; SDT_CONSUMER_DIR names another), served for consumer.spec.ts. Without a prepared copy a local run leaves that spec and its
// servers out; CI fails instead, so a broken preparation never passes as a run without the spec.
const CONSUMER = resolve(process.env.SDT_CONSUMER_DIR || "reports/consumer");
// consumer.sh writes .ready last, so a copy whose preparation stopped part way is not served
const PREPARED = existsSync(join(CONSUMER, ".ready"));
if (!PREPARED && process.env.CI)
  throw new Error(
    `no prepared consumer copy in ${CONSUMER}: run scripts/consumer.sh first`,
  );
// An app's production build (adapter-node) or development server, on its port of consumer.spec.ts
const prod = (app: string, port: number, env: Record<string, string> = {}) => ({
  command: "node build",
  cwd: join(CONSUMER, app),
  env: { HOST: "127.0.0.1", PORT: String(port), ...env },
  url: `http://127.0.0.1:${port}/`,
  reuseExistingServer: false,
});
// A development server's lines go to its own log under test-results/, which CON-53 reads
const LOGS = JSON.stringify(resolve("test-results"));
// Vite records each dev server in a lock file and refuses to start while the recorded process lives; a SIGKILL leaves the
// record, and in CI's container the next run's processes can reuse its PID (run 50137080715, the repeat step). So vite
// is the process Playwright stops (exec), with SIGTERM, on which vite removes its record.
const dev = (app: string, port: number, log: string) => ({
  command: `mkdir -p ${LOGS} && exec node_modules/.bin/vite dev --host 127.0.0.1 --port ${port} --strictPort > ${LOGS}/${log} 2>&1`,
  cwd: join(CONSUMER, app),
  url: `http://127.0.0.1:${port}/`,
  reuseExistingServer: false,
  timeout: 120_000,
  gracefulShutdown: { signal: "SIGTERM" as const, timeout: 10_000 },
});

export default defineConfig({
  testDir: "site/browser",
  // budget/: the time budgets' own step and configuration (playwright.budget.config.ts), in Chromium only
  testIgnore: [
    "**/site/browser/budget/**",
    ...(PREPARED ? [] : ["**/consumer.spec.ts"]),
  ],
  // A focused test must not pass for the whole run; a flaky test is a defect to find, not to retry (decision 001)
  forbidOnly: true,
  retries: 0,
  // One worker unless SDT_PW_WORKERS says how many (#861): CI's browser jobs set 2, as a serial run grew with the
  // rows (a local run with 4 workers passed every test in each engine, MEASURED 2026-12-11); a local run stays serial,
  // as the sessions on one machine share it
  workers: Number(process.env.SDT_PW_WORKERS) || 1,
  // A failed test keeps its trace (#217): its page, requests and console, the only evidence of a rare failure
  use: { baseURL: "http://127.0.0.1:4173", trace: "retain-on-failure" },
  projects: [...ENGINES, ...BRANDED],
  // Never a server already listening: it would test whatever holds the port, not this build. The consumer's: the
  // Tailwind 4 app's production server (4174) and development server (4175), the plain app's (4176, 4177), its
  // control (4178, built without the style-src-attr allowance) and the Bootstrap app's production server (4179).
  webServer: [
    {
      command: "node site/server.ts",
      url: "http://127.0.0.1:4173/",
      reuseExistingServer: false,
    },
    ...(PREPARED
      ? [
          // Without ORIGIN, adapter-node takes every request as https, so SvelteKit makes a cookie `secure`; CON-55
          // opens its page on http://localhost, as CI's WebKit sends no secure cookie back to http://127.0.0.1
          prod(".", 4174, { ORIGIN: "http://localhost:4174" }),
          dev(".", 4175, "consumer-dev.log"),
          prod("plain", 4176),
          dev("plain", 4177, "consumer-plain-dev.log"),
          prod("plain-control", 4178),
          prod("bootstrap", 4179),
        ]
      : []),
  ],
});
