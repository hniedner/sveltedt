import { expect, it } from "vitest";
import { serverBody } from "../server-html.ts";

// No marker: test tooling. The async run's hydration rows (ROWS-04 in src/lib/rows.test.ts) pair an async client
// compile with an async server compile, which test/server-html.ts makes when vitest.async.config.ts sets its flag.
// test/async/AwaitParent.svelte compiles only with `experimental.async`: loaded through the helper's server build, it
// renders as far as the await it meets without being awaited (`await_invalid`); with a server compile that lacks the
// option the load fails to compile instead
it("compiles the async run's server renders with experimental.async", async () => {
  await expect(serverBody("async/AwaitParent.svelte")).rejects.toThrow(
    /await_invalid/,
  );
});
