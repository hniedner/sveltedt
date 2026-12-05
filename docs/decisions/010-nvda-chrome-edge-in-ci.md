# 010: NVDA with Chrome and Edge on a GitHub-hosted Windows runner

The spike of issue #430 for PRD-A5: does the NVDA test of record 009 also run with Google Chrome and Microsoft Edge,
through Playwright's `chrome` and `msedge` channels? Facts were MEASURED on 2026-12-05 (UTC) in two workflow runs,
READ from the published code of Playwright 1.65.1 and `@guidepup/playwright` 0.21.0, FETCHED from the web on
2026-12-04 (PST), or INFERRED. The run logs expire, so the key output is quoted here. The spike's workflow and test
stay on the unmerged branch `spike/nvda-chrome-edge-430` (commit e360515), cut from record 009's commit f4cd184;
nothing of them is on main. Record 009 is unchanged.

## What ran

- #179's workflow, with the same conditions: read-only contents permission, no secrets, actions pinned by SHA, the
  spike's own lockfile, the site built on ubuntu. zizmor 1.32.0 reported no finding (MEASURED), and a security review
  before the first push found none at medium or above.
- Six `windows-latest` jobs, three per browser, each on a fresh runner, ran the table test of record 009 with no
  retries. The live-count check ran after it as an optional step that does not fail the job.
- Environment, MEASURED: runner image `win25-vs2026` 20261129.326.1, Windows 10.0.26100, Google Chrome 158.0.8127.89,
  Microsoft Edge 158.0.4370.45. NVDA 2026.3 is READ, as in record 009: the version string of Guidepup's asset
  0.2.1-2026.3, not a version read from the running NVDA.
- The verdict per browser was fixed in the first commit's message, before the first run: reliable when all three jobs
  of one run pass the table test with no retry and NVDA's phrases for the three keys agree word for word across them.
  At most one fix of the test was allowed, the same for both browsers, with no wait and no weaker assertion.

## The browsers come with the runner

- The channels launch the browser installed on the machine. Playwright looks for `Google\Chrome\Application\chrome.exe`
  or `Microsoft\Edge\Application\msedge.exe` under `%LOCALAPPDATA%`, then `%ProgramFiles%`, then
  `%ProgramFiles(x86)%` (READ, `_createChromiumChannel` in playwright-core's `lib/coreBundle.js`).
- The runner image ships both: Chrome under `C:\Program Files`, Edge under `C:\Program Files (x86)` (MEASURED in all
  six jobs). The versions the tests reported are those files' versions, so the channels launched the image's
  browsers. No browser was installed.
- `playwright install chrome` or `msedge` would download the vendor's MSI and run `msiexec /i ... /quiet`, a
  machine-wide install; on failure the script suggests "re-running as Administrator" (READ,
  `bin/reinstall_chrome_stable_win.ps1` and `bin/reinstall_msedge_stable_win.ps1`). With `CI` set, Playwright skips
  its "already installed" guard, so it would reinstall over the image's browser (READ, the install loop in
  `lib/coreBundle.js`).
- The job runs as administrator (MEASURED: `Administrator: True` in all six jobs). GitHub documents this: "Windows
  virtual machines are configured to run as administrators with User Account Control (UAC) disabled" (FETCHED,
  GitHub's page "GitHub-hosted runners"). An install would have the rights it needs (INFERRED: it was not tried), but
  none is needed.

## First run: Guidepup could not find the window

Run [47478433342](https://github.com/hniedner/sveltedt/actions/runs/47478433342) (commit 726c443) failed in all six
jobs while entering the page, before the test's first table key (T): "Unable to focus the application window with
name "Google Chrome For Testing" or title "SvelteDT: table page, no tokens" after 10 attempts."

- Guidepup's `nvdaTest` looks the window name up by Playwright's `browserName`, which is `chromium` for both channels,
  so it expects "Google Chrome For Testing". Its map has entries for `chrome` and `msedge`, but the channel is not
  used (READ, `lib/nvdaTest.js` and `lib/applicationNameMap.js`).
- It also accepts a window title that starts with the page's title (READ, `hasBrowserFocus` in
  `lib/navigateNVDAtoWebContent.js`). NVDA read the window as "Svelte DT: table page, no tokens - Google Chrome", and
  in Edge as "Svelte DT: table page, no tokens - Profile 1 - Microsoft Edge" with a zero-width space (U+200B) between
  "Microsoft" and "Edge" (MEASURED). NVDA splits "SvelteDT", so neither check matched, although every other window
  switch had landed on the browser.
- The fix, the one the verdict allowed: before entering the page, the test sets the title "Orders", which NVDA reads
  as written. No wait was added and no assertion changed. With Firefox the name check had matched ("Nightly", the
  name of Playwright's Firefox build), which is why #179 did not meet this (INFERRED).

## Second run: it works with both

Run [47478749980](https://github.com/hniedner/sveltedt/actions/runs/47478749980) (commit e360515) was green in all six
jobs. The table test passed in each, and the phrases were the same word for word in all six, and the same as Firefox's
in record 009:

| Key                      | What NVDA said                                                                     |
| ------------------------ | ---------------------------------------------------------------------------------- |
| T (next table)           | "Orders table, region, Orders, table, with 26 rows and 3 columns, caption, Orders" |
| Down arrow               | "out of caption, row 1, column 1, Name"                                            |
| Ctrl+Alt+Down (next row) | "row 2, Beta"                                                                      |

The optional live-count check passed in all six jobs: each captured "1 row displayed".

## Cost

- In the second run (MEASURED, job start to end), each Windows job took 1.3 to 1.8 minutes (Edge 1.3 to 1.7, Chrome
  1.6 to 1.8), and the ubuntu build 17 s. There is no browser install step.
- Within a job: NVDA installed in 8 to 12 s; the table test took 15 to 30 s and the live count 13 to 15 s, as
  Playwright reports them.

## Limits

- **Few runs:** one passing run, three jobs per browser, on one runner image.
- **The title workaround:** the test changes the page's title to get past Guidepup's window check. Any page whose title
  NVDA reads differently from how it is written would fail the same way without it. #432 needs it or another way past
  that check, such as a Guidepup version that picks the window name from the channel (INFERRED).
- **Browser versions move with the image:** the channels test whatever Chrome and Edge the image ships that week, as
  users have them, not a version pinned by Playwright.
- **Same coverage as record 009:** one page, the table check and the optional live count.

## Decision

NVDA with Chrome and NVDA with Edge each met the bar fixed before the run: three jobs with no retry, the key phrases
asserted and the same word for word. Both are reliable in the spike's sense. Whether #432's CI job runs them next to
Firefox, and at what cost, is decided in #432's plan. The PRD text of A5 changes only on the owner's decision.
