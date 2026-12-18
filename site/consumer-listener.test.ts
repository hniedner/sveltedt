import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

// The consumer project's policy listener is "the same bytes" as the site's (spec/package.md, conventions): the site's
// POL-02 proves that file able to see a violation, so a copy that differs by a byte is a listener nothing proves. Each
// of the three apps holds its own copy under static/
describe("the consumer's listener", () => {
  const site = readFileSync("site/public/csp-listener.js", "utf8");
  it.each([
    "consumer/static/csp-listener.js",
    "consumer/plain/static/csp-listener.js",
    "consumer/bootstrap/static/csp-listener.js",
  ])("%s is the site's listener, byte for byte", (path) => {
    expect(
      site.length,
      "could not check: the site's listener is empty",
    ).toBeGreaterThan(0);
    expect(readFileSync(path, "utf8") === site).toBe(true);
  });
});
