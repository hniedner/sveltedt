# 019: The local source's memory, fixed from CI's first measured runs (PRD-P4)

**Superseded by 020, 023, then 024** for its figures: record 020 (`020-recalibration-svelte-5-60.md`) recalibrated this
tolerance for Svelte 5.60, record 023 (`023-recalibration-chromium-160.md`) for Chromium 160, and record 024
(`024-recalibration-chromium-161-svelte-5-61.md`) for Chromium 161 and Svelte 5.61; 024 sets the tolerance LOCAL-49
asserts. This record keeps the measurement and the counting rule; its figures below are history.

The tolerance LOCAL-49 of `spec/local.md` (section 9) asserts from this record on, how it was counted, and where it
was measured, which TIME-02 of `spec/table.md` holds the budget job to (#706). Measured on 2026-12-08 PST
(2026-12-09 UTC) in CI's `budget` job.

- **Where:** GitHub's `ubuntu-24.04` runner, image version 20261129.29.1 (each job log's "Set up job"), in
  Playwright's image `mcr.microsoft.com/playwright:v1.65.2-noble`, Chromium 159.0.8154.6, Svelte 5.59.2; the head of
  #706 (`d0b176b6`).
- **What is measured:** the page `site/budget-memory.html` holds the site's synthetic rows from its load and creates
  the local data source over them with all 16 fields as columns, with no table. After each of 17 steps (three sorts
  that add a column each, two filters, then twelve changes of sort and filters among those columns, four times round
  three states) the test forces a collection over the Chrome DevTools Protocol and reads the heap until two readings
  agree; the figure is `usedSize + backingStorageSize` of `Runtime.getHeapUsage`, since `usedSize` alone leaves out the
  Int32Arrays' storage. What the source adds at a step is that figure less the one read before the source existed.
  Five runs at 10,000 rows and five at 100,000; the growth per row G is the difference of the two medians over 90,000.
- **Counting rule,** fixed on 2026-12-08 before the figures it applies to: the PRD's formula at a step is
  4 x (columns sorted so far + 1) bytes per row, plus 4 bytes for each row that passes the filters, counted the same
  way. At least 3 separate runs of the whole CI workflow on that head, taken in order, none dropped; E is the largest
  of |G - formula| over steps 4 to 17 and of the cycle differences (a cycle state's G in the last cycle less in the
  first) over all attempts. The tolerance is E + 0.5, rounded up to a multiple of 0.5 bytes per row. A tolerance over
  2 stops the work: one more kept list of 4 bytes per row (LOCAL-50's planted faults) must stay clearly outside it.
- **Runs:** CI run 48245610940, attempts 1, 2 and 3, all green. Each attempt's figures were downloaded before the
  next. G per step in bytes per row; step 0 is the source as created, steps 4 and 5 add the Department and the Status
  filter, steps 6 to 17 are the four cycles. Up to step 3 no row is filtered out, so the positions are the order
  itself and G sits 4 under the formula's bound, as LOCAL-49 allows.

  | Step                          | Formula, B/row | G, attempt 1 | G, attempt 2 | G, attempt 3 | G - formula, extremes |
  | ----------------------------- | -------------- | ------------ | ------------ | ------------ | --------------------- |
  | 0 as created                  | 8.000          | 4.000        | 4.000        | 4.000        | -4.000 to -4.000      |
  | 1 Name                        | 12.000         | 8.001        | 8.001        | 8.001        | -3.999 to -3.999      |
  | 2 Name, Salary                | 16.000         | 12.010       | 12.017       | 12.018       | -3.990 to -3.982      |
  | 3 Name, Salary, Start         | 20.000         | 16.007       | 16.016       | 16.007       | -3.993 to -3.984      |
  | 4 + Department                | 18.005         | 18.011       | 18.012       | 18.012       | 0.006 to 0.006        |
  | 5 + Status                    | 17.333         | 17.340       | 17.340       | 17.340       | 0.006 to 0.006        |
  | 6 Salary desc, 3 departments  | 17.489         | 17.496       | 17.496       | 17.496       | 0.006 to 0.006        |
  | 7 Start, Name (sort alone)    | 17.489         | 17.497       | 17.497       | 17.497       | 0.007 to 0.008        |
  | 8 Name desc, both filters     | 17.333         | 17.341       | 17.341       | 17.341       | 0.007 to 0.007        |
  | 9 Salary desc, 3 departments  | 17.489         | 17.497       | 17.497       | 17.497       | 0.007 to 0.007        |
  | 10 Start, Name (sort alone)   | 17.489         | 17.490       | 17.490       | 17.490       | 0.000 to 0.001        |
  | 11 Name desc, both filters    | 17.333         | 17.334       | 17.334       | 17.334       | 0.000 to 0.001        |
  | 12 Salary desc, 3 departments | 17.489         | 17.490       | 17.490       | 17.490       | 0.000 to 0.001        |
  | 13 Start, Name (sort alone)   | 17.489         | 17.490       | 17.490       | 17.490       | 0.000 to 0.001        |
  | 14 Name desc, both filters    | 17.333         | 17.334       | 17.333       | 17.333       | 0.000 to 0.000        |
  | 15 Salary desc, 3 departments | 17.489         | 17.490       | 17.490       | 17.490       | 0.000 to 0.000        |
  | 16 Start, Name (sort alone)   | 17.489         | 17.490       | 17.490       | 17.490       | 0.000 to 0.000        |
  | 17 Name desc, both filters    | 17.333         | 17.333       | 17.333       | 17.333       | -0.000 to 0.000       |

  The cycle differences (a cycle state's G in the fourth cycle less in the first) were -0.006 to -0.008 in every
  attempt. E = 0.0077 bytes per row (steps 7 and 9 and the cycle differences); E + 0.5 rounded up to a multiple of 0.5
  is 1.0, so the tolerance, `MEMORY_TOLERANCE` in `site/browser/budget/budgets.ts`, is 1.0 bytes per row. The planted
  faults (LOCAL-50) were off the formula by 4.000 to 4.008 (an extra order) and 3.999 to 4.007 (a cached search
  column) at every step from 4, in every attempt: about 3 bytes per row outside the tolerance.

- **Published, asserted by no test** (the median of the three attempts; MB = 1,000,000 bytes):

  | Rows    | The rows' own heap | Their JSON | Cells     | Added by the source after step 17 |
  | ------- | ------------------ | ---------- | --------- | --------------------------------- |
  | 10,000  | 4.08 MB            | 3.24 MB    | 160,000   | 0.47 MB                           |
  | 100,000 | 40.06 MB           | 32.52 MB   | 1,600,000 | 2.03 MB                           |

  The first sort of a column at 100,000 rows allocated 8.6 MB (Name), 8.6 MB (Salary) and 12.3 MB (Start); at
  10,000 rows 2.1, 1.3 and 2.1 MB: the heap's sampled allocations during the sort, with every collected object
  counted, plus the Int32Arrays it created. That is an upper bound on the peak while ranking; ICU's memory outside the
  JavaScript heap is not counted, and no budget applies to it.

- **Recalibration (TIME-02):** the budget job runs on the label, Chromium major and Svelte minor that record 016 names
  and `CALIBRATED` in `site/browser/budget/budgets.ts` holds. A change to any of them turns TIME-02 red; the pull
  request that makes it measures this record's figures again by the counting rule above and records the old and new
  figures in a new record, which sets the tolerance. The tolerance is never edited outside such a record.
