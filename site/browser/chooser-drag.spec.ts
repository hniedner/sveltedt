// The column chooser's grip (spec/table.md section 12, "Column order: the chooser's grip", #895) against
// site/columns.html, and site/full.html where Name is sticky (FULL-05): the grip in each entry (COL-49), the drop that
// emits once (COL-50), Escape and the other ends (COL-51), the marks (COL-52), the announcement and focus (COL-53).
import {
  expect,
  test,
  type BrowserContext,
  type Locator,
  type Page,
} from "@playwright/test";
import {
  beginDrag,
  box,
  calls,
  centreOf,
  chooser,
  columnsButton,
  expectEmitted,
  set,
} from "./columns-page.ts";
import { computed, contrast, EDGE, headerBackground } from "./colours.ts";
import { readOnce } from "./exempt.ts";
import {
  canHover,
  hoverSettled,
  settled as frames,
  tabKey,
  watchAdditions,
} from "./reads.ts";

const LABELS = ["Name", "Code", "Date"] as const;
// The status region of A11Y-14: outside the dialogs, which hold their own
const status = (page: Page) => page.locator('[role="status"]:not([popover] *)');
// A point below the chooser, over the page: the dialog opens under "Columns" and is shorter than the viewport
const below = async (page: Page) => {
  const found = await chooser(page).boundingBox();
  if (found === null)
    throw new Error("could not check: the chooser has no box");
  return { x: found.x + found.width / 2, y: found.y + found.height + 30 };
};

// An entry of the chooser: the line that holds the box of `label` (the line "More actions" opens holds none)
const entryOf = (page: Page, label: string) =>
  chooser(page)
    .locator(".sdt-option")
    .filter({
      has: page.getByRole("checkbox", { name: label, exact: true }),
    });
// An entry's grip, hidden from assistive technology, so found by its attribute, as the header's (COL-13)
const gripIn = (page: Page, label: string) =>
  entryOf(page, label).locator("[data-sdt-grip]");

