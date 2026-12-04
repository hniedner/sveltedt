// LOCAL-42 (spec/local.md): LOCAL-11's table in each engine of playwright.config.ts. The source file of
// createLocalQuery, its types removed, runs as a module script in a blank page (no policy, no site), so the only
// thing that can differ from Node is the engine's own ICU data.
import { readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import ts from "typescript";
import {
  COLLATION_PAIRS,
  expectedOrders,
  show,
  type Pair,
} from "../../test/collation-pairs.ts";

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

/** The page's ordering of `values` ascending under `locale`: the ids a, b, ... in the order they come back. */
type Order = (values: string[], locale: string) => Promise<string[]>;

async function loadQuery(page: Page): Promise<Order> {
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
  return (values, locale) =>
    page.evaluate(
      ([vals, loc]) => {
        const create = (
          window as unknown as {
            __createLocalQuery: (o: unknown) => (q: unknown) => {
              rows: { id: string }[];
            };
          }
        ).__createLocalQuery;
        const rows = vals.map((v, i) => ({
          id: String.fromCharCode(97 + i),
          v,
        }));
        const query = create({ rows, columns: { v: {} }, locale: loc });
        return query({
          sort: [{ id: "v", direction: "asc" }],
          limit: 100,
        }).rows.map((r) => r.id);
      },
      [values, locale] as const,
    );
}

/** What one pair gives in both given orders, as order.test.ts's LOCAL-11 test expects it. */
async function resultOf(order: Order, pair: Pair) {
  const [first, second, locale] = pair;
  return {
    firstThenSecond: await order([first, second], locale),
    secondThenFirst: await order([second, first], locale),
  };
}

// @spec("LOCAL-42")
test("LOCAL-42: every row of LOCAL-11's table gives in this engine the result it gives in Node", async ({
  page,
}) => {
  expect(COLLATION_PAIRS.length).toBeGreaterThan(0);
  const order = await loadQuery(page);
  const differing: string[] = [];
  for (const pair of COLLATION_PAIRS) {
    const got = await resultOf(order, pair);
    if (JSON.stringify(got) !== JSON.stringify(expectedOrders(pair[3])))
      differing.push(
        `${show(pair[0])} / ${show(pair[1])} (${pair[2]}) should be ${pair[3]}, gave ${JSON.stringify(got)}`,
      );
  }
  expect(differing).toEqual([]);
});
