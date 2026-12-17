// The gallery's shadcn-svelte page against the site's own server (spec/site.md, section 14, GAL-14 and GAL-15), in each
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

const SHADCN = "/gallery/shadcn.html";

// @spec("GAL-14")
test.describe("GAL-14: the shadcn-svelte page meets PRD-A1 in both schemes, with no policy violation", () => {
  for (const scheme of ["light", "dark"] as const)
    test.describe(`the ${scheme} scheme`, () => {
      test.use({ colorScheme: scheme });
      test("axe", ({ page }, testInfo) => lookAxe(page, testInfo, SHADCN));
      test("each token pair at its ratio, and the body cells in the scheme's lightness", ({
        page,
      }) => lookPairs(page, SHADCN, scheme));
      test("the policy", ({ page }) => lookPolicy(page, SHADCN));
    });
  test("a light browser with Dark chosen: each token pair at its ratio, and the body cells dark", ({
    page,
  }) => lookPairsChosen(page, SHADCN));
});

// @spec("GAL-15")
test("GAL-15: the Stylesheet tab holds exactly the text of shadcn.css", async ({
  page,
}) => {
  await expectStylesheetTab(
    page,
    SHADCN,
    join(import.meta.dirname, "..", "gallery", "shadcn.css"),
  );
});
