// The scroll while a grip is dragged near an inline edge of the table's scroller (spec/table.md COL-47), against
// site/columns.html (`?many=<n>` adds n columns "Extra 1" ..., so the region scrolls sideways; a bare `?many` adds
// 997, so a held drag scrolls for longer than any row waits; `?stickyHeader` makes the document the scroller, STK-09)
// and site/full.html (Name sticky, FULL-05). "Held" is a still pointer 25 px inside a zone's outer line, at the header
// row's middle, after a move through the middle of the scroller, so the zones are armed. Every wait is on the scroll
// position, never on time; "stays" is an equal position over 10 frames.
import { writeFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import {
  beginDrag,
  centreOf,
  emitted,
  expectEmitted,
  gripOf,
  headerOf,
  set,
  type Point,
} from "./columns-page.ts";
import { readOnce } from "./exempt.ts";
import { settled as frames } from "./reads.ts";

type Drag = Awaited<ReturnType<typeof beginDrag>>;
type Scroller = "region" | "document";

const extra = (page: Page, n: number) =>
  page.getByRole("columnheader", { name: new RegExp(`^Extra ${n}(?!\\d)`) });

// Every header cell that holds a mark, by its label, with its marks (as columns-marks.spec.ts reads them)
const marks = (page: Page) =>
  page.evaluate(() => {
    const found: Record<string, string> = {};
    for (const cell of document.querySelectorAll("th")) {
      const held = ["sdt-dragged", "sdt-drop-end", "sdt-drop-start"].filter(
        (name) => cell.classList.contains(name),
      );
      if (held.length > 0)
        found[cell.getAttribute("aria-label") ?? "?"] = held.join(" ");
    }
    return found;
  });
const dropLine = (page: Page) =>
  page.getByRole("region").locator("div.sdt-drop-line");

// The scroller's physical scroll position (negative towards the end in RTL) and its end: the furthest position
// towards the inline end, or `start` 0
const position = (page: Page, scroller: Scroller) =>
  scroller === "region"
    ? page.getByRole("region").evaluate((el) => el.scrollLeft)
    : page.evaluate(() => window.scrollX);
const furthest = (page: Page, scroller: Scroller) =>
  page.evaluate((which) => {
    const rtl = getComputedStyle(document.documentElement).direction === "rtl";
    const el =
      which === "region"
        ? (document.querySelector('[role="region"]') as HTMLElement)
        : document.documentElement;
    const max = el.scrollWidth - el.clientWidth;
    return rtl ? -max : max;
  }, scroller);

// The scroller's visible box in the viewport, cut to the viewport, and the header row's middle
async function band(page: Page, scroller: Scroller) {
  const header = await page.getByRole("row").first().boundingBox();
  if (header === null) throw new Error("could not check: no header row");
  const view = page.viewportSize();
  if (view === null) throw new Error("could not check: no viewport");
  if (scroller === "document")
    return { left: 0, right: view.width, y: header.y + header.height / 2 };
  const region = await page.getByRole("region").boundingBox();
  if (region === null) throw new Error("could not check: no region");
  return {
    left: Math.max(region.x, 0),
    right: Math.min(region.x + region.width, view.width),
    y: header.y + header.height / 2,
  };
}

// Moves the drag through the middle of the band (arming the zones; `after`: the band starts there, at the sticky
// columns' end), then holds it at `x` on the header row
async function holdAt(
  page: Page,
  drag: Drag,
  scroller: Scroller,
  x: number,
  after?: number,
) {
  const { left, right, y } = await band(page, scroller);
  await drag.moveTo({ x: ((after ?? left) + right) / 2, y });
  await drag.moveTo({ x, y });
}
// Holds the drag 25 px inside the zone at the physical side `side` (`after`: the zone's start line, for the start
// zone after the sticky columns)
async function holdIn(
  page: Page,
  drag: Drag,
  scroller: Scroller,
  side: "left" | "right",
  after?: number,
) {
  const { left, right } = await band(page, scroller);
  await holdAt(
    page,
    drag,
    scroller,
    side === "right" ? right - 25 : (after ?? left) + 25,
    after,
  );
}

// The scroller reaches `want` (its end, or 0) while the pointer is held, within 1 px: Chromium's RTL region stops at
// -563 where scrollWidth - clientWidth is 564 (MEASURED 2026-12-11, ?many=20), a fractional range read in whole pixels.
// A miss writes the page's state to col47-state.json in the test's output folder, which CI uploads (#967, below); the
// dump is best effort, so the poll's own error is the one the test reports
async function expectReaches(page: Page, scroller: Scroller, want: number) {
  try {
    await expect
      .poll(async () => Math.abs((await position(page, scroller)) - want), {
        message: `the ${scroller} did not scroll to ${want}`,
        timeout: 15_000,
      })
      .toBeLessThanOrEqual(1);
  } catch (error) {
    try {
      const path = test.info().outputPath("col47-state.json");
      writeFileSync(
        path,
        JSON.stringify(await stateOf(page, scroller), null, 1),
      );
      await test.info().attach("col47-state", { path });
    } catch (dump) {
      test.info().annotations.push({
        type: "col47-state",
        description: `not written: ${String(dump)}`,
      });
    }
    throw error;
  }
}

// #967: the edge scroll stopped short of 0 once under load and did not stop in 15 instrumented full runs. Each page a
// row opens through its `page` keeps its last 20 scroll events and its last 20 pointer and key events, and its last
// pointer move apart (passive listeners, read only by `stateOf`); a missed `expectReaches` writes the state, so the
// next failure tells the candidate causes apart (the key is on #967): no "sdt-dragged" mark, the drag ended; the last
// move outside the band the boxes give, the zone let go of the pointer; the mark held and the move in a zone, the loop
// stopped with the pointer still in it (a step that moved nothing, or a frame whose band left it out). Temporary: the
// dump, this hook and `stateOf` go in the pull request that fixes the cause, or after 0.18 if CI never hits it again
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    const scrolls: unknown[] = [];
    const inputs: unknown[] = [];
    const store = { scrolls, inputs, move: null as unknown[] | null };
    const keep = (ring: unknown[], entry: unknown[]) => {
      ring.push([Math.round(performance.now()), ...entry]);
      if (ring.length > 20) ring.shift();
    };
    Object.assign(window, { __col47: store });
    addEventListener(
      "scroll",
      (event) => {
        const el = event.target;
        keep(
          scrolls,
          el instanceof HTMLElement
            ? [el.getAttribute("role") ?? el.tagName, el.scrollLeft]
            : ["document", scrollX],
        );
      },
      { capture: true, passive: true },
    );
    for (const type of [
      "pointerdown",
      "pointermove",
      "pointerup",
      "pointercancel",
      "lostpointercapture",
    ])
      addEventListener(
        type,
        (event) => {
          const { clientX, clientY } = event as PointerEvent;
          keep(inputs, [type, clientX, clientY]);
          if (type === "pointerdown" || type === "pointermove")
            store.move = inputs.at(-1) as unknown[];
        },
        { capture: true, passive: true },
      );
    addEventListener(
      "keydown",
      (event) => keep(inputs, ["keydown", event.key]),
      { capture: true, passive: true },
    );
  });
});
// The state `expectReaches` writes on a miss: the scroller's position and end, the header marks, what the band is
// made of (the region's box and inner box, the table's box and direction, the sticky header cells, the viewport, in
// viewport pixels), the focused element, whether frames still run (the time two frames take now), and the events
async function stateOf(page: Page, scroller: Scroller) {
  return {
    scroller,
    position: await position(page, scroller),
    furthest: await furthest(page, scroller),
    marks: await marks(page),
    ...(await page.evaluate(async () => {
      const rect = (el: Element | null) => {
        if (el === null) return null;
        const { left, right, top, bottom } = el.getBoundingClientRect();
        return { left, right, top, bottom };
      };
      const region = document.querySelector<HTMLElement>('[role="region"]');
      const table = document.querySelector("table");
      const now = performance.now();
      // Two frames, or null when none come within a second (a stalled page must not hang the dump)
      const ran = await Promise.race([
        new Promise<boolean>((done) =>
          requestAnimationFrame(() => requestAnimationFrame(() => done(true))),
        ),
        new Promise<boolean>((done) => setTimeout(() => done(false), 1000)),
      ]);
      return {
        now: Math.round(now),
        twoFrames: ran ? Math.round(performance.now() - now) : null,
        visibility: document.visibilityState,
        focus: document.hasFocus(),
        view: { width: document.documentElement.clientWidth, innerHeight },
        region: region && {
          ...rect(region),
          clientLeft: region.clientLeft,
          clientWidth: region.clientWidth,
          scrollWidth: region.scrollWidth,
        },
        table: table && {
          ...rect(table),
          direction: getComputedStyle(table).direction,
        },
        sticky: [...document.querySelectorAll("thead .sdt-sticky")].map(
          (cell) => [cell.getAttribute("aria-label"), rect(cell)],
        ),
        active: document.activeElement?.outerHTML.slice(0, 160),
        recorded:
          (window as unknown as { __col47?: object }).__col47 ?? "nothing",
      };
    })),
  };
}
// The scroller has moved off `from` and is not at `end` yet: the guard of a "stays" row, so a row that then reads
// "stays" is not a row whose scroll never ran or had already stopped at the end
async function expectScrolling(
  page: Page,
  scroller: Scroller,
  from: number,
  end: number,
) {
  await expect
    .poll(() => position(page, scroller), {
      message: "could not check: the held drag does not scroll",
    })
    .not.toBe(from);
  await expect
    .poll(async () => Math.abs(await position(page, scroller)), {
      message: "could not check: the scroller is at its end already",
    })
    .toBeLessThan(Math.abs(end));
}
// The scroller's position is the same over 10 frames
async function expectStays(page: Page, scroller: Scroller) {
  const before = await position(page, scroller);
  await page.evaluate(async () => {
    for (let frame = 0; frame < 10; frame += 1)
      await new Promise((done) => requestAnimationFrame(done));
  });
  await expect(
    readOnce(() => position(page, scroller)),
    "the scroller moved",
  ).resolves.toBe(before);
}

