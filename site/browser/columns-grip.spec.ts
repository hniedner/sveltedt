// The column order's drag grip (spec/table.md section 12, "Column order: the drag grip") against site/columns.html:
// the grip in each header cell (COL-13), the drop that emits once (COL-14), a press anywhere else on the header
// (COL-15), Escape and a cancelled pointer (COL-16, COL-17), the announcement (COL-18) and touch (COL-19). The page
// applies every `oncolumnstate` unless `?still` is given and records each call; `?nostate` passes no `oncolumnstate`.
import { expect, test, type Page } from "./fixture.ts";
import {
  beginDrag,
  calls,
  centreOf,
  columnsButton,
  emitted,
  gripOf,
  headerOf,
  set,
  settled,
} from "./columns-page.ts";
import { computed, contrast } from "./colours.ts";
import { settled as frames, tabKey, watchAdditions } from "./reads.ts";

const LABELS = ["Name", "Code", "Date"] as const;
// The status region of A11Y-14: outside the filter dialogs, which hold their own
const status = (page: Page) => page.locator('[role="status"]:not([popover] *)');
// A cell of Date, in the first body row (the default order shows Name, Code, Date)
const dateCell = (page: Page) =>
  page.getByRole("row").nth(1).getByRole("cell").nth(2);

// Nothing but `oncolumnstate` was called, once, with `next`; a later frame brings no second call
async function expectEmittedOnce(page: Page, next: object) {
  await expect.poll(() => emitted(page)).toEqual([next]);
  expect(await settled(page)).toEqual([next]);
  const { onsort, onfilters, resets } = await calls(page);
  expect({ onsort, onfilters, resets }).toEqual({
    onsort: [],
    onfilters: [],
    resets: 0,
  });
}
// A frame after the row's last step, so a call that comes late would be there too
async function expectNoEmit(page: Page) {
  expect(await settled(page)).toEqual([]);
}
// The page has its three headers, so a row that finds no grip fails on the grip and not on the page
async function start(page: Page, query = "") {
  await page.goto(`/columns.html${query}`);
  await expect(
    page.getByRole("columnheader"),
    "could not check: the page has no three headers",
  ).toHaveCount(3);
}

