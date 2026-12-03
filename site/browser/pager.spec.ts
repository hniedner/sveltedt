// The pager statements about speed, focus and scroll that need a real engine (spec/table.md section 8), against
// site/pager.html: a test passes the consumer's steps through window.__pager and reads the emits from window.__pages
// and window.__sizes.
import { expect, test, type Page } from "@playwright/test";
import { alphaOf, settled } from "./reads.ts";

type PagerWindow = Window & {
  __pages: number[];
  __sizes: number[];
  __pager: { set(props: object): void };
};

const set = (page: Page, props: object) =>
  page.evaluate(
    (next) => (window as unknown as PagerWindow).__pager.set(next),
    props,
  );
const pages = (page: Page) =>
  page.evaluate(() => (window as unknown as PagerWindow).__pages);
const sizes = (page: Page) =>
  page.evaluate(() => (window as unknown as PagerWindow).__sizes);
const button = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true });
const nav = (page: Page) =>
  page.getByRole("navigation", { name: "Items pages" });

async function start(page: Page, props: object, query = ""): Promise<void> {
  await page.goto(`/pager.html${query}`);
  await set(page, props);
  await expect(nav(page)).toBeVisible();
}

// Focus the button, press Enter, and read exactly the given emits: the first matching read, then two frames, then a
// plain read again
async function enter(page: Page, name: string, emits: number[]): Promise<void> {
  await button(page, name).focus();
  await expect(button(page, name)).toBeFocused();
  await page.keyboard.press("Enter");
  await expect.poll(() => pages(page)).toEqual(emits);
  await settled(page);
  expect(await pages(page)).toEqual(emits);
}

// @spec("PAGE-03")
test("PAGE-03: the places of 2^53 - 1 pages show within one second of the mount", async ({
  page,
}) => {
  await page.goto("/pager.html?unmounted");
  await expect(nav(page)).toHaveCount(0);
  // Measured in the page, from the mount call until the last place is rendered and visible; a pager that visits every
  // page blocks the mount call itself, so the elapsed time includes it
  const elapsed = await page.evaluate(
    () =>
      new Promise<number>((done) => {
        const started = performance.now();
        (window as unknown as PagerWindow).__pager.set({
          offset: 0,
          limit: 1,
          total: Number.MAX_SAFE_INTEGER,
          mounted: true,
        });
        const check = () => {
          const last = document.querySelector(
            '[aria-label="Page 9,007,199,254,740,991"]',
          );
          const passed = performance.now() - started;
          if (last?.checkVisibility() || passed > 1000) done(passed);
          else requestAnimationFrame(check);
        };
        check();
      }),
  );
  expect(elapsed).toBeLessThanOrEqual(1000);
  await expect(button(page, "Page 9,007,199,254,740,991")).toHaveText(
    "9,007,199,254,740,991",
  );
});

// @spec("PAGE-21")
test.describe("PAGE-21, focus stays on the step button pressed with Enter", () => {
  const rows = [
    [30, "Next page", 40, false],
    [80, "Next page", 90, true],
    [30, "First page", 0, true],
    [90, "Next page", null, true],
  ] as const;
  for (const [before, name, after, disabled] of rows)
    test(`offset ${before}, Enter on ${name}`, async ({ page }) => {
      await start(page, { offset: before, limit: 10, total: 95 });
      await enter(page, name, after === null ? [] : [after]);
      if (after !== null) {
        await set(page, { offset: after });
        await expect(button(page, `Page ${after / 10 + 1}`)).toHaveAttribute(
          "aria-current",
          "page",
        );
      }
      await expect(button(page, name)).toBeFocused();
      await expect(button(page, name)).toHaveAttribute(
        "aria-disabled",
        String(disabled),
      );
    });
});

