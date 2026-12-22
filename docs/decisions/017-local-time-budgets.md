# 017: The local source's time budgets at 10,000 rows, fixed from CI's measured runs (PRD-P4)

**Superseded by 020, 023, then 024** for its figures: record 020 (`020-recalibration-svelte-5-60.md`) recalibrated these
budgets for Svelte 5.60, record 023 (`023-recalibration-chromium-160.md`) for Chromium 160, and record 024
(`024-recalibration-chromium-161-svelte-5-61.md`) for Chromium 161 and Svelte 5.61; 024 sets the budgets LOCAL-47
asserts. This record keeps the reasoning; its figures below are history.

The budgets LOCAL-47 of `spec/local.md` (section 8) asserts from this record on, how they were counted, and where they
were measured, which TIME-02 of `spec/table.md` holds the budget job to (#705). Measured on 2026-12-08 PST
(2026-12-09 UTC) in CI's `budget` job, on the local reference page `site/budget-local.html`: 10,000 rows of the site's
seeded dataset, its 16 columns, pages of 1000 rows, the shipped stylesheet and the example token set.

- **Where:** GitHub's `ubuntu-24.04` runner, image version 20261129.29.1 (each job log's "Set up job"), in Playwright's
  image `mcr.microsoft.com/playwright:v1.65.2-noble` (digest
  `sha256:d25b33f3d4d72b7cdc149823ebe8ced8df5d9cd2ceb543cfc92e1bfac071d2e5`), Chromium 159.0.8154.6, Svelte 5.59.2;
  the head of #705 (`a30e78bb`), as record 016 measured TIME-01.
- **Counting rule,** record 016's, fixed on 2026-12-08 before the figures it applies to (posted on #705): at least 3
  separate runs of the whole CI workflow on that head, taken in order, none dropped; each action's figure is the median
  of the runs' medians (each of 30 runs), with the spread, the lowest and highest run median, beside it; the budget of
  a new sort and of a new filter is that figure x 1.5, rounded up to 50 ms. A page change has no budget of its own:
  PRD-P4 holds it to P2's page-swap budget (record 016). A budget over its target, or a spread near the factor 1.5,
  stops the work and goes to the owner.
- **Runs:** CI run 48233466715, attempts 1, 2 and 3, all green. Each attempt's figures were downloaded before the next.

  | Action      | Run medians, ms        | Figure | Spread                  | x 1.5 | Budget | Target |
  | ----------- | ---------------------- | ------ | ----------------------- | ----- | ------ | ------ |
  | page change | 92.30, 122.60, 126.10  | 122.60 | 92.30 to 126.10 (1.37)  | 183.9 | 200 ms | 200 ms |
  | new sort    | 138.20, 155.10, 191.95 | 155.10 | 138.20 to 191.95 (1.39) | 232.7 | 250 ms | 500 ms |
  | new filter  | 111.60, 127.90, 139.65 | 127.90 | 111.60 to 139.65 (1.25) | 191.9 | 200 ms | 500 ms |

  The page change's budget and target are P2's page-swap budget (record 016), which PRD-P4 names.

- **The edge:** each budget is under its target, and no spread reaches 1.5. The third attempt was slower across the
  whole job, P2's own actions too (mount 44.60, 40.40 and 64.10 ms; page swap 94.60, 114.60 and 126.10 ms), so the
  spread is the runner's, not the local source's. The highest run medians have 1.59 (page change), 1.30 (new sort) and
  1.43 (new filter) times headroom to their budgets. A slower runner shows as a LOCAL-47 failure with its figures in
  the job summary; it is met by a new record, never by a quiet edit.
- **Published, asserted by no test** (LOCAL-48; the median of the three run medians): at 100,000 rows, beyond the
  recommended size, a page change 114.75 ms (99.55 to 129.40), a new sort 240.65 ms (235.55 to 344.75) and a new filter
  135.40 ms (126.35 to 169.50); the guide `docs/guides/local-rows.md` publishes them. The planted runs at 10,000 rows
  (busy work equal to the budget then asserted, 200, 500 and 500 ms) had medians of 296.75 to 330.90, 641.15 to 689.85
  and 606.50 to 639.55 ms, each over its budget; with the budgets above, the planted work is the budget (LOCAL-47).
- **The job's time:** the `budget` job, with TIME-01's and LOCAL-47's tests and LOCAL-48's, took 9.5, 10.1 and 12.1
  minutes in the three attempts; its limit stays 30 minutes, which ends a hung job and no slow one.
- **Recalibration (TIME-02):** as record 016: the budget job must run on the label, Chromium major and Svelte minor
  this record names (`CALIBRATED` in `site/browser/budget/budgets.ts`, shared with record 016). A change to any of
  them turns TIME-02 red; the pull request that makes it measures again by the counting rule above and records the old
  and new figures in new records, which set the budgets and `CALIBRATED`. A budget is never edited outside such a
  record.
- **The target:** 500 ms for a new sort and a new filter is PRD-P4's, confirmed by the owner (INP's "needs
  improvement" upper bound, as PRD-P2 uses for mount).
