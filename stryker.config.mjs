// StrykerJS for the weekly mutation run (.github/workflows/mutation.yml, G8): every mutant of the library's code, in
// Stryker's own sandbox copy. The run gates nothing; the workflow files the survivors in one issue.
export default {
  testRunner: "vitest",
  plugins: ["@stryker-mutator/vitest-runner"],
  mutate: ["src/lib/**/*.ts", "src/lib/**/*.svelte", "!src/lib/**/*.test.ts"],
  reporters: ["json", "clear-text"],
  jsonReporter: { fileName: "reports/mutation/mutation.json" },
  coverageAnalysis: "perTest",
};
