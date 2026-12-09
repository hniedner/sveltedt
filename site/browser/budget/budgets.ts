// PRD-P2's time figures in ms. The targets are the PRD's, confirmed once by the owner. The budgets are what TIME-01
// asserts, fixed by decision record 016 from CI's first measured runs (the median x 1.5, rounded up to 50 ms for mount
// and page swap, to 10 ms for a selection change). They change only through a recalibration record (PRD-P2), which
// TIME-02 asks for when the budget job's runner label, Chromium major or Svelte minor moves from CALIBRATED.
export const TARGETS = { mount: 500, swap: 200, select: 70 } as const;
export const BUDGETS: Record<keyof typeof TARGETS, number> = {
  mount: 100,
  swap: 200,
  select: 60,
};
// Where record 016 measured the budgets: the budget job's runs-on label, Chromium's major and Svelte's minor
export const CALIBRATED = {
  runsOn: "ubuntu-24.04",
  chromium: 159,
  svelte: "5.59",
};
