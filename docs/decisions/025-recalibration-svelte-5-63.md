# 025: The budgets and the memory tolerance, recalibrated for Svelte 5.63 (PRD-P2, PRD-P4)

Svelte moved from 5.61.1 to 5.63.0 (#1844), past one minor to the next, which turns TIME-02 red. The same pull request
moves Vite from 8.4.4 to 8.4.6 and Svelte's plugin for it from 7.3.3 to 7.4.0, which build the measured pages. This
record measures record 024's figures again by the counting rules of records 016, 017 and 019 and from now on sets what
TIME-01 and LOCAL-47 assert (the time budgets) and what LOCAL-49 asserts (the memory tolerance), and `CALIBRATED`. No
budget moves. Measured on 2026-12-30 PST in CI's `budget` job.

- **Where:** GitHub's `ubuntu-24.04` runner, image version 20261129.29.1 (each job log's "Set up job"), in Playwright's
  image `mcr.microsoft.com/playwright:v1.66.1-noble` (digest
  `sha256:6e51ecafc37cbc4a35e851b5610767561f89e7f0de7d2e91032b74a24f854199`), Chromium 161.0.8219.4, Svelte 5.63.0;
  the commit `1f48cb50` of #1844. Runner label, runner image and Chromium are record 024's.
- **Counting rules:** record 016's for TIME-01, record 017's for LOCAL-47 and record 019's for LOCAL-49, unchanged, as
  record 024 writes them out.
- **Runs:** CI run 52777072134, attempts 1, 2 and 3, one after the other, none dropped. In each, the one failure was
  TIME-02, which this record turns green, and every other test of the run passed. A run of an earlier commit of the
  pull request was cancelled when a review found a fault in that commit; its figures were not read.

## TIME-01 (PRD-P2), at 1000 rows

| Action           | Record 024 figure, budget | Run medians         | Figure | Spread | x 1.5 | Budget | Target |
| ---------------- | ------------------------- | ------------------- | ------ | ------ | ----- | ------ | ------ |
| mount            | 57.30, 100 ms             | 50.55, 51.90, 53.15 | 51.90  | 1.05   | 77.9  | 100 ms | 500 ms |
| page swap        | 97.10, 150 ms             | 82.50, 86.10, 87.60 | 86.10  | 1.06   | 129.1 | 150 ms | 200 ms |
| selection change | 41.05, 70 ms              | 39.50, 40.70, 43.90 | 40.70  | 1.11   | 61.1  | 70 ms  | 70 ms  |

## LOCAL-47 (PRD-P4), at 10,000 rows on the local reference page

| Action      | Record 024 figure, budget | Run medians            | Figure | Spread | x 1.5 | Budget | Target |
| ----------- | ------------------------- | ---------------------- | ------ | ------ | ----- | ------ | ------ |
| page change | 100.30, 150 ms            | 84.05, 87.65, 92.90    | 87.65  | 1.11   | 131.5 | 150 ms | 150 ms |
| new sort    | 162.40, 250 ms            | 143.55, 150.75, 161.50 | 150.75 | 1.13   | 226.1 | 250 ms | 500 ms |
| new filter  | 129.05, 200 ms            | 116.50, 120.45, 129.25 | 120.45 | 1.11   | 180.7 | 200 ms | 500 ms |

The page change's budget and target are the page-swap budget above, which PRD-P4 names.

- **Nothing stopped the work:** every budget is within its target, and the largest spread is 1.13. The slowest run
  medians have 1.88 (mount), 1.71 (page swap), 1.59 (selection change), 1.61 (page change), 1.55 (new sort) and 1.55
  (new filter) times headroom to their budgets.
- **What moved:** every figure is lower than record 024's, by 1 % (selection change) to 13 % (page change). The run of
  1.6.0 on `main` the evening before, still with Svelte 5.61.1, gave 53.3, 87.7, 39.6, 88.8, 161.0 and 130.1 ms. So
  the updates explain little of what the mount, the page swap and the page change gained. A new sort and a new filter
  took as long there as in record 024 and are 6 and 7 % faster here; one run on `main` is too few to say why.