// @spec("PAGE-06")
test("PAGE-06: a focused page number keeps focus when a new offset moves it", async ({
  page,
}) => {
  await start(page, { offset: 30, limit: 10, total: 200 });
  const numbers = () => nav(page).getByRole("button", { name: /^Page / });
  await expect(numbers()).toHaveText(["1", "2", "3", "4", "5", "20"]);
  await expect(nav(page).getByText("…")).toHaveCount(1);
  const place = (name: string) =>
    button(page, name).evaluate((b) =>
      [...(b.parentElement?.children ?? [])].indexOf(b),
    );
  const before = await place("Page 5");
  await enter(page, "Page 5", [40]);
  await set(page, { offset: 40 });
  await expect(numbers()).toHaveText(["1", "4", "5", "6", "20"]);
  await expect(nav(page).getByText("…")).toHaveCount(2);
  expect(
    await place("Page 5"),
    "could not check: Page 5 did not move",
  ).not.toBe(before);
  await expect(button(page, "Page 5")).toBeFocused();
});

// @spec("PAGE-23")
test("PAGE-23: the page-size select keeps focus once the consumer passes the new limit and offset", async ({
  page,
}) => {
  await start(page, { offset: 50, limit: 25, total: 300, sizes: [10, 25, 50] });
  const select = page.getByRole("combobox", { name: "rows per page" });
  await select.focus();
  await expect(select).toBeFocused();
  await select.selectOption("50");
  await expect.poll(() => sizes(page)).toEqual([50]);
  await set(page, { limit: 50, offset: 0 });
  await expect(button(page, "Page 1")).toHaveAttribute("aria-current", "page");
  await expect(select).toBeFocused();
  await expect(select).toHaveValue("50");
});

// @spec("PAGE-24")
test.describe("PAGE-24, the page-size select's name is visible text", () => {
  for (const word of ["rows per page", "Zeilen"])
    test(`"${word}"`, async ({ page }) => {
      await start(page, {
        limit: 25,
        total: 300,
        sizes: [10, 25, 50],
        messages: word === "Zeilen" ? { sizeLabel: word } : {},
      });
      await expect(
        page.getByRole("combobox", { name: word, exact: true }),
      ).toBeVisible();
      // The label holds the text and the select; its own text node is read below
      const holder = nav(page).locator("label");
      await expect(holder).toHaveCount(1);
      const read = await holder.evaluate((element) => {
        const box = element.getBoundingClientRect();
        const pager = element.closest("nav")?.getBoundingClientRect();
        // The width of the label's own text, without the select it also holds
        const text = [...element.childNodes].find(
          (node) =>
            node.nodeType === Node.TEXT_NODE && node.textContent?.trim(),
        );
        const range = document.createRange();
        if (text) range.selectNodeContents(text);
        const style = getComputedStyle(element);
        const inside = (outer: DOMRect | undefined) =>
          outer !== undefined &&
          box.left >= outer.left &&
          box.right <= outer.right &&
          box.top >= outer.top &&
          box.bottom <= outer.bottom;
        return {
          text: text?.textContent?.trim(),
          inViewport: inside(new DOMRect(0, 0, innerWidth, innerHeight)),
          inPager: inside(pager),
          wideEnough: box.width >= range.getBoundingClientRect().width,
          textWidth: range.getBoundingClientRect().width,
          clip: style.clip,
          clipPath: style.clipPath,
          color: style.color,
        };
      });
      expect(read.text).toBe(word);
      expect(
        read.textWidth,
        "could not check: the text has no width",
      ).toBeGreaterThan(0);
      expect(read).toMatchObject({
        inViewport: true,
        inPager: true,
        wideEnough: true,
        clipPath: "none",
      });
      expect(["auto", ""]).toContain(read.clip);
      expect(alphaOf(read.color)).toBeGreaterThan(0);
    });
});

// @spec("PAGE-33")
test("PAGE-33: mounting the pager, a new offset and unmounting leave the window where it was", async ({
  page,
}) => {
  await page.goto("/pager.html?long");
  const where = () => page.evaluate(() => [scrollX, scrollY]);
  await page.evaluate(() => scrollTo(0, 1200));
  expect(await where(), "could not check: not at 1200").toEqual([0, 1200]);
  const steps: [object, () => Promise<void>][] = [
    [{ mounted: true }, () => expect(nav(page)).toBeAttached()],
    [
      { offset: 40 },
      () =>
        expect(button(page, "Page 5")).toHaveAttribute("aria-current", "page"),
    ],
    [{ mounted: false }, () => expect(nav(page)).toHaveCount(0)],
  ];
  for (const [step, took] of steps) {
    await set(page, step);
    await took();
    await settled(page);
    expect(await where()).toEqual([0, 1200]);
  }
});
