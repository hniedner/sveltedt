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
import { computed, contrast, EDGE, headerBackground } from "./colours.ts";
import {
  canHover,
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
      expect(
        await grip.evaluate((el, name) => {
          const input = [
            ...(el.parentElement as Element).querySelectorAll("input"),
          ].find((found) => found.labels?.[0]?.textContent?.trim() === name);
          return input
            ? Boolean(
                el.compareDocumentPosition(input) &
                Node.DOCUMENT_POSITION_FOLLOWING,
              )
            : null;
        }, label),
      ).toBe(true);
      const found = await grip.boundingBox();
      expect(found?.width).toBeGreaterThanOrEqual(24);
      expect(found?.height).toBeGreaterThanOrEqual(24);
    });

  test("?longlabel: Code's grip is at least 24 by 24 CSS px", async ({
    page,
  }) => {
    await open(page, "/columns.html?longlabel");
    const grip = chooser(page)
      .locator(".sdt-option")
      .nth(1)
      .locator("[data-sdt-grip]");
    const found = await grip.boundingBox();
    expect(found?.width).toBeGreaterThanOrEqual(24);
    expect(found?.height).toBeGreaterThanOrEqual(24);
  });

  test("Code and Date hidden, Name the last shown column: Name's entry holds a grip", async ({
    page,
  }) => {
    await open(page, "/columns.html", () =>
      set(page, { columnState: { hidden: ["code", "date"] } }),
    );
    await expect(gripIn(page, "Name")).toHaveCount(1);
  });

  test("the full page: Name's entry (sticky) holds no grip; Code's holds one", async ({
    page,
  }) => {
    await open(page, "/full.html");
    await expect(
      entryOf(page, "Name"),
      "could not check: no entry Name",
    ).toHaveCount(1);
    await expect(gripIn(page, "Name")).toHaveCount(0);
    await expect(gripIn(page, "Code")).toHaveCount(1);
  });

  test("Tab from the chooser's first control through its last never lands on a grip", async ({
    page,
    browserName,
  }) => {
    await open(page);
    await box(page, "Name").focus();
    const stops = await chooser(page).locator("input, button").count();
    for (let stop = 1; stop < stops; stop += 1) {
      await page.keyboard.press(tabKey(browserName));
      expect(
        await page.evaluate(() =>
          Boolean(document.activeElement?.closest("[data-sdt-grip]")),
        ),
      ).toBe(false);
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
      expect(
        contrast(
          await computed(page, EDGE),
          await headerBackground(gripIn(page, "Name")),
        ),
      ).toBeGreaterThanOrEqual(3);
    });

  test("the pointer over Name's label: Name's grip full, Code's muted", async ({
    page,
  }) => {
    await open(page);
    expect(await canHover(page), "could not check: no hover").toBe(true);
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
      expect(await canHover(page), "could not check: hover").toBe(false);
      await box(page, "Name").hover();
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
      expect(await emitted(page), "no call before the release").toEqual([]);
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
    expect(await isOpen(page)).toBe(true);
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
    expect(
      await page.evaluate(() =>
        (window as unknown as { __calls: string[] }).__calls.includes(
          "oncolumnstate",
        ),
      ),
    ).toBe(false);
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
  const during = [
    {
      title: "Name's grip over Date's entry",
      from: "Name",
      over: ["Date"],
      expected: ["sdt-dragged", "", "sdt-drop-end"],
    },
    {
      title: "Date's grip over Name's entry",
      from: "Date",
      over: ["Name"],
      expected: ["sdt-drop-start", "", "sdt-dragged"],
    },
    {
      title: "Name's grip over Date's entry, then back over its own",
      from: "Name",
      over: ["Date", "Name"],
      expected: ["sdt-dragged", "", ""],
    },
  ];
  for (const { title, from, over, expected } of during)
    test(`${title}: ${expected.join(" / ")}; no call yet`, async ({ page }) => {
      await open(page);
      const drag = await beginDrag(page, gripIn(page, from));
      for (const label of over)
        await drag.moveTo(await centreOf(entryOf(page, label)));
      await expect.poll(() => marks(page, LABELS)).toEqual(expected);
      expect(await emitted(page)).toEqual([]);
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
      await grip.evaluate((el) => {
        el.addEventListener("pointerdown", (event) => {
          (window as unknown as { __pid: number }).__pid = (
            event as PointerEvent
          ).pointerId;
        });
      });
      const drag = await beginDrag(page, grip);
      await drag.moveTo(await centreOf(entryOf(page, "Date")));
      await expect(
        entryOf(page, "Date"),
        "could not check: no landing mark",
      ).toHaveClass(/sdt-drop-end/);
      if (end === "below") await drag.moveTo(await below(page));
      if (end === "escape") await page.keyboard.press("Escape");
      if (end === "cancel")
        await grip.evaluate((el) => {
          el.dispatchEvent(
            new PointerEvent("pointercancel", {
              pointerId: (window as unknown as { __pid: number }).__pid,
              bubbles: true,
            }),
          );
        });
      await drag.release();
      await expect.poll(() => marks(page, LABELS)).toEqual(["", "", ""]);
    });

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

  for (const { from, to, end } of [
    { from: "Name", to: "Date", end: "block-end" },
    { from: "Date", to: "Name", end: "block-start" },
  ])
    test(`${from}'s grip over ${to}'s entry: a 3 px solid line centred on ${to}'s ${end} edge, as wide as the entry, in the chooser's text colour`, async ({
      page,
    }) => {
      await open(page);
      const drag = await beginDrag(page, gripIn(page, from));
      await drag.moveTo(await centreOf(entryOf(page, to)));
      await expect(entryOf(page, to)).toHaveClass(/sdt-drop-(start|end)/);
      const found = await line(page, to);
      expect(found.style).toBe("solid");
      expect(found.width).toBe(3);
      expect(Math.abs(found.centre - found.edge)).toBeLessThanOrEqual(1);
      expect(Math.abs(found.left - found.entry.left)).toBeLessThanOrEqual(1);
      expect(Math.abs(found.across - found.entry.width)).toBeLessThanOrEqual(1);
      expect(found.colour).toBe(found.text);
      await page.keyboard.press("Escape");
      await drag.release();
    });

  test("--sdt-dialog-text set on the root element: the line's colour is its value", async ({
    page,
  }) => {
    await open(page);
    await page.evaluate(() =>
      document.documentElement.style.setProperty(
        "--sdt-dialog-text",
        "rgb(7, 8, 9)",
      ),
    );
    const drag = await beginDrag(page, gripIn(page, "Name"));
    await drag.moveTo(await centreOf(entryOf(page, "Date")));
    await expect(entryOf(page, "Date")).toHaveClass(/sdt-drop-end/);
    expect((await line(page, "Date")).colour).toBe("rgb(7, 8, 9)");
    await page.keyboard.press("Escape");
    await drag.release();
  });

  test("Name's entry's frame is COL-39's, and no entry's box changes during the drag", async ({
    page,
  }) => {
    await open(page);
    const boxes = () =>
      Promise.all(LABELS.map((label) => entryOf(page, label).boundingBox()));
    const before = await boxes();
    const drag = await beginDrag(page, gripIn(page, "Name"));
    await drag.moveTo(await centreOf(entryOf(page, "Date")));
    await expect(entryOf(page, "Name")).toHaveClass(/sdt-dragged/);
    expect(
      await entryOf(page, "Name").evaluate((entry) => {
        const frame = getComputedStyle(entry, "::after");
        return [
          frame.borderTopStyle,
          frame.borderTopWidth,
          frame.borderTopColor,
        ];
      }),
    ).toEqual(["dashed", "2px", await computed(page, EDGE)]);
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
      expect(await seen.added()).toBe(1);
      await expect(
        chooser(page).getByRole("checkbox").nth(row.at),
        "could not check: the entry did not move",
      ).toHaveAccessibleName(row.from);
      await expect(gripIn(page, row.from)).toBeFocused();
    });
});
