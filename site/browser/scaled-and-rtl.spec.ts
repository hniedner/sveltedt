// Places an application's own CSS or markup puts the table in: an element it scales or stretches, and one with dir="rtl"
// in a left-to-right document
import { expect, test, type Page } from "@playwright/test";
import { set } from "./columns-page.ts";
import { settled, shiftTabKey, tabKey } from "./reads.ts";

for (const [name, property, value] of [
  ["zoom: 2", "zoom", "2"],
  ["zoom: 0.5", "zoom", "0.5"],
  ["transform: scale(1.2)", "transform", "scale(1.2)"],
] as const)
  test(`a column's separator follows the pointer inside an element with ${name}`, async ({
    page,
  }) => {
    await page.goto("/columns.html?widths");
    await set(page, { columnState: { hidden: [], widths: { name: 200 } } });
    await page.locator("main").evaluate(
      (main, [key, given]) => {
        main.style.setProperty(key, given);
        main.style.setProperty("transform-origin", "0 0");
      },
      [property, value] as const,
    );
    const separator = page.getByRole("separator", { name: /^Name/ });
    const middle = async () => {
      const box = await separator.boundingBox();
      if (box === null) throw new Error("no separator");
      return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
    };
    const { x, y } = await middle();
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + 60, y, { steps: 3 });
    await expect
      .poll(async () => Math.abs((await middle()).x - (x + 60)))
      .toBeLessThan(2);
    await page.mouse.up();
    await expect
      .poll(async () => Math.abs((await middle()).x - (x + 60)))
      .toBeLessThan(2);
  });

test("a separator follows the pointer's own travel where the application stretches the table past its widths", async ({
  page,
}) => {
  await page.goto("/columns.html?widths");
  await set(page, { columnState: { hidden: [], widths: { name: 200 } } });
  await page
    .locator(".sdt-table")
    .evaluate((table: HTMLElement) =>
      table.style.setProperty("min-width", "1200px"),
    );
  const separator = page.getByRole("separator", { name: /^Name/ });
  await expect(separator).toHaveAttribute("aria-valuenow", "200");
  const box = await separator.boundingBox();
  if (box === null) throw new Error("no separator");
  const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 60, y, { steps: 3 });
  await page.mouse.up();
  await expect(separator).toHaveAttribute("aria-valuenow", "260");
});

// The page's main element scaled, the region 400 px high in its own px and the header as high as given
async function scaledPane(page: Page, scale: number, header: number) {
  await page.setViewportSize({ width: 1000, height: 1000 });
  await page.goto("/sticky.html?region&stickyCols=name,code&cols=8");
  await page.locator("main").evaluate((main: HTMLElement, factor) => {
    main.style.setProperty("transform", `scale(${factor})`);
    main.style.setProperty("transform-origin", "0 0");
  }, scale);
  await page.locator(".sdt").evaluate((root: HTMLElement, height) => {
    root.style.setProperty("max-block-size", "440px");
    root
      .querySelector<HTMLElement>(".sdt-head-row")
      ?.style.setProperty("height", `${height}px`);
  }, header);
  await settled(page);
}
for (const [scale, header, sticks] of [
  [0.5, 300, false],
  [2, 150, true],
] as const)
  test(`the pane's header under scale(${scale}), ${header} px of about 400: ${sticks ? "it sticks" : "it lets go"}`, async ({
    page,
  }) => {
    await scaledPane(page, scale, header);
    await expect(page.locator(".sdt-stuck")).toHaveCount(sticks ? 1 : 0);
  });

for (const [query, header] of [
  ["stickyHeader&stickyCols=name,code&cols=8", "the page scrolls"],
  ["stickyCols=name,code&cols=8", "the region scrolls sideways"],
] as const)
  test(`two sticky columns under scale(1.5), ${header}: the second stands at the first one's end`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1000, height: 1000 });
    await page.goto(`/sticky.html?${query}`);
    await page.locator("main").evaluate((main: HTMLElement) => {
      main.style.setProperty("transform", "scale(1.5)");
      main.style.setProperty("transform-origin", "0 0");
    });
    await settled(page);
    await page.evaluate(() => {
      for (const each of [
        document.documentElement,
        ...document.querySelectorAll(".sdt-region"),
      ])
        each.scrollTo({ left: 150, behavior: "instant" });
    });
    await expect
      .poll(() =>
        page
          .locator("tr.sdt-row")
          .first()
          .evaluate((row) => {
            const [name, code] = [...row.children].map((cell) =>
              cell.getBoundingClientRect(),
            );
            return name && code ? Math.abs(name.right - code.left) : NaN;
          }),
      )
      .toBeLessThan(1);
  });

