# 016: The time budgets, fixed from CI's first measured runs (PRD-P2)

**Superseded by 020, 023, then 024** for its figures: record 020 (`020-recalibration-svelte-5-60.md`) recalibrated these
budgets for Svelte 5.60, record 023 (`023-recalibration-chromium-160.md`) for Chromium 160, and record 024
(`024-recalibration-chromium-161-svelte-5-61.md`) for Chromium 161 and Svelte 5.61; 024 sets the budgets TIME-01
asserts. This record keeps the counting rule, the recalibration rule and the owner's confirmation of the targets; its
figures below are history.

The budgets TIME-01 of `spec/table.md` (section 21) asserts from this record on, how they were counted, and where they
were measured, which TIME-02 holds the budget job to (#606). Measured on 2026-12-08 PST (2026-12-09 UTC) in CI's
`budget` job.

- **Where:** GitHub's `ubuntu-24.04` runner, image version 20261129.29.1 (each job log's "Set up job"), in Playwright's
  image `mcr.microsoft.com/playwright:v1.65.2-noble` (digest
  `sha256:d25b33f3d4d72b7cdc149823ebe8ced8df5d9cd2ceb543cfc92e1bfac071d2e5`), Chromium 159.0.8154.6, Svelte 5.59.2;
  the head of #707 (`ac58f17b`), with a first part of 100 rows (#709).
- **Counting rule,** fixed on 2026-12-08 before the figures it applies to (posted on #606): at least 3 separate runs of
  the whole CI workflow on that head, taken in order, none dropped; each action's figure is the median of the runs'
  medians (each of 30 runs), with the spread, the lowest and highest run median, beside it; the budget is that figure
  x 1.5, rounded up to 50 ms (mount, page swap) or 10 ms (selection change). A budget over its target, or a spread near
  the factor 1.5, stops the work and goes to the owner.
- **Runs:** CI run 48212312156, attempts 1, 2 and 3, all green. Each attempt's figures were downloaded before the next.

  | Action           | Run medians, ms       | Figure | Spread                 | x 1.5 | Budget | Target |
  | ---------------- | --------------------- | ------ | ---------------------- | ----- | ------ | ------ |
  | mount            | 45.05, 51.00, 40.90   | 45.05  | 40.90 to 51.00 (1.25)  | 67.6  | 100 ms | 500 ms |
  | page swap        | 96.40, 121.90, 110.45 | 110.45 | 96.40 to 121.90 (1.26) | 165.7 | 200 ms | 200 ms |
  | selection change | 35.35, 42.10, 39.60   | 39.60  | 35.35 to 42.10 (1.19)  | 59.4  | 60 ms  | 70 ms  |

- **The edge:** the page swap's budget equals its target, 200 ms; the rule stops only a budget over its target, so it
  stands. The slowest of the three swap medians, 121.90 ms, has 1.64 times headroom to it. A swap median over 200 ms
  fails TIME-01, and no budget may rise over its target without the owner. Before #709 (a first part of 250) the one
  measured run gave a swap median of 198.0 ms, whose budget, 300 ms, was over the target (#709).
- **Published, asserted by no test** (the median of the three run medians): the frame that shows all 1000 rows came
  519.5 ms after a mount's start and 542.4 ms after a swap's; Chromium's Element Timing of the first new cell, 55.5 ms
  and 129.8 ms. The planted runs (busy work equal to the target of the time) had medians of 540.40 to 548.55, 296.25
  to 326.10 and 97.35 to 103.15 ms, each over its target; with the budgets above, the planted work is the budget
  (TIME-01).
- **Recalibration (TIME-02):** the budget job must run on the label, Chromium major and Svelte minor this record names
  (`CALIBRATED` in `site/browser/budget/budgets.ts`: `ubuntu-24.04`, 159, 5.59). A change to any of them turns TIME-02
  red; the pull request that makes it measures again by the counting rule above and records the old and new figures in
  a new record, which sets the budgets and `CALIBRATED`. A budget is never edited outside such a record.
- **The owner's confirmation:** "Confirm" (owner 2026-12-08): the targets mount 500 ms, page swap 200 ms and selection
  change 70 ms, with the budgets 100, 200 and 60 ms, after this record's figures table was put to him.
- **Origin:** timing an action to the first animation frame after it and attaching the figures as JSON comes from the
  owner's public repository github.com/hniedner/ontoprism (Apache-2.0, `frontend/e2e/repositories.spec.ts` at
  `e4f05c25`), as an idea; no code is taken.
