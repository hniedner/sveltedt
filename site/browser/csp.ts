// What the browser specs share to read the policy's listener (spec conventions): the strict policy as the server
// sends it, the listener's list and the opening of a page that checks both.
import { expect, type Page } from "@playwright/test";
import { readOnce } from "./exempt.ts";
import { settled } from "./reads.ts";

export const POLICY = "default-src 'self'; script-src 'self'; style-src 'self'";

// The directives that enforce Trusted Types with only the policy Svelte's client runtime creates (POL-06, CON-57)
export const TRUSTED_DIRECTIVES =
  "require-trusted-types-for 'script'; trusted-types svelte-trusted-html";

// The strict policy under Trusted Types enforcement (POL-06)
export const TRUSTED = `${POLICY}; ${TRUSTED_DIRECTIVES}`;

// Adds `directives` to the policy of each document response of the page from now on, after the policy the server sent;
// a response with no policy goes through unchanged, which the page's own check of its header then reports
export const trusted = (page: Page, directives = TRUSTED_DIRECTIVES) =>
  page.route("**/*", async (route) => {
    if (route.request().resourceType() !== "document") return route.fallback();
    const response = await route.fetch();
    const sent = response.headers()["content-security-policy"];
    if (sent === undefined) return route.fulfill({ response });
    await route.fulfill({
      response,
      headers: {
        ...response.headers(),
        "content-security-policy": `${sent}; ${directives}`,
      },
    });
  });

// The listener's list (spec conventions), or undefined when the page has none
export const listOf = (page: Page) =>
  page.evaluate(() => (window as Window & { __csp?: unknown[] }).__csp);

// The strict policy's violation list is empty once the page has settled: read once, since a poll would pass at its
// first read and miss a violation that comes a frame later
export async function expectNoPolicyBreak(page: Page): Promise<void> {
  await settled(page);
  await expect(readOnce(() => listOf(page))).resolves.toEqual([]);
}

// Opens a page and checks, in order, that its answer carries the policy (the strict one unless named) and that the
// listener's list exists (polled, since the listener's script may run after goto resolves: it waits only for the list,
// whatever it holds; expectNoPolicyBreak checks it is empty)
export async function open(
  page: Page,
  path: string,
  policy = POLICY,
): Promise<void> {
  const answer = await page.goto(path);
  expect(answer?.headers()["content-security-policy"]).toBe(policy);
  await expect.poll(() => listOf(page)).toEqual(expect.any(Array));
}

// POL-05's rows, which POL-06 takes too: the page, what it shows once loaded (its POL-04 row), the step's button and
// what the page then shows
export const STEPS: {
  path: string;
  loaded: (page: Page) => Promise<void>;
  step: string;
  shown: (page: Page) => Promise<void>;
}[] = [
  {
    path: "/",
    loaded: (page) =>
      expect(
        page.getByRole("table").locator("tbody").getByRole("row"),
      ).toHaveCount(25),
    step: "Order",
    shown: async (page) => {
      await expect(
        page.getByRole("columnheader", { name: "Order" }),
      ).toHaveAttribute("aria-sort", "ascending");
      await expect(
        page.locator("tbody tr").first().getByRole("cell").first(),
      ).toHaveText("Order 01");
    },
  },
  {
    path: "/filter-dialog.html",
    loaded: (page) => expect(page.getByRole("region").first()).toBeVisible(),
    step: "Filter Name",
    // The field is drawn only while the dialog is open, so the read follows what opening drew
    shown: (page) =>
      expect(
        page
          .getByRole("dialog", { name: "Name filter", exact: true })
          .getByLabel("Filter Name text"),
      ).toBeVisible(),
  },
];
