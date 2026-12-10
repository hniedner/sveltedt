// The token set's names and values as the stylesheet step reads them (THEME-34): the names from the styling guide's
// token table, the values from the example token set; and each name's value as a page computes it on its table. Shared
// by the list page's views (views.spec.ts) and the full page's (full.spec.ts).
import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { Page } from "./fixture.ts";
import {
  exampleSets,
  tokenTable,
  TOKEN_SET,
} from "../../scripts/check-stylesheet.ts";

const ROOT = join(import.meta.dirname, "..", "..");
export const names = tokenTable(
  readFileSync(join(ROOT, "docs/styling.md"), "utf8"),
);
const sets = exampleSets(readFileSync(join(ROOT, TOKEN_SET), "utf8"));
// Without names, or with a cell that is not a token name, the rows below compare nothing: could not check (an error
// outside the tests)
if (
  typeof names === "string" ||
  !names.length ||
  !names.every((name) => name.startsWith("--sdt-"))
)
  throw new Error(`could not check: no token table name (${String(names)})`);

// A minified build writes a number without its leading zero (0.5rem as .5rem), diff-coverage's unminified copy with
// it: the same value, so both sides are compared in the short form
const minified = (value: string): string =>
  value.replace(/(^|[^\d.])0\.(\d)/g, "$1.$2");
export const values = (
  set: "light" | "dark" | "none",
): Record<string, string> =>
  Object.fromEntries(
    names.map((name) => [
      name,
      set === "none" ? "" : minified(sets[set].get(name) ?? "(not defined)"),
    ]),
  );
// Each name's computed value on the element of role table, trimmed, in the short form
export const tokensOn = (page: Page) =>
  page
    .getByRole("table")
    .evaluate(
      (table, wanted) =>
        Object.fromEntries(
          wanted.map((name) => [
            name,
            getComputedStyle(table).getPropertyValue(name).trim(),
          ]),
        ),
      names,
    )
    .then((read) =>
      Object.fromEntries(
        Object.entries(read).map(([name, value]) => [name, minified(value)]),
      ),
    );
