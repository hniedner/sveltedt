// A11Y-52 (spec/table.md): the component does not widen the page, on the full page (spec/site.md FULL-01) and the sort
// page, in the default view and the 320 view. Firefox lays a 1 by 1 hidden element out past the edge without counting
// it in the document's scrollWidth, so the boxes of the component's elements outside the region are read too.
import { expect, test, type Page } from "./fixture.ts";
import { open } from "./csp.ts";

const VIEWS = [
  { name: "the default view", use: { viewport: { width: 1280, height: 800 } } },
  {
    name: "the 320 view",
    use: { viewport: { width: 320, height: 256 }, deviceScaleFactor: 4 },
  },
];

// The document's widths, and the elements in the root but outside the region whose box reaches past clientWidth
const widths = (page: Page) =>
  page.evaluate(() => {
    const doc = document.documentElement;
    const root = document.querySelector(".sdt");
    const region = root?.querySelector('[role="region"]');
    const past = [...(root?.querySelectorAll("*") ?? [])]
      .filter((el) => !region?.contains(el))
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
  });

// The check of A11Y-52: no sideways scroll, and no element of the component past the viewport's end
const widened = (seen: Awaited<ReturnType<typeof widths>>) =>
  seen.scrollWidth > seen.clientWidth || seen.past.length > 0;

// @spec("A11Y-52")
test.describe("A11Y-52, the component does not widen the page", () => {
  for (const view of VIEWS)
    test.describe(view.name, () => {
      test.use(view.use);

      for (const address of ["/full.html", "/sort.html"])
        test(`${address}: the page's scrollWidth is its clientWidth, and nothing outside the region reaches past it`, async ({
          page,
        }) => {
          await open(page, address);
          await expect(page.locator("table tbody tr").first()).toBeVisible();
          expect(
            await page.evaluate(() => scrollX),
            "could not check: the page is scrolled sideways",
          ).toBe(0);
          const seen = await widths(page);
          expect(seen).toEqual({
            scrollWidth: seen.clientWidth,
            clientWidth: seen.clientWidth,
            past: [],
          });
          // The planted break: the live count back where the flow puts it, which the check must fail
          await page.locator('.sdt > [aria-live="polite"]').evaluate((el) => {
            for (const name of ["inset-inline-start", "inset-block-start"])
              (el as HTMLElement).style.setProperty(name, "auto", "important");
          });
          expect(
            widened(await widths(page)),
            "the planted break (the live count with no inset) passes, so the check cannot fail",
          ).toBe(true);
        });
    });
});
