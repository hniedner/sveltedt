// The sort mark's look (SORT-29) against site/sort-plain.html, which defines no token: DataTables'
// stacked triangles, the borders of the mark's `::before` (up) and `::after` (down) clipped to triangles, muted or full,
// and the rank in the place of the missing triangle in an order of more than one column. The mark is the one hidden
// element of the header cell (SORT-13).
import { expect, test, type Locator, type Page } from "@playwright/test";
import {
  computed,
  contrast,
  EDGE,
  MUTED,
  setMutedAndBorder,
} from "./colours.ts";
import { readOnce } from "./exempt.ts";
import { expectNoToken, settled, type TableWindow } from "./reads.ts";
import { alike } from "./forced-checks.ts";

type Order = { id: string; direction: "asc" | "desc" }[];

// "code asc, name desc" as the order the table takes
const parse = (text: string): Order =>
  text === ""
    ? []
    : text.split(", ").map((entry) => {
        const [id = "", direction] = entry.split(" ");
        return { id, direction: direction === "desc" ? "desc" : "asc" };
      });

const headerOf = (page: Page, label: string) =>
  page.getByRole("columnheader", { name: label, exact: true });
const markOf = (page: Page, label: string) =>
  headerOf(page, label).locator('[aria-hidden="true"]');

async function show(page: Page, order: string): Promise<void> {
  await page.evaluate(
    (sort) => (window as unknown as TableWindow).__table.set({ sort }),
    parse(order),
  );
  const name = parse(order).find((entry) => entry.id === "name");
  const mark = markOf(page, "Name");
  await expect(mark, "could not check: Name has no single mark").toHaveCount(1);
  if (name)
    await expect(mark).toHaveAttribute("data-sdt-direction", name.direction);
  else await expect(mark).not.toHaveAttribute("data-sdt-direction");
}

async function start(page: Page, order: string): Promise<void> {
  await page.goto("/sort-plain.html");
  await expectNoToken(page);
  await show(page, order);
  // The pointer outside the table
  await page.mouse.move(0, 0);
}

// Each triangle as the engine computes it, the rank's text box and the mark's box
const read = (mark: Locator) =>
  mark.evaluate((element) => {
    const triangle = (pseudo: string, edge: "end" | "start") => {
      const style = getComputedStyle(element, pseudo);
      const width = parseFloat(
        style.getPropertyValue(`border-block-${edge}-width`),
      );
      return {
        display: style.display,
        shown:
          style.display !== "none" &&
          style.visibility === "visible" &&
          style.getPropertyValue(`border-block-${edge}-style`) === "solid" &&
          width > 0,
        height: width,
        inline: parseFloat(style.inlineSize),
        color: style.color,
        content: style.content,
        image: style.backgroundImage,
      };
    };
    // The rank's text box: the mark's contents, which hold no triangle (a pseudo-element is no node)
    const range = document.createRange();
    range.selectNodeContents(element);
    const rank = element.textContent?.trim()
      ? range.getBoundingClientRect()
      : null;
    const box = element.getBoundingClientRect();
    return {
      up: triangle("::before", "end"),
      down: triangle("::after", "start"),
      header: getComputedStyle(element.closest("th") as Element).color,
      text: element.textContent,
      rank: rank && {
        top: rank.top,
        bottom: rank.bottom,
        left: rank.left,
        right: rank.right,
      },
      left: box.left,
      right: box.right,
      top: box.top,
      bottom: box.bottom,
      image: getComputedStyle(element).backgroundImage,
    };
  });

type Read = Awaited<ReturnType<typeof read>>;
type Look = "full" | "muted" | "none";
// A triangle's look: not shown, full (its header cell's colour) or muted (the control border); else what it is
const look = (triangle: Read["up"], header: string, edge: string): string =>
  !triangle.shown
    ? triangle.display === "none"
      ? "none"
      : `not drawn (display ${triangle.display})`
    : triangle.color === header
      ? "full"
      : triangle.color === edge
        ? "muted"
        : `coloured ${triangle.color}`;

