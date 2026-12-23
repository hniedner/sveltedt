// The source of createLocalQuery as one module, its types removed, run as a module script in a blank page (no policy,
// no site), so that a test of it in a browser sees only what the engine itself does differently from Node (LOCAL-42,
// and LOCAL-16 and LOCAL-46 per engine).
import { fileURLToPath } from "node:url";
import type { Page } from "@playwright/test";
import { build, type Rolldown } from "vite";

// Vite's own bundler joins the files; nothing is minified or lowered to an older syntax
async function bundled(): Promise<string> {
  const [output] = (await build({
    configFile: false,
    logLevel: "error",
    build: {
      write: false,
      minify: false,
      target: "esnext",
      lib: {
        entry: fileURLToPath(
          new URL("../../src/lib/local/query.ts", import.meta.url),
        ),
        formats: ["es"],
      },
    },
  })) as Rolldown.RolldownOutput[];
  return output.output[0].code;
}
let source: Promise<string> | undefined;

/** The page's `createLocalQuery`, as `page.evaluate` reads it. */
export type InPage = {
  __createLocalQuery: (options: unknown) => (query: unknown) => {
    rows: { id: string }[];
  };
};

/** Loads the source into a blank page, which then holds `createLocalQuery` as `window.__createLocalQuery`. */
export async function loadLocalQuery(page: Page): Promise<void> {
  // A module that fails to load or run is named, not left as a bare wait timeout
  const failures: string[] = [];
  page.on("pageerror", (error) => failures.push(error.message));
  await page.goto("about:blank");
  const code = await (source ??= bundled());
  await page.addScriptTag({
    type: "module",
    content: `${code}\nwindow.__createLocalQuery = createLocalQuery;`,
  });
  await page
    .waitForFunction(() => "__createLocalQuery" in window, undefined, {
      timeout: 10_000,
    })
    .catch((error: unknown) => {
      throw new Error(
        `query.ts did not load: ${failures.join("; ") || String(error)}`,
      );
    });
}
