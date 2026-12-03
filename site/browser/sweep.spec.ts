// The release sweep (spec/site.md, section 10, SWEEP-01), in each engine of playwright.config.ts: every view the new
// page links, opened at its own address, raises no policy violation, logs no console error and has no serious or
// critical axe violation (none at all where a statement asks it).
import { expect, test } from "@playwright/test";
import { release } from "../src/release.ts";
import { listOf, open } from "./csp.ts";
import { axeClean } from "./reads.ts";

// Each linked view once, with the text it shows (a view linked by two features shows the same text in both)
const views = new Map(
  release.features.flatMap((feature) =>
    feature.views.map((view) => [view.href, view.shows] as const),
  ),
);

// The views whose statements ask no axe violation at all (CPAGE-06 and #208's note on the connection page)
const AXE_NONE = new Set(["/connection.html", "/connection.html?fail"]);
// The one console error a view logs on purpose: the connection page's onerror logging the planned rejection (CPAGE-06)
const PLANNED: Readonly<Record<string, RegExp>> = {
  "/connection.html?fail": /The first request fails on purpose/,
};

// @spec("SWEEP-01")
test.describe("SWEEP-01", () => {
  for (const [href, shows] of views) {
    test(`${href} raises no policy violation, console error or axe violation`, async ({
      page,
    }, testInfo) => {
      // An Error logged to the console reads "Error" in Firefox's message text, so its own message is read from it
      const errors: Promise<string>[] = [];
      page.on("console", (message) => {
        if (message.type() === "error")
          errors.push(
            message
              .args()[0]
              ?.evaluate((arg) =>
                arg instanceof Error ? arg.message : String(arg),
              )
              .catch(() => message.text()) ?? Promise.resolve(message.text()),
          );
      });
      page.on("pageerror", (error) =>
        errors.push(Promise.resolve(`uncaught: ${error.message}`)),
      );
      await open(page, href);
      await expect(
        page
          .getByText(shows, { exact: true })
          .or(page.getByLabel(shows, { exact: true }))
          .filter({ visible: true })
          .first(),
      ).toBeVisible();
      const list = await listOf(page);
      expect(list, `violations: ${JSON.stringify(list)}`).toEqual([]);
      // The pager page holds a pager and no table
      const results = await axeClean(
        page,
        testInfo,
        undefined,
        ".sdt, .sdt-pager",
      );
      if (AXE_NONE.has(href))
        expect(results.violations.map((v) => `${v.id} (${v.impact})`)).toEqual(
          [],
        );
      const logged = await Promise.all(errors);
      const planned = PLANNED[href];
      if (planned) {
        expect(logged).toHaveLength(1);
        expect(logged[0]).toMatch(planned);
      } else expect(logged).toEqual([]);
    });
  }
});
