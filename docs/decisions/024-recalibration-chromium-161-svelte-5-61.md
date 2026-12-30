# 024: The budgets and the memory tolerance, recalibrated for Chromium 161 and Svelte 5.61 (PRD-P2, PRD-P4)

**Superseded** for its figures: the newest recalibration, record 025 (`025-recalibration-svelte-5-63.md`, Svelte 5.63 on
Chromium 161), sets what TIME-01, LOCAL-47 and LOCAL-49 assert. This record's figures are history; its counting rules
hold.

Playwright moved from 1.66.0 to 1.66.1 (#1752), and with it the budget job's image and Chromium, from 160 to 161, a new
major; the same pull request moves Svelte from 5.60.2 to 5.61.1, a new minor. Each turns TIME-02 red, and one record
answers both. This record measures record 023's figures again by the counting rules of records 016, 017 and 019 and from
now on sets what TIME-01 and LOCAL-47 assert (the time budgets) and what LOCAL-49 asserts (the memory tolerance), and
`CALIBRATED`. No budget moves. Measured on 2026-12-22 PST in CI's `budget` job.

- **Where:** GitHub's `ubuntu-24.04` runner, image version 20261129.29.1 (each job log's "Set up job"), in Playwright's
  image `mcr.microsoft.com/playwright:v1.66.1-noble` (digest
  `sha256:6e51ecafc37cbc4a35e851b5610767561f89e7f0de7d2e91032b74a24f854199`), Chromium 161.0.8219.4, Svelte 5.61.1;
  the head of #1752 (`b34ec348`). Runner label and runner image are record 023's.
- **Counting rules:** record 016's for TIME-01, record 017's for LOCAL-47 and record 019's for LOCAL-49, unchanged: at
  least 3 separate runs of the whole CI workflow on that head, taken in order, none dropped. A time figure is the
  median of the runs' medians (each of 30 runs), with the spread beside it (the highest run median over the lowest);
  its budget is the figure x 1.5, rounded up to 50 ms (mount, page swap, new sort, new filter) or 10 ms (selection
  change); a page change at 10,000 rows is held to the page-swap budget, which PRD-P4 names. A budget over its target,
  or a spread near the factor 1.5, stops the work and goes to the owner.
- **Runs:** CI run 51089201462, attempts 1 and 2, and CI run 51098765661 (the same commit, on the draft #1754, opened
  for this measurement only). The third run overlapped the second in time, each job on a runner of its own. In each, the
  one failure was TIME-02, which this record turns green, and every other test of the run passed.

## TIME-01 (PRD-P2), at 1000 rows

| Action           | Record 023 figure, budget | Run medians          | Figure | Spread | x 1.5 | Budget | Target |
| ---------------- | ------------------------- | -------------------- | ------ | ------ | ----- | ------ | ------ |
| mount            | 50.60, 100 ms             | 57.30, 58.25, 43.35  | 57.30  | 1.34   | 85.9  | 100 ms | 500 ms |
| page swap        | 97.35, 150 ms             | 97.10, 103.90, 74.30 | 97.10  | 1.40   | 145.7 | 150 ms | 200 ms |
| selection change | 40.30, 70 ms              | 41.05, 41.30, 36.90  | 41.05  | 1.12   | 61.6  | 70 ms  | 70 ms  |

## LOCAL-47 (PRD-P4), at 10,000 rows on the local reference page

| Action      | Record 023 figure, budget | Run medians            | Figure | Spread | x 1.5 | Budget | Target |
| ----------- | ------------------------- | ---------------------- | ------ | ------ | ----- | ------ | ------ |
| page change | 98.30, 150 ms             | 100.30, 101.55, 77.95  | 100.30 | 1.30   | 150.4 | 150 ms | 150 ms |
| new sort    | 154.15, 250 ms            | 162.40, 163.95, 124.25 | 162.40 | 1.32   | 243.6 | 250 ms | 500 ms |
| new filter  | 127.25, 200 ms            | 129.05, 130.10, 102.85 | 129.05 | 1.26   | 193.6 | 200 ms | 500 ms |

The page change's budget and target are the page-swap budget above, which PRD-P4 names.

