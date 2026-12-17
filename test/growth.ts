// Whether `work` takes time linear in its size, shown by two sizes of the same call and not by one elapsed time against
// a bound a slow runner can pass or miss: the big size is four times the small one, a linear call takes about four
// times as long and a quadratic one about sixteen times. Each size is timed five times and the fastest taken, so a
// stall of the runner in one call does not count. `slack` is the milliseconds the bound adds, for timer resolution.
export function takesLinearTime(
  work: (size: number) => void,
  big: number,
  slack = 50,
): { small: number; large: number; linear: boolean } {
  const best = (size: number): number => {
    let fastest = Infinity;
    for (let run = 0; run < 5; run += 1) {
      const start = performance.now();
      work(size);
      fastest = Math.min(fastest, performance.now() - start);
    }
    return fastest;
  };
  const small = best(big / 4);
  const large = best(big);
  return { small, large, linear: large <= small * 8 + slack };
}
