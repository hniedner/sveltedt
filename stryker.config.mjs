// StrykerJS for the weekly mutation run (.github/workflows/mutation.yml, G8): every mutant of the library's code, in
// Stryker's own sandbox copy. The run gates nothing; the workflow files the survivors in one issue.
export default {
  testRunner: "vitest",
  plugins: ["@stryker-mutator/vitest-runner"],
  mutate: [
    "src/lib/**/*.ts",
    "src/lib/**/*.svelte",
    "!src/lib/**/*.test.ts",
    "!src/lib/**/*.test-d.ts",
  ],
  vitest: { configFile: "vitest.mutation.config.ts" },
  reporters: ["json", "clear-text"],
  jsonReporter: { fileName: "reports/mutation/mutation.json" },
  coverageAnalysis: "perTest",
  // A mutant's tests may run 1.5 times their unmutated time plus 30 s (Stryker's default adds 5 s): under the run's
  // load, slow component tests ran longer than the default allows and were counted as timeouts, which count as
  // detected and so hid survivors (#483, #566). A real infinite loop still ends as a timeout
  timeoutMS: 30000,
};
