// The release sweep (spec/site.md, section 10, SWEEP-01), in each engine of playwright.config.ts: every view the new
// page links, opened at its own address, raises no policy violation, logs no console error, fails no request and has
// no serious or critical axe violation.
import { expect, test } from "@playwright/test";
import { release } from "../src/release.ts";
import { listOf, open } from "./csp.ts";
import { axeClean, settled } from "./reads.ts";

// Each linked view once, with the text it shows
const views = new Map<string, string>();
for (const view of release.features.flatMap((feature) => feature.views)) {
  const known = views.get(view.href);
  if (known !== undefined && known !== view.shows)
    throw new Error(
      `could not check: ${view.href} is listed with "${known}" and "${view.shows}"`,
    );
  views.set(view.href, view.shows);
}

// The one console error a view logs on purpose, where the list links it: the connection page's onerror logging the
// planned rejection (CPAGE-06, which also reads it on the page itself)
const PLANNED: Readonly<Record<string, RegExp>> = {
  "/connection.html?fail": /^The first request fails on purpose/,
};

// @spec("SWEEP-01")
test.describe("SWEEP-01", () => {
  for (const [href, shows] of views) {
    test(`${href} raises no policy violation, console error, failed request or axe violation`, async ({
      page,
    }, testInfo) => {
      // An Error logged to the console reads "Error" in Firefox's message text, so its own message is read from it.
      // Firefox and WebKit log no console error for a failed request, so failed requests are counted apart
      const errors: Promise<string>[] = [];
      page.on("console", (message) => {
        if (message.type() === "error")
          errors.push(
            message
              .args()[0]
              ?.evaluate((arg) =>
                arg instanceof Error ? arg.message : String(arg),
              )
              .catch(() => `${message.text()} (argument unread)`) ??
              Promise.resolve(message.text()),
          );
      });
      page.on("pageerror", (error) =>
        errors.push(Promise.resolve(`uncaught: ${error.message}`)),
      );
      const failed: string[] = [];
      page.on("response", (answer) => {
        if (answer.status() >= 400)
          failed.push(`${answer.status()} ${answer.url()}`);
      });
      page.on("requestfailed", (request) =>
        failed.push(`${request.failure()?.errorText} ${request.url()}`),
      );
      await open(page, href);
      await expect(
        page
          .getByText(shows, { exact: true })
          .or(page.getByLabel(shows, { exact: true }))
          .filter({ visible: true })
          .first(),
      ).toBeVisible();
      // The pager page holds a pager and no table
      await axeClean(page, testInfo, undefined, ".sdt, .sdt-pager");
      // Read last, two frames after axe, so what the page raised while axe ran is counted too
      await settled(page);
      const list = await listOf(page);
      expect(list, `violations: ${JSON.stringify(list)}`).toEqual([]);
      expect(failed).toEqual([]);
      const logged = await Promise.all(errors);
      expect(errors, "a console error arrived during the read").toHaveLength(
        logged.length,
      );
      const planned = PLANNED[href];
      if (planned) {
        expect(logged).toHaveLength(1);
        expect(logged[0]).toMatch(planned);
      } else expect(logged).toEqual([]);
    });
  }
});