// @spec("COL-13")
test.describe("COL-13, each column that is not sticky has one grip: 24 by 24, hidden from assistive technology, drawn", () => {
  for (const label of LABELS)
    test(`${label}: one grip, a box of at least 24 by 24 CSS px, aria-hidden`, async ({
      page,
    }) => {
      await start(page);
      const grip = gripOf(page, label);
      await expect(grip).toHaveCount(1);
      await expect(grip).toHaveAttribute("aria-hidden", "true");
      await expect
        .poll(async () => (await grip.boundingBox())?.width ?? 0)
        .toBeGreaterThanOrEqual(24);
      await expect
        .poll(async () => (await grip.boundingBox())?.height ?? 0)
        .toBeGreaterThanOrEqual(24);
    });

  // In a column aligned center or end the grip floats at the cell's start (THEME-30), which drops `vertical-align`, so
  // its place in the line is checked there and in a start column: on columns.html?align=end, Name and Date start and
  // Code end, all sortable; on host-none.html?rowheader&resizable&align=<value>, Name and Code not sortable, no filter
  const pages = [
    { query: "/columns.html?align=end", labels: LABELS, sortable: true },
    ...(["start", "end"] as const).map((align) => ({
      query: `/host-none.html?rowheader&resizable&align=${align}`,
      labels: ["Name", "Code"] as const,
      sortable: false,
    })),
  ];
  for (const density of ["normal", "compact"] as const)
    for (const { query, labels, sortable } of pages)
      test(`${density} density, ${query}: each grip's centre is within 2 px of its ${sortable ? "sort button's" : "label's"}`, async ({
        page,
      }) => {
        await page.goto(density === "compact" ? `${query}&compact` : query);
        if (sortable) await set(page, { density });
        await expect(
          page.locator(".sdt-compact"),
          `could not check: the table is not at the density ${density}`,
        ).toHaveCount(density === "compact" ? 1 : 0);
        for (const label of labels) {
          const cell = headerOf(page, label);
          // The grip floats in a column aligned center or end, and only there (THEME-30)
          const aligned = await cell.evaluate(
            (th) => getComputedStyle(th).textAlign,
          );
          await expect(cell.locator("[data-sdt-grip]")).toHaveCSS(
            "float",
            aligned === "start" ? "none" : /^(left|right|inline-start)$/,
          );
          const { lines, offset } = await cell.evaluate((th, sortable) => {
            const grip = th.querySelector("[data-sdt-grip]");
            const part = sortable
              ? th.querySelector(".sdt-sort")
              : grip?.nextElementSibling;
            if (grip === null || !part?.firstChild)
              throw new Error("could not check: no grip or label");
            const range = document.createRange();
            range.selectNodeContents(part.firstChild);
            const centre = (rect: DOMRect) => (rect.top + rect.bottom) / 2;
            return {
              lines: range.getClientRects().length,
              offset:
                centre(grip.getBoundingClientRect()) -
                centre(part.getBoundingClientRect()),
            };
          }, sortable);
          expect(
            lines,
            `could not check: ${label}'s label is not one line`,
          ).toBe(1);
          expect(
            Math.abs(offset),
            `${label}'s grip is ${offset} px off its label's centre`,
          ).toBeLessThanOrEqual(2);
        }
      });

  test("Tab from the element before the table through the header row never lands on a grip", async ({
    page,
    browserName,
  }) => {
    await start(page);
    await expect(
      gripOf(page, "Name"),
      "could not check: no grip to skip",
    ).toHaveCount(1);
    await columnsButton(page).focus();
    await expect(columnsButton(page)).toBeFocused();
    const landed: string[] = [];
    // Until focus leaves the header row, wherever a grip sits in it; at most 12 stops
    for (let stop = 0; stop < 12; stop += 1) {
      await page.keyboard.press(tabKey(browserName));
      const at = await page.evaluate(() => {
        const active = document.activeElement;
        return {
          inHeader: active?.closest("thead") != null,
          name: active?.closest("[data-sdt-grip]")
            ? "a grip"
            : (active?.textContent?.trim() ?? ""),
        };
      });
      landed.push(at.name);
      if (landed.includes("Name") && !at.inHeader) break;
    }
    expect(landed, "Tab never reached Date's sort button").toContain("Date");
    expect(landed).not.toContain("a grip");
  });

  test("oncolumnstate not given: no header cell holds a grip", async ({
    page,
  }) => {
    await start(page, "?nostate");
    await expect(page.locator("[data-sdt-grip]")).toHaveCount(0);
  });

  // Every engine: the grip's mark is a border and the grip shows no background image, the two things forced colours
  // would drop. The rendered proof runs in the bundled Chromium, whose forced-colours emulation paints (MEASURED
  // 2026-12-05, #441); Firefox's emulation flips only the media query and WebKit has none (A11Y-11's stated limits),
  // and headed branded Chrome and Edge leave the paint unchanged (record 012). "Drawn" is A11Y-11's: a screenshot of the
  // box differs from one of the same box with the element set to `visibility: hidden`
  test("Name's grip is drawn by a border, which forced colours keep; in Chromium's emulation it is drawn", async ({
    page,
  }, testInfo) => {
    await start(page);
    const grip = gripOf(page, "Name");
    await expect(grip).toHaveCount(1);
    expect(
      await grip.evaluate((el) => {
        const mark = getComputedStyle(el, "::before");
        return {
          border:
            mark.borderInlineStartStyle !== "none" &&
            parseFloat(mark.borderInlineStartWidth) > 0,
          images: [getComputedStyle(el).backgroundImage, mark.backgroundImage],
        };
      }),
    ).toEqual({ border: true, images: ["none", "none"] });
    if (testInfo.project.name !== "chromium") return;
    await page.emulateMedia({ forcedColors: "active" });
    await expect(
      page.evaluate(() => matchMedia("(forced-colors: active)").matches),
      "could not check: forced colours is not on",
    ).resolves.toBe(true);
    const clip = await grip.boundingBox();
    if (clip === null) throw new Error("could not check: the grip has no box");
    // The mouse outside the component, animations off, as A11Y-11 says
    await page.mouse.move(0, 0);
    const shot = () => page.screenshot({ clip, animations: "disabled" });
    const shown = await shot();
    await grip.evaluate((el) => {
      (el as HTMLElement).style.visibility = "hidden";
    });
    const hidden = await shot();
    expect(shown.equals(hidden)).toBe(false);
  });
});

