import { configDefaults, defineConfig, mergeConfig } from "vitest/config";
import base from "./vitest.config.ts";

// The unit run of the mutation run (stryker.config.mjs) without the type tests: they kill no mutant and only
// slow each mutant's run. Nor the measured bound of `maxTime`: 15 s for each mutant, and Stryker's own code in the library
// changes what it measures; max-time.test.ts holds the same steps by a clock of its own
export default mergeConfig(
  base,
  defineConfig({
    test: {
      typecheck: { enabled: false },
      exclude: [
        ...configDefaults.exclude,
        "src/lib/local/max-time-bound.test.ts",
      ],
    },
  }),
);
