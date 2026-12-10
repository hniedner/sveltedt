import { existsSync } from "node:fs";
import { svelte } from "@sveltejs/vite-plugin-svelte";
import { defineConfig } from "vitest/config";

// The unit run compiled with Svelte's `experimental.async` (#691): an adopter's own compiler options apply to this
// package's .svelte files, so a behaviour that must hold in both modes is run here as well. The gate's test step runs
// this config beside vitest.config.ts, with the same forced flags
// Files the default run runs too, for behaviour that must hold in both compiles. One that is renamed or gone stops the
// run here, so the async proof cannot drop out while the default run still counts the file as run
const BOTH = [
  "src/lib/focus-handoff.test.ts",
  "src/lib/rows.test.ts",
  "src/lib/connection/first-page.test.ts",
  "src/lib/connection/query.test.ts",
  "src/lib/local/source-query.test.ts",
];
for (const file of BOTH)
  if (!existsSync(new URL(file, import.meta.url)))
    throw new Error(`vitest.async.config.ts runs ${file}, which is not there`);

export default defineConfig({
  // The options of test/async/svelte.config.js written out, not loaded from it: Vitest's module cache keys on this
  // file's text (measured: an option dropped here compiles the components again), so no stale compile is served. A
  // drift in `experimental.async` fails either way: svelte-check refuses the fixtures' `await` without the nested
  // file's option, and test/async/pending-await.test.ts fails to compile its parent without this one
  plugins: [
    svelte({
      configFile: false,
      compilerOptions: { runes: true, experimental: { async: true } },
    }),
  ],
  // As in vitest.config.ts: the client build of Svelte under jsdom (decision 001)
  resolve: { conditions: ["browser"] },
  test: {
    environment: "jsdom",
    include: ["test/async/**/*.test.ts", ...BOTH],
    setupFiles: ["./test/vitest-setup.ts"],
    // test/server-html.ts compiles its server build with the same option when this is set
    env: { SVELTEDT_ASYNC: "1" },
    expect: { requireAssertions: true },
  },
});
