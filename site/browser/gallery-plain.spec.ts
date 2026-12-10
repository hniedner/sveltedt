// The gallery's plain CSS page against the site's own server (spec/site.md, section 14, GAL-08 and GAL-09), in each
// engine of playwright.config.ts, in the light and the dark scheme. The stylesheet is read from disk by the test.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, test, type Page } from "./fixture.ts";
import { channels, contrast } from "./colours.ts";
import { listOf, open } from "./csp.ts";
import { axeClean } from "./reads.ts";

const PLAIN = "/gallery/plain.html";
const STYLESHEET = join(import.meta.dirname, "..", "gallery", "plain.css");

// The styling guide's token-pair table (docs/styling.md, "Token pairs"; kept in step with it by hand): the row's
// role, foreground, background ("page": what the table stands on, spec/site.md section 14), ratio
const PAIRS: [string, string, string, number][] = [
  ["body text", "--sdt-text", "--sdt-surface", 4.5],
  ["body text on the stripe", "--sdt-text", "--sdt-stripe", 4.5],
  ["body text on hover", "--sdt-text", "--sdt-hover", 4.5],
  ["the progress indicator", "--sdt-progress", "page", 3],
  ["a control's border", "--sdt-control-border", "page", 3],
  ["a button's text", "--sdt-button-text", "--sdt-button-background", 4.5],
  ["a button's border", "--sdt-control-border", "--sdt-button-background", 3],
  ["the dialog's text", "--sdt-dialog-text", "--sdt-dialog-background", 4.5],
  ["the dialog's border", "--sdt-control-border", "--sdt-dialog-background", 3],
  ["the placeholder", "--sdt-control-border", "page", 4.5],
];

async function start(page: Page): Promise<void> {
  await open(page, PLAIN);
  await expect(
    page.getByRole("table", { name: "Staff" }).locator("tbody tr"),
  ).toHaveCount(10);
}

// Each token as the table's root computes it, resolved to a colour through the CSSOM; "page", the background of the
// table root's nearest ancestor that paints an opaque one; and the first body cell's background
const colours = (page: Page) =>
  page.evaluate(
    (names) => {
      const root = document.querySelector(".sdt");
      if (root === null) throw new Error("could not check: no table root");
      const probe = document.createElement("div");
      root.append(probe);
      const read: Record<string, string> = {};
      for (const name of names) {
        const value = getComputedStyle(root).getPropertyValue(name).trim();
        if (value === "")
          throw new Error(`could not check: ${name} is not set`);
        // A value the CSSOM refuses leaves the property empty, never the last token's colour
        probe.style.color = "";
        probe.style.color = value;
        if (probe.style.color === "")
          throw new Error(`could not check: ${name} is no colour (${value})`);
        read[name] = getComputedStyle(probe).color;
      }
      probe.remove();
      // A background's alpha: the fourth number of rgb(), rgba() or color(srgb ...), 1 when it has none
      const alpha = (element: Element) => {
        const colour = getComputedStyle(element).backgroundColor;
        if (colour === "transparent") return 0;
        const numbers =
          colour.replace(/^color\(srgb/, "(").match(/[\d.]+%?/g) ?? [];
        const last = numbers[3];
        if (last === undefined) return 1;
        return last.endsWith("%") ? parseFloat(last) / 100 : parseFloat(last);
      };
      let under = root.parentElement;
      while (under !== null && alpha(under) < 1) under = under.parentElement;
      if (under === null)
        throw new Error("could not check: nothing paints the page");
      read.page = getComputedStyle(under).backgroundColor;
      const cell = document.querySelector("tbody td");
      read.cell = cell === null ? "" : getComputedStyle(cell).backgroundColor;
      return read;
    },
    [...new Set(PAIRS.flatMap(([, one, two]) => [one, two]))].filter(
      (name) => name !== "page",
    ),
  );

const luminance = (colour: string) => {
  const linear = (v: number) =>
    v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  const [r = 0, g = 0, b = 0, a] = channels(colour);
  expect(a, `could not check: ${colour} is not opaque`).toBe(1);
  return 0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b);
};

// @spec("GAL-08")
test.describe("GAL-08: the plain CSS page meets PRD-A1 in both schemes, with no policy violation", () => {
  for (const scheme of ["light", "dark"] as const)
    test.describe(`the ${scheme} scheme`, () => {
      test.use({ colorScheme: scheme });

      test("axe", async ({ page }, testInfo) => {
        await start(page);
        await axeClean(page, testInfo, "color-contrast");
      });

      test("each token pair at its ratio, and the body cells in the scheme's lightness", async ({
        page,
      }) => {
        await start(page);
        const read = await colours(page);
        const low = PAIRS.map(([role, one, two, ratio]) => ({
          pair: `${role}: ${one} on ${two}`,
          ratio: contrast(read[one] ?? "", read[two] ?? ""),
          wanted: ratio,
        })).filter(({ ratio, wanted }) => ratio < wanted);
        expect(low).toEqual([]);
        const cell = luminance(read.cell ?? "");
        if (scheme === "light") expect(cell).toBeGreaterThan(0.5);
        else expect(cell).toBeLessThan(0.1);
      });

      test("the policy", async ({ page }) => {
        await start(page);
        expect(await listOf(page)).toEqual([]);
      });
    });
});

// @spec("GAL-09")
test("GAL-09: the Stylesheet tab holds exactly the text of plain.css", async ({
  page,
}) => {
  const text = readFileSync(STYLESHEET, "utf8");
  await open(page, PLAIN);
  const tab = page.getByRole("tab", { name: "Stylesheet", exact: true });
  await tab.click();
  await expect(tab).toHaveAttribute("aria-selected", "true");
  const panel = page.getByRole("tabpanel", { name: "Stylesheet", exact: true });
  expect(await panel.locator("pre").textContent()).toBe(text);
});
