// A control that keyboard focus is on, or is moved to, stays in view where nothing of the table is sticky: the filter
// button after its badge, the chooser's button whose entry moved, and a separator whose column got wider (WCAG 2.4.7).
// With a sticky header or column that is STK-08's (sticky-focus.spec.ts)
import { expect, test, type Locator, type Page } from "@playwright/test";
import {
  beginDrag,
  box,
  chooser,
  emitted,
  lineButton,
  openChooser,
  separator,
  set,
} from "./columns-page.ts";
import { settled } from "./reads.ts";

// How far the control reaches out of the box of `around`, in whole px on each side; 0 where it lies inside
const outside = async (control: Locator, around: Locator) => {
  const [inner, outer] = [
    await control.boundingBox(),
    await around.boundingBox(),
  ];
  if (!inner || !outer) throw new Error("could not check: an element is gone");
  return Math.max(
    0,
    Math.floor(outer.x - inner.x),
    Math.floor(inner.x + inner.width - outer.x - outer.width),
    Math.floor(outer.y - inner.y),
    Math.floor(inner.y + inner.height - outer.y - outer.height),
  );
};

test("Enter on the badge of a column out of view brings its filter button into the region, and the window stays", async ({
  page,
}) => {
  await page.goto("/filter-dialog.html?answer");
  // Set through the CSSOM, as the page's policy allows no style element
  await page.evaluate(() => {
    document.querySelector("table")?.style.setProperty("min-width", "3000px");
    (
      window as unknown as { __table: { set(props: object): void } }
    ).__table.set({
      filters: { kind: { kind: "categorical", selected: ["k1"] } },
    });
  });
  const button = page.getByRole("button", { name: "Filter Kind", exact: true });
  const region = page.getByRole("region").first();
  await expect
    .poll(
      () => outside(button, region),
      "could not check: the button is in view from the start",
    )
    .toBeGreaterThan(0);
  await page.getByRole("button", { name: /^Clear filter Kind/ }).focus();
  await page.keyboard.press("Enter");
  await expect(button).toBeFocused();
  await expect.poll(() => outside(button, region)).toBe(0);
  await expect
    .poll(() => page.evaluate(() => [scrollX, scrollY]))
    .toEqual([0, 0]);
});

for (const [by, scrolls] of [
  ["Enter", true],
  ["a click", false],
] as const)
  test(`"Move to end" by ${by} ${scrolls ? "scrolls the chooser to the button's new place" : "leaves the chooser where it is"}`, async ({
    page,
  }) => {
    await page.goto("/columns.html?many=40");
    await openChooser(page);
    const button = await lineButton(page, "Move to end Name");
    if (scrolls) {
      await button.focus();
      await page.keyboard.press("Enter");
    } else await button.click();
    await expect(
      chooser(page).getByRole("checkbox").last(),
    ).toHaveAccessibleName("Name");
    await expect(button).toBeFocused();
    if (scrolls)
      await expect.poll(() => outside(button, chooser(page))).toBe(0);
    else await expect(chooser(page)).toHaveJSProperty("scrollTop", 0);
  });

// The pointer is where the reader looks: the list does not move under it, also where the grip's new place is cut
test("a drop on the entry that the chooser's lower edge cuts leaves the chooser where it is", async ({
  page,
}) => {
  await page.goto("/columns.html?many=40");
  await openChooser(page);
  const dialog = chooser(page);
  const entry = (label: string) =>
    dialog.locator(".sdt-option").filter({
      has: page.getByRole("checkbox", { name: label, exact: true }),
    });
  // Extra 35 shows its upper 12 px
  const before = await entry("Extra 35").evaluate((element) => {
    const around = element.closest<HTMLElement>(".sdt-dialog");
    if (!around) throw new Error("could not check: no chooser");
    const edge = around.getBoundingClientRect().top + around.clientTop;
    around.scrollTop +=
      element.getBoundingClientRect().top + 12 - edge - around.clientHeight;
    return around.scrollTop;
  });
  const moved = entry("Extra 30").locator("[data-sdt-grip]");
  const target = await entry("Extra 35").boundingBox();
  if (!target) throw new Error("could not check: the entry has no box");
  const drag = await beginDrag(page, moved);
  await drag.moveTo({ x: target.x + 40, y: target.y + 6 });
  await drag.release();
  await expect(moved).toBeFocused();
  await expect(
    entry("Extra 35").locator("xpath=following-sibling::*[1]"),
  ).toContainText("Extra 30");
  await settled(page);
  await expect(dialog).toHaveJSProperty("scrollTop", before);
  await expect
    .poll(() => outside(moved, dialog), "could not check: the grip is not cut")
    .toBeGreaterThan(0);
});

