// The gallery's shadcn-svelte page against the site's own server (GAL-14 and GAL-15), in each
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
test.describe("GAL-15: each source tab holds exactly its file's text", () => {
  for (const [label, file] of sourceTabs("shadcn.css", "StaffExample.svelte"))
    test(`${label}: ${basename(file)}`, ({ page }) =>
      expectTab(page, SHADCN, label, file));
});
