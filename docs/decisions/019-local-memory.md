# 019: The local source's memory, fixed from CI's first measured runs (PRD-P4)

The tolerance LOCAL-49 of `spec/local.md` (section 9) asserts from this record on, how it was counted, and where it
was measured, which TIME-02 of `spec/table.md` holds the budget job to (#706). Measured on CALIBRATION-DATE in CI's
`budget` job.

- **Where:** GitHub's `ubuntu-24.04` runner, image version CALIBRATION-IMAGE (each job log's "Set up job"), in
  Playwright's image `mcr.microsoft.com/playwright:v1.65.2-noble`, Chromium 159.0.8154.6, Svelte 5.59.2; the head of
  #706 (CALIBRATION-HEAD).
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
  first) over all attempts. The tolerance is E + 0.5, rounded up to 0.5 bytes per row. A tolerance over 2 stops the
  work: one more kept list of 4 bytes per row (LOCAL-50's planted faults) must stay clearly outside it.
- **Runs:** CI run CALIBRATION-RUN, attempts 1, 2 and 3. Each attempt's figures were downloaded before the next.

  | Step | Formula, B/row | G, attempt 1 | G, attempt 2 | G, attempt 3 | Largest distance |
  | ---- | -------------- | ------------ | ------------ | ------------ | ---------------- |
  | 1-17 | CALIBRATION    | CALIBRATION  | CALIBRATION  | CALIBRATION  | CALIBRATION      |

  E = CALIBRATION bytes per row (E + 0.5, rounded up to 0.5, is CALIBRATION), so
  the tolerance, `MEMORY_TOLERANCE` in `site/browser/budget/budgets.ts`, is 1.0 bytes per row.

- **Published, asserted by no test** (the median of the three attempts):

  | Rows    | The rows' own heap | Their JSON  | Cells     | Added by the source after step 17 |
  | ------- | ------------------ | ----------- | --------- | --------------------------------- |
  | 10,000  | CALIBRATION MB     | CALIBRATION | 160,000   | CALIBRATION MB                    |
  | 100,000 | CALIBRATION MB     | CALIBRATION | 1,600,000 | CALIBRATION MB                    |

  The first sort of a column at 100,000 rows allocated CALIBRATION MB (name), CALIBRATION MB (salary) and
  CALIBRATION MB (start): the heap's sampled allocations during the sort, with every collected object counted, plus the
  Int32Arrays it created. That is an upper bound on the peak while ranking; ICU's memory outside the JavaScript heap is
  not counted, and no budget applies to it.

- **Recalibration (TIME-02):** the budget job runs on the label, Chromium major and Svelte minor that record 016 names
  and `CALIBRATED` in `site/browser/budget/budgets.ts` holds. A change to any of them turns TIME-02 red; the pull
  request that makes it measures this record's figures again by the counting rule above and records the old and new
  figures in a new record, which sets the tolerance. The tolerance is never edited outside such a record.
