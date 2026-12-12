// The column chooser's grip (spec/table.md section 12, "Column order: the chooser's grip", #895) against
// site/columns.html, and site/full.html where Name is sticky (FULL-05): the grip in each entry (COL-49), the drop that
// emits once (COL-50), Escape and the other ends (COL-51), the marks (COL-52), the announcement and focus (COL-53).
import { expect, test, type Page } from "./fixture.ts";
import {
  beginDrag,
  box,
  calls,
  centreOf,
  chooser,
  columnsButton,
  emitted,
  set,
  settled,
} from "./columns-page.ts";

// An entry of the chooser: the line that holds the box of `label` (the line "More actions" opens holds none)
const entryOf = (page: Page, label: string) =>
  chooser(page)
    .locator(".sdt-option")
    .filter({ has: box(page, label) });
// An entry's grip, hidden from assistive technology, so found by its attribute, as the header's (COL-13)
const gripIn = (page: Page, label: string) =>
  entryOf(page, label).locator("[data-sdt-grip]");

// Opens the chooser on `address`; a row that finds no grip then fails on the grip, not on the page
async function open(page: Page, address = "/columns.html") {
  await page.goto(address);
  await columnsButton(page).click();
  await expect(
    chooser(page),
    "could not check: the chooser is not open",
  ).toHaveCount(1);
  await expect(
    chooser(page).locator("input:focus"),
    "could not check: the chooser gave nothing focus",
  ).toHaveCount(1);
}
const isOpen = (page: Page) =>
  page.evaluate(() =>
    Boolean(document.querySelector(".sdt-dialog:popover-open")),
  );
// A frame after the row's last step, so a call that comes late would be there too
async function expectNoEmit(page: Page) {
  expect(await settled(page)).toEqual([]);
}
async function expectEmittedOnce(page: Page, next: object) {
  await expect.poll(() => emitted(page)).toEqual([next]);
  expect(await settled(page)).toEqual([next]);
}

// @spec("COL-51")
test.describe("COL-51, Escape during a drag of an entry's grip ends it and keeps the chooser; other ends", () => {
  test("press Name's grip, move over Date's entry, Escape, release: no call, the chooser open, focus in it, 0 Escapes", async ({
    page,
  }) => {
    await open(page);
    const drag = await beginDrag(page, gripIn(page, "Name"));
    await drag.moveTo(await centreOf(entryOf(page, "Date")));
    await page.keyboard.press("Escape");
    await drag.release();
    await expectNoEmit(page);
    expect(await isOpen(page)).toBe(true);
    expect(
      await chooser(page).evaluate((dialog) =>
        dialog.contains(document.activeElement),
      ),
    ).toBe(true);
    expect((await calls(page)).escapes).toBe(0);
  });

  test("as the row above, then Escape again: no call, the chooser closed", async ({
    page,
  }) => {
    await open(page);
    const drag = await beginDrag(page, gripIn(page, "Name"));
    await drag.moveTo(await centreOf(entryOf(page, "Date")));
    await page.keyboard.press("Escape");
    await drag.release();
    await page.keyboard.press("Escape");
    await expect.poll(() => isOpen(page)).toBe(false);
    await expectNoEmit(page);
  });

  test("the pointer is cancelled, the mouse released over Date's entry: no call", async ({
    page,
  }) => {
    await open(page);
    const grip = gripIn(page, "Name");
    // The id of the pointer that presses, read from the press itself
    await grip.evaluate((el) => {
      el.addEventListener("pointerdown", (event) => {
        (window as unknown as { __pid: number }).__pid = (
          event as PointerEvent
        ).pointerId;
      });
    });
    const drag = await beginDrag(page, grip);
    await drag.moveTo(await centreOf(entryOf(page, "Date")));
    await grip.evaluate((el) => {
      el.dispatchEvent(
        new PointerEvent("pointercancel", {
          pointerId: (window as unknown as { __pid: number }).__pid,
          bubbles: true,
        }),
      );
    });
    await drag.release();
    await expectNoEmit(page);
  });

  test("the application moves Name to the end during its drag: the drag ends; the next drag emits once", async ({
    page,
  }) => {
    await open(page);
    const drag = await beginDrag(page, gripIn(page, "Name"));
    await drag.moveTo(await centreOf(entryOf(page, "Date")));
    await set(page, {
      columnState: { hidden: [], order: ["code", "date", "name"] },
    });
    await expect(
      chooser(page).getByRole("checkbox").last(),
      "could not check: Name's entry did not move to the end",
    ).toHaveAccessibleName("Name");
    await drag.moveTo(await centreOf(entryOf(page, "Date")));
    await drag.release();
    await expectNoEmit(page);
    const next = await beginDrag(page, gripIn(page, "Date"));
    await next.moveTo(await centreOf(entryOf(page, "Code")));
    await next.release();
    await expectEmittedOnce(page, {
      hidden: [],
      order: ["date", "code", "name"],
    });
  });

  test("the application hides Code during Name's drag: the drag goes on, the release over Date emits once", async ({
    page,
  }) => {
    await open(page);
    const drag = await beginDrag(page, gripIn(page, "Name"));
    await drag.moveTo(await centreOf(entryOf(page, "Date")));
    await set(page, { columnState: { hidden: ["code"] } });
    await expect(
      box(page, "Code"),
      "could not check: Code is not hidden",
    ).not.toBeChecked();
    await drag.moveTo(await centreOf(entryOf(page, "Date")));
    await drag.release();
    await expectEmittedOnce(page, {
      hidden: ["code"],
      order: ["code", "date", "name"],
    });
  });
});
