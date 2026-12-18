// The styling guide's token claims, read from the files an adopter reads: the token-pair table of docs/styling.md
// against the example token set (site/src/example-tokens.css), and the token table against the package's stylesheet.
// docs/accessibility.md cites THEME-17 and THEME-33 for 1.4.3 and 1.4.11.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { contrast } from "../scripts/contrast.ts";
import {
  names as tableNames,
  pairTable,
  sets,
  type TokenPair as Pair,
} from "./browser/tokens.ts";

const ROOT = join(import.meta.dirname, "..");
const guide = readFileSync(join(ROOT, "docs/styling.md"), "utf8");

// An opaque colour as [r, g, b], each 0 to 1, from hex (3, 4, 6 or 8 digits) or rgb()/rgba(); a colour with alpha
// below 1 cannot be decided here, and any other value cannot be read: both are named
function channels(value: string): number[] | string {
  const hex = /^#([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i.exec(value);
  let rgba: number[];
  if (hex) {
    const digits = hex[1];
    const full =
      digits.length <= 4 ? [...digits].map((d) => d + d).join("") : digits;
    rgba = (full.match(/../g) ?? []).map((pair) => parseInt(pair, 16) / 255);
  } else {
    const rgb = /^rgba?\(([^)]*)\)$/i.exec(value);
    if (!rgb) return `cannot read ${value}`;
    const parts = rgb[1].split(/[\s,/]+/).filter(Boolean);
    if (parts.length < 3 || parts.length > 4) return `cannot read ${value}`;
    rgba = parts.map((part, i) =>
      part.endsWith("%")
        ? Number(part.slice(0, -1)) / 100
        : i < 3
          ? Number(part) / 255
          : Number(part),
    );
  }
  // A keyword or a function in a channel (none, calc()) reads as no number
  if (!rgba.every(Number.isFinite)) return `cannot read ${value}`;
  if (rgba.length === 4 && rgba[3] < 1) return `${value} is not opaque`;
  return rgba.slice(0, 3);
}

// Each row's ratio in one set: the measured ratio, or why the row cannot be decided. A background `none` is the page,
// which the example page paints with `--sdt-surface` (site/src/example.css)
function measure(
  pair: Pair,
  set: ReadonlyMap<string, string>,
): number | string {
  const value = (token: string) =>
    set.get(token === "none" ? "--sdt-surface" : token) ??
    `${token} not defined`;
  const fore = channels(value(pair.foreground));
  const back = channels(value(pair.background));
  if (typeof fore === "string") return fore;
  if (typeof back === "string") return back;
  return contrast(fore, back);
}

// Each row below its ratio in either set, or one that cannot be decided; the rows whose foreground is the browser's
// own colour (`none`, a row box) are measured by hand (THEME-33's stated limit) and skipped
function findings(
  pairs: readonly Pair[],
  example: Readonly<Record<"light" | "dark", ReadonlyMap<string, string>>>,
): string[] {
  const found: string[] = [];
  for (const pair of pairs.filter((p) => p.foreground !== "none"))
    for (const name of ["light", "dark"] as const) {
      const measured = measure(pair, example[name]);
      // Written so that a ratio that is no number is a finding too
      if (typeof measured === "string" || !(measured >= pair.ratio))
        found.push(
          `${name}: ${pair.foreground} on ${pair.background} (${pair.backgroundRole}): ${
            typeof measured === "string" ? measured : measured.toFixed(2)
          } < ${String(pair.ratio)}`,
        );
    }
  return found;
}

const pairs = pairTable(guide);
// The token table's names; tokens.ts throws at import when it cannot read them
const names = typeof tableNames === "string" ? [] : tableNames;