// COL-13's muted mark: the grip's `color`, which paints its mark, is the control border until the grip is in use
const EDGE = "color-mix(in srgb, CanvasText 55%, Canvas)";
// The grip's colour and its header cell's
const colours = (page: Page, label: string) =>
  gripOf(page, label).evaluate((grip) => ({
    grip: getComputedStyle(grip).color,
    header: getComputedStyle(grip.closest("th") as Element).color,
  }));
// Each read retries until it holds, so a class the drag sets on the next frame is waited for
async function expectMuted(page: Page, label: string, edge: string) {
  await expect
    .poll(async () => (await colours(page, label)).grip, {
      message: `${label}'s grip is muted`,
    })
    .toBe(edge);
}
async function expectFull(page: Page, label: string) {
  await expect
    .poll(
      async () => {
        const found = await colours(page, label);
        return found.grip === found.header;
      },
      { message: `${label}'s grip is full` },
    )
    .toBe(true);
}
const canHover = (page: Page) =>
  page.evaluate(() => matchMedia("(hover: hover)").matches);

// @spec("COL-13")
test.describe("COL-13, the grip's mark is muted, at 3:1 against the header, until the grip is in use", () => {
  for (const scheme of ["light", "dark"])
    test(`the pointer outside the table, the ${scheme} colour scheme: Name's grip is muted, at least 3:1 against the header`, async ({
      page,
    }) => {
      await start(page);
      await page.evaluate((value) => {
        document.documentElement.style.colorScheme = value;
      }, scheme);
      await page.mouse.move(0, 0);
      const edge = await computed(page, EDGE);
      await expectMuted(page, "Name", edge);
      // The first opaque background from the header cell up; the canvas where none is
      const header = await headerOf(page, "Name").evaluate((cell) => {
        for (let at: Element | null = cell; at; at = at.parentElement) {
          const background = getComputedStyle(at).backgroundColor;
          if (!/(rgba\(.*, 0\)|transparent)$/.test(background))
            return background;
        }
        return null;
      });
      expect(
        contrast(edge, header ?? (await computed(page, "Canvas"))),
      ).toBeGreaterThanOrEqual(3);
    });

  test("the pointer over Name's label: Name's grip is full, Code's muted", async ({
    page,
  }) => {
    await start(page);
    expect(
      await canHover(page),
      "could not check: the device cannot hover",
    ).toBe(true);
    await headerOf(page, "Name").getByRole("button").first().hover();
    await expectFull(page, "Name");
    await expectMuted(page, "Code", await computed(page, EDGE));
  });

  // The press focuses the grip (COL-16), and the focus stays after the release: the grip is muted all the same
  test("a press and release on Name's grip, the pointer then outside the table: Name's grip is muted", async ({
    page,
  }) => {
    await start(page);
    const grip = gripOf(page, "Name");
    const at = await centreOf(grip);
    await page.mouse.move(at.x, at.y);
    await page.mouse.down();
    await page.mouse.up();
    await page.mouse.move(0, 0);
    await expect(
      grip,
      "could not check: the press left no focus",
    ).toBeFocused();
    await expectMuted(page, "Name", await computed(page, EDGE));
  });

  // On a device that cannot hover (`hasTouch` gives `(hover: none)` in the three engines): the pointer over a header
  // makes no grip full, and only the held drag does (the grip holds the pointer during a drag, which keeps its header
  // cell `:hover` where the device can hover)
  test.describe("a device that cannot hover", () => {
    test.use({ hasTouch: true });

    test("the pointer over Name's label: Name's grip is muted", async ({
      page,
    }) => {
      await start(page);
      expect(
        await canHover(page),
        "could not check: the device can hover",
      ).toBe(false);
      await headerOf(page, "Name").getByRole("button").first().hover();
      await expectMuted(page, "Name", await computed(page, EDGE));
    });

    test("a drag of Name's grip moved over Date's header cell: Name's grip is full", async ({
      page,
    }) => {
      await start(page);
      expect(
        await canHover(page),
        "could not check: the device can hover",
      ).toBe(false);
      const drag = await beginDrag(page, gripOf(page, "Name"));
      await drag.moveTo(await centreOf(headerOf(page, "Date")));
      await expectFull(page, "Name");
      await page.keyboard.press("Escape");
      await page.mouse.up();
    });
  });

  test("--sdt-control-border set on the root element: Name's grip's colour is the token's value", async ({
    page,
  }) => {
    await start(page);
    await page.mouse.move(0, 0);
    await page.evaluate(() => {
      document.documentElement.style.setProperty(
        "--sdt-control-border",
        "rgb(1, 2, 3)",
      );
    });
    await expectMuted(page, "Name", "rgb(1, 2, 3)");
  });

  test("--sdt-control-muted and another colour as --sdt-control-border set on the root element: Name's grip's colour is --sdt-control-muted's value", async ({
    page,
  }) => {
    await start(page);
    await page.mouse.move(0, 0);
    await page.evaluate(() => {
      const root = document.documentElement.style;
      root.setProperty("--sdt-control-muted", "rgb(1, 2, 3)");
      root.setProperty("--sdt-control-border", "rgb(4, 5, 6)");
    });
    await expectMuted(page, "Name", "rgb(1, 2, 3)");
  });
});