test("the drop line of a dragged column stands at the landing column's end inside an element with zoom: 1.5", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1200, height: 800 });
  await page.goto("/columns.html");
  await page
    .locator("main")
    .evaluate((main: HTMLElement) => main.style.setProperty("zoom", "1.5"));
  const grip = page.locator('th[data-sdt-column="name"] .sdt-grip');
  const landing = page.locator('th[data-sdt-column="code"]');
  const from = await grip.boundingBox();
  const to = await landing.boundingBox();
  if (!from || !to) throw new Error("no grip or no column");
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
  await page.mouse.down();
  await page.mouse.move(to.x + to.width / 2, to.y + to.height / 2, {
    steps: 5,
  });
  await expect
    .poll(async () => {
      const line = await page.locator(".sdt-drop-line").boundingBox();
      return line ? Math.abs(line.x + line.width / 2 - (to.x + to.width)) : NaN;
    })
    .toBeLessThan(4);
  await page.mouse.up();
});

test("the drop line is as tall as the table inside an element squeezed to half its height", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1200, height: 800 });
  await page.goto("/columns.html");
  await page.locator("main").evaluate((main: HTMLElement) => {
    main.style.setProperty("transform", "scale(1, 0.5)");
    main.style.setProperty("transform-origin", "0 0");
  });
  const from = await page
    .locator('th[data-sdt-column="name"] .sdt-grip')
    .boundingBox();
  const to = await page.locator('th[data-sdt-column="code"]').boundingBox();
  if (!from || !to) throw new Error("no grip or no column");
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
  await page.mouse.down();
  await page.mouse.move(to.x + to.width / 2, to.y + to.height / 2, {
    steps: 5,
  });
  const table = page.locator("table", {
    has: page.locator('th[data-sdt-column="code"]'),
  });
  await expect
    .poll(async () => {
      const line = await page.locator(".sdt-drop-line").boundingBox();
      const box = await table.boundingBox();
      return line && box
        ? Math.max(Math.abs(line.y - box.y), Math.abs(line.height - box.height))
        : NaN;
    })
    .toBeLessThan(2);
  await page.mouse.up();
});

for (const scale of [0.5, 1.5])
  test(`the pane under scale(${scale}): the second sticky column stands at the first one's end, and Tab scrolls to a control only as far as it is hidden`, async ({
    page,
    browserName,
  }) => {
    await scaledPane(page, scale, 45);
    const region = page.getByRole("region");
    await region.evaluate((element) =>
      element.scrollTo({ left: 200, behavior: "instant" }),
    );
    await expect
      .poll(() =>
        page
          .locator("tr.sdt-row")
          .first()
          .evaluate((row) => {
            const [name, code] = [...row.children].map((cell) =>
              cell.getBoundingClientRect(),
            );
            return name && code ? Math.abs(name.right - code.left) : NaN;
          }),
      )
      .toBeLessThan(1);
    await region.evaluate((element) =>
      element.scrollTo({ left: 0, top: 300, behavior: "instant" }),
    );
    const links = page.getByRole("link", { name: /^Go/ });
    const top = () => region.evaluate((element) => element.scrollTop);
    await links.nth(10).focus();
    // Its row stands right under the header, so the next one is in full view too: how far the focus itself scrolls is
    // the engine's, and in WebKit it depends on whose scroll comes first, the engine's own to the middle or the table's
    let before = NaN;
    await expect(async () => {
      before = await links.nth(10).evaluate((link) => {
        const row = link.closest("tr") as HTMLElement;
        const pane = link.closest(".sdt-region") as HTMLElement;
        const head = pane.querySelector("thead") as HTMLElement;
        pane.scrollTo({
          top: row.offsetTop - head.offsetHeight - 10,
          behavior: "instant",
        });
        return pane.scrollTop;
      });
      await settled(page);
      expect(await top()).toBe(before);
    }).toPass();
    await page.keyboard.press(tabKey(browserName));
    await expect(links.nth(11)).toBeFocused();
    await settled(page);
    await expect.poll(top).toBe(before);
    // Back over the rows under the header: the control ends clear of it
    for (let press = 0; press < 8; press++)
      await page.keyboard.press(shiftTabKey(browserName));
    await expect(links.nth(3)).toBeFocused();
    await settled(page);
    await expect
      .poll(async () => {
        const head = await page.locator("thead").boundingBox();
        const link = await links.nth(3).boundingBox();
        return head && link ? link.y - (head.y + head.height) : NaN;
      })
      .toBeGreaterThanOrEqual(0);
  });

