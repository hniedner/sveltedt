import { svelte } from "@sveltejs/vite-plugin-svelte";
import { defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [svelte()],
  // Svelte resolves to its client build under jsdom, not its server build (decision 001)
  resolve: { conditions: ["browser"] },
  test: {
    environment: "jsdom",
    // The gate's own node:test files under scripts/ are not Vitest tests
    include: ["src/**/*.test.ts", "site/**/*.test.ts"],
    setupFiles: ["./test/vitest-setup.ts"],
    // A test without an assertion fails in local runs too; the gate forces the same flag (decision 001)
    expect: { requireAssertions: true },
    // PRD-G1: `vitest run --coverage` (the gate's test step) fails below 95 % of src/'s lines; a file no test imports
    // counts at 0 %. The summary is printed, the lcov report kept for a reader
    coverage: {
      provider: "v8",
      include: ["src/**/*.{ts,svelte}"],
      reporter: ["text-summary", "lcov"],
      reportsDirectory: "reports/test/coverage",
      thresholds: { lines: 95 },
    },
    // Type tests (`*.test-d.ts`) run under the strictest preset an adopter may use (exactOptionalPropertyTypes)
    typecheck: {
      enabled: true,
      include: ["test/**/*.test-d.ts"],
      tsconfig: "./tsconfig.types.json",
      // The package source is checked by svelte-check; here only the type tests, under the stricter preset
      ignoreSourceErrors: true,
    },
  },
});
