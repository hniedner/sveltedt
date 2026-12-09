// The diff-coverage canary's source: the planted Vitest report leaves lines 5 and 9 uncovered; the planted browser
// figure ran `canary(true)` and `seen()`, so only line 5 stays uncovered once the browser figure is read
export const canary = (on: boolean): number => {
  if (on) return 1;
  return 0;
};

export const seen = (): number => {
  return 2;
};