test("the pane under scale(1, 0.5): Tab to a control half below its end scrolls down just until it is in view", async ({
  page,
  browserName,
}) => {
  await scaledPane(page, 1, 45);
  await page
    .locator("main")
    .evaluate((main: HTMLElement) =>
      main.style.setProperty("transform", "scale(1, 0.5)"),
    );
  await settled(page);
  const region = page.getByRole("region");
  const links = page.getByRole("link", { name: /^Go/ });
  // The link up to the pane's end, on the screen: nothing of it is hidden above 0
  const hidden = async (n: number) => {
    const own = await links.nth(n).boundingBox();
    const end = await region.evaluate(
      (element) =>
        element.getBoundingClientRect().top +
        (element.clientTop + element.clientHeight) / 2,
    );
    return own ? own.y + own.height - end : NaN;
  };
  await links.nth(3).focus();
  await settled(page);
  // Focus on the last link in full view, so the next is the one at the end
  let last = 3;
  while ((await hidden(last + 1)) <= 0) last++;
  await links.nth(last).focus();
  await settled(page);
  await region.evaluate(
    (element, y) => element.scrollBy({ top: y, behavior: "instant" }),
    2 * ((await hidden(last + 1)) - 3),
  );
  const before = await region.evaluate((element) => element.scrollTop);
  await page.keyboard.press(tabKey(browserName));
  await expect(links.nth(last + 1)).toBeFocused();
  await settled(page);
  await expect.poll(() => hidden(last + 1)).toBeLessThanOrEqual(0);
  // 3 px of the screen, the focus ring's reach and a rounding: not a row more
  const moved =
    (await region.evaluate((element) => element.scrollTop)) - before;
  expect(moved).toBeLessThan(24);
});

for (const scale of [0.5, 1.5])
  test(`the pane under scale(${scale}): Tab to a control half under the sticky columns scrolls sideways just until it is clear of them`, async ({
    page,
    browserName,
  }) => {
    await scaledPane(page, scale, 45);
    const region = page.getByRole("region");
    const link = page.getByRole("link", { name: /^Go/ }).nth(5);
    const code = page.locator("tr.sdt-row").nth(5).locator("td").nth(1);
    // How far the link's start is past the end of the sticky columns, on the screen
    const clear = async () => {
      const [own, sticky] = [
        await link.boundingBox(),
        await code.boundingBox(),
      ];
      return own && sticky ? own.x - (sticky.x + sticky.width) : NaN;
    };
    await page.getByRole("link", { name: /^Go/ }).nth(4).focus();
    await settled(page);
    const half = ((await link.boundingBox())?.width ?? NaN) / 2;
    const away = ((await clear()) + half) / scale;
    await region.evaluate(
      (element, x) => element.scrollBy({ left: x, behavior: "instant" }),
      away,
    );
    await expect
      .poll(async () => Math.abs((await clear()) + half))
      .toBeLessThan(1);
    await page.keyboard.press(tabKey(browserName));
    await expect(link).toBeFocused();
    // Its focus ring is clear too, which reaches a few px past the link
    await expect
      .poll(async () => {
        const at = await clear();
        return at >= 0 && at <= 8 * scale;
      })
      .toBe(true);
  });

test('a wide table inside an element with dir="rtl" in a left-to-right page, with stickyHeader="region": the region scrolls to each column, and the header sticks', async ({
  page,
}) => {
  await page.setViewportSize({ width: 800, height: 600 });
  await page.goto("/sticky.html?region&cols=30&rtlWrapper");
  await page
    .locator(".sdt")
    .evaluate((root: HTMLElement) =>
      root.style.setProperty("max-block-size", "400px"),
    );
  const region = page.getByRole("region");
  const seen = (name: string | RegExp, left: number) =>
    expect
      .poll(async () => {
        await region.evaluate(
          (element, x) =>
            element.scrollTo({ left: x, top: 300, behavior: "instant" }),
          left,
        );
        const box = await page
          .getByRole("columnheader", { name })
          .boundingBox();
        const around = await region.boundingBox();
        return (
          box !== null &&
          around !== null &&
          box.x >= around.x - 1 &&
          box.x + box.width <= around.x + around.width + 1 &&
          Math.abs(box.y - around.y) <= 1
        );
      })
      .toBe(true);
  await seen(/^Name/, 0);
  await seen("Column 30", -100000);
});
