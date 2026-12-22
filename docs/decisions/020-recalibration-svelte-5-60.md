# 020: The budgets and the memory tolerance, recalibrated for Svelte 5.60 (PRD-P2, PRD-P4)

**Superseded by 023, then 024** for its figures: record 023 (`023-recalibration-chromium-160.md`) recalibrated the
budgets and the tolerance for Chromium 160, and record 024 (`024-recalibration-chromium-161-svelte-5-61.md`) for
Chromium 161 and Svelte 5.61; 024 sets what TIME-01, LOCAL-47 and LOCAL-49 assert. This record's figures are history.

The Svelte the site is built with moved from 5.59.2 to 5.60.0 (#741), a new minor, so TIME-02 of `spec/table.md` turned
red and asked for the recalibration records 016, 017 and 019 describe. This record measures their figures again by their
counting rules and from now on sets what TIME-01 and LOCAL-47 assert (the time budgets) and what LOCAL-49 asserts (the
memory tolerance), and `CALIBRATED`. Measured on 2026-12-09 PST (2026-12-09 UTC) in CI's `budget` job.

- **Where:** GitHub's `ubuntu-24.04` runner, image version 20261129.29.1 (each job log's "Set up job"), in Playwright's
  image `mcr.microsoft.com/playwright:v1.65.2-noble` (digest
  `sha256:d25b33f3d4d72b7cdc149823ebe8ced8df5d9cd2ceb543cfc92e1bfac071d2e5`), Chromium 159.0.8154.6, Svelte 5.60.0;
  the head of #741 (`f41747c3`) after main was merged in, with the sticky parts of 0.11.0 (#745), so the table that
  ships is the table measured. Runner, image and Chromium are those of records 016, 017 and 019; only Svelte moved.
- **Counting rules:** record 016's for TIME-01, record 017's for LOCAL-47 and record 019's for LOCAL-49, unchanged: at
  least 3 separate runs of the whole CI workflow on that head, taken in order, none dropped. A time figure is the
  median of the runs' medians (each of 30 runs), with the spread beside it (the highest run median over the lowest);
  its budget is the figure x 1.5, rounded up to 50 ms (mount, page swap, new sort, new filter) or 10 ms (selection
  change); a page change at 10,000 rows is held to the page-swap budget, which PRD-P4 names. A budget over its target,
  or a spread near the factor 1.5, stops the work and goes to the owner.
- **Runs:** CI run 48416243864, attempts 1, 2 and 3; in each, the one failure was TIME-02, which this record turns
  green, and every other test of the run passed. Each attempt's figures were downloaded before the next.

## TIME-01 (PRD-P2), at 1000 rows

| Action           | Record 016 figure, budget | Run medians            | Figure | Spread | x 1.5 | Budget | Target |
| ---------------- | ------------------------- | ---------------------- | ------ | ------ | ----- | ------ | ------ |
| mount            | 45.05, 100 ms             | 67.20, 68.60, 64.50    | 67.20  | 1.06   | 100.8 | 150 ms | 500 ms |
| page swap        | 110.45, 200 ms            | 111.05, 117.00, 123.65 | 117.00 | 1.11   | 175.5 | 200 ms | 200 ms |
| selection change | 39.60, 60 ms              | 44.15, 45.45, 47.80    | 45.45  | 1.08   | 68.2  | 70 ms  | 70 ms  |

## LOCAL-47 (PRD-P4), at 10,000 rows on the local reference page

| Action      | Record 017 figure, budget | Run medians            | Figure | Spread | x 1.5 | Budget | Target |
| ----------- | ------------------------- | ---------------------- | ------ | ------ | ----- | ------ | ------ |
| page change | 122.60, 200 ms            | 107.10, 112.15, 112.25 | 112.15 | 1.05   | 168.2 | 200 ms | 200 ms |
| new sort    | 155.10, 250 ms            | 175.55, 185.65, 178.30 | 178.30 | 1.06   | 267.5 | 300 ms | 500 ms |
| new filter  | 127.90, 200 ms            | 144.45, 153.35, 160.10 | 153.35 | 1.11   | 230.0 | 250 ms | 500 ms |

The page change's budget and target are the page-swap budget above, which PRD-P4 names.

