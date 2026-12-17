import { defineConfig, mergeConfig } from "vitest/config";
import base from "./vitest.config.ts";

// The unit run of the weekly mutation run (stryker.config.mjs) without the type tests: they kill no mutant and only
// slow each mutant's run
export default mergeConfig(
  base,
  defineConfig({ test: { typecheck: { enabled: false } } }),
);
