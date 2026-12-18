// The checks every styling example of the gallery shares (GAL-08, GAL-12, GAL-14, GAL-16 and
// GAL-18, the source tabs GAL-09, GAL-13, GAL-15, GAL-17 and GAL-19): axe, the styling guide's token pairs against
// their ratios, the body cells in the scheme's lightness and the policy, in the light and the dark scheme; and a tab
// that holds a file's exact text.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, type Page, type TestInfo } from "@playwright/test";
import { channels, contrast } from "./colours.ts";
import { luminance as relative } from "../../scripts/contrast.ts";
import { expectNoPolicyBreak, open } from "./csp.ts";
import { axeNone } from "./reads.ts";
import { pairTable } from "./tokens.ts";

const ROOT = join(import.meta.dirname, "..", "..");

// The styling guide's token-pair table (docs/styling.md, "Token pairs"), each row whose foreground is a token: the
// row's role, foreground, background ("page", the table's background `none`: what the table stands on), ratio. The rows
// whose foreground is the browser's own colour (a row box) are measured by hand (THEME-33's stated limit)
const PAIRS: [string, string, string, number][] = pairTable(
  readFileSync(join(ROOT, "docs/styling.md"), "utf8"),
)
  .filter((row) => row.foreground !== "none")
  .map((row) => [
    `${row.foregroundRole} on ${row.backgroundRole}`,
    row.foreground,
    row.background === "none" ? "page" : row.background,
    row.ratio,
  ]);
// A table the parser could not find, or a ratio that is no number, would let every row pass
if (PAIRS.length < 30 || PAIRS.some(([, , , ratio]) => !(ratio >= 1)))
  throw new Error("could not check: the guide's token-pair table");

// What the stylesheet paints for a token a page leaves unset: the fallback of the token's first var() in
// src/lib/styles.css (the selected and sorted surfaces, the selected text and the focus ring have one; most tokens
// are set by every example)
const FALLBACKS: Record<string, string> = {};
for (const [, name, fallback] of readFileSync(
  join(ROOT, "src/lib/styles.css"),
  "utf8",
).matchAll(/var\(\s*(--sdt-[\w-]+),\s*([^;]+?)\s*\);/g))
  FALLBACKS[name] ??= fallback;

// Opens an example page and waits for its first ten rows and the pager's current page
export async function startExample(page: Page, path: string): Promise<void> {
  await open(page, path);
  await expect(
    page.getByRole("table", { name: "Staff" }).locator("tbody tr"),
  ).toHaveCount(10);
  await expect(
    page.locator('nav.sdt-pager button[aria-current="page"]'),
  ).toBeVisible();
}

// Each token as the table's root computes it; "page", the background of the table root's nearest ancestor that paints
// an opaque one; the first body cell's background; and the pager's current page, its text and background as painted
// (each example draws it with a rule of its own, not with the button tokens). Each colour is drawn on a canvas and read
// back as sRGB, so any colour syntax an engine computes (rgb(), color(srgb ...), oklch()) reads alike.
const colours = (page: Page) =>
  page.evaluate(
    (names) => {
      const root = document.querySelector(".sdt");
      if (root === null) throw new Error("could not check: no table root");
      const canvas = document.createElement("canvas");
      canvas.width = 1;
      canvas.height = 1;
      const context = canvas.getContext("2d", { willReadFrequently: true });
      if (context === null) throw new Error("could not check: no canvas");
      // A colour the canvas refuses leaves fillStyle as it was: set to a sentinel first, so a refusal is seen
      const rgb = (colour: string) => {
        context.clearRect(0, 0, 1, 1);
        context.fillStyle = "#010203";
        context.fillStyle = colour;
        if (context.fillStyle === "#010203")
          throw new Error(`could not check: the canvas cannot draw ${colour}`);
        context.fillRect(0, 0, 1, 1);
        const [r = 0, g = 0, b = 0, a = 0] = context.getImageData(
          0,
          0,
          1,
          1,
        ).data;
        return `rgba(${r}, ${g}, ${b}, ${a / 255})`;
      };
      const probe = document.createElement("div");
      root.append(probe);
      const read: Record<string, string> = {};
      for (const [name, fallback] of names) {
        let value = getComputedStyle(root).getPropertyValue(name).trim();
        // A token the page leaves unset is what the stylesheet paints in its place
        if (value === "" && fallback !== undefined) value = fallback;
        if (value === "")
          throw new Error(`could not check: ${name} is not set`);
        // A value the CSSOM refuses leaves the property empty, never the last token's colour
        probe.style.color = "";
        probe.style.color = value;
        if (probe.style.color === "")
          throw new Error(`could not check: ${name} is no colour (${value})`);
        read[name] = rgb(getComputedStyle(probe).color);
      }
      probe.remove();
      const background = (element: Element) =>
        rgb(getComputedStyle(element).backgroundColor);
      let under = root.parentElement;
      while (under !== null && !background(under).endsWith(", 1)"))
        under = under.parentElement;
      if (under === null)
        throw new Error("could not check: nothing paints the page");
      read.page = background(under);
      const cell = document.querySelector("tbody td");
      read.cell = cell === null ? "" : background(cell);
      // What the header row's marks stand on: the first opaque background from the first header cell up, a surface an
      // example paints on its header row included
      let header = document.querySelector("thead th");
      if (header === null) throw new Error("could not check: no header cell");
      while (header !== null && !background(header).endsWith(", 1)"))
        header = header.parentElement;
      if (header === null)
        throw new Error("could not check: nothing paints under the header");
      read.header = background(header);
      const current = document.querySelector(
        'nav.sdt-pager button[aria-current="page"]',
      );
      read.current =
        current === null ? "" : rgb(getComputedStyle(current).color);
      read.currentBackground = current === null ? "" : background(current);
      return read;
    },
    [...new Set(PAIRS.flatMap(([, one, two]) => [one, two]))]
      .filter((name) => name !== "page")
      .map((name): [string, string | undefined] => [name, FALLBACKS[name]]),
  );