- **Planted slowdowns:** each run's planted pages added busy work equal to the budgets; their medians were 150.35 to
  153.10, 233.10 to 237.55, 102.90 to 106.20, 232.95 to 241.55, 395.10 to 411.80 and 317.55 to 326.60 ms, each over its
  budget.
- **Published, asserted by no test** (the median of the three run medians): the frame that shows all 1000 rows came
  556.9 ms after a mount's start and 568.2 ms after a swap's (record 024: 558.8 and 587.6 ms); Chromium's Element Timing
  of the first new cell, 63.80 and 108.15 ms (record 024: 68.85 and 122.65 ms). At 100,000 rows (LOCAL-48), beyond the
  recommended size: a page change 86.10 ms (82.40 to 86.30), a new sort 344.15 ms (329.80 to 381.90) and a new filter
  168.30 ms (163.10 to 184.30); the guide `docs/guides/local-rows.md` publishes them. The new sort and the new filter are
  slower than in record 024 (291.70 and 150.65 ms), but not than 1.6.0's run on `main` (356.0 and 183.7 ms).
- **The job's time:** the `budget` job took 11 min 50 s, 12 min 20 s and 12 min 29 s in the three runs; its limit stays
  30 minutes.

## LOCAL-49 (PRD-P4), the local source's memory

Record 019's measurement and rule, as record 024 writes them out. The largest |G - formula| over steps 4 to 17 was 0.0084
in each of the three runs; the cycle differences were -0.0031, -0.0037 and -0.0008 in the first, -0.0025, -0.0032 and
-0.0008 in the second, and -0.0031, -0.0037 and -0.0014 in the third. E = 0.0084 bytes per row (record 024: 0.0124);
E + 0.5 rounded up to a multiple of 0.5 is 1.0, so
the tolerance, `MEMORY_TOLERANCE` in `site/browser/budget/budgets.ts`, is 1.0 bytes per row, as before. The planted
faults (LOCAL-50) were off the formula by 4.005 to 4.009 bytes per row at every step from 4, in every run: about 3 bytes
per row outside the tolerance.

- **Published, asserted by no test** (the median of the three runs; MB = 1,000,000 bytes): the rows' own heap is 4.14 MB
  at 10,000 rows and 40.63 MB at 100,000, their JSON 3.24 and 32.52 MB and the cells 160,000 and 1,600,000, all as in
  record 024; the source added 0.52 and 2.09 MB after step 17 (record 024: 0.49 and 2.05 MB).
- **The first sort of a text column now allocates more memory for a moment:** at 100,000 rows 53.4 MB (Name) and 69.5 MB
  (Start), at 10,000 rows 7.2 and 6.9 MB (record 024: 8.5 and 11.9, and 2.1 and 2.1 MB). The browser frees it afterwards,
  and the sort is not slower. The cause is Vite 8.4.6, measured on a developer's Mac at 100,000 rows: Svelte 5.63.0 with
  Vite 8.4.4 gives 9.8 and 12.5 MB, with Vite 8.4.6 53.4 and 69.5 MB, and Svelte 5.61.1 with Vite 8.4.6 53.5 and
  69.4 MB. In the code Vite 8.4.6 builds, the function that compares two texts is written into its one caller as a new
  function expression, which is probably what allocates at each comparison. The number column Salary allocates 10.4 MB at
  100,000 rows and 1.8 MB at 10,000 (record 024: 8.6 and 1.3 MB), as it did in 1.6.0's run on `main` with the older
  Svelte and Vite.

## Recalibration (TIME-02)

The budget job must run on the label, Chromium major and Svelte minor this record names (`CALIBRATED` in
`site/browser/budget/budgets.ts`: `ubuntu-24.04`, 161, 5.63), and `RECORD`, `LOCAL_RECORD` and `MEMORY_RECORD` there
name this record. A change to any of them turns TIME-02 red; the pull request that makes it measures again by the
counting rules above and records the old and new figures in a new record, which sets the budgets, the tolerance and
`CALIBRATED`. A budget or the tolerance is never edited outside such a record. Records 016, 017 and 019 keep the rules
and the reasoning (the owner's confirmation of the targets is record 016's); the figures of 024 and earlier are
history.
