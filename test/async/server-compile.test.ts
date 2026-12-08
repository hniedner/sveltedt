import { expect, it } from "vitest";

// No marker: test tooling. The async run's hydration rows (ROWS-04 in src/lib/rows.test.ts) pair an async client
// compile with an async server compile only while vitest.async.config.ts sets the flag test/server-html.ts reads; without
// it the server build falls back to the default compile and those rows would hydrate a pairing no adopter has
it("sets the flag that compiles the async run's server renders with experimental.async", () => {
  expect(process.env.SVELTEDT_ASYNC).toBe("1");
});