// As the browser paints them, read through the canvas as rgba() (GAL-11): the first body cell's background, and the
// page's, the background of what the table stands on (the card a styling example's own markup or utilities paint)
export const schemeColours = async (page: Page): Promise<[string, string]> => {
  const read = await colours(page);
  return [read.cell ?? "", read.page ?? ""];
};

export const luminance = (colour: string) => {
  const read = channels(colour);
  expect(read[3], `could not check: ${colour} is not opaque`).toBe(1);
  return relative(read);
};

// The rows of GAL-08, GAL-12, GAL-14, GAL-16 and GAL-18 for the example page at `path`, each a test body (the scheme
// is the test's); the statement's spec file declares the tests itself, under its marker (the trace counts a test by
// the line of its own call)
export const lookAxe = async (page: Page, testInfo: TestInfo, path: string) => {
  await startExample(page, path);
  await axeNone(page, testInfo, "color-contrast");
};

export async function lookPairs(
  page: Page,
  path: string,
  scheme: "light" | "dark",
): Promise<void> {
  await startExample(page, path);
  await expectPairs(page, scheme);
}

// The same rows in the dark set the scheme switch chooses (GAL-11): a stylesheet writes that set a second time, under
// data-scheme="dark", and the browser's dark preference reaches only the first copy
export async function lookPairsChosen(page: Page, path: string): Promise<void> {
  await page.emulateMedia({ colorScheme: "light" });
  await startExample(page, path);
  await page
    .getByRole("combobox", { name: "Colour scheme", exact: true })
    .selectOption({ label: "Dark" });
  await expect(page.locator("html")).toHaveAttribute("data-scheme", "dark");
  await expectPairs(page, "dark");
}

async function expectPairs(
  page: Page,
  scheme: "light" | "dark",
): Promise<void> {
  const read = await colours(page);
  for (const name of ["current", "currentBackground"]) {
    const colour = read[name] ?? "";
    if (colour === "")
      throw new Error("could not check: no current page in the pager");
    if (!colour.endsWith(", 1)"))
      throw new Error(
        `could not check: the pager's current page is not opaque (${colour})`,
      );
  }
  const low = [
    ...PAIRS,
    ["the pager's current page", "current", "currentBackground", 4.5] as const,
    // The muted marks where they are drawn: on the header row's own surface where an example paints one (the guide's
    // pairs name the page and the surface)
    [
      "a sort mark at rest on the header row",
      "--sdt-control-muted",
      "header",
      3,
    ] as const,
  ]
    .map(([role, one, two, ratio]) => ({
      pair: `${role}: ${one} on ${two}`,
      ratio: contrast(read[one] ?? "", read[two] ?? ""),
      wanted: ratio,
    }))
    .filter(({ ratio, wanted }) => ratio < wanted);
  expect(low).toEqual([]);
  const cell = luminance(read.cell ?? "");
  if (scheme === "light") expect(cell).toBeGreaterThan(0.5);
  else expect(cell).toBeLessThan(0.1);
}

export const lookPolicy = async (page: Page, path: string) => {
  await startExample(page, path);
  await expectNoPolicyBreak(page);
};

// A styling page's source tabs and the file each holds: its stylesheet and its component (site/gallery), and the
// handler every example shares (site/src/people.ts)
export const sourceTabs = (
  stylesheet: string,
  component: string,
): [string, string][] => [
  ["Stylesheet", join(ROOT, "site/gallery", stylesheet)],
  ["Component", join(ROOT, "site/gallery", component)],
  ["Server handler", join(ROOT, "site/src/people.ts")],
];

// The example page's tab `label` holds exactly the text of `file`, read from disk
export async function expectTab(
  page: Page,
  path: string,
  label: string,
  file: string,
): Promise<void> {
  const text = readFileSync(file, "utf8");
  await open(page, path);
  const tab = page.getByRole("tab", { name: label, exact: true });
  await tab.click();
  await expect(tab).toHaveAttribute("aria-selected", "true");
  const panel = page.getByRole("tabpanel", { name: label, exact: true });
  await expect.poll(() => panel.locator("pre").textContent()).toBe(text);
}