// @spec("COL-14")
test.describe("COL-14, a drop of a grip emits oncolumnstate once, on the release, with the column in its new place", () => {
  const rows: {
    title: string;
    hidden?: string[];
    from: (typeof LABELS)[number];
    over: "header" | "cell";
    to: (typeof LABELS)[number];
    next: object;
  }[] = [
    {
      title: "Name's grip to Date's header cell",
      from: "Name",
      over: "header",
      to: "Date",
      next: { hidden: [], order: ["code", "date", "name"] },
    },
    {
      title: "Date's grip to Name's header cell",
      from: "Date",
      over: "header",
      to: "Name",
      next: { hidden: [], order: ["date", "name", "code"] },
    },
    {
      title: "Name's grip to a body cell of Date",
      from: "Name",
      over: "cell",
      to: "Date",
      next: { hidden: [], order: ["code", "date", "name"] },
    },
    {
      title: "Code hidden; Name's grip to Date's header cell",
      hidden: ["code"],
      from: "Name",
      over: "header",
      to: "Date",
      next: { hidden: ["code"], order: ["code", "date", "name"] },
    },
  ];
  for (const row of rows)
    test(row.title, async ({ page }) => {
      await start(page);
      if (row.hidden) {
        await set(page, { columnState: { hidden: row.hidden } });
        await expect(page.getByRole("columnheader")).toHaveCount(2);
      }
      const drag = await beginDrag(page, gripOf(page, row.from));
      await drag.moveTo(
        await centreOf(
          row.over === "cell" ? dateCell(page) : headerOf(page, row.to),
        ),
      );
      // No callback before the release, read just before it
      expect((await calls(page)).oncolumnstate).toEqual([]);
      await drag.release();
      await expectEmittedOnce(page, row.next);
    });

  test("Name's grip, released over Name's own header cell: no call", async ({
    page,
  }) => {
    await start(page);
    const drag = await beginDrag(page, gripOf(page, "Name"));
    // Out over Date and back, so the path is 40 px or more whatever the grip's place in the cell
    await drag.moveTo(await centreOf(headerOf(page, "Date")));
    await drag.moveTo(await centreOf(headerOf(page, "Name")));
    await drag.release();
    await expectNoEmit(page);
  });

  test("Name's grip released below the table, then the mouse moves over Date's header cell and clicks there: no oncolumnstate call", async ({
    page,
  }) => {
    await start(page);
    const table = await page.getByRole("table").boundingBox();
    if (table === null)
      throw new Error("could not check: the table has no box");
    // The element the release is dispatched at: the grip while it holds the pointer, whatever is under it
    await page.evaluate(() => {
      document.addEventListener("pointerup", (event) => {
        (window as unknown as { __upAt: string }).__upAt =
          event.target instanceof Element &&
          event.target.closest("[data-sdt-grip]")
            ? "a grip"
            : String((event.target as Element | null)?.tagName);
      });
    });
    const drag = await beginDrag(page, gripOf(page, "Name"));
    await drag.moveTo({
      x: table.x + table.width / 2,
      y: table.y + table.height + 40,
    });
    await drag.release();
    expect(
      await page.evaluate(
        () => (window as unknown as { __upAt?: string }).__upAt,
      ),
      "the release below the table is the grip's",
    ).toBe("a grip");
    const date = await centreOf(headerOf(page, "Date"));
    await page.mouse.move(date.x, date.y, { steps: 5 });
    await page.mouse.down();
    await page.mouse.up();
    await expectNoEmit(page);
  });

  // The page's main narrowed to 900 px leaves room past the region's end in the viewport; the held pointer there
  // scrolls the region (COL-47), and the release still lands on no column
  test("?many, Name's grip released past the region's inline end: no call", async ({
    page,
  }) => {
    await page.goto("/columns.html?many");
    await page.evaluate(() => {
      (document.querySelector("main") as HTMLElement).style.width = "900px";
    });
    const region = await page.getByRole("region").boundingBox();
    if (region === null) throw new Error("could not check: no region");
    const past = region.x + region.width + 40;
    expect(past, "could not check: no room past the region's end").toBeLessThan(
      page.viewportSize()?.width ?? 0,
    );
    const drag = await beginDrag(page, gripOf(page, "Name"));
    await drag.moveTo({ x: past, y: (await centreOf(gripOf(page, "Name"))).y });
    await drag.release();
    await expectNoEmit(page);
  });
});

