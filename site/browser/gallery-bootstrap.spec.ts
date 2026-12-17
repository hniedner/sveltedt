// The gallery's Bootstrap 5.3 page against the site's own server (spec/site.md, section 14, GAL-18 and GAL-19), in each
// engine of playwright.config.ts, in the light and the dark scheme. The stylesheet is read from disk by the test.
import { join } from "node:path";
import { test } from "@playwright/test";
import {
  expectStylesheetTab,
  lookAxe,
  lookPairs,
  lookPairsChosen,
  lookPolicy,
} from "./gallery-look.ts";

const BOOTSTRAP = "/gallery/bootstrap.html";

// @spec("GAL-18")
test.describe("GAL-18: the Bootstrap 5.3 page meets PRD-A1 in both schemes, with no policy violation", () => {
  for (const scheme of ["light", "dark"] as const)
    test.describe(`the ${scheme} scheme`, () => {
      test.use({ colorScheme: scheme });
      test("axe", ({ page }, testInfo) => lookAxe(page, testInfo, BOOTSTRAP));
      test("each token pair at its ratio, and the body cells in the scheme's lightness", ({
        page,
      }) => lookPairs(page, BOOTSTRAP, scheme));
      test("the policy", ({ page }) => lookPolicy(page, BOOTSTRAP));
    });
  test("a light browser with Dark chosen: each token pair at its ratio, and the body cells dark", ({
    page,
  }) => lookPairsChosen(page, BOOTSTRAP));
});

// @spec("GAL-19")
test("GAL-19: the Stylesheet tab holds exactly the text of bootstrap.css", async ({
  page,
}) => {
  await expectStylesheetTab(
    page,
    BOOTSTRAP,
    join(import.meta.dirname, "..", "gallery", "bootstrap.css"),
  );
});
