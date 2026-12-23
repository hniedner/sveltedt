// The row pointed at (#1802), on the pointed row page: what `onpointrow` reports for a real mouse, keyboard and touch,
// and how `pointedRow` looks beside a really hovered row. Every call lands in an output on the page, in order, so each
// check of its text is a check of all calls so far: a call too many shows at the next step. A pen pointer, ids that
// change their type and a row that comes back are in src/lib/pointed-row.test.ts: Playwright has no pen, and the rest
// needs no browser.
import { expect, test, type Page } from "@playwright/test";
import { computed } from "./colours.ts";
import { expectNoPolicyBreak, open } from "./csp.ts";
import { canHover, hoverSettled, settled, tabKey } from "./reads.ts";
import type { TableWindow } from "./reads.ts";

const calls = (page: Page) =>
  page.getByRole("status", { name: "Rows reported", exact: true });
const innerCalls = (page: Page) =>
  page.getByRole("status", { name: "Inner rows reported", exact: true });
const button = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true });
// A data row by the text of its Name cell, and that text
const nameCell = (page: Page, id: string) =>
  page.getByRole("cell", { name: `Item ${id}`, exact: true });
const rowOf = (page: Page, id: string) =>
  page.getByRole("row").filter({ has: nameCell(page, id) });
const set = (page: Page, props: object) =>
  page.evaluate(
    (next) => (window as unknown as TableWindow).__table.set(next),
    props,
  );
// All calls so far. Two frames first, so a call that a later frame brings is read too
async function expectCalls(page: Page, text: string | RegExp): Promise<void> {
  await settled(page);
  await expect(calls(page)).toHaveText(text);
}
// The pointer off the table, onto the page's heading
const leave = (page: Page) => hoverSettled(page, page.locator("h1"));
// Keyboard focus on the first control of the body, r1's details button: Tab from the header's last control, which a
// script focuses
async function tabIntoBody(page: Page, browserName: string): Promise<void> {
  await button(page, "Code").focus();
  await page.keyboard.press(tabKey(browserName));
  await expect(button(page, "Details for r1")).toBeFocused();
}

test.beforeEach(async ({ page }) => {
  await open(page, "/pointed-row.html");
  await expect(rowOf(page, "r1")).toBeVisible();
  await expect(calls(page)).toHaveText("");
});

test.describe("onpointrow, the mouse", () => {
  test("is called once as the pointer enters a row, goes to the next and leaves, and not between the cells of a row", async ({
    page,
  }) => {
    await nameCell(page, "r1").hover();
    await expectCalls(page, "r1");
    await button(page, "Open r1").hover();
    await nameCell(page, "r2").hover();
    await expectCalls(page, "r1 r2");
    await leave(page);
    await expectCalls(page, "r1 r2 null");
    await expectNoPolicyBreak(page);
  });

  // The page changes while the pointer does not move. The browser tells the table which row is under the pointer now;
  // a move within that row follows, as an engine may wait for one
  const CHANGES: { name: string; props: object; then: string }[] = [
    {
      name: "the rows are sorted the other way: the row now there, with no null between",
      props: { ids: ["r5", "r4", "r3", "r2", "r1"] },
      then: "r1 r5",
    },
    {
      name: "a new answer with the same rows: no call",
      props: { ids: ["r1", "r2", "r3", "r4", "r5"] },
      then: "r1",
    },
    {
      name: "the next page: null, then the row now there",
      props: { ids: ["r6", "r7", "r8", "r9", "r10"] },
      then: "r1 null r6",
    },
    {
      name: "the row is removed: null, then the row now there",
      props: { ids: ["r2", "r3", "r4", "r5"] },
      then: "r1 null r2",
    },
    {
      name: "a fault replaces the table: null",
      props: { more: { density: "none" } },
      then: "r1 null",
    },
  ];
  for (const { name, props, then } of CHANGES)
    test(`the pointer rests on r1, ${name}`, async ({ page }) => {
      await nameCell(page, "r1").hover();
      await expectCalls(page, "r1");
      const box = await nameCell(page, "r1").boundingBox();
      await set(page, props);
      await settled(page);
      await page.mouse.move((box?.x ?? 0) + 5, (box?.y ?? 0) + 8);
      await expectCalls(page, then);
    });
});