// Opens the chooser on `address`, after `before` (a state the application sets); a row that finds no grip then fails
// on the grip, not on the page
async function open(
  page: Page,
  address = "/columns.html",
  before?: () => Promise<unknown>,
) {
  await page.goto(address);
  await before?.();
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
// Readies a grip so that `cancel` dispatches `pointercancel` on it for the pointer that pressed it, read from the
// press itself (as COL-17's rows)
async function cancelling(grip: Locator) {
  await grip.evaluate((el) => {
    el.addEventListener("pointerdown", (event) => {
      (window as unknown as { __pid: number }).__pid = (
        event as PointerEvent
      ).pointerId;
    });
  });
  return () =>
    grip.evaluate((el) => {
      el.dispatchEvent(
        new PointerEvent("pointercancel", {
          pointerId: (window as unknown as { __pid: number }).__pid,
          bubbles: true,
        }),
      );
    });
}
const expectNoEmit = (page: Page, message?: string) =>
  expectEmitted(page, [], message);
const expectEmittedOnce = (page: Page, next: object) =>
  expectEmitted(page, [next]);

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
    await expect(readOnce(() => isOpen(page))).resolves.toBe(true);
    await expect(
      readOnce(() =>
        chooser(page).evaluate((dialog) =>
          dialog.contains(document.activeElement),
        ),
      ),
    ).resolves.toBe(true);
    await expect(readOnce(() => calls(page))).resolves.toHaveProperty(
      "escapes",
      0,
    );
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
    const cancel = await cancelling(grip);
    const drag = await beginDrag(page, grip);
    await drag.moveTo(await centreOf(entryOf(page, "Date")));
    await cancel();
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

// The grip's colour and its entry's: "full" is the entry's
const colours = (page: Page, label: string) =>
  gripIn(page, label).evaluate((grip) => ({
    grip: getComputedStyle(grip).color,
    entry: getComputedStyle(grip.parentElement as Element).color,
  }));
const expectMuted = async (page: Page, label: string) => {
  const edge = await computed(page, EDGE);
  await expect.poll(async () => (await colours(page, label)).grip).toBe(edge);
};
const expectFull = (page: Page, label: string) =>
  expect
    .poll(async () => {
      const found = await colours(page, label);
      return found.grip === found.entry;
    })
    .toBe(true);

// A pointer target of at least 24 by 24 CSS px
async function expectTarget(target: Locator) {
  const found = await target.boundingBox();
  expect(found?.width).toBeGreaterThanOrEqual(24);
  expect(found?.height).toBeGreaterThanOrEqual(24);
}

// @spec("COL-49")
test.describe("COL-49, each entry of a column that is not sticky holds a grip: 24 by 24, no Tab stop, muted", () => {
  for (const label of LABELS)
    test(`${label}: one grip, before its box, at least 24 by 24 CSS px, aria-hidden`, async ({
      page,
    }) => {
      await open(page);
      const grip = gripIn(page, label);
      await expect(grip).toHaveCount(1);
      await expect(grip).toHaveAttribute("aria-hidden", "true");
      // Before its box: the entry's first child, the box's label after it
      await expect(
        entryOf(page, label).locator(":scope > :first-child"),
      ).toHaveAttribute("data-sdt-grip");
      await expectTarget(grip);
    });

  test("?longlabel: Code's grip is at least 24 by 24 CSS px", async ({
    page,
  }) => {
    await open(page, "/columns.html?longlabel");
    await expectTarget(
      chooser(page).locator(".sdt-option").nth(1).locator("[data-sdt-grip]"),
    );
  });

  test("Code and Date hidden, Name the last shown column: Name's entry holds a grip", async ({
    page,
  }) => {
    await open(page, "/columns.html", () =>
      set(page, { columnState: { hidden: ["code", "date"] } }),
    );
    await expect(gripIn(page, "Name")).toHaveCount(1);
  });

  test("the full page: Name's entry (sticky) holds no grip, Code's one; Name's box starts where Code's does", async ({
    page,
  }) => {
    await open(page, "/full.html");
    await expect(
      entryOf(page, "Name"),
      "could not check: no entry Name",
    ).toHaveCount(1);
    await expect(gripIn(page, "Name")).toHaveCount(0);
    await expect(gripIn(page, "Code")).toHaveCount(1);
    const [name, code] = await Promise.all(
      ["Name", "Code"].map(
        async (label) => (await box(page, label).boundingBox())?.x ?? NaN,
      ),
    );
    expect(Math.abs(name - code)).toBeLessThanOrEqual(1);
  });

  test("Tab from the chooser's first control through its last never lands on a grip", async ({
    page,
    browserName,
  }) => {
    await open(page);
    await box(page, "Name").focus();
    // Each Tab lands on the next control in order: a grip with a Tab stop, whatever its element, would take one of
    // these places
    const controls = chooser(page).locator(
      ":is(input, button):not([data-sdt-grip])",
    );
    await expect(controls.first()).toBeFocused();
    const stops = await controls.count();
    for (let stop = 1; stop < stops; stop += 1) {
      await page.keyboard.press(tabKey(browserName));
      await expect(controls.nth(stop)).toBeFocused();
    }
  });

  for (const scheme of ["light", "dark"])
    test(`the pointer outside the chooser, the ${scheme} colour scheme: Name's grip muted, at least 3:1 against the chooser`, async ({
      page,
    }) => {
      await open(page);
      await page.evaluate((value) => {
        document.documentElement.style.colorScheme = value;
      }, scheme);
      await page.mouse.move(0, 0);
      await expectMuted(page, "Name");
      await expect
        .poll(async () =>
          contrast(
            await computed(page, EDGE),
            await headerBackground(gripIn(page, "Name")),
          ),
        )
        .toBeGreaterThanOrEqual(3);
    });

  test("the pointer over Name's label: Name's grip full, Code's muted", async ({
    page,
  }) => {
    await open(page);
    await expect(canHover(page), "could not check: no hover").resolves.toBe(
      true,
    );
    await box(page, "Name").hover();
    await expectFull(page, "Name");
    await expectMuted(page, "Code");
  });

  test("a drag of Name's grip held over Date's entry: full, grabbing; grab after the release", async ({
    page,
  }) => {
    await open(page);
    const drag = await beginDrag(page, gripIn(page, "Name"));
    await drag.moveTo(await centreOf(entryOf(page, "Date")));
    await expectFull(page, "Name");
    await expect(gripIn(page, "Name")).toHaveCSS("cursor", "grabbing");
    await drag.release();
    await expect(gripIn(page, "Name")).toHaveCSS("cursor", "grab");
  });

  test.describe("a device that cannot hover", () => {
    test.use({ hasTouch: true });
    test("the pointer over Name's label: Name's grip is muted", async ({
      page,
    }) => {
      await open(page);
      await expect(canHover(page), "could not check: hover").resolves.toBe(
        false,
      );
      await hoverSettled(page, box(page, "Name"));
      await expectMuted(page, "Name");
    });
  });
});

// @spec("COL-50")
test.describe("COL-50, a drag of an entry's grip released over another entry emits once, on the release", () => {
  const drops = [
    { from: "Name", to: "Date", hidden: [], order: ["code", "date", "name"] },
    { from: "Date", to: "Name", hidden: [], order: ["date", "name", "code"] },
    {
      from: "Name",
      to: "Date",
      hidden: ["code"],
      order: ["code", "date", "name"],
    },
  ];
  for (const { from, to, hidden, order } of drops)
    test(`${hidden.length ? "Code hidden; " : ""}${from}'s grip to ${to}'s entry: once, ${order.join(", ")}`, async ({
      page,
    }) => {
      await open(page, "/columns.html", () =>
        set(page, { columnState: { hidden } }),
      );
      const drag = await beginDrag(page, gripIn(page, from));
      await drag.moveTo(await centreOf(entryOf(page, to)));
      await expectNoEmit(page, "no call before the release");
      await drag.release();
      await expectEmittedOnce(page, { hidden, order });
    });

  test("Name's grip released over its own entry: no call", async ({ page }) => {
    await open(page);
    const drag = await beginDrag(page, gripIn(page, "Name"));
    await drag.moveTo(await centreOf(entryOf(page, "Date")));
    await drag.moveTo(await centreOf(entryOf(page, "Name")));
    await drag.release();
    await expectNoEmit(page);
  });

  test("Name's grip released below the chooser: no call; the chooser stays open", async ({
    page,
  }) => {
    await open(page);
    const drag = await beginDrag(page, gripIn(page, "Name"));
    await drag.moveTo(await below(page));
    await drag.release();
    await expectNoEmit(page);
    await expect(readOnce(() => isOpen(page))).resolves.toBe(true);
  });

  test("?many=10, Name's grip released over the find field: no call", async ({
    page,
  }) => {
    await open(page, "/columns.html?many=10");
    const drag = await beginDrag(page, gripIn(page, "Name"));
    await drag.moveTo(await centreOf(chooser(page).getByRole("searchbox")));
    await drag.release();
    await expectNoEmit(page);
  });

  test('?many=10, "Extra 1" found: Extra 1 held over Extra 10 marks its end; the release moves it there among all', async ({
    page,
  }) => {
    await open(page, "/columns.html?many=10");
    await chooser(page).getByRole("searchbox").fill("Extra 1");
    await expect(
      chooser(page).getByRole("checkbox"),
      "could not check: the find field did not narrow to two entries",
    ).toHaveCount(2);
    const drag = await beginDrag(page, gripIn(page, "Extra 1"));
    await drag.moveTo(await centreOf(entryOf(page, "Extra 10")));
    // The mark's side is read from the place among all the columns, not among the two shown
    await expect(entryOf(page, "Extra 10")).toHaveClass(/sdt-drop-end/);
    await drag.release();
    await expectEmittedOnce(page, {
      hidden: [],
      order: [
        "name",
        "code",
        "date",
        ...Array.from({ length: 9 }, (_, index) => `extra-${index + 2}`),
        "extra-1",
      ],
    });
  });

  test("Date's grip released in the chooser below its last entry: no call", async ({
    page,
  }) => {
    await open(page);
    const last = await entryOf(page, "Date").boundingBox();
    const dialog = await chooser(page).boundingBox();
    if (last === null || dialog === null)
      throw new Error("could not check: no box");
    const drag = await beginDrag(page, gripIn(page, "Date"));
    await drag.moveTo(await centreOf(entryOf(page, "Name")));
    // In the dialog's padding, between the last entry's end and the dialog's
    await drag.moveTo({
      x: last.x + last.width / 2,
      y: (last.y + last.height + dialog.y + dialog.height) / 2,
    });
    await drag.release();
    await expectNoEmit(page);
  });

  test("the full page, Code's grip released over Name's entry (sticky): no call", async ({
    page,
  }) => {
    await open(page, "/full.html");
    const drag = await beginDrag(page, gripIn(page, "Code"));
    await drag.moveTo(await centreOf(entryOf(page, "Name")));
    await drag.release();
    // The full page logs each callback by name (FullPage.svelte); a frame later, so a late call would be there
    await frames(page);
    await expect(
      readOnce(() =>
        page.evaluate(() =>
          (window as unknown as { __calls: string[] }).__calls.includes(
            "oncolumnstate",
          ),
        ),
      ),
    ).resolves.toBe(false);
  });
});

// The marks of the entries, by label: COL-39's internal classes
const marks = (page: Page, labels: readonly string[]) =>
  Promise.all(
    labels.map(
      async (label) =>
        (await entryOf(page, label).getAttribute("class"))
          ?.split(" ")
          .filter((name) => /^sdt-(dragged|drop-start|drop-end)$/.test(name))
          .join(" ") ?? "",
    ),
  );

// @spec("COL-52")
test.describe("COL-52, during a drag the dragged entry and the landing entry carry their marks", () => {
  // The line: the landing entry's `::after`, read from its computed style and its entry's box
  const line = (page: Page, label: string) =>
    entryOf(page, label).evaluate((entry) => {
      const mark = getComputedStyle(entry, "::after");
      const box = entry.getBoundingClientRect();
      const end = entry.classList.contains("sdt-drop-end");
      const style = end ? mark.borderBlockEndStyle : mark.borderBlockStartStyle;
      const width = parseFloat(
        end ? mark.borderBlockEndWidth : mark.borderBlockStartWidth,
      );
      const colour = end
        ? mark.borderBlockEndColor
        : mark.borderBlockStartColor;
      // The pseudo-element's box from its used insets, relative to the entry's padding box
      const top = parseFloat(mark.top);
      const height = parseFloat(mark.height);
      const left = parseFloat(mark.left);
      const across = parseFloat(mark.width);
      return {
        style,
        width,
        colour,
        centre: box.top + top + height / 2,
        edge: end ? box.bottom : box.top,
        left: box.left + left,
        across,
        entry: { left: box.left, width: box.width },
        text: getComputedStyle(entry).color,
      };
    });

  const during = [
    {
      title: "Name's grip over Date's entry",
      from: "Name",
      over: ["Date"],
      expected: ["sdt-dragged", "", "sdt-drop-end"],
      line: "Date",
    },
    {
      title: "Date's grip over Name's entry",
      from: "Date",
      over: ["Name"],
      expected: ["sdt-drop-start", "", "sdt-dragged"],
      line: "Name",
    },
    {
      title: "Name's grip over Date's entry, then back over its own",
      from: "Name",
      over: ["Date", "Name"],
      expected: ["sdt-dragged", "", ""],
    },
  ];
  // A row with a landing entry also reads its line: a 3 px solid border centred on its landing edge, as wide as the
  // entry, in the chooser's text colour
  for (const { title, from, over, expected, line: to } of during)
    test(`${title}: ${expected.join(" / ")}; no call yet${to ? "; the line" : ""}`, async ({
      page,
    }) => {
      await open(page);
      const drag = await beginDrag(page, gripIn(page, from));
      for (const label of over)
        await drag.moveTo(await centreOf(entryOf(page, label)));
      await expect.poll(() => marks(page, LABELS)).toEqual(expected);
      await expectNoEmit(page);
      if (to) {
        const found = await line(page, to);
        expect(found.style).toBe("solid");
        expect(found.width).toBe(3);
        expect(Math.abs(found.centre - found.edge)).toBeLessThanOrEqual(1);
        expect(Math.abs(found.left - found.entry.left)).toBeLessThanOrEqual(1);
        expect(Math.abs(found.across - found.entry.width)).toBeLessThanOrEqual(
          1,
        );
        expect(found.colour).toBe(found.text);
      }
      await page.keyboard.press("Escape");
      await drag.release();
    });

  test("Name's grip below the chooser: Name's mark only", async ({ page }) => {
    await open(page);
    const drag = await beginDrag(page, gripIn(page, "Name"));
    await drag.moveTo(await centreOf(entryOf(page, "Date")));
    await drag.moveTo(await below(page));
    await expect
      .poll(() => marks(page, LABELS))
      .toEqual(["sdt-dragged", "", ""]);
    await page.keyboard.press("Escape");
    await drag.release();
  });

  test("the full page, Code's grip over Name's entry (sticky): Code's mark only", async ({
    page,
  }) => {
    await open(page, "/full.html");
    const drag = await beginDrag(page, gripIn(page, "Code"));
    await drag.moveTo(await centreOf(entryOf(page, "Name")));
    await expect
      .poll(() => marks(page, ["Name", "Code"]))
      .toEqual(["", "sdt-dragged"]);
    await page.keyboard.press("Escape");
    await drag.release();
  });

  // The chooser is scrolled by script, not by the wheel: in CI's branded Chrome a wheel during the drag left the chooser
  // unscrolled for 5 s in 2 of 3 runs (#899), apparently in the browser's input path (the component handles no wheel
  // event and prevents no wheel default); the component's side is its `scroll` listener, which any scroll reaches
  test("?many=30, Name's grip over Code's entry, the chooser scrolls by 200 px: the mark follows the pointer", async ({
    page,
  }) => {
    await open(page, "/columns.html?many=30");
    const drag = await beginDrag(page, gripIn(page, "Name"));
    const at = await centreOf(entryOf(page, "Code"));
    await drag.moveTo(at);
    await expect(entryOf(page, "Code")).toHaveClass(/sdt-drop-end/);
    await chooser(page).evaluate((dialog) => {
      dialog.scrollBy({ top: 200, behavior: "instant" });
    });
    await expect
      .poll(
        () => chooser(page).evaluate((dialog) => dialog.scrollTop),
        "could not check: the chooser did not scroll",
      )
      .toBeGreaterThan(0);
    // The entry under the still pointer now, read in the page
    const under = () =>
      page.evaluate(
        ({ x, y }) =>
          document
            .elementFromPoint(x, y)
            ?.closest("[data-sdt-entry]")
            ?.className.includes("sdt-drop-end") ?? false,
        at,
      );
    await expect(entryOf(page, "Code")).not.toHaveClass(/sdt-drop/);
    await expect.poll(under).toBe(true);
    await page.keyboard.press("Escape");
    await drag.release();
  });

  test("Date's line \"More actions\" open, then a drag of Name's grip starts: the line is closed", async ({
    page,
  }) => {
    await open(page);
    const more = chooser(page).getByRole("button", {
      name: "More actions Date",
      exact: true,
    });
    await more.click();
    await expect(more, "could not check: the line is not open").toHaveAttribute(
      "aria-expanded",
      "true",
    );
    const drag = await beginDrag(page, gripIn(page, "Name"));
    await drag.moveTo(await centreOf(entryOf(page, "Code")));
    await expect(more).toHaveAttribute("aria-expanded", "false");
    await expect(
      chooser(page).getByRole("button", { name: "Move to end Date" }),
    ).toHaveCount(0);
    await page.keyboard.press("Escape");
    await drag.release();
  });

  // The rendered proof in the bundled Chromium, whose forced-colours emulation paints (A11Y-11's stated limits): the
  // band at Date's landing edge, with the landing class and with it removed by script
  test("forced colours (Chromium): the line is drawn at Date's block-end edge", async ({
    page,
  }, testInfo) => {
    if (testInfo.project.name !== "chromium") return;
    await open(page);
    await page.emulateMedia({ forcedColors: "active" });
    const drag = await beginDrag(page, gripIn(page, "Name"));
    await drag.moveTo(await centreOf(entryOf(page, "Date")));
    const date = entryOf(page, "Date");
    await expect(date).toHaveClass(/sdt-drop-end/);
    const found = await date.boundingBox();
    if (found === null) throw new Error("could not check: no box");
    // The band at the landing edge, and at the other edge, where no line is drawn
    const band = (y: number) => ({
      x: found.x,
      y: y - 2,
      width: found.width,
      height: 4,
    });
    const shot = (y: number) =>
      page.screenshot({ clip: band(y), animations: "disabled" });
    const [end, start] = [found.y + found.height, found.y];
    const shown = [await shot(end), await shot(start)];
    await date.evaluate((el) => el.classList.remove("sdt-drop-end"));
    await expect.poll(async () => shown[0].equals(await shot(end))).toBe(false);
    await frames(page);
    await expect(
      readOnce(async () => shown[1].equals(await shot(start))),
    ).resolves.toBe(true);
    await page.keyboard.press("Escape");
    await drag.release();
  });

  const ends = [
    { by: "a release over Date's entry", end: "release" },
    { by: "a release below the chooser", end: "below" },
    { by: "Escape", end: "escape" },
    { by: "a cancelled pointer", end: "cancel" },
  ] as const;
  for (const { by, end } of ends)
    test(`the drag ended by ${by}: no mark`, async ({ page }) => {
      await open(page, "/columns.html?still");
      const grip = gripIn(page, "Name");
      const cancel = await cancelling(grip);
      const drag = await beginDrag(page, grip);
      await drag.moveTo(await centreOf(entryOf(page, "Date")));
      await expect(
        entryOf(page, "Date"),
        "could not check: no landing mark",
      ).toHaveClass(/sdt-drop-end/);
      if (end === "below") await drag.moveTo(await below(page));
      if (end === "escape") await page.keyboard.press("Escape");
      if (end === "cancel") await cancel();
      await drag.release();
      await expect.poll(() => marks(page, LABELS)).toEqual(["", "", ""]);
    });

  test("--sdt-dialog-text set: the line takes it; Name's entry's frame is COL-39's; no entry's box changes", async ({
    page,
  }) => {
    await open(page);
    await page.evaluate(() =>
      document.documentElement.style.setProperty(
        "--sdt-dialog-text",
        "rgb(7, 8, 9)",
      ),
    );
    const boxes = () =>
      Promise.all(LABELS.map((label) => entryOf(page, label).boundingBox()));
    const before = await boxes();
    const drag = await beginDrag(page, gripIn(page, "Name"));
    await drag.moveTo(await centreOf(entryOf(page, "Date")));
    await expect(entryOf(page, "Name")).toHaveClass(/sdt-dragged/);
    const edge = await computed(page, EDGE);
    await expect
      .poll(() =>
        entryOf(page, "Name").evaluate((entry) => {
          const frame = getComputedStyle(entry, "::after");
          return [
            frame.borderTopStyle,
            frame.borderTopWidth,
            frame.borderTopColor,
          ];
        }),
      )
      .toEqual(["dashed", "2px", edge]);
    await expect
      .poll(async () => (await line(page, "Date")).colour)
      .toBe("rgb(7, 8, 9)");
    const during = await boxes();
    for (const [index, found] of during.entries())
      for (const key of ["x", "y", "width", "height"] as const)
        expect(
          Math.abs((found?.[key] ?? NaN) - (before[index]?.[key] ?? NaN)),
        ).toBeLessThanOrEqual(0.5);
    await page.keyboard.press("Escape");
    await drag.release();
  });
});

// @spec("COL-53")
test.describe("COL-53, a drop is announced once as a move, and focus is on the dragged entry's grip", () => {
  const rows = [
    { from: "Name", to: "Date", words: "Name moved to position 3 of 3", at: 2 },
    { from: "Date", to: "Name", words: "Date moved to position 1 of 3", at: 0 },
  ] as const;
  for (const row of rows)
    test(`${row.from}'s grip to ${row.to}'s entry: ${row.words}; focus on ${row.from}'s grip`, async ({
      page,
    }) => {
      await open(page);
      const region = status(page);
      await expect(region, "could not check: no one status region").toHaveCount(
        1,
      );
      const seen = await watchAdditions(region, row.words);
      const drag = await beginDrag(page, gripIn(page, row.from));
      await drag.moveTo(await centreOf(entryOf(page, row.to)));
      await drag.release();
      await expect(region).toContainText(row.words);
      await frames(page);
      await expect(readOnce(() => seen.added())).resolves.toBe(1);
      await expect(
        chooser(page).getByRole("checkbox").nth(row.at),
        "could not check: the entry did not move",
      ).toHaveAccessibleName(row.from);
      await expect(gripIn(page, row.from)).toBeFocused();
    });
});

// The touch rows of COL-53. Every engine: the computed touch-action of the grips and of the boxes from a label up to
// the dialog. The trusted touch goes through the Chrome DevTools Protocol in the bundled Chromium, as COL-19's does
// @spec("COL-53")
test.describe("COL-53, the grip takes touch drags for itself, and the chooser scrolls by touch elsewhere", () => {
  // A trusted touch from `from` to `to` in steps of at most 10 px
  async function touch(
    page: Page,
    context: BrowserContext,
    from: { x: number; y: number },
    to: { x: number; y: number },
  ) {
    const cdp = await context.newCDPSession(page);
    const at = (x: number, y: number) => [{ x, y }];
    await cdp.send("Input.dispatchTouchEvent", {
      type: "touchStart",
      touchPoints: at(from.x, from.y),
    });
    const steps = Math.max(
      1,
      Math.ceil(Math.hypot(to.x - from.x, to.y - from.y) / 10),
    );
    for (let step = 1; step <= steps; step += 1)
      await cdp.send("Input.dispatchTouchEvent", {
        type: "touchMove",
        touchPoints: at(
          from.x + ((to.x - from.x) * step) / steps,
          from.y + ((to.y - from.y) * step) / steps,
        ),
      });
    await cdp.send("Input.dispatchTouchEvent", {
      type: "touchEnd",
      touchPoints: [],
    });
    await cdp.detach();
  }

  test("each grip's touch-action is none; Name's label, its entry and the dialog have auto", async ({
    page,
  }) => {
    await open(page);
    for (const label of LABELS)
      await expect(gripIn(page, label)).toHaveCSS("touch-action", "none");
    const label = chooser(page).locator("label").first();
    for (const at of [label, label.locator(".."), chooser(page)])
      await expect(at).toHaveCSS("touch-action", "auto");
  });

  // In a chooser that scrolls, so a grip that gave the touch to the browser would scroll it instead
  test("Chromium, ?many=30: a trusted touch drag of Name's grip to Date's entry emits once and scrolls nothing", async ({
    page,
    context,
  }, testInfo) => {
    if (testInfo.project.name !== "chromium") return;
    await open(page, "/columns.html?many=30");
    await touch(
      page,
      context,
      await centreOf(gripIn(page, "Name")),
      await centreOf(entryOf(page, "Date")),
    );
    await expectEmittedOnce(page, {
      hidden: [],
      order: [
        "code",
        "date",
        "name",
        ...Array.from({ length: 30 }, (_, index) => `extra-${index + 1}`),
      ],
    });
    await expect(
      readOnce(() => chooser(page).evaluate((dialog) => dialog.scrollTop)),
    ).resolves.toBe(0);
  });

  test("Chromium, ?many=30: a trusted touch swipe up from Extra 8's label scrolls the chooser", async ({
    page,
    context,
  }, testInfo) => {
    if (testInfo.project.name !== "chromium") return;
    await open(page, "/columns.html?many=30");
    const from = await centreOf(chooser(page).locator("label").nth(10));
    expect(
      from.y,
      "could not check: the swipe would leave the viewport",
    ).toBeGreaterThan(160);
    await touch(page, context, from, { x: from.x, y: from.y - 150 });
    await expect
      .poll(() => chooser(page).evaluate((dialog) => dialog.scrollTop))
      .toBeGreaterThan(0);
    await expectNoEmit(page);
  });
});
