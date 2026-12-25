// The cells guide's addresses from row data. No page, as for answer-options.spec.ts: Playwright's loader runs the
// consumer's module, which the consumer's own check types (CON-09).
import { expect, test } from "@playwright/test";

const { orderHref, webHref } = (await import(
  new URL("../../consumer/src/lib/links.ts", import.meta.url).href
)) as Record<"orderHref" | "webHref", (text: string) => string | undefined>;

test("orderHref links an id written as the orders' are, and no other", () => {
  expect(orderHref("o07")).toBe("/orders/o07");
  for (const id of ["", "..", ".", "o07/..", "o07\n", "\ud83d", "7", "O07"])
    expect(orderHref(id), JSON.stringify(id)).toBeUndefined();
});

test("webHref links an address of the web, and no other", () => {
  expect(webHref("https://example.org/a?b=c")).toBe(
    "https://example.org/a?b=c",
  );
  expect(webHref("HTTP://example.org")).toBe("http://example.org/");
  for (const address of [
    "javascript:alert(1)",
    " java\nscript:alert(1)",
    "JavaScript:alert(1)",
    "data:text/html,<script>alert(1)</script>",
    "vbscript:x",
    "file:///etc/hosts",
    "//example.org",
    "/orders/1",
    "",
  ])
    expect(webHref(address), JSON.stringify(address)).toBeUndefined();
});
