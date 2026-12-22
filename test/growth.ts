// Whether `work` takes time linear in its size, shown by two sizes of the same call and not by one elapsed time against
// a bound a slow runner can pass or miss: the big size is four times the small one, a linear call takes about four
// times as long and a quadratic one about sixteen times. Timed by the processor time of this thread, not by the clock,
// which also counts the time a busy machine gives to others and made a linear call look slow. Each size is timed five
// times and the fastest taken. `slack` is the milliseconds the bound adds, for timer resolution.
const cpuMs = (): number => {
  const { user, system } = process.threadCpuUsage();
  return (user + system) / 1000;
};
export function takesLinearTime(
  work: (size: number) => void,
  big: number,
  slack = 50,
): { small: number; large: number; linear: boolean } {
  let [small, large] = [Infinity, Infinity];
  const time = (size: number): number => {
    const start = cpuMs();
    work(size);
    return cpuMs() - start;
  };
  // In turns, so a slow spell or a call not compiled yet does not fall on one size alone
  for (let run = 0; run < 5; run += 1) {
    small = Math.min(small, time(big / 4));
    large = Math.min(large, time(big));
  }
  return { small, large, linear: large <= small * 8 + slack };
}
