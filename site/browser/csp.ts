// What the browser specs share to read the policy's listener (spec conventions): the strict policy as the server
// sends it, the listener's list and the opening of a page that checks both.
import { expect, type Page } from "@playwright/test";

export const POLICY = "default-src 'self'; script-src 'self'; style-src 'self'";

// The strict policy under Trusted Types enforcement (POL-06): only the policy Svelte's client runtime creates
export const TRUSTED = `${POLICY}; require-trusted-types-for 'script'; trusted-types svelte-trusted-html`;

// Sets TRUSTED on each document response of the page from now on, in place of the server's policy
export const trusted = (page: Page) =>
  page.route("**/*", async (route) => {
    if (route.request().resourceType() !== "document") return route.continue();
    const response = await route.fetch();
    await route.fulfill({
      response,
      headers: { ...response.headers(), "content-security-policy": TRUSTED },
    });
  });

// The listener's list (spec conventions), or undefined when the page has none
export const listOf = (page: Page) =>
  page.evaluate(() => (window as Window & { __csp?: unknown[] }).__csp);

// Opens a page and checks, in order, that its answer carries the policy (the strict one unless named) and that the
// listener's list exists
export async function open(
  page: Page,
  path: string,
  policy = POLICY,
): Promise<void> {
  const answer = await page.goto(path);
  expect(answer?.headers()["content-security-policy"]).toBe(policy);
  expect(await listOf(page)).toEqual(expect.any(Array));
}