// Each shown triangle is a triangle: in a screenshot, the pixels at the two corners of its 8 by 5 px box away from its
// base (the up one's top, the down one's bottom) are alike and differ from the pixel at the middle of its base. The
// box is centred in the mark's width, the up one at the mark's top and the down one at its bottom. The screenshot is
// read through a canvas in the page, which the site's policy allows; the points are CSS px from the clip's corner
async function expectTriangles(page: Page, mark: Locator): Promise<void> {
  const found = await read(mark);
  const box = await mark.boundingBox();
  if (!box) throw new Error("could not check: the mark has no box");
  const clip = {
    x: Math.floor(box.x) - 2,
    y: Math.floor(box.y) - 2,
    width: Math.ceil(box.width) + 4,
    height: Math.ceil(box.height) + 4,
  };
  const png = await page.screenshot({ clip, animations: "disabled" });
  const middle = box.x + box.width / 2;
  // Up: the corners on the top edge, the base's middle in its last pixel row; down: the reverse
  const points = (top: number, up: boolean) => {
    const [tip, base] = up ? [top + 0.5, top + 4.5] : [top + 4.5, top + 0.5];
    return [
      [middle - 3.5, tip],
      [middle + 3.5, tip],
      [middle, base],
    ].map(([x, y]) => [x - clip.x, y - clip.y]);
  };
  const triangles = [
    ...(found.up.shown ? [{ name: "up", at: points(box.y, true) }] : []),
    ...(found.down.shown
      ? [{ name: "down", at: points(box.y + box.height - 5, false) }]
      : []),
  ];
  expect(
    triangles.length,
    "could not check: no triangle shown",
  ).toBeGreaterThan(0);
  const colours = await page.evaluate(
    async ({ bytes, width, sets }) => {
      const image = await createImageBitmap(
        new Blob([new Uint8Array(bytes)], { type: "image/png" }),
      );
      const canvas = new OffscreenCanvas(image.width, image.height);
      const context = canvas.getContext("2d");
      if (!context) throw new Error("could not check: no canvas context");
      context.drawImage(image, 0, 0);
      // The screenshot is in device pixels (WebKit's desktop profile has a scale of 2)
      const scale = image.width / width;
      const pixel = (x: number, y: number) =>
        context
          .getImageData(Math.floor(x * scale), Math.floor(y * scale), 1, 1)
          .data.join(",");
      return sets.map((set) => set.map(([x, y]) => pixel(x, y)));
    },
    {
      bytes: [...png],
      width: clip.width,
      sets: triangles.map((triangle) => triangle.at),
    },
  );
  for (const [index, { name }] of triangles.entries()) {
    const [one, two, base] = colours[index];
    expect(
      { corners: one === two, cornerIsBase: one === base },
      `the ${name} triangle is not a triangle: corners ${one} and ${two}, base ${base}`,
    ).toEqual({ corners: true, cornerIsBase: false });
  }
}

const views: { order: string; up: Look; down: Look; rank: "" | "2" }[] = [
  { order: "", up: "muted", down: "muted", rank: "" },
  { order: "name asc", up: "full", down: "muted", rank: "" },
  { order: "name desc", up: "muted", down: "full", rank: "" },
  { order: "code asc, name asc", up: "full", down: "none", rank: "2" },
  { order: "code asc, name desc", up: "none", down: "full", rank: "2" },
];

