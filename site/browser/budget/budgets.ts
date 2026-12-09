// PRD-P2's time figures in ms. The targets are the PRD's, confirmed once by the owner. The budgets are what TIME-01
// asserts: the targets until a decision record fixes the budgets from the first measured CI runs (the median x 1.5,
// rounded up to 50 ms for mount and page swap, to 10 ms for a selection change), then that record's figures.
export const TARGETS = { mount: 500, swap: 200, select: 50 } as const;
export const BUDGETS: Record<keyof typeof TARGETS, number> = { ...TARGETS };
