# 023: The budgets and the memory tolerance, recalibrated for Chromium 160 (PRD-P2, PRD-P4)

**Superseded by 024** for its figures: record 024 (`024-recalibration-chromium-161-svelte-5-61.md`) recalibrated the
budgets and the tolerance for Chromium 161 and Svelte 5.61 and sets what TIME-01, LOCAL-47 and LOCAL-49 assert. This
record's figures are history.

Playwright moved from 1.65.2 to 1.66.0 (#1658), and with it the budget job's image and Chromium, from 159 to 160, a new
major, so TIME-02 of `spec/table.md` turned red and asked for the recalibration record 020 describes. This record
measures its figures again by the counting rules of records 016, 017 and 019 and from now on sets what TIME-01 and
LOCAL-47 assert (the time budgets) and what LOCAL-49 asserts (the memory tolerance), and `CALIBRATED`. Measured on
2026-12-17 PST (2026-12-18 UTC) in CI's `budget` job.

- **Where:** GitHub's `ubuntu-24.04` runner, image version 20261129.29.1 (each job log's "Set up job"), in Playwright's
  image `mcr.microsoft.com/playwright:v1.66.0-noble` (digest
  `sha256:34fd38488e4367bb217f88795119f8f07eb2822ee8684d7f24d3430945319bbe`), Chromium 160.0.8195.19, Svelte 5.60.2;
  the head of #1658 (`14357191`). Runner label, runner image and Svelte minor are record 020's; the image and Chromium
  moved.
- **Counting rules:** record 016's for TIME-01, record 017's for LOCAL-47 and record 019's for LOCAL-49, unchanged: at
  least 3 separate runs of the whole CI workflow on that head, taken in order, none dropped. A time figure is the
  median of the runs' medians (each of 30 runs), with the spread beside it (the highest run median over the lowest);
  its budget is the figure x 1.5, rounded up to 50 ms (mount, page swap, new sort, new filter) or 10 ms (selection
  change); a page change at 10,000 rows is held to the page-swap budget, which PRD-P4 names. A budget over its target,
  or a spread near the factor 1.5, stops the work and goes to the owner.
- **Runs:** CI run 50183023010, attempts 2, 3 and 4; in each, the one failure was TIME-02, which this record turns
  green, and every other test of the run passed. Each attempt's figures were downloaded before the next was started.
  Attempt 1 of the same run came first; its figures artifact was replaced when attempt 2 started, before a complete
  copy was kept, so it is not one of the three. Its medians, as the reviewer read them from that artifact before it
  went: mount 42.80, page swap 75.35, selection change 37.50, page change 80.50, new sort 126.00, new filter 103.60 ms;
  at 100,000 rows 80.80, 227.95 and 122.10 ms.

## TIME-01 (PRD-P2), at 1000 rows

| Action           | Record 020 figure, budget | Run medians         | Figure | Spread | x 1.5 | Budget | Target |
| ---------------- | ------------------------- | ------------------- | ------ | ------ | ----- | ------ | ------ |
| mount            | 67.20, 150 ms             | 60.80, 41.05, 50.60 | 50.60  | 1.48   | 75.9  | 100 ms | 500 ms |
| page swap        | 117.00, 200 ms            | 97.35, 75.70, 99.35 | 97.35  | 1.31   | 146.0 | 150 ms | 200 ms |
| selection change | 45.45, 70 ms              | 40.30, 36.75, 45.10 | 40.30  | 1.23   | 60.5  | 70 ms  | 70 ms  |

## LOCAL-47 (PRD-P4), at 10,000 rows on the local reference page

| Action      | Record 020 figure, budget | Run medians            | Figure | Spread | x 1.5 | Budget | Target |
| ----------- | ------------------------- | ---------------------- | ------ | ------ | ----- | ------ | ------ |
| page change | 112.15, 200 ms            | 98.30, 77.10, 108.20   | 98.30  | 1.40   | 147.5 | 150 ms | 150 ms |
| new sort    | 178.30, 300 ms            | 160.20, 120.25, 154.15 | 154.15 | 1.33   | 231.2 | 250 ms | 500 ms |
| new filter  | 153.35, 250 ms            | 127.50, 99.85, 127.25  | 127.25 | 1.27   | 190.9 | 200 ms | 500 ms |

The page change's budget and target are the page-swap budget above, which PRD-P4 names.

