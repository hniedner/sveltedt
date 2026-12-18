// The gallery's plain CSS page against the site's own server (GAL-08 and GAL-09), in each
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

const PLAIN = "/gallery/plain.html";

// @spec("GAL-08")
test.describe("GAL-08: the plain CSS page meets PRD-A1 in both schemes, with no policy violation", () => {
  for (const scheme of ["light", "dark"] as const)
    test.describe(`the ${scheme} scheme`, () => {
      test.use({ colorScheme: scheme });
      test("axe", ({ page }, testInfo) => lookAxe(page, testInfo, PLAIN));
      test("each token pair at its ratio, and the body cells in the scheme's lightness", ({
        page,
      }) => lookPairs(page, PLAIN, scheme));
      test("the policy", ({ page }) => lookPolicy(page, PLAIN));
    });
  test("a light browser with Dark chosen: each token pair at its ratio, and the body cells dark", ({
    page,
  }) => lookPairsChosen(page, PLAIN));
});

// @spec("GAL-09")
test.describe("GAL-09: each source tab holds exactly its file's text", () => {
  for (const [label, file] of sourceTabs("plain.css", "StaffExample.svelte"))
    test(`${label}: ${basename(file)}`, ({ page }) =>
      expectTab(page, PLAIN, label, file));
});
