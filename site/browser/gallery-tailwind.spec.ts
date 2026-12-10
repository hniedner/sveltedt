// The gallery's Tailwind 4 page against the site's own server (spec/site.md, section 14, GAL-12 and GAL-13), in each
// engine of playwright.config.ts, in the light and the dark scheme. The stylesheet is read from disk by the test.
import { join } from "node:path";
import { test } from "./fixture.ts";
import { expectStylesheetTab, lookRows } from "./gallery-look.ts";

const TAILWIND = "/gallery/tailwind.html";

// @spec("GAL-12")
test.describe("GAL-12: the Tailwind 4 page meets PRD-A1 in both schemes, with no policy violation", () => {
  lookRows(TAILWIND);
});

// @spec("GAL-13")
test("GAL-13: the Stylesheet tab holds exactly the text of tailwind.css", async ({
  page,
}) => {
  await expectStylesheetTab(
    page,
    TAILWIND,
    join(import.meta.dirname, "..", "gallery", "tailwind.css"),
  );
});