- **The spread, the owner's decision:** the mount's spread is 1.48 and the page change's 1.40, near the factor 1.5 at
  which the rules stop the work (record 020's spreads were 1.11 at most). The work stopped and went to the owner, who
  chose on 2026-12-17, in his words: "Accept as measured (Recommended)". The budgets are the rules' figures from these
  three runs. The slowest run medians have 1.64 (mount), 1.51 (page swap), 1.55 (selection change), 1.39 (page change),
  1.56 (new sort) and 1.57 (new filter) times headroom to their budgets; no budget is over its target. A slower runner
  shows as a TIME-01 or LOCAL-47 failure with its figures in the job summary; it is met by a new record, never by a
  quiet edit.
- **What moved:** every figure fell: the mount by 25 %, the page swap by 17 %, a selection change by 11 %, a page change
  by 12 %, a new sort by 14 % and a new filter by 17 %. Budgets fell to mount 100 ms, page swap and page change 150 ms,
  new sort 250 ms and new filter 200 ms; the selection change's stays 70 ms. Chromium 160 and the image moved together,
  and the attempts differ by as much as the fall (record 020 measured one code at 1.56 across attempts), so the cause is
  not attributed.
- **Planted slowdowns:** each run's planted pages added busy work equal to record 020's budgets, which these runs
  still asserted (150, 200, 70, 200, 300 and 250 ms); their medians were 192.80 to 209.80, 274.75 to 298.45, 98.35 to
  106.90, 279.05 to 309.35, 419.45 to 458.05 and 351.25 to 380.45 ms, each over the budget this record sets. From now on
  the planted work is this record's budget (TIME-01, LOCAL-47).
- **Published, asserted by no test** (the median of the three run medians): the frame that shows all 1000 rows came
  577.1 ms after a mount's start and 589.7 ms after a swap's (record 020: 704.1 and 726.2 ms); Chromium's Element Timing
  of the first new cell, 61.4 and 122.9 ms (record 020: 79.1 and 143.9 ms). At 100,000 rows (LOCAL-48), beyond the
  recommended size: a page change 97.90 ms (78.40 to 104.80), a new sort 274.60 ms (216.95 to 300.80) and a new filter
  153.85 ms (116.75 to 161.00); the guide `docs/guides/local-rows.md` publishes them.
- **The job's time:** the `budget` job took 13 min 1 s, 10 min 0 s and 12 min 4 s in the three attempts; its limit
  stays 30 minutes, which ends a hung job and no slow one.

## LOCAL-49 (PRD-P4), the local source's memory

Record 019's measurement and rule: G is the growth per row between 10,000 and 100,000 rows after each step, in bytes
per row; E is the largest of |G - formula| over steps 4 to 17 and of the cycle differences over all attempts; the
tolerance is E + 0.5, rounded up to a multiple of 0.5 bytes per row, and a tolerance over 2 stops the work.

The largest |G - formula| over steps 4 to 17 was 0.0085 (attempt 2) and 0.0083 (attempts 3 and 4); the cycle differences
(a cycle state's G in the fourth cycle less in the first) were -0.0126, -0.0133 and -0.0004 in attempt 2 and -0.0126,
-0.0135 and -0.0004 in attempts 3 and 4. E = 0.0135 bytes per row (record 020: 0.0123); E + 0.5 rounded up to a multiple
of 0.5 is 1.0, so the tolerance, `MEMORY_TOLERANCE` in `site/browser/budget/budgets.ts`, is 1.0 bytes per row, as
before. The planted faults (LOCAL-50) were off the formula by 3.991 to 4.008 bytes per row at every step from 4, in
every attempt: about 3 bytes per row outside the tolerance. Attempt 1's G (as the reviewer read it from its artifact)
lies within 0.012 of attempt 4's at every step.

- **Published, asserted by no test** (the median of the three attempts; MB = 1,000,000 bytes): the rows' own heap,
  their JSON and the cells are record 019's (4.08 and 40.06 MB, 3.24 and 32.52 MB, 160,000 and 1,600,000); the source
  added 0.49 MB at 10,000 rows and 2.05 MB at 100,000 after step 17 (record 020: 0.47 and 2.03 MB). The first sort of a
  column at 100,000 rows allocated 8.5 MB (Name), 8.6 MB (Salary) and 12.6 MB (Start); at 10,000 rows 2.0, 1.3 and
  2.1 MB.

## Recalibration (TIME-02)

The budget job must run on the label, Chromium major and Svelte minor this record names (`CALIBRATED` in
`site/browser/budget/budgets.ts`: `ubuntu-24.04`, 160, 5.60), and `RECORD`, `LOCAL_RECORD` and `MEMORY_RECORD` there
name this record. A change to any of them turns TIME-02 red; the pull request that makes it measures again by the
counting rules above and records the old and new figures in a new record, which sets the budgets, the tolerance and
`CALIBRATED`. A budget or the tolerance is never edited outside such a record. Records 016, 017 and 019 keep the rules
and the reasoning (the owner's confirmation of the targets is record 016's); the figures of 020 and earlier are
history.
