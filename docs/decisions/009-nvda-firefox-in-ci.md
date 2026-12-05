# 009: NVDA with Firefox on a GitHub-hosted Windows runner

The spike of issue #179 for PRD-A5: can Guidepup drive NVDA with Firefox on a GitHub-hosted Windows runner, reliably
enough to replace a hand run? Facts were MEASURED on 2026-12-05 (UTC) in two workflow runs, READ from Guidepup's
published packages, or INFERRED. The run logs expire, so the key output is quoted here. The spike's workflow and test
stay on the unmerged branch `spike/nvda-firefox-179` (commit f4cd184); nothing of them is on main.

## What ran

- An ubuntu job built the test site and passed it on as an artifact. The repository was not built on Windows.
- Three `windows-latest` jobs, each on a fresh runner, then did the following:
  - served that build with the site's own server;
  - installed Guidepup from the spike's own lockfile (`@guidepup/guidepup` 0.40.0, `@guidepup/playwright` 0.21.0,
    `@guidepup/setup` 0.29.3, `@playwright/test` 1.65.1; no install script ran);
  - drove headed Firefox with no retries.
- NVDA came from `guidepup install nvda`: a portable NVDA 2026.3 (Guidepup asset 0.2.1-2026.3), downloaded from
  Guidepup's GitHub release and checked against the sha256 in Guidepup's manifest. It changes no system setting on
  Windows (READ, from the setup and install code). `guidepup setup` was not run, because on Windows it does nothing
  (READ).
- The workflow had read-only contents permission and no secrets, and its actions were pinned by SHA. It was security
  reviewed before its first push.
- Environment, MEASURED: runner image `win25-vs2026` 20261129.326.1, Windows 10.0.26100, Firefox 159.0
  (Playwright's build). NVDA 2026.3 is READ: the version string of the manifest asset, from which the program's path
  is built, not a version read from the running NVDA.

## Result: it works

The last commit's run, [47474322534](https://github.com/hniedner/sveltedt/actions/runs/47474322534), was green in all
three jobs. The table test passed in each, and the phrases were the same word for word in all three:

| Key                      | What NVDA said                                                                     |
| ------------------------ | ---------------------------------------------------------------------------------- |
| T (next table)           | "Orders table, region, Orders, table, with 26 rows and 3 columns, caption, Orders" |
| Down arrow               | "out of caption, row 1, column 1, Name"                                            |
| Ctrl+Alt+Down (next row) | "row 2, Beta"                                                                      |

The test asserted the role and size ("table, with 26 rows and 3 columns"), the name ("Orders"), the column header
("Name"), the positions ("row 1", "row 2") and the cell ("Beta").

The live region was checked as well (scope 7). On the filter-dialog page, with focus in the search field, the page set
a one-row result. All three jobs captured "1 row displayed", the live row count of A11Y-05.

The first commit's run, [47473946124](https://github.com/hniedner/sveltedt/actions/runs/47473946124), failed on the
test's own navigation, not on NVDA. T stops on the caption, so the row command said "Not in a table cell". The fix was
one Down arrow and a pattern that allows ", " (Guidepup joins NVDA's speech parts with it). No wait or delay was added.
In that run the Chromium fallback also ran; its phrases up to the failure were identical to Firefox's, in all three
jobs.

## Cost

- Each Windows job took 1.5 to 2.2 minutes, and the ubuntu build 16 s.
- Within a Windows job: Firefox installed in 7 to 10 s and NVDA in 8 to 14 s, and the table test took 18 to 25 s.
- Hosted runners are free for this public repository (READ in the check of 2026-11-22 that #179 cites; not
  fetched again).

## Limits

- **Few runs:** the last commit had three jobs and one run. Run 1 adds three more identical readings of the T phrase.
  Guidepup's own NVDA example in CI allows 5 retries (READ). Ours allowed none and needed none, but a longer series in
  real CI is what proves stability.
- **Small coverage:**
  - one page and two checks;
  - no state phrase, because the plain table has no sortable or selected state;
  - the live result was set by the page's test hook, not by a server round trip;
  - the list page named in the issue has no search, so the filter-dialog page stood in.
- **Where NVDA lands:** T lands on the caption, not on a cell. A task script has to move into the table before using
  table commands.
- **Single setup:** one runner image, `windows-latest` on that day.

## Heard, for the follow-up

Entering the table, NVDA read three things in one phrase: the region's label ("Orders table, region"), the table's
name ("Orders, table") and the caption ("caption, Orders"). So "Orders" was said three times, because the site sets
`regionLabel` to "Orders table" and the caption to "Orders". Whether the defaults should make that shorter is a
product question for the follow-up; this spike only records it.

## Decision

NVDA with Firefox is adopted as a CI route for PRD-A5, on the owner's word of 2026-11-22: "if this route is
reliable, it runs in CI and replaces the maintainer's hand run". The spike met PRD-A5's bar, "kept only if three runs
agree". The real job is #432, with the full review: it joins CI and runs the written task script with expected key
phrases, and three agreeing runs remain its bar. The fallback (Chromium) was not needed. The contrast theme (#428),
VoiceOver (#429) and NVDA with Chrome and Edge (#430) are decided in their own issues. The PRD text of A5 and Q6
changes only on the owner's decision.
