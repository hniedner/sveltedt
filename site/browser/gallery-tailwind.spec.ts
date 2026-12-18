// The gallery's Tailwind 4 page against the site's own server (GAL-12 and GAL-13), in each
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

const TAILWIND = "/gallery/tailwind.html";

// @spec("GAL-12")
test.describe("GAL-12: the Tailwind 4 page meets PRD-A1 in both schemes, with no policy violation", () => {
  for (const scheme of ["light", "dark"] as const)
    test.describe(`the ${scheme} scheme`, () => {
      test.use({ colorScheme: scheme });
      test("axe", ({ page }, testInfo) => lookAxe(page, testInfo, TAILWIND));
      test("each token pair at its ratio, and the body cells in the scheme's lightness", ({
        page,
      }) => lookPairs(page, TAILWIND, scheme));
      test("the policy", ({ page }) => lookPolicy(page, TAILWIND));
    });
  test("a light browser with Dark chosen: each token pair at its ratio, and the body cells dark", ({
    page,
  }) => lookPairsChosen(page, TAILWIND));
});

// @spec("GAL-13")
test.describe("GAL-13: each source tab holds exactly its file's text", () => {
  for (const [label, file] of sourceTabs(
    "tailwind.css",
    "TailwindExample.svelte",
  ))
    test(`${label}: ${basename(file)}`, ({ page }) =>
      expectTab(page, TAILWIND, label, file));
});