async function start(page: Page, query: string) {
  await page.goto(`/columns.html${query}`);
  await expect(
    gripOf(page, "Name"),
    "could not check: the page has no grip on Name",
  ).toHaveCount(1);
}
const rtl = (page: Page) =>
  page.evaluate(() => {
    document.documentElement.dir = "rtl";
  });
const order = async (page: Page) =>
  ((await emitted(page)) as { order: string[] }[]).map((each) => each.order);
const names = (n: number) =>
  Array.from({ length: n }, (_, i) => `extra-${i + 1}`);

// @spec("COL-47")
test.describe("COL-47, a grip held near an inline edge of the scroller scrolls it, and the landing follows", () => {
  for (const dir of ["ltr", "rtl"] as const)
    test(`?many=20, ${dir}, Name's grip held in the end zone: the region scrolls to its end, Extra 20 holds the landing mark, a release emits Name last`, async ({
      page,
    }) => {
      await start(page, "?many=20");
      if (dir === "rtl") await rtl(page);
      const end = await furthest(page, "region");
      expect(
        Math.abs(end),
        "could not check: the region does not scroll",
      ).toBeGreaterThan(200);
      const drag = await beginDrag(page, gripOf(page, "Name"));
      await holdIn(page, drag, "region", dir === "ltr" ? "right" : "left");
      await expectReaches(page, "region", end);
      await expect
        .poll(() => marks(page))
        .toEqual({ Name: "sdt-dragged", "Extra 20": "sdt-drop-end" });
      await drag.release();
      await expect
        .poll(() => order(page))
        .toEqual([["code", "date", ...names(20), "name"]]);
    });

  test("?many=20, the region at its end, Extra 20's grip held in the start zone: the region scrolls to its start, a release emits Extra 20 first", async ({
    page,
  }) => {
    await start(page, "?many=20");
    const region = page.getByRole("region");
    const end = await furthest(page, "region");
    await region.evaluate((el, to) => {
      el.scrollLeft = to;
    }, end);
    await expect.poll(() => position(page, "region")).toBeCloseTo(end, 0);
    const drag = await beginDrag(page, gripOf(page, "Extra 20"));
    await holdIn(page, drag, "region", "left");
    await expectReaches(page, "region", 0);
    await expect
      .poll(() => marks(page))
      .toEqual({ "Extra 20": "sdt-dragged", Name: "sdt-drop-start" });
    await drag.release();
    await expect
      .poll(() => order(page))
      .toEqual([["extra-20", "name", "code", "date", ...names(19)]]);
  });

  test("?many=20&stickyHeader, Name's grip held in the viewport's end zone: the document scrolls to its end, a release emits Name last", async ({
    page,
  }) => {
    await start(page, "?many=20&stickyHeader");
    const end = await furthest(page, "document");
    expect(
      end,
      "could not check: the document does not scroll",
    ).toBeGreaterThan(200);
    const drag = await beginDrag(page, gripOf(page, "Name"));
    await holdIn(page, drag, "document", "right");
    await expectReaches(page, "document", end);
    await expect
      .poll(() => marks(page))
      .toEqual({ Name: "sdt-dragged", "Extra 20": "sdt-drop-end" });
    await drag.release();
    await expect
      .poll(() => order(page))
      .toEqual([["code", "date", ...names(20), "name"]]);
  });

  // The full page at 400 px: Name is sticky (FULL-05), so the start zone begins after it
  async function fullAtEnd(page: Page) {
    await page.setViewportSize({ width: 400, height: 640 });
    await page.goto("/full.html");
    await expect(
      gripOf(page, "Date"),
      "could not check: the full page has no grip on Date",
    ).toHaveCount(1);
    const end = await furthest(page, "region");
    await page.getByRole("region").evaluate((el, to) => {
      el.scrollLeft = to;
    }, end);
    await expect.poll(() => position(page, "region")).toBeCloseTo(end, 0);
    expect(end, "could not check: the region does not scroll").toBeGreaterThan(
      50,
    );
    const name = await headerOf(page, "Name").boundingBox();
    if (name === null) throw new Error("could not check: Name has no box");
    return name.x + name.width;
  }
  const fullCalls = (page: Page) =>
    page.evaluate(() => (window as unknown as { __calls: string[] }).__calls);

  test("the full page at 400 px, the region at its end, Date's grip held 25 px after Name's end: the region scrolls to its start, Name never holds a mark", async ({
    page,
  }) => {
    const after = await fullAtEnd(page);
    // Every mark Name's header cell takes during the drag, recorded as it comes
    await headerOf(page, "Name").evaluate((cell) => {
      new MutationObserver(() => {
        if ([...cell.classList].some((name) => name.startsWith("sdt-drop")))
          (window as unknown as { __nameMarked: boolean }).__nameMarked = true;
      }).observe(cell, { attributes: true, attributeFilter: ["class"] });
    });
    const drag = await beginDrag(page, gripOf(page, "Date"));
    await holdIn(page, drag, "region", "left", after);
    await expectReaches(page, "region", 0);
    await frames(page);
    await expect(
      readOnce(() =>
        page.evaluate(
          () => (window as unknown as { __nameMarked?: boolean }).__nameMarked,
        ),
      ),
      "Name held a landing mark",
    ).resolves.toBeUndefined();
    await page.keyboard.press("Escape");
  });

  test("the full page at 400 px, the region at its end, Date's grip held over Name: the region scrolls to its start, no landing mark, no line, a release emits nothing", async ({
    page,
  }) => {
    const after = await fullAtEnd(page);
    const drag = await beginDrag(page, gripOf(page, "Date"));
    await holdAt(
      page,
      drag,
      "region",
      (await centreOf(headerOf(page, "Name"))).x,
      after,
    );
    await expectReaches(page, "region", 0);
    // No landing mark: read once, two frames after the scroll reached the start
    await frames(page);
    await expect(readOnce(() => marks(page))).resolves.toEqual({
      Date: "sdt-dragged",
    });
    await expect(dropLine(page)).toHaveCount(0);
    await drag.release();
    await frames(page);
    await expect(readOnce(() => fullCalls(page))).resolves.not.toContain(
      "oncolumnstate",
    );
  });

  // The page's main is narrowed to 900 px, so there is room past the region's end within the viewport
  test("?many, Name's grip held past the region's end: the region scrolls, no landing; back in the middle: a landing mark and the line; released past the end: nothing", async ({
    page,
  }) => {
    await start(page, "?many");
    await page.evaluate(() => {
      (document.querySelector("main") as HTMLElement).style.width = "900px";
    });
    const { right, left, y } = await band(page, "region");
    expect(
      (page.viewportSize()?.width ?? 0) - right,
      "could not check: no room past the region's end",
    ).toBeGreaterThan(60);
    const drag = await beginDrag(page, gripOf(page, "Name"));
    await holdAt(page, drag, "region", right + 40);
    await expectScrolling(page, "region", 0, await furthest(page, "region"));
    // No landing past the end: read once, two frames after the scroll was seen
    await frames(page);
    await expect(readOnce(() => marks(page))).resolves.toEqual({
      Name: "sdt-dragged",
    });
    await expect(dropLine(page)).toHaveCount(0);
    const middle: Point = { x: (left + right) / 2, y };
    await drag.moveTo(middle);
    await expect
      .poll(async () => Object.values(await marks(page)).sort())
      .toEqual(["sdt-dragged", "sdt-drop-end"]);
    await expect(dropLine(page)).toHaveCount(1);
    await drag.moveTo({ x: right + 40, y });
    await drag.release();
    await expectEmitted(page, []);
  });

  // A second drag on the page: the first one armed the zones and scrolled, so a press in a zone that inherited its
  // arming would run off at once
  test("?many, after a drag that scrolled and was released, a grip pressed in the end zone and moved 5 px within it: the region stays", async ({
    page,
  }) => {
    await start(page, "?many");
    const first = await beginDrag(page, gripOf(page, "Name"));
    await holdIn(page, first, "region", "right");
    await expectScrolling(page, "region", 0, await furthest(page, "region"));
    await first.release();
    await page.getByRole("region").evaluate((el) => {
      el.scrollLeft = 0;
    });
    await expect.poll(() => position(page, "region")).toBe(0);
    const { right } = await band(page, "region");
    // Extra 15's grip, beyond the region's view at first, scrolled so it sits 25 px before the region's end
    const grip = extra(page, 15).locator("[data-sdt-grip]");
    const at = await centreOf(grip);
    await page.getByRole("region").evaluate(
      (el, by) => {
        el.scrollLeft += by;
      },
      at.x - (right - 25),
    );
    const now = await centreOf(grip);
    expect(
      Math.abs(now.x - (right - 25)),
      "could not check: the grip is not in the end zone",
    ).toBeLessThan(2);
    const drag = await beginDrag(page, grip);
    await drag.moveTo({ x: now.x + 5, y: now.y });
    await drag.moveTo({ x: now.x, y: now.y });
    await expect
      .poll(() => marks(page), {
        message: "could not check: the second drag did not start",
      })
      .toMatchObject({ "Extra 15": "sdt-dragged" });
    await expectStays(page, "region");
    await page.keyboard.press("Escape");
  });

  // The zones act only within the table's visible block extent: held at the end zone's x below the table, the region
  // stays; moved up to the header row, it scrolls (the control). The pointer reaches the point below the table from
  // the middle, down and then across, so the loop never ran before the "stays"
  test("?many=20, Name's grip held at the end zone's x 20 px below the table: the region stays; at the header row it scrolls", async ({
    page,
  }) => {
    await start(page, "?many=20");
    const table = await page.getByRole("table").boundingBox();
    if (table === null) throw new Error("could not check: no table box");
    const { left, right, y } = await band(page, "region");
    const below = table.y + table.height + 20;
    const drag = await beginDrag(page, gripOf(page, "Name"));
    await drag.moveTo({ x: (left + right) / 2, y });
    await drag.moveTo({ x: (left + right) / 2, y: below });
    await drag.moveTo({ x: right - 25, y: below });
    await expectStays(page, "region");
    // Read once: expectStays just waited 10 frames with the pointer held still, so no scroll is pending; this read
    // adds that the place it stayed is the start
    await expect(readOnce(() => position(page, "region"))).resolves.toBe(0);
    await drag.moveTo({ x: right - 25, y });
    await expectScrolling(page, "region", 0, await furthest(page, "region"));
    await page.keyboard.press("Escape");
  });

  // A region wider than the viewport (the page's main 2000 px wide): its end zone is cut to the viewport, so a pointer
  // can reach it
  test("?many, the region 2000 px wide in a narrower viewport, Name's grip held 25 px before the viewport's end: the region scrolls", async ({
    page,
  }) => {
    await start(page, "?many");
    await page.evaluate(() => {
      (document.querySelector("main") as HTMLElement).style.width = "2000px";
    });
    const region = await page.getByRole("region").boundingBox();
    const view = page.viewportSize();
    if (region === null || view === null)
      throw new Error("could not check: no region or viewport");
    expect(
      region.x + region.width,
      "could not check: the region ends inside the viewport",
    ).toBeGreaterThan(view.width + 100);
    const drag = await beginDrag(page, gripOf(page, "Name"));
    await holdAt(page, drag, "region", view.width - 25);
    await expectScrolling(page, "region", 0, await furthest(page, "region"));
    await page.keyboard.press("Escape");
  });

  // With stickyHeader the document is the scroller, but a table that ends inside the viewport has nothing to bring
  // into view: a page made wider by other content does not scroll under a grip held at the table's end
  test("?stickyHeader, the table 800 px wide on a page wider than the viewport, Name's grip held in the table's end zone: the document stays", async ({
    page,
  }) => {
    await start(page, "?stickyHeader");
    await page.evaluate(() => {
      (document.querySelector("main") as HTMLElement).style.width = "800px";
      const wide = document.createElement("div");
      wide.style.width = "3000px";
      wide.style.height = "1px";
      document.body.append(wide);
    });
    const table = await page.getByRole("table").boundingBox();
    if (table === null) throw new Error("could not check: no table box");
    expect(
      table.x + table.width,
      "could not check: the table reaches the viewport's end",
    ).toBeLessThan((page.viewportSize()?.width ?? 0) - 100);
    await expect
      .poll(() => furthest(page, "document"), {
        message: "could not check: the document does not scroll",
      })
      .toBeGreaterThan(1000);
    const drag = await beginDrag(page, gripOf(page, "Name"));
    await holdAt(page, drag, "document", table.x + table.width - 25);
    await expect
      .poll(() => marks(page), {
        message: "could not check: the held pointer is not over Date",
      })
      .toEqual({ Name: "sdt-dragged", Date: "sdt-drop-end" });
    await expectStays(page, "document");
    await page.keyboard.press("Escape");
  });

  // A press outside the zones arms them: a flick whose first move lands in the end zone scrolls at once
  test("?many, Name's grip pressed outside the zones and moved in one step into the end zone: the region scrolls", async ({
    page,
  }) => {
    await start(page, "?many");
    const { right, y } = await band(page, "region");
    const from = await centreOf(gripOf(page, "Name"));
    await page.mouse.move(from.x, from.y);
    await page.mouse.down();
    await page.mouse.move(right - 25, y);
    await expectScrolling(page, "region", 0, await furthest(page, "region"));
    await page.keyboard.press("Escape");
  });

  const stops: {
    title: string;
    end: (page: Page, drag: Drag) => Promise<void>;
  }[] = [
    { title: "released", end: (_, drag) => drag.release() },
    {
      title: "Escape",
      end: async (page) => {
        await page.keyboard.press("Escape");
        await page.mouse.up();
      },
    },
    {
      title: "Name hidden by the application",
      end: async (page) => {
        await set(page, { columnState: { hidden: ["name"] } });
        await expect(headerOf(page, "Name")).toHaveCount(0);
      },
    },
  ];
  for (const stop of stops)
    test(`?many, Name's grip held in the end zone until the region scrolls, then ${stop.title}: the region stays`, async ({
      page,
    }) => {
      await start(page, "?many");
      const drag = await beginDrag(page, gripOf(page, "Name"));
      await holdIn(page, drag, "region", "right");
      await expectScrolling(page, "region", 0, await furthest(page, "region"));
      await stop.end(page, drag);
      await expectStays(page, "region");
    });

  // The region narrowed by its own width: `free` px between the start line (the region's start, no sticky column) and
  // the end line. At 100 px the two zones fill the band and leave no middle to arm them from, so the scrolling row
  // takes 120 px; the 100 px boundary itself is a row of the step in numbers (drag.test.ts)
  for (const [free, scrolls] of [
    [99, false],
    [120, true],
  ] as const)
    test(`the region narrowed to ${free} px, Name's grip held 5 px before its end: ${scrolls ? "it scrolls" : "it stays"}`, async ({
      page,
    }) => {
      await start(page, "?many=20&widths");
      const region = page.getByRole("region");
      // Pressed first, then the region is narrowed under the held grip: its client box (borders and a scroll bar
      // left out) becomes `free` px wide
      const drag = await beginDrag(page, gripOf(page, "Name"));
      await region.evaluate((el: HTMLElement, width) => {
        el.style.maxWidth = `${width + el.offsetWidth - el.clientWidth}px`;
      }, free);
      await expect(
        region,
        "could not check: the region's width",
      ).toHaveJSProperty("clientWidth", free);
      const { right } = await band(page, "region");
      await holdAt(page, drag, "region", right - 5);
      if (scrolls)
        await expectScrolling(
          page,
          "region",
          0,
          await furthest(page, "region"),
        );
      else await expectStays(page, "region");
      await page.keyboard.press("Escape");
    });

  test("the bundled Chromium, a touch drag of Name's grip held in the end zone of ?many=20: the region scrolls to its end, the release emits Name last", async ({
    page,
    context,
  }, testInfo) => {
    if (testInfo.project.name !== "chromium") return;
    await start(page, "?many=20");
    const end = await furthest(page, "region");
    const { left, right, y } = await band(page, "region");
    const from = await centreOf(gripOf(page, "Name"));
    const cdp = await context.newCDPSession(page);
    const touch = (
      type: "touchStart" | "touchMove" | "touchEnd",
      points: Point[],
    ) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: points });
    const path = async (a: Point, b: Point) => {
      const steps = Math.max(
        1,
        Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 10),
      );
      for (let step = 1; step <= steps; step += 1)
        await touch("touchMove", [
          {
            x: a.x + ((b.x - a.x) * step) / steps,
            y: a.y + ((b.y - a.y) * step) / steps,
          },
        ]);
    };
    await touch("touchStart", [from]);
    const middle = { x: (left + right) / 2, y };
    await path(from, middle);
    const held = { x: right - 25, y };
    await path(middle, held);
    await expectReaches(page, "region", end);
    await touch("touchEnd", []);
    await expect
      .poll(() => order(page))
      .toEqual([["code", "date", ...names(20), "name"]]);
  });
});