test.describe("onpointrow, keyboard focus", () => {
  test("is called once as focus enters a row, goes to the next and leaves, and not between the controls of a row", async ({
    page,
    browserName,
  }) => {
    await tabIntoBody(page, browserName);
    await expectCalls(page, "r1");
    await page.keyboard.press(tabKey(browserName));
    await expect(button(page, "Open r1")).toBeFocused();
    await page.keyboard.press(tabKey(browserName));
    await expect(button(page, "Details for r2")).toBeFocused();
    await expectCalls(page, "r1 r2");
    await button(page, "Code").focus();
    await expectCalls(page, "r1 r2 null");
  });

  test("a mouse press on a row's button leaves no row reported once the pointer has left", async ({
    page,
  }) => {
    await button(page, "Open r2").click();
    await leave(page);
    await expectCalls(page, "r2 null");
  });

  // Outside its shadow root the focused control is only known by its host, which never matches :focus-visible
  test("counts in a web component of a cell", async ({ page, browserName }) => {
    await button(page, "Open r1").evaluate((open) => {
      const host = document.createElement("span");
      const inner = document.createElement("button");
      inner.textContent = "Shadow r1";
      host.attachShadow({ mode: "open" }).append(inner);
      open.after(host);
    });
    await tabIntoBody(page, browserName);
    await page.keyboard.press(tabKey(browserName));
    await page.keyboard.press(tabKey(browserName));
    await expect(button(page, "Shadow r1")).toBeFocused();
    await expectCalls(page, "r1");
  });

  // Firefox and WebKit send no event as a focused element is removed, so there the next change tells
  test("does not come back to a row whose focused control was removed", async ({
    page,
    browserName,
  }) => {
    await tabIntoBody(page, browserName);
    await page.keyboard.press(tabKey(browserName));
    await expect(button(page, "Open r1")).toBeFocused();
    await button(page, "Open r1").evaluate((open) => open.remove());
    await nameCell(page, "r2").hover();
    await leave(page);
    await expectCalls(page, /^r1( null)? r2 null$/);
  });

  // A moved row's element leaves the document and comes back, and the table puts focus back (A11Y-51), so null and
  // r1 again may come between; the row reported last is the one that holds focus
  const CHANGES: { name: string; props: object; then: string | RegExp }[] = [
    {
      name: "the rows are sorted the other way: still r1",
      props: { ids: ["r5", "r4", "r3", "r2", "r1"] },
      then: /^r1( null r1)?$/,
    },
    {
      name: "the next page: null",
      props: { ids: ["r6", "r7", "r8", "r9", "r10"] },
      then: "r1 null",
    },
    {
      name: "the row is removed: null",
      props: { ids: ["r2", "r3", "r4", "r5"] },
      then: "r1 null",
    },
    {
      name: "a fault replaces the table: null",
      props: { more: { density: "none" } },
      then: "r1 null",
    },
  ];
  for (const { name, props, then } of CHANGES)
    test(`focus is in r1, ${name}`, async ({ page, browserName }) => {
      await tabIntoBody(page, browserName);
      await expectCalls(page, "r1");
      await set(page, props);
      await expectCalls(page, then);
    });
});

test("onpointrow: with focus in one row and the pointer on another the pointer's row wins, and each takes over when the other leaves", async ({
  page,
  browserName,
}) => {
  await tabIntoBody(page, browserName);
  await nameCell(page, "r3").hover();
  await expectCalls(page, "r1 r3");
  await leave(page);
  await expectCalls(page, "r1 r3 r1");
  await nameCell(page, "r3").hover();
  await expectCalls(page, "r1 r3 r1 r3");
  // Focus leaves the body while the pointer stays
  await button(page, "Code").focus();
  await expectCalls(page, "r1 r3 r1 r3");
  await leave(page);
  await expectCalls(page, "r1 r3 r1 r3 null");
});