// @spec("COL-15")
test.describe("COL-15, a press on a header cell anywhere but its grip keeps its meaning and a drag from there does not reorder", () => {
  test('press "Code": onsort([code asc]) once', async ({ page }) => {
    await start(page);
    await page.getByRole("button", { name: "Code", exact: true }).click();
    await expect
      .poll(async () => (await calls(page)).onsort)
      .toEqual([[{ id: "code", direction: "asc" }]]);
    await frames(page);
    const { onsort, oncolumnstate, onfilters } = await calls(page);
    expect({ onsort: onsort.length, oncolumnstate, onfilters }).toEqual({
      onsort: 1,
      oncolumnstate: [],
      onfilters: [],
    });
  });

  test("a press on Code, 40 px towards Date, released over Date's header cell: no oncolumnstate call", async ({
    page,
  }) => {
    await start(page);
    const code = await centreOf(headerOf(page, "Code"));
    expect(
      await page.evaluate(
        ({ x, y }) =>
          document.elementFromPoint(x, y)?.closest("[data-sdt-grip]") == null,
        code,
      ),
      "could not check: the press point is on Code's grip",
    ).toBe(true);
    await page.mouse.move(code.x, code.y);
    await page.mouse.down();
    const date = await centreOf(headerOf(page, "Date"));
    const steps = Math.max(5, Math.ceil(Math.abs(date.x - code.x) / 10));
    await page.mouse.move(date.x, date.y, { steps });
    await page.mouse.up();
    await expectNoEmit(page);
  });
});