// @spec("THEME-17")
describe("THEME-17", () => {
  it("reads a table of pairs, each with a ratio of at least 1", () => {
    expect(pairs.length).toBeGreaterThan(30);
    expect(pairs.filter((p) => !(p.ratio >= 1))).toEqual([]);
    // The rows of the browser's own row box, which no token colours
    expect(pairs.filter((p) => p.foreground === "none")).toHaveLength(4);
  });

  it("finds every token pair of the table at its ratio or above, in the light and the dark example set", () => {
    expect(findings(pairs, sets)).toEqual([]);
  });

  // The check can fail: a planted low pair and a planted higher published ratio are findings, a colour with alpha and
  // a value it cannot read are named
  it.each<[string, (light: Map<string, string>) => void, Pair[], RegExp]>([
    [
      "body text #999999 on the surface",
      (light) => light.set("--sdt-text", "#999999"),
      pairs,
      /^light: --sdt-text on --sdt-surface .*: 2\.85 < 4\.5$/,
    ],
    [
      "a published ratio raised to 21",
      () => {},
      [{ ...pairs[0], ratio: 21 }],
      /^light: --sdt-text on --sdt-surface .*< 21$/,
    ],
    [
      "a text colour with alpha",
      (light) => light.set("--sdt-text", "rgb(0 0 0 / 0.5)"),
      [pairs[0]],
      /is not opaque/,
    ],
    [
      "an rgb() with a keyword channel",
      (light) => light.set("--sdt-text", "rgb(none 0 0)"),
      [pairs[0]],
      /cannot read/,
    ],
    [
      "an rgb() of two channels",
      (light) => light.set("--sdt-text", "rgb(0 0)"),
      [pairs[0]],
      /cannot read/,
    ],
    [
      "a colour-mix() value",
      (light) => light.set("--sdt-text", "color-mix(in srgb, #000 50%, #fff)"),
      [pairs[0]],
      /cannot read/,
    ],
  ])("names %s", (_, plant, table, finding) => {
    const light = new Map(sets.light);
    plant(light);
    expect(findings(table, { light, dark: sets.dark })).toContainEqual(
      expect.stringMatching(finding),
    );
  });
});

// The pairs the table must hold, each foreground role against its backgrounds, with the least ratio
const REQUIRED: readonly (readonly [string, readonly string[], number])[] = [
  [
    "body text",
    [
      "the surface",
      "the stripe",
      "the hover surface",
      "the sorted column, rank 1",
      "the sorted column, rank 2",
      "the sorted column, rank 3",
    ],
    4.5,
  ],
  ["the selected text", ["the selected surface"], 4.5],
  [
    "the focus ring",
    [
      "the page",
      "the surface",
      "the stripe",
      "the hover surface",
      "the selected surface",
      "the filter dialog's background",
    ],
    3,
  ],
  [
    "a row box's border and its checked mark",
    ["the surface", "the stripe", "the hover surface"],
    3,
  ],
  ["a checked row box's accent square", ["the selected surface"], 3],
  [
    "a details button's border",
    ["the surface", "the stripe", "the hover surface", "the selected surface"],
    3,
  ],
  [
    "a sort mark's muted triangle, a grip or a column separator at rest, or a drag's frame",
    ["the page", "the surface"],
    3,
  ],
  [
    "a filter button's border under the pointer, on focus or while its dialog is open",
    ["the surface"],
    3,
  ],
  ["the progress indicator", ["the page"], 3],
  ["the border of a button or a field", ["the page"], 3],
  ["the filter dialog's text", ["the filter dialog's background"], 4.5],
  ["the filter dialog's border", ["the filter dialog's background"], 3],
  ["the search box's placeholder text", ["the page"], 4.5],
  ["a column chooser's glyph at rest", ["the filter dialog's background"], 3],
];

// A role cell read without one trailing note in parentheses ("(the browser's)", "(sticky)")
const role = (cell: string): string => cell.replace(/\s*\([^)]*\)$/, "");