// @spec("SORT-29")
test.describe("SORT-29, the sort mark: DataTables' stacked triangles, muted or full, the rank in the missing one's place", () => {
  for (const view of views)
    test(`[${view.order}]: Name's up triangle ${view.up}, down ${view.down}, rank "${view.rank}"`, async ({
      page,
    }) => {
      await start(page, view.order);
      const edge = await computed(page, EDGE);
      // The look and the rank's place from one read, retried together until the mark is drawn
      await expect(async () => {
        const found = await read(markOf(page, "Name"));
        expect({
          up: look(found.up, found.header, edge),
          down: look(found.down, found.header, edge),
          text: found.text,
        }).toEqual({ up: view.up, down: view.down, text: view.rank });
        // Each shown triangle is a border box of 8 by 5 CSS px at the default size
        for (const triangle of [found.up, found.down])
          if (triangle.shown)
            expect({ inline: triangle.inline, block: triangle.height }).toEqual(
              {
                inline: 8,
                block: 5,
              },
            );
        if (view.rank === "") return;
        expect(found.rank, "could not check: the rank has no box").toBeTruthy();
        if (!found.rank) return;
        // Below the upward triangle, or above the downward one, within 0.5 px
        if (view.up === "full")
          expect(found.rank.top).toBeGreaterThanOrEqual(
            found.top + found.up.height - 0.5,
          );
        else
          expect(found.rank.bottom).toBeLessThanOrEqual(
            found.bottom - found.down.height + 0.5,
          );
      }).toPass({ timeout: 5_000 });
    });

  // The mark takes its rank's width, whatever the mark size token (THEME-37): a smaller token never pushes the rank out
  test("[code asc, name asc], --sdt-sort-mark-size 0.25rem: the rank stays inside the mark", async ({
    page,
  }) => {
    await start(page, "code asc, name asc");
    await page
      .getByRole("table")
      .evaluate((table: HTMLElement) =>
        table.style.setProperty("--sdt-sort-mark-size", "0.25rem"),
      );
    // The rank's box and the mark's from one read, retried together until the token applies
    await expect(async () => {
      const found = await read(markOf(page, "Name"));
      expect(found.rank, "could not check: the rank has no box").toBeTruthy();
      if (!found.rank) return;
      expect(
        found.rank.right - found.rank.left,
        "the rank is wider than 4px",
      ).toBeGreaterThan(4);
      expect(found.rank.left).toBeGreaterThanOrEqual(found.left - 0.5);
      expect(found.rank.right).toBeLessThanOrEqual(found.right + 0.5);
    }).toPass({ timeout: 5_000 });
  });

  for (const scheme of ["light", "dark"])
    test(`[], the ${scheme} colour scheme: the muted triangle is at least 3:1 against the header`, async ({
      page,
    }) => {
      await start(page, "");
      const light = await computed(page, "Canvas");
      await page.evaluate((value) => {
        document.documentElement.style.colorScheme = value;
      }, scheme);
      // The page starts in the light scheme, so only the dark one changes the canvas
      await expect
        .poll(
          async () => (await computed(page, "Canvas")) !== light,
          `could not check: the ${scheme} scheme is not in effect`,
        )
        .toBe(scheme === "dark");
      const edge = await computed(page, EDGE);
      await expect
        .poll(async () => (await read(markOf(page, "Name"))).up.color)
        .toBe(edge);
      // The first opaque background from the header cell up; the canvas where none is
      const background = async () =>
        (await headerOf(page, "Name").evaluate((cell) => {
          for (let at: Element | null = cell; at; at = at.parentElement) {
            const colour = getComputedStyle(at).backgroundColor;
            if (!/(rgba\(.*, 0\)|transparent)$/.test(colour)) return colour;
          }
          return null;
        })) ?? (await computed(page, "Canvas"));
      await expect
        .poll(async () => contrast(edge, await background()))
        .toBeGreaterThanOrEqual(3);
    });

  test("[], --sdt-control-border set on the root element: each triangle's colour is the token's value", async ({
    page,
  }) => {
    await start(page, "");
    await page.evaluate(() => {
      document.documentElement.style.setProperty(
        "--sdt-control-border",
        "rgb(1, 2, 3)",
      );
    });
    await expect
      .poll(async () => {
        const found = await read(markOf(page, "Name"));
        return [found.up.color, found.down.color];
      })
      .toEqual(["rgb(1, 2, 3)", "rgb(1, 2, 3)"]);
  });

  test("[], --sdt-control-muted and another colour as --sdt-control-border set on the root element: each triangle's colour is --sdt-control-muted's value", async ({
    page,
  }) => {
    await start(page, "");
    await setMutedAndBorder(page);
    await expect
      .poll(async () => {
        const found = await read(markOf(page, "Name"));
        return [found.up.color, found.down.color];
      })
      .toEqual([MUTED, MUTED]);
  });

  // Every engine: no background image and no glyph in `content`, the two things forced colours would drop, and each
  // shown triangle is a triangle (expectTriangles), there and in forced colours, which make a transparent border
  // opaque. The rendered proof runs in the bundled Chromium, whose forced-colours emulation paints (MEASURED
  // 2026-12-05, #441); Playwright's Firefox paints stand-in colours under its emulation (record 012) and WebKit has
  // none (A11Y-11's stated limits).
  // "Drawn" and "differ" are A11Y-11's: a screenshot of the mark's box differs from one with the mark set to
  // `visibility: hidden`, and two screenshots of the header cell differ
  for (const [one, two] of [
    ["name asc", "name desc"],
    ["code asc, name asc", "code asc, name desc"],
  ])
    test(`[${one}]: triangles, no background image and no glyph in content; in Chromium's forced-colours emulation Name's mark is triangles and drawn, and [${one}] and [${two}] differ`, async ({
      page,
    }, testInfo) => {
      await start(page, one);
      await expect
        .poll(async () => {
          const found = await read(markOf(page, "Name"));
          return {
            images: [found.image, found.up.image, found.down.image],
            contents: [found.up.content, found.down.content],
          };
        })
        .toEqual({
          images: ["none", "none", "none"],
          contents: ['""', '""'],
        });
      const mark = markOf(page, "Name");
      await expectTriangles(page, mark);
      if (testInfo.project.name !== "chromium") return;
      await page.emulateMedia({ forcedColors: "active" });
      await expect(
        page.evaluate(() => matchMedia("(forced-colors: active)").matches),
        "could not check: forced colours is not on",
      ).resolves.toBe(true);
      await expectTriangles(page, mark);
      const header = await headerOf(page, "Name").boundingBox();
      const box = await mark.boundingBox();
      if (!header || !box) throw new Error("could not check: no box");
      const shot = (clip: typeof box) =>
        page.screenshot({ clip, animations: "disabled" });
      const first = await shot(header);
      const shown = await shot(box);
      await mark.evaluate((element) => {
        (element as HTMLElement).style.visibility = "hidden";
      });
      // Each difference must hold once painted: read once after two frames, since a poll would pass a passing frame
      await settled(page);
      await expect(
        readOnce(async () => alike(shown, await shot(box))),
        "the mark is not drawn",
      ).resolves.toBe(false);
      await mark.evaluate((element) => {
        (element as HTMLElement).style.visibility = "";
      });
      await show(page, two);
      await settled(page);
      await expect(
        readOnce(async () => alike(first, await shot(header))),
        `[${one}] and [${two}] look the same`,
      ).resolves.toBe(false);
      await expectTriangles(page, mark);
    });
});