test("onpointrow: a row's details row counts as its row, and a table in it reports its own rows", async ({
  page,
  browserName,
}) => {
  await set(page, { more: { expanded: ["r1"] } });
  // Straight onto the inner table, so its row is what tells the outer table of r1
  await nameCell(page, "n1").hover();
  await expectCalls(page, "r1");
  await expect(innerCalls(page)).toHaveText("n1");
  await page.getByText("More about r1").hover();
  await expect(innerCalls(page)).toHaveText("n1 null");
  await nameCell(page, "r1").hover();
  await expectCalls(page, "r1");
  await nameCell(page, "r2").hover();
  await expectCalls(page, "r1 r2");
  await expect(innerCalls(page)).toHaveText("n1 null");
  await leave(page);
  // The same by keyboard: the last control before the details row's own, then the one in it
  await button(page, "Open r1").focus();
  await page.keyboard.press(tabKey(browserName));
  await page.keyboard.press(tabKey(browserName));
  await expect(button(page, "Open n1")).toBeFocused();
  await expectCalls(page, "r1 r2 null r1");
  await expect(innerCalls(page)).toHaveText("n1 null n1");
  // The details row closes under focus: the table moves focus to the row's details button (CHILD-13), so it stays r1
  // (null and r1 again may come between, as for a moved row), and the table in it goes with its row n1 reported
  await set(page, { more: { expanded: [] } });
  await expect(button(page, "Details for r1")).toBeFocused();
  await expectCalls(page, /^r1 r2 null r1( null r1)?$/);
  await expect(innerCalls(page)).toHaveText("n1 null n1 null");
});

test.describe("on a touch device", () => {
  // `hasTouch` gives `(hover: none)` in the three engines
  test.use({ hasTouch: true });

  test("onpointrow is not called for a tap on a row, and is for a mouse after it", async ({
    page,
  }) => {
    // The tap's own events, so a tap that reached no row cannot pass
    await page.locator("main").evaluate((main) => {
      main.addEventListener("pointerover", (event) => {
        (event.currentTarget as HTMLElement).dataset.pointer = (
          event as PointerEvent
        ).pointerType;
      });
    });
    await button(page, "Open r1").tap();
    await expect(
      page.locator("main"),
      "could not check: the tap brought no touch pointer",
    ).toHaveAttribute("data-pointer", "touch");
    await expectCalls(page, "");
    await nameCell(page, "r2").hover();
    await expectCalls(page, "r2");
  });

  test("pointedRow shows the hover surface where no pointer can hover", async ({
    page,
  }) => {
    await expect
      .poll(() => canHover(page), "could not check: the device can hover")
      .toBe(false);
    await set(page, { more: { pointedRow: "r3" } });
    await expectSurfaces(page, "r3", [await computed(page, HOVER)]);
  });
});

const mix = (percent: number) =>
  `color-mix(in srgb, CanvasText ${percent}%, Canvas)`;
// The fallbacks with no token set: the hover, the selected, the first sorted column's and the stripe's surface
const HOVER = mix(8);
const SELECTED = mix(10);
const SORTED = mix(7);
const STRIPE = mix(4);
// The distinct backgrounds of a row and its cells, from the row on
const expectSurfaces = (page: Page, id: string, colours: string[]) =>
  expect
    .poll(
      () =>
        rowOf(page, id).evaluate((row) => [
          ...new Set(
            [row, ...row.children].map(
              (element) => getComputedStyle(element).backgroundColor,
            ),
          ),
        ]),
      `the surfaces of ${id}`,
    )
    .toEqual(colours);

test.describe("pointedRow, the look", () => {
  // r3 is striped, its Code cell has the sorted column's surface and its Name cell is sticky
  test("the row looks as the row under the pointer does, sorted and sticky cells included, by --sdt-hover or its fallback", async ({
    page,
  }) => {
    const own = [await computed(page, STRIPE), await computed(page, SORTED)];
    for (const token of ["", "rgb(1, 2, 3)"]) {
      await page.evaluate(
        (value) =>
          document.documentElement.style.setProperty("--sdt-hover", value),
        token,
      );
      const hover = [await computed(page, token || HOVER)];
      await hoverSettled(page, nameCell(page, "r3"));
      await expectSurfaces(page, "r3", hover);
      await leave(page);
      await expectSurfaces(page, "r3", own);
      await set(page, { more: { pointedRow: "r3" } });
      await expectSurfaces(page, "r3", hover);
      await set(page, { more: { pointedRow: null } });
      await expectSurfaces(page, "r3", own);
    }
    await expectNoPolicyBreak(page);
  });

  test("the row looks the same with hover off", async ({ page }) => {
    await set(page, { more: { hover: false, pointedRow: "r3" } });
    await expectSurfaces(page, "r3", [await computed(page, HOVER)]);
  });

  test("a selected row keeps its selected surface", async ({ page }) => {
    await set(page, { selected: ["r3"], more: { pointedRow: "r3" } });
    await expect(rowOf(page, "r3")).toContainClass("sdt-pointed");
    await expectSurfaces(page, "r3", [await computed(page, SELECTED)]);
  });
});