// Each required pair the table misses, or holds at a lower ratio
function missing(table: readonly Pair[]): string[] {
  return REQUIRED.flatMap(([foreground, backgrounds, ratio]) =>
    backgrounds
      .filter(
        (background) =>
          !table.some(
            (p) =>
              role(p.foregroundRole) === foreground &&
              role(p.backgroundRole) === background &&
              p.ratio >= ratio,
          ),
      )
      .map((background) => `${foreground} on ${background} at ${ratio}`),
  );
}

// @spec("THEME-33")
describe("THEME-33", () => {
  it("holds a row for each required pair at its ratio", () => {
    expect(missing(pairs)).toEqual([]);
  });
  it.each<[string, Pair[], string]>([
    [
      "a table without body text on the stripe",
      pairs.filter(
        (p) =>
          !(
            p.foregroundRole === "body text" && p.background === "--sdt-stripe"
          ),
      ),
      "body text on the stripe at 4.5",
    ],
    [
      "a table with the placeholder row at 3",
      pairs.map((p) =>
        p.foregroundRole === "the search box's placeholder text"
          ? { ...p, ratio: 3 }
          : p,
      ),
      "the search box's placeholder text on the page at 4.5",
    ],
  ])("names %s", (_, table, finding) => {
    expect(missing(table)).toEqual([finding]);
  });
});

// The `--sdt-*` names the package's stylesheet reads, each `var(` written on its line or the next
const read = [
  ...new Set(
    [
      ...readFileSync(join(ROOT, "src/lib/styles.css"), "utf8").matchAll(
        /var\(\s*(--sdt-[a-z0-9-]+)/g,
      ),
    ].map((match) => match[1]),
  ),
].sort();

// @spec("THEME-02")
describe("THEME-02", () => {
  it("lists exactly the token names the stylesheet reads", () => {
    expect(read.length).toBeGreaterThan(20);
    expect([...names].sort()).toEqual(read);
  });
});

// The token table's rows whose Paints cell, the token's description (PRD-D2), is blank
function blankPaints(text: string): string[] {
  const lines = text.split("\n");
  const start = lines.findIndex((l) => l.trimEnd() === "## Tokens");
  if (start < 0) return ["could not check: no heading ## Tokens"];
  const end = lines.findIndex((l, i) => i > start && l.startsWith("#"));
  // A pipe inside a cell's backticks would split it: no row of the guide has one
  const rows = lines
    .slice(start + 1, end < 0 ? undefined : end)
    .filter((l) => l.startsWith("|"))
    .slice(2)
    .map((l) => l.split("|").map((cell) => cell.trim().replace(/`/g, "")));
  if (!rows.length) return ["could not check: no rows under ## Tokens"];
  return rows.filter((cells) => !cells[2]).map((cells) => cells[1]);
}

// A guide whose token table has a row with a blank Paints cell, for the check's red
const PLANTED = `## Tokens

| Token | Paints | Fallback |
| --- | --- | --- |
| \`--sdt-text\` | the body text | \`CanvasText\` |
| \`--sdt-border\` |  | \`GrayText\` |

## Token pairs
`;

// The token table's descriptions, as THEME-47 of the retired spec held them
describe("PRD-D2: the token table describes every token", () => {
  it("gives every row of the token table a description in its Paints cell", () => {
    expect(names.length).toBeGreaterThan(20);
    expect(blankPaints(guide)).toEqual([]);
  });

  it("names a planted row with a blank Paints cell", () => {
    expect(blankPaints(PLANTED)).toEqual(["--sdt-border"]);
  });

  // A table whose rows moved away from the heading reads no row: could not check, not a pass
  it("cannot check a heading with no table under it", () => {
    expect(
      blankPaints("## Tokens\n\n### Moved\n\n| Token | Paints |\n"),
    ).toEqual(["could not check: no rows under ## Tokens"]);
  });
});

// @spec("THEME-34")
describe("THEME-34", () => {
  it.each(["light", "dark"] as const)(
    "defines every token of the table in the %s set",
    (name) => {
      expect(names.filter((token) => !sets[name].has(token))).toEqual([]);
    },
  );
});
