// POL-06: the site's pages under Trusted Types enforcement (PRD-S6), in each engine of playwright.config.ts. The test,
// not the server, adds the Trusted Types directives to each page's document response (SRV-02's policy stays as is).
import { expect, test, type Page } from "./fixture.ts";
import { listOf, open, TRUSTED, trusted } from "./csp.ts";
import { settled } from "./reads.ts";

const rows = (page: Page) =>
  page.getByRole("table").locator("tbody").getByRole("row");

// Each row: the path, what it shows once loaded (its POL-04 row) and, for a step row, POL-05's button and what then shows
const ROWS: {
  path: string;
  loaded: (page: Page) => Promise<void>;
  step?: { button: string; shown: (page: Page) => Promise<void> };
}[] = [
  { path: "/", loaded: (page) => expect(rows(page)).toHaveCount(25) },
  {
    path: "/gallery/plain.html",
    loaded: (page) => expect(page.getByRole("region").first()).toBeVisible(),
  },
  {
    path: "/",
    loaded: (page) => expect(rows(page)).toHaveCount(25),
    step: {
      button: "Order",
      shown: async (page) => {
        await expect(
          page.getByRole("columnheader", { name: "Order" }),
        ).toHaveAttribute("aria-sort", "ascending");
        await expect(rows(page).first().getByRole("cell").first()).toHaveText(
          "Order 01",
        );
      },
    },
  },
  {
    path: "/filter-dialog.html",
    loaded: (page) => expect(page.getByRole("region").first()).toBeVisible(),
    step: {
      button: "Filter Name",
      shown: (page) =>
        expect(
          page
            .getByRole("dialog", { name: "Name filter", exact: true })
            .getByLabel("Filter Name text"),
        ).toBeVisible(),
    },
  },
];

// @spec("POL-06")
test.describe("POL-06", () => {
  for (const { path, loaded, step } of ROWS)
    test(`${path}${step ? ` after a click on "${step.button}"` : ""}: no violation under Trusted Types, which the engine enforces`, async ({
      page,
    }) => {
      await trusted(page);
      await open(page, path, TRUSTED);
      await loaded(page);
      if (step) {
        await page
          .getByRole("button", { name: step.button, exact: true })
          .click();
        await step.shown(page);
        await settled(page);
      }
      const list = await listOf(page);
      expect(list, `violations: ${JSON.stringify(list)}`).toEqual([]);
      // The engine enforces the policy: a plain string written to an HTML sink is refused and recorded
      await page.evaluate(() => {
        try {
          document.body.insertAdjacentHTML("beforeend", "<b>plain</b>");
        } catch {
          // Refused, as enforcement does; the listener's list holds the proof
        }
      });
      await expect
        .poll(() => listOf(page))
        .toEqual([
          {
            directive: "require-trusted-types-for",
            blocked: "trusted-types-sink",
          },
        ]);
    });
});
