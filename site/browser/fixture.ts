// The browser specs' `test` (every spec under site/browser/ but budget/ imports it from here; ESLint holds them to it):
// Playwright's own, whose `page` also collects Chromium's V8 coverage when the gate asks for it. The diff-coverage
// step (docs/engineering/gates.md G4) sets SDT_V8_DIR for its chromium run; each test's page then writes the coverage
// of the scripts the site's server sent to one file there, and of those the consumer's development server compiled
// from src/ (in source mode it serves them under /@fs/<root>/src/; kept with their source, the root written ROOT). Any
// other run, engine or project collects nothing. A page a test opens itself is not collected: its lines stay as
// uncovered as Vitest left them.
import { test as base } from "@playwright/test";
import { mkdirSync, realpathSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { DEV_ORIGIN, DEV_SOURCE } from "../../scripts/browser-coverage.ts";

export { expect } from "@playwright/test";
export type * from "@playwright/test";

const DIR = process.env.SDT_V8_DIR;
// The checkout this fixture sits in, as the development server writes it under /@fs/ (its real path)
const ROOT = realpathSync(fileURLToPath(new URL("../..", import.meta.url)));

export const test = base.extend({
  page: async ({ page, baseURL }, use, info) => {
    if (!DIR || !baseURL || info.project.name !== "chromium") return use(page);
    await page.coverage.startJSCoverage({ resetOnNavigation: false });
    await use(page);
    const dev = `${DEV_ORIGIN}/@fs${ROOT}/src/`;
    const entries = (await page.coverage.stopJSCoverage()).flatMap(
      ({ url, functions, source }) =>
        url.startsWith(`${baseURL}/`)
          ? [{ url, functions }]
          : url.startsWith(dev)
            ? [{ url: DEV_SOURCE + url.slice(dev.length), functions, source }]
            : [],
    );
    mkdirSync(DIR, { recursive: true });
    writeFileSync(join(DIR, `${info.testId}.json`), JSON.stringify(entries));
  },
});