- **The owner's decision:** the page swap's spread is 1.40, near the factor 1.5 at which the rules stop the work, and
  the page change's figure x 1.5 is 150.4 ms, 0.4 ms over the page-swap budget it is held to. The work stopped and went
  to the owner, who on 2026-12-22 was asked to accept the figures as measured, with every speed and memory limit staying
  as it is, and answered: "accepted". The third run was the fastest at every action. The slowest run medians have 1.72
  (mount), 1.44 (page swap), 1.69 (selection change), 1.48 (page change), 1.52 (new sort) and 1.54 (new filter) times
  headroom to their budgets.
- **What moved:** the mount's figure rose by 13 %, a new sort's by 5 %, and the others by 2 % or less; the page swap's
  fell by 0.3 %. The runs differ among themselves by more than that, so no change is attributed to Chromium or Svelte.
- **Planted slowdowns:** each run's planted pages added busy work equal to record 023's budgets, which this record
  keeps (100, 150, 70, 150, 250 and 200 ms); their medians were 144.70 to 158.10, 227.50 to 252.35, 99.40 to 103.85,
  229.55 to 249.90, 378.00 to 418.05 and 308.15 to 333.25 ms, each over its budget.
- **Published, asserted by no test** (the median of the three run medians): the frame that shows all 1000 rows came
  558.8 ms after a mount's start and 587.6 ms after a swap's (record 023: 577.1 and 589.7 ms); Chromium's Element Timing
  of the first new cell, 68.85 and 122.65 ms (record 023: 61.4 and 122.9 ms). At 100,000 rows (LOCAL-48), beyond the
  recommended size: a page change 99.30 ms (79.30 to 104.80), a new sort 291.70 ms (231.65 to 303.60) and a new filter
  150.65 ms (121.85 to 159.75); the guide `docs/guides/local-rows.md` publishes them.
- **The job's time:** the `budget` job took 12 min 21 s, 12 min 39 s and 10 min 10 s in the three runs; its limit stays
  30 minutes.

## LOCAL-49 (PRD-P4), the local source's memory

Record 019's measurement and rule: G is the growth per row between 10,000 and 100,000 rows after each step, in bytes
per row; E is the largest of |G - formula| over steps 4 to 17 and of the cycle differences over all runs; the
tolerance is E + 0.5, rounded up to a multiple of 0.5 bytes per row, and a tolerance over 2 stops the work.

The largest |G - formula| over steps 4 to 17 was 0.0065, 0.0065 and 0.0083 in the three runs; the cycle differences (a
cycle state's G in the fourth cycle less in the first) were -0.0111, -0.0119 and -0.0004 in the first, -0.0111, -0.0120
and -0.0006 in the second, and -0.0116, -0.0124 and -0.0015 in the third. E = 0.0124 bytes per row (record 023: 0.0135);
E + 0.5 rounded up to a multiple of 0.5 is 1.0, so
the tolerance, `MEMORY_TOLERANCE` in `site/browser/budget/budgets.ts`, is 1.0 bytes per row, as before. The planted
faults (LOCAL-50) were off the formula by 3.993 to 4.008 bytes per row at every step from 4, in every run: about 3 bytes
per row outside the tolerance.

- **Published, asserted by no test** (the median of the three runs; MB = 1,000,000 bytes): the rows' own heap is 4.14 MB
  at 10,000 rows and 40.63 MB at 100,000 (record 023: 4.08 and 40.06 MB); their JSON (3.24 and 32.52 MB) and the cells
  (160,000 and 1,600,000) are record 019's; the source added 0.49 and 2.05 MB after step 17, as in record 023. The first
  sort of a column at 100,000 rows allocated 8.5 MB (Name), 8.6 MB (Salary) and 11.9 MB (Start); at 10,000 rows 2.1, 1.3
  and 2.1 MB.

## Recalibration (TIME-02)

The budget job must run on the label, Chromium major and Svelte minor this record names (`CALIBRATED` in
`site/browser/budget/budgets.ts`: `ubuntu-24.04`, 161, 5.61), and `RECORD`, `LOCAL_RECORD` and `MEMORY_RECORD` there
name this record. A change to any of them turns TIME-02 red; the pull request that makes it measures again by the
counting rules above and records the old and new figures in a new record, which sets the budgets, the tolerance and
`CALIBRATED`. A budget or the tolerance is never edited outside such a record. Records 016, 017 and 019 keep the rules
and the reasoning (the owner's confirmation of the targets is record 016's); the figures of 023 and earlier are
history.
