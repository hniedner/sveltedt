// The source file of createLocalQuery, its types removed, run as a module script in a blank page (no policy, no site),
// so that a test of it in a browser sees only what the engine itself does differently from Node (LOCAL-42, and
// LOCAL-16 and LOCAL-46 per engine).
import { readFileSync } from "node:fs";
import type { Page } from "@playwright/test";
import ts from "typescript";

// TypeScript's own transpiler, which only removes the types: the module keeps its code as written
const SOURCE = ts.transpileModule(
  readFileSync(
    new URL("../../src/lib/local/query.ts", import.meta.url),
    "utf8",
  ),
  {
    compilerOptions: {
      module: ts.ModuleKind.ESNext,
      target: ts.ScriptTarget.ESNext,
      verbatimModuleSyntax: true,
    },
  },
).outputText;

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
  await page.addScriptTag({
    type: "module",
    content: `${SOURCE}\nwindow.__createLocalQuery = createLocalQuery;`,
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
