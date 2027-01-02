// The release sweep (SWEEP-01), in each engine of playwright.config.ts: every view the new
// page links and every earlier view of the site, opened at its own address, raises no policy violation, logs no
// console error, fails no request and has no serious or critical axe violation (none at all where a statement asks
// it).
import { expect, test } from "@playwright/test";
import { release } from "../src/release.ts";
import { listOf, open } from "./csp.ts";
import { axeClean, settled } from "./reads.ts";

// The site's views of earlier releases, with the text each shows: the release list holds only what is new since the
// last published release, so these stay swept here whatever the list links
const EARLIER: readonly { href: string; shows: string }[] = [
  { href: "/table.html?link", shows: "Open Item 25" },
  { href: "/table.html?cols=30", shows: "Column 30" },
  { href: "/connection.html", shows: "Order 07" },
  { href: "/local.html", shows: "Item 22" },
  { href: "/connection.html?fail", shows: "The data could not be loaded." },
  { href: "/sort.html", shows: "Sort" },
  { href: "/pager.html", shows: "Pager" },
  { href: "/table.html?status=loading", shows: "Loading data…" },
  { href: "/table.html?status=failed", shows: "The data could not be loaded." },
  { href: "/table.html?status=stopped", shows: "Loading stopped" },
  { href: "/table.html?rows=0", shows: "No data." },
  { href: "/table.html?rows=0&total=34", shows: "No rows on this page." },
  { href: "/slow.html", shows: "Loading data…" },
  { href: "/filters.html", shows: "Filters" },
  { href: "/filter-dialog.html", shows: "Filter dialog" },
  { href: "/filter-dialog.html?search", shows: "Search" },
  { href: "/filter-dialog.html?longoption", shows: "Filter dialog" },
  { href: "/panels.html", shows: "Advanced search" },
  { href: "/", shows: "Order 07" },
  { href: "/?tokens=dark", shows: "Order 07" },
  { href: "/?tokens=none", shows: "Order 07" },
  { href: "/host-none.html?controls", shows: "Reset table" },
  { href: "/host-bootstrap.html?controls", shows: "Reset table" },
  { href: "/host-none.html?controls&placeholder", shows: "Search" },
  { href: "/host-none.html?rowheader", shows: "Beta" },
  { href: "/table.html?rows=1000", shows: "Item 1000" },
  { href: "/select.html", shows: "Go Beta" },
  { href: "/?density=compact", shows: "Order 07" },
  { href: "/?tokens=dark&density=compact", shows: "Order 07" },
  {
    href: "/sticky.html?stickyHeader&stickyTop=48&bar",
    shows: "Go Row 200",
  },
  {
    href: "/sticky.html?stickyHeader&stickyTop=48&bar&cols=30&stickyCols=name,code",
    shows: "Column 30",
  },
  {
    href: "/sticky.html?stickyHeader&stickyTop=48&bar&cols=30&stickyCols=name,code&far",
    shows: "Go Row 200",
  },
  { href: "/full.html", shows: "Full page" },
  { href: "/full.html?orderColumn", shows: "Full page" },
  { href: "/full.html?pageSize=3", shows: "Full page" },
  { href: "/columns.html?footer", shows: "2 items" },
  { href: "/columns.html", shows: "Item 1" },
  { href: "/ranked.html", shows: "Match" },
  { href: "/ranked.html?semantic=off", shows: "Epsilon" },
  { href: "/columns.html?many=8", shows: "Extra 8" },
  { href: "/columns.html?many=20", shows: "Extra 20" },
  { href: "/select.html?refuse=r1", shows: "Go Beta" },
  { href: "/linked-local.html", shows: "Linked views, rows in the browser" },
  { href: "/linked-server.html", shows: "Linked views, rows from a server" },
  { href: "/row-into-view.html", shows: "A row brought into view" },
  // THEME-11's application-rule pages (PRD section 4.3: axe on every page of the site). Not swept: canary.html, which
  // raises a violation on purpose (POL-02), and the budget pages, which only measure (PRD-P2, P4)
  { href: "/host-none-app.html?app", shows: "Item 2" },
  { href: "/host-bootstrap-app.html?app", shows: "Item 2" },
  { href: "/host-none-app-first.html?mark", shows: "Item 2" },
];

// Each view once, those the release list links and the earlier ones, with the text it shows
const views = new Map<string, string>();
for (const view of [
  ...release.features.flatMap((feature) => feature.views),
  ...EARLIER,
]) {
  const known = views.get(view.href);
  if (known !== undefined && known !== view.shows)
    throw new Error(
      `could not check: ${view.href} is listed with "${known}" and "${view.shows}"`,
    );
  views.set(view.href, view.shows);
}

// The views whose statements ask no axe violation at all (CPAGE-06 and #208's note on the connection page)
const AXE_NONE = new Set(["/connection.html", "/connection.html?fail"]);
// The two views of 200 rows by 30 columns hold about 11,900 elements, 11 times the other sticky view: axe's run on them
// took 4.2 to 6.4 s locally in each engine (color-contrast and region about half each), and up to 22 s on the macOS
// WebKit runner, where the test reached the default 30 s limit (#956). Their limit is 60 s, twice that
const LARGE = new Set([
  "/sticky.html?stickyHeader&stickyTop=48&bar&cols=30&stickyCols=name,code",
  "/sticky.html?stickyHeader&stickyTop=48&bar&cols=30&stickyCols=name,code&far",
]);
// The one console error a view logs on purpose: the connection page's onerror logging the planned rejection (CPAGE-06)
const PLANNED: Readonly<Record<string, RegExp>> = {
  "/connection.html?fail": /^The first request fails on purpose/,
};
// A view these name that the sweep no longer opens would leave its stricter check unrun
for (const href of [...AXE_NONE, ...Object.keys(PLANNED), ...LARGE])
  if (!views.has(href))
    throw new Error(`could not check: the sweep opens no ${href}`);

// @spec("SWEEP-01")
test.describe("SWEEP-01", () => {
  for (const [href, shows] of views) {
    test(`${href} raises no policy violation, console error, failed request or axe violation`, async ({
      page,
    }, testInfo) => {
      if (LARGE.has(href)) test.setTimeout(60_000);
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
