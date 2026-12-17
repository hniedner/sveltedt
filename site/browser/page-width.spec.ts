// A11Y-52 (spec/table.md): the component does not widen the page, on the full page (spec/site.md FULL-01) and the sort
// page, and on the full page stopped (FULL-07), whose cell shows the stopped words; in the default view and the 320
// view; as served and as a right-to-left table in the left-to-right page. Firefox lays a 1 by 1 hidden element out past
// the edge without counting it in the document's scrollWidth, so the boxes are read too: of every element in the root
// outside the region, and of every visually hidden element wherever it is (the caption and the details column's header
// words sit in the region, positioned against a block outside it, so the region does not clip them).
import { expect, test, type Page } from "@playwright/test";
import { open } from "./csp.ts";
import { readOnce } from "./exempt.ts";
import { settled } from "./reads.ts";

const VIEWS = [
  { name: "the default view", use: { viewport: { width: 1280, height: 800 } } },
  {
    name: "the 320 view",
    use: { viewport: { width: 320, height: 256 }, deviceScaleFactor: 4 },
  },
];

// The pages, each with the element it must show before it is read
const PAGES = [
  { address: "/full.html", ready: "table tbody tr" },
  { address: "/sort.html", ready: "table tbody tr" },
  { address: "/full.html?status=stopped", ready: ".sdt-stopped" },
];

// The table's direction: as served, and right to left inside the left-to-right page (`dir="rtl"` on its `main`), where
// the inline start is the right edge. Each with the planted break that puts a hidden element 1 px past the right edge
const DIRECTIONS: {
  name: string;
  rtl: boolean;
  plant: Record<string, string>;
}[] = [
  {
    name: "left to right",
    rtl: false,
    plant: { "inset-inline-start": "auto", "inset-block-start": "auto" },
  },
  {
    name: "right to left in a left-to-right page",
    rtl: true,
    plant: { "margin-inline-start": "-1px" },
  },
];

// The visually hidden elements of the component
const HIDDEN = ".sdt-caption, .sdt-sr-only, .sdt-stopped, .sdt-skip";

// The document's widths, and the elements whose box reaches past clientWidth
const widths = (page: Page) =>
  page.evaluate((hidden) => {
    const doc = document.documentElement;
    const root = document.querySelector(".sdt");
    const region = root?.querySelector('[role="region"]');
    const past = [...(root?.querySelectorAll("*") ?? [])]
      .filter((el) => !region?.contains(el) || el.matches(hidden))
      .filter((el) => {
        const box = el.getBoundingClientRect();
        // Firefox puts a control at the end 0.00005 px past it (a float of its layout); a box past by a pixel is
        // one the page scrolls to
        return (
          (box.width > 0 || box.height > 0) && box.right > doc.clientWidth + 0.5
        );
      })
      .map((el) => `${el.tagName.toLowerCase()}.${el.className}`);
    return {
      scrollWidth: doc.scrollWidth,
      clientWidth: doc.clientWidth,
      past,
    };
  }, HIDDEN);

// The check of A11Y-52: no sideways scroll, and no element of the component past the viewport's end
const widened = (seen: Awaited<ReturnType<typeof widths>>) =>
  seen.scrollWidth > seen.clientWidth || seen.past.length > 0;

// Sets (or, with null values, removes) inline properties on the elements a selector finds
const plantOn = (
  page: Page,
  selector: string,
  props: Record<string, string | null>,
) =>
  page
    .locator(selector)
    .evaluateAll((els, next: Record<string, string | null>) => {
      for (const el of els)
        for (const [name, value] of Object.entries(next))
          if (value === null) (el as HTMLElement).style.removeProperty(name);
          else (el as HTMLElement).style.setProperty(name, value, "important");
    }, props);

// @spec("A11Y-52")
test.describe("A11Y-52, the component does not widen the page", () => {
  for (const view of VIEWS)
    test.describe(view.name, () => {
      test.use(view.use);

      for (const { address, ready } of PAGES)
        for (const direction of DIRECTIONS)
          test(`${address}, ${direction.name}: the page's scrollWidth is its clientWidth, and nothing reaches past it`, async ({
            page,
          }) => {
            await open(page, address);
            await expect(page.locator(ready).first()).toBeAttached();
            if (direction.rtl)
              await page.locator("main").evaluate((el) => {
                (el as HTMLElement).dir = "rtl";
              });
            await expect
              .poll(
                () => page.evaluate(() => scrollX),
                "could not check: the page is scrolled sideways",
              )
              .toBe(0);
            // Nothing may reach past the edge: read once after two frames, since a poll would pass at its first read
            await settled(page);
            const seen = await readOnce(() => widths(page));
            expect(seen).toEqual({
              scrollWidth: seen.clientWidth,
              clientWidth: seen.clientWidth,
              past: [],
            });
            // The planted breaks, each of which the check must fail: on the live count, then on the hidden skip link
            const undo = Object.fromEntries(
              Object.keys(direction.plant).map((name) => [name, null]),
            );
            for (const target of ['.sdt > [aria-live="polite"]', ".sdt-skip"]) {
              await plantOn(page, target, direction.plant);
              await expect
                .poll(
                  async () => widened(await widths(page)),
                  `the planted break on ${target} passes, so the check cannot fail`,
                )
                .toBe(true);
              await plantOn(page, target, undo);
            }
          });
    });
});