// The application can take a while to answer a move: a reader who has gone on is not called back
test("a move by Enter that the application answers later does not scroll the chooser once the focus has gone on", async ({
  page,
}) => {
  await page.goto("/columns.html?many=40&still");
  await openChooser(page);
  await (await lineButton(page, "Move to end Name")).focus();
  await page.keyboard.press("Enter");
  const next = (await emitted(page)).at(-1);
  await box(page, "Code").focus();
  await set(page, { columnState: next });
  await expect(chooser(page).getByRole("checkbox").last()).toHaveAccessibleName(
    "Name",
  );
  await expect(box(page, "Code")).toBeFocused();
  await settled(page);
  await expect(chooser(page)).toHaveJSProperty("scrollTop", 0);
});

// A step up leaves the pressed button in the document, so it keeps its focus by itself
test('"Move earlier" by Enter, again and again, keeps the button in view as its entry climbs', async ({
  page,
}) => {
  await page.goto("/columns.html?many=40");
  await openChooser(page);
  const button = await lineButton(page, "Move earlier Extra 40");
  await button.focus();
  for (let press = 0; press < 30; press++) await page.keyboard.press("Enter");
  await expect(
    chooser(page).getByRole("checkbox").nth(12),
  ).toHaveAccessibleName("Extra 40");
  await expect(button).toBeFocused();
  await expect.poll(() => outside(button, chooser(page))).toBe(0);
});

for (const dir of ["ltr", "rtl"])
  test(`End on a separator keeps it in the region as its column gets wider (${dir})`, async ({
    page,
  }) => {
    await page.goto("/columns.html?widths");
    await page.evaluate((to) => (document.documentElement.dir = to), dir);
    await set(page, {
      columnState: { hidden: [], widths: { name: 200, code: 120, date: 120 } },
    });
    const control = separator(page, "Name");
    await control.focus();
    await page.keyboard.press("End");
    await expect(control).toHaveAttribute("aria-valuenow", "1000");
    await expect(control).toBeFocused();
    await expect.poll(() => outside(control, page.getByRole("region"))).toBe(0);
  });

test("End on a separator keeps it in the region also when the application changes the width in place", async ({
  page,
}) => {
  await page.goto("/columns.html?widths&inplace");
  const control = separator(page, "Name");
  await control.focus();
  await page.keyboard.press("End");
  await expect(control).toHaveAttribute("aria-valuenow", "1000");
  await expect(control).toBeFocused();
  await expect.poll(() => outside(control, page.getByRole("region"))).toBe(0);
});

for (const [name, value] of [
  ["zoom", "0.5"],
  ["transform", "scale(0.5)"],
] as const)
  test(`"Move to end" by Enter keeps the button in view in a chooser the application scales by ${name}`, async ({
    page,
  }) => {
    await page.goto("/columns.html?many=40");
    await openChooser(page);
    await chooser(page).evaluate(
      (dialog, [property, to]) => dialog.style.setProperty(property, to),
      [name, value] as const,
    );
    const button = await lineButton(page, "Move to end Name");
    await button.focus();
    await page.keyboard.press("Enter");
    await expect(
      chooser(page).getByRole("checkbox").last(),
    ).toHaveAccessibleName("Name");
    await expect.poll(() => outside(button, chooser(page))).toBe(0);
  });

const statusButton = (page: Page) =>
  page.getByRole("button", { name: "Filter Status", exact: true });
// Filters by Status, and makes sure that its button is out of the region's view before the press on its badge
const clearStatus = async (page: Page, hide: () => Promise<void>) => {
  await set(page, {
    filters: { status: { kind: "categorical", selected: ["active"] } },
  });
  // The new filter's rows bring the region back to its top, a frame later
  await settled(page);
  await hide();
  const region = page.getByRole("region").first();
  await expect
    .poll(
      () => outside(statusButton(page), region),
      "could not check: the button is in view from the start",
    )
    .toBeGreaterThan(0);
  await page.getByRole("button", { name: /^Clear filter Status/ }).focus();
  await page.keyboard.press("Enter");
  await expect(statusButton(page)).toBeFocused();
  await expect.poll(() => outside(statusButton(page), region)).toBe(0);
};

test("Enter on a badge brings the filter button into view beside a sticky column too wide to stick on a phone", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 800 });
  await page.goto("/filter-dialog.html?answer&sticky");
  await clearStatus(page, () =>
    page.evaluate(() =>
      document.querySelector("th")?.style.setProperty("min-width", "380px"),
    ),
  );
});

// The header that takes more than half of the region scrolls away with the rows; without an answer to the cleared filter
// no new rows bring the region back to its top
for (const [layout, height] of [
  ["answer", "200px"],
  ["stickyHeader=region", "50px"],
] as const)
  test(`Enter on a badge brings the filter button into view in a region scrolled down (${layout}), and the window stays`, async ({
    page,
  }) => {
    await page.goto(`/filter-dialog.html?rows=50&${layout}`);
    await clearStatus(page, () =>
      page.evaluate((to) => {
        const region = document.querySelector<HTMLElement>(".sdt-region");
        region?.style.setProperty("max-height", to);
        region?.scrollTo(0, 600);
      }, height),
    );
    await expect.poll(() => page.evaluate(() => scrollY)).toBe(0);
  });
