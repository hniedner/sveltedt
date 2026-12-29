// Focus after an edit in a row (docs/features.md): nothing in the table takes it from where the user goes, over each way
// an edit ends, what then happens to the row, and each way the user leaves (site/sticky.html?edit). Where the edit ends
// under the field that has focus and its row goes or moves with it, the row, or the row in its place, takes it; where the
// row stays as it is, the page body has it, a stated limit
import { expect, test, type Page } from "@playwright/test";
import { settled, shiftTabKey, tabKey } from "./reads.ts";

const ENDS = ["change", "blur", "focusout", "press"] as const;
const AFTER = ["field", "row", "move"] as const;

const count = (page: Page, row: string) => page.getByLabel(`Count Row ${row}`);
// What has focus: a row by its name, a control by its own, or nothing
const focused = (page: Page) =>
  page.evaluate(() => {
    const active = document.activeElement;
    if (active === null || active === document.body) return "nothing";
    const name = active.ariaLabel ?? active.textContent.trim();
    return active.matches("tr")
      ? `the row ${/\d{3}/.exec(name)?.[0] ?? ""}`
      : name;
  });
const start = async (page: Page, end: string, after: string) => {
  await page.goto(`/sticky.html?edit=${end}&after=${after}&rows=20`);
  await count(page, "005").focus();
  await page.keyboard.type("5");
};
const ended = async (page: Page) => {
  await expect(count(page, "005")).toHaveCount(0);
  await settled(page);
};
// A press on the page's text, held while the edit ends, then drawn over the text
const selectText = async (page: Page) => {
  const at = await page
    .getByRole("heading", { name: "Sticky header" })
    .boundingBox();
  if (!at) throw new Error("no heading");
  const y = at.y + at.height / 2;
  await page.mouse.move(at.x + 2, y);
  await page.mouse.down();
  await ended(page);
  await page.mouse.move(at.x + 60, y, { steps: 5 });
  await page.mouse.up();
  await settled(page);
  return page.evaluate(() => String(getSelection()));
};

for (const end of ENDS)
  for (const after of AFTER) {
    const title = `an edit that ends on ${end}, ${{ field: "its row stays", row: "its row goes", move: "its row moves" }[after]}`;

    for (const key of ["Enter", "Escape"])
      test(`${title}: after ${key} the row that goes or moves hands focus on`, async ({
        page,
      }) => {
        await start(page, end, after);
        await page.keyboard.press(key);
        await ended(page);
        await expect
          .poll(() => focused(page))
          .toBe(
            { field: "nothing", row: "the row 006", move: "the row 005" }[
              after
            ],
          );
      });

    test(`${title}: the user goes on to another control, and it has focus`, async ({
      page,
      browserName,
    }) => {
      await start(page, end, after);
      await count(page, "008").click();
      await page.keyboard.type("hello");
      await ended(page);
      await expect(count(page, "008")).toHaveValue("hello");
      await expect(count(page, "008")).toBeFocused();

      await start(page, end, after);
      const button = page.getByRole("button", { name: "Before the table" });
      await button.click();
      await ended(page);
      // WebKit on a Mac gives a button no focus at a click, on Linux it does
      await expect
        .poll(() => focused(page))
        .toBe(
          browserName === "webkit" && process.platform === "darwin"
            ? "nothing"
            : "Before the table",
        );
    });

    if (end !== "press")
      test(`${title}: the user goes on by Tab and Shift+Tab, and no row takes focus from where they go`, async ({
        page,
        browserName,
      }) => {
        await start(page, end, after);
        await page.keyboard.press(tabKey(browserName));
        await ended(page);
        await expect.poll(() => focused(page)).toMatch(/^Go Row/);

        // To the link before it, which goes with the row
        await start(page, end, after);
        await page.keyboard.press(shiftTabKey(browserName));
        await ended(page);
        await expect
          .poll(() => focused(page))
          .toBe(after === "row" ? "nothing" : "Go Row 005");
      });

    test(`${title}: the user presses on the page's text, nothing has focus, and the text is selected`, async ({
      page,
    }) => {
      await start(page, end, after);
      await expect(selectText(page)).resolves.not.toBe("");
      await expect.poll(() => focused(page)).toBe("nothing");
    });

    if (end !== "press")
      test(`${title}, in a frame: the user goes to the page around it, and it has focus`, async ({
        page,
      }) => {
        const frame = page.frameLocator("iframe");
        const field = frame.getByLabel("Count Row 005");
        const outside = page.getByLabel("Outside");
        await page.goto(
          `/sticky.html?framed=900x600&edit=${end}&after=${after}&rows=20`,
        );
        await field.focus();
        await page.keyboard.type("5");
        await outside.click();
        await page.keyboard.type("hello");
        await expect(field).toHaveCount(0);
        await settled(page);
        await expect(outside).toHaveValue("hello");
        await expect(outside).toBeFocused();
      });
  }
