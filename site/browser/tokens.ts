// The token set's names and values: the names from the styling guide's token table, the values from the example token
// set the site ships (both sets, light and dark); and each name's value as a page computes it on its table. Shared by
// the browser specs that compare tokens.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import postcss from "postcss";
import type { Page } from "@playwright/test";

const ROOT = join(import.meta.dirname, "..", "..");

/** The first column of the table under "## Tokens" in the styling guide, or why it cannot be read. */
function tokenTable(guide: string): string[] | string {
  const lines = guide.split("\n");
  const start = lines.findIndex((l) => l.trimEnd() === "## Tokens");
  const end = lines.findIndex((l, i) => i > start && l.startsWith("#"));
  const rows = lines
    .slice(start + 1, end < 0 ? undefined : end)
    .filter((l) => l.startsWith("|"))
    .map((l) => l.split("|")[1].trim().replace(/`/g, ""));
  if (start < 0 || rows.length < 3)
    return "no table under the heading ## Tokens";
  return rows.slice(2);
}

export interface TokenPair {
  foregroundRole: string;
  foreground: string;
  backgroundRole: string;
  background: string;
  ratio: number;
}

// The rows of the table under "## Token pairs": the five cells of each, a token's backticks dropped
export function pairTable(text: string): TokenPair[] {
  const lines = text.split("\n");
  const start = lines.findIndex((l) => l.trimEnd() === "## Token pairs");
  const end = lines.findIndex((l, i) => i > start && l.startsWith("#"));
  return lines
    .slice(start + 1, end < 0 ? undefined : end)
    .filter((l) => l.startsWith("|"))
    .slice(2)
    .map((l) => {
      const [foregroundRole, foreground, backgroundRole, background, ratio] = l
        .split("|")
        .slice(1, 6)
        .map((cell) => cell.trim().replace(/`/g, ""));
      return {
        foregroundRole,
        foreground,
        backgroundRole,
        background,
        ratio: Number(ratio),
      };
    });
}

export const names = tokenTable(
  readFileSync(join(ROOT, "docs/styling.md"), "utf8"),
);

/** The `--sdt-*` values of the example token set's `[data-theme="light"]` and `[data-theme="dark"]` rules. */
export const sets = {
  light: new Map<string, string>(),
  dark: new Map<string, string>(),
};
// A token's value in the example set (the light one unless named)
export const setValue = (
  name: string,
  set: "light" | "dark" = "light",
): string => {
  const found = sets[set].get(name);
  if (found === undefined)
    throw new Error(`could not check: ${name} not in the ${set} set`);
  return found;
};
for (const rule of postcss.parse(
  readFileSync(join(ROOT, "site/src/example-tokens.css"), "utf8"),
).nodes)
  if (rule.type === "rule")
    for (const set of ["light", "dark"] as const)
      if (rule.selector.trim() === `[data-theme="${set}"]`)
        rule.walkDecls(/^--sdt-/, (d) => {
          if (d.value.trim()) sets[set].set(d.prop, d.value.trim());
        });
// Without names, or with a cell that is not a token name, the rows below compare nothing: could not check (an error
// outside the tests)
if (
  typeof names === "string" ||
  !names.length ||
  !names.every((name) => name.startsWith("--sdt-"))
)
  throw new Error(`could not check: no token table name (${String(names)})`);

// A minified build writes a number without its leading zero (0.5rem as .5rem): both sides are compared in the short
// form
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
