// The gallery's daisyUI page against the site's own server (GAL-16 and GAL-17), in each
// engine of playwright.config.ts, in the light and the dark scheme. The source tabs' files are read from disk by the
// test.
import { basename } from "node:path";
import { test } from "@playwright/test";
import {
  expectTab,
  lookAxe,
  lookPairs,
  lookPairsChosen,
  lookPolicy,
  sourceTabs,
} from "./gallery-look.ts";

const DAISY = "/gallery/daisyui.html";

// @spec("GAL-16")
test.describe("GAL-16: the daisyUI page meets PRD-A1 in both schemes, with no policy violation", () => {
  for (const scheme of ["light", "dark"] as const)
    test.describe(`the ${scheme} scheme`, () => {
      test.use({ colorScheme: scheme });
      test("axe", ({ page }, testInfo) => lookAxe(page, testInfo, DAISY));
      test("each token pair at its ratio, and the body cells in the scheme's lightness", ({
        page,
      }) => lookPairs(page, DAISY, scheme));
      test("the policy", ({ page }) => lookPolicy(page, DAISY));
    });
  test("a light browser with Dark chosen: each token pair at its ratio, and the body cells dark", ({
    page,
  }) => lookPairsChosen(page, DAISY));
});

// @spec("GAL-17")
test.describe("GAL-17: each source tab holds exactly its file's text", () => {
  for (const [label, file] of sourceTabs("daisyui.css", "StaffExample.svelte"))
    test(`${label}: ${basename(file)}`, ({ page }) =>
      expectTab(page, DAISY, label, file));
});