// @spec("COL-16")
test.describe("COL-16, Escape during a drag ends it and does not reach the application; an Escape with no drag does", () => {
  test("press Name's grip, move over Date's header cell, Escape, release there: no call, no Escape counted", async ({
    page,
  }) => {
    await start(page);
    const drag = await beginDrag(page, gripOf(page, "Name"));
    await drag.moveTo(await centreOf(headerOf(page, "Date")));
    await page.keyboard.press("Escape");
    await drag.release();
    await expectNoEmit(page);
    expect((await calls(page)).escapes).toBe(0);
  });

  test("as the row above, a listener on the element around the table: no call, no Escape counted", async ({
    page,
  }) => {
    await start(page);
    // The application's own listener on the element that holds the table, as a modal of its own would listen
    await page.locator("main").evaluate((el) => {
      el.addEventListener("keydown", (event) => {
        if ((event as KeyboardEvent).key === "Escape")
          (window as unknown as { __around: number }).__around =
            ((window as unknown as { __around?: number }).__around ?? 0) + 1;
      });
    });
    const drag = await beginDrag(page, gripOf(page, "Name"));
    await drag.moveTo(await centreOf(headerOf(page, "Date")));
    await page.keyboard.press("Escape");
    await drag.release();
    await expectNoEmit(page);
    expect(
      await page.evaluate(
        () => (window as unknown as { __around?: number }).__around ?? 0,
      ),
    ).toBe(0);
  });

  test('Escape with focus on "Code", no drag: no call, one Escape counted', async ({
    page,
  }) => {
    await start(page);
    await page.getByRole("button", { name: "Code", exact: true }).focus();
    await expect(
      page.getByRole("button", { name: "Code", exact: true }),
    ).toBeFocused();
    await page.keyboard.press("Escape");
    await expectNoEmit(page);
    expect((await calls(page)).escapes).toBe(1);
  });

  test("a press on Name's grip released with no move leaves focus on it; Escape: no call, one Escape counted", async ({
    page,
  }) => {
    await start(page);
    const grip = await centreOf(gripOf(page, "Name"));
    await page.mouse.move(grip.x, grip.y);
    await page.mouse.down();
    await page.mouse.up();
    await expect(gripOf(page, "Name")).toBeFocused();
    await page.keyboard.press("Escape");
    await expectNoEmit(page);
    expect((await calls(page)).escapes).toBe(1);
  });
});