- **The edges:** no budget is over its target and no spread passes 1.11. Two budgets equal their targets: the page
  swap (and with it the page change), as in record 016, and now the selection change, whose figure x 1.5 (68.2) rounds
  up to its target of 70 ms. The slowest run medians have 1.62 (page swap), 1.46 (selection change) and 1.78 (page
  change) times headroom to their budgets. A slower runner shows as a TIME-01 or LOCAL-47 failure with its figures in
  the job summary; it is met by a new record, never by a quiet edit.
- **What moved:** the mount's figure rose by half (45.05 to 67.20 ms), a selection change's and a new sort's by 15 % and
  a new filter's by 20 %, and the frame that shows all 1000 rows by about a third (below); the page swap rose by 6 % and
  the page change fell by 9 %. Budgets rose to mount 150 ms, selection change 70 ms, new sort 300 ms and new filter
  250 ms, each within its target.
- **Its cause is not attributed.** Two other states of the code were measured on the same day in the same `budget`
  job; record 016 gives the fourth. The medians, in ms, one row per attempt (all rows: the frame that shows all 1000
  rows after the action's start):

  | Code, Svelte                 | Run, head                | Mount | All rows | Page swap | All rows |
  | ---------------------------- | ------------------------ | ----- | -------- | --------- | -------- |
  | before sticky, 5.59.2        | record 016 (median of 3) | 45.05 | 519.5    | 110.45    | 542.4    |
  | before sticky, 5.60.0        | 48401094308, `0a323181`  | 42.90 | 463.9    | 80.90     | 498.8    |
  |                              |                          | 49.65 | 569.0    | 103.25    | 622.3    |
  |                              |                          | 66.90 | 706.7    | 114.80    | 735.0    |
  | sticky, 5.59.2               | 48415905298, `97c054e7`  | 51.60 | 569.8    | 100.40    | 560.9    |
  | sticky, 5.60.0 (this record) | 48416243864, `f41747c3`  | 67.20 | 681.4    | 111.05    | 705.6    |
  |                              |                          | 68.60 | 717.9    | 117.00    | 726.2    |
  |                              |                          | 64.50 | 704.1    | 123.65    | 759.6    |

  The same code, before sticky on Svelte 5.60.0, ranged from 42.90 to 66.90 ms for a mount across its three attempts
  (1.56), while the three calibration attempts lay within 1.06 of each other: attempts differ by as much as the rise
  itself, so a single attempt can neither calibrate a budget nor attribute a change, and this record uses three. The
  one consistent signal is that all three attempts of sticky on Svelte 5.60.0 sat at the top of that range or above
  it: mount 64.50 to 68.60 ms against 42.90 to 66.90, the all-rows frame after a mount 681.4 to 717.9 ms against 463.9
  to 706.7, and after a swap 705.6 to 759.6 ms against 498.8 to 735.0; a later rise is compared against them.

- **Planted slowdowns:** each run's planted pages added busy work equal to record 016's and 017's budgets, which these
  runs still asserted (100, 200, 60, 200, 250 and 200 ms); their medians were 166.60 to 171.15, 313.05 to 323.50,
  94.80 to 101.05, 308.20 to 318.15, 434.30 to 447.50 and 343.75 to 356.00 ms, each over the budget this record sets.
  From now on the planted work is this record's budget (TIME-01, LOCAL-47).
- **Published, asserted by no test** (the median of the three run medians): the frame that shows all 1000 rows came
  704.1 ms after a mount's start and 726.2 ms after a swap's (record 016: 519.5 and 542.4 ms); Chromium's Element
  Timing of the first new cell, 79.1 and 143.9 ms (record 016: 55.5 and 129.8 ms). At 100,000 rows (LOCAL-48), beyond
  the recommended size: a page change 119.80 ms (115.90 to 125.75), a new sort 337.15 ms (336.50 to 354.40) and a new
  filter 176.85 ms (173.25 to 182.30); the guide `docs/guides/local-rows.md` publishes them.
- **The job's time:** the `budget` job took 13 min 11 s, 13 min 21 s and 13 min 41 s in the three attempts; its
  limit stays 30 minutes, which ends a hung job and no slow one.

## LOCAL-49 (PRD-P4), the local source's memory

Record 019's measurement and rule: G is the growth per row between 10,000 and 100,000 rows after each step, in bytes
per row; E is the largest of |G - formula| over steps 4 to 17 and of the cycle differences over all attempts; the
tolerance is E + 0.5, rounded up to a multiple of 0.5 bytes per row, and a tolerance over 2 stops the work.

| Step                          | Formula, B/row | G, attempt 1 | G, attempt 2 | G, attempt 3 | G - formula, extremes |
| ----------------------------- | -------------- | ------------ | ------------ | ------------ | --------------------- |
| 0 as created                  | 8.000          | 4.000        | 4.000        | 4.000        | -4.000 to -4.000      |
| 1 Name                        | 12.000         | 8.001        | 8.001        | 8.001        | -3.999 to -3.999      |
| 2 Name, Salary                | 16.000         | 12.017       | 12.017       | 12.018       | -3.983 to -3.982      |
| 3 Name, Salary, Start         | 20.000         | 16.016       | 16.007       | 16.007       | -3.993 to -3.984      |
| 4 + Department                | 18.005         | 18.012       | 18.012       | 18.012       | 0.006 to 0.006        |
| 5 + Status                    | 17.333         | 17.340       | 17.340       | 17.340       | 0.006 to 0.006        |
| 6 Salary desc, 3 departments  | 17.489         | 17.496       | 17.496       | 17.496       | 0.007 to 0.007        |
| 7 Start, Name (sort alone)    | 17.489         | 17.497       | 17.497       | 17.497       | 0.008 to 0.008        |
| 8 Name desc, both filters     | 17.333         | 17.340       | 17.340       | 17.340       | 0.007 to 0.007        |
| 9 Salary desc, 3 departments  | 17.489         | 17.496       | 17.496       | 17.496       | 0.007 to 0.007        |
| 10 Start, Name (sort alone)   | 17.489         | 17.485       | 17.485       | 17.485       | -0.004 to -0.004      |
| 11 Name desc, both filters    | 17.333         | 17.329       | 17.329       | 17.329       | -0.004 to -0.004      |
| 12 Salary desc, 3 departments | 17.489         | 17.485       | 17.485       | 17.485       | -0.004 to -0.004      |
| 13 Start, Name (sort alone)   | 17.489         | 17.485       | 17.485       | 17.485       | -0.004 to -0.004      |
| 14 Name desc, both filters    | 17.333         | 17.329       | 17.329       | 17.329       | -0.004 to -0.004      |
| 15 Salary desc, 3 departments | 17.489         | 17.485       | 17.485       | 17.485       | -0.004 to -0.004      |
| 16 Start, Name (sort alone)   | 17.489         | 17.485       | 17.485       | 17.485       | -0.004 to -0.004      |
| 17 Name desc, both filters    | 17.333         | 17.340       | 17.340       | 17.340       | 0.006 to 0.006        |

The cycle differences (a cycle state's G in the fourth cycle less in the first) were -0.0115, -0.0123 and -0.0004 in
every attempt. E = 0.0123 bytes per row (record 019: 0.0077); E + 0.5 rounded up to a multiple of 0.5 is 1.0, so
the tolerance, `MEMORY_TOLERANCE` in `site/browser/budget/budgets.ts`, is 1.0 bytes per row, as before. The planted
faults (LOCAL-50) were off the formula by 3.996 to 4.008 bytes per row at every step from 4, in every attempt: about
3 bytes per row outside the tolerance.

- **Published, asserted by no test** (the median of the three attempts; MB = 1,000,000 bytes): the rows' own heap,
  their JSON and the cells are record 019's (4.08 and 40.06 MB, 3.24 and 32.52 MB, 160,000 and 1,600,000); the source
  added 0.47 MB at 10,000 rows and 2.03 MB at 100,000 after step 17, as before. The first sort of a column at 100,000
  rows allocated 8.5 MB (Name), 8.6 MB (Salary) and 12.3 MB (Start); at 10,000 rows 2.1, 1.3 and 2.1 MB.

## Recalibration (TIME-02)

The budget job must run on the label, Chromium major and Svelte minor this record names (`CALIBRATED` in
`site/browser/budget/budgets.ts`: `ubuntu-24.04`, 159, 5.60), and `RECORD`, `LOCAL_RECORD` and `MEMORY_RECORD` there
name this record. A change to any of them turns TIME-02 red; the pull request that makes it measures again by the
counting rules above and records the old and new figures in a new record, which sets the budgets, the tolerance and
`CALIBRATED`. A budget or the tolerance is never edited outside such a record. Records 016, 017 and 019 keep the rules
and the reasoning (the owner's confirmation of the targets is record 016's); their figures are history.