// @spec("COL-17")
test.describe("COL-17, a drag whose pointer is cancelled or whose column goes ends with no emit, and the next works", () => {
  test("the pointer is cancelled, the mouse released over Date: no call", async ({
    page,
  }) => {
    await start(page);
    const grip = gripOf(page, "Name");
    // The id of the pointer that presses, read from the press itself
    await grip.evaluate((el) => {
      el.addEventListener("pointerdown", (event) => {
        (window as unknown as { __pid: number }).__pid = (
          event as PointerEvent
        ).pointerId;
      });
    });
    const drag = await beginDrag(page, grip);
    await drag.moveTo(await centreOf(headerOf(page, "Date")));
    const pointerId = await page.evaluate(
      () => (window as unknown as { __pid?: number }).__pid,
    );
    expect(pointerId, "could not check: no pointerdown was seen").toBeDefined();
    await grip.evaluate((el, id) => {
      el.dispatchEvent(
        new PointerEvent("pointercancel", { pointerId: id, bubbles: true }),
      );
    }, pointerId);
    await drag.release();
    await expectNoEmit(page);
  });

  test("Name hidden during its drag, released over Date: no call; then Date's grip to Code's header emits once", async ({
    page,
  }) => {
    await start(page);
    const drag = await beginDrag(page, gripOf(page, "Name"));
    await drag.moveTo(await centreOf(headerOf(page, "Date")));
    await set(page, { columnState: { hidden: ["name"] } });
    await expect(page.getByRole("columnheader")).toHaveCount(2);
    await drag.release();
    await expectNoEmit(page);
    const next = await beginDrag(page, gripOf(page, "Date"));
    await next.moveTo(await centreOf(headerOf(page, "Code")));
    await next.release();
    await expectEmittedOnce(page, {
      hidden: ["name"],
      order: ["name", "date", "code"],
    });
  });

  test("Code hidden during Name's drag: Name keeps its dragged mark; released over Date: one call, hidden code, order code, date, name", async ({
    page,
  }) => {
    await start(page);
    const drag = await beginDrag(page, gripOf(page, "Name"));
    await drag.moveTo(await centreOf(headerOf(page, "Date")));
    await set(page, { columnState: { hidden: ["code"] } });
    await expect(page.getByRole("columnheader")).toHaveCount(2);
    // Date's cell moved left when Code went, so the pointer goes over it again. The release would emit even with the
    // drag ended (the drop reads the point only), so the mark is what shows the drag still held
    await drag.moveTo(await centreOf(headerOf(page, "Date")));
    await expect(headerOf(page, "Name")).toHaveClass(/\bsdt-dragged\b/);
    await drag.release();
    await expectEmittedOnce(page, {
      hidden: ["code"],
      order: ["code", "date", "name"],
    });
  });
});

// @spec("COL-18")
test.describe("COL-18, a drop is announced once as a move", () => {
  const rows = [
    { from: "Name", to: "Date", words: "Name moved to position 3 of 3" },
    { from: "Date", to: "Name", words: "Date moved to position 1 of 3" },
  ] as const;
  for (const row of rows)
    test(`${row.from}'s grip to ${row.to}'s header cell: ${row.words}`, async ({
      page,
    }) => {
      await start(page);
      const region = status(page);
      await expect(region, "could not check: no one status region").toHaveCount(
        1,
      );
      const seen = await watchAdditions(region, row.words);
      const drag = await beginDrag(page, gripOf(page, row.from));
      await drag.moveTo(await centreOf(headerOf(page, row.to)));
      await drag.release();
      await expect(region).toContainText(row.words);
      await frames(page);
      expect(await seen.added()).toBe(1);
    });
});

// @spec("COL-19")
test.describe("COL-19, the grip takes touch drags for itself and a touch drag emits as COL-14 says", () => {
  // Every engine: each grip's computed touch-action. The trusted touch drag goes through the Chrome DevTools Protocol in
  // the bundled Chromium, where it is MEASURED to work; no test runner drives one in Firefox or WebKit (the statement's
  // stated limit), where the pointer path is tested with the mouse (COL-14)
  test("each grip's touch-action is none; in Chromium, a trusted touch drag of Name's grip to Date's header cell emits once", async ({
    page,
    context,
  }, testInfo) => {
    await start(page);
    for (const label of LABELS)
      expect(
        await gripOf(page, label).evaluate(
          (el) => getComputedStyle(el).touchAction,
        ),
        `${label}'s grip`,
      ).toBe("none");
    if (testInfo.project.name !== "chromium") return;
    const from = await centreOf(gripOf(page, "Name"));
    const to = await centreOf(headerOf(page, "Date"));
    const cdp = await context.newCDPSession(page);
    const at = (x: number, y: number) => [{ x, y }];
    await cdp.send("Input.dispatchTouchEvent", {
      type: "touchStart",
      touchPoints: at(from.x, from.y),
    });
    const steps = Math.max(1, Math.ceil(Math.abs(to.x - from.x) / 10));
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
    await expectEmittedOnce(page, {
      hidden: [],
      order: ["code", "date", "name"],
    });
  });
});
