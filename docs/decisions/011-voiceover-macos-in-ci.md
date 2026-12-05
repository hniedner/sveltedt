# 011: VoiceOver with WebKit on a GitHub-hosted macOS runner

The spike of issue #429 for PRD-A5: can Guidepup drive VoiceOver on a GitHub-hosted macOS runner, reliably enough to
replace a hand run? Facts were MEASURED on 2026-12-05 (UTC) in one workflow run, READ from the published code of
`@guidepup/setup` 0.29.3, `@guidepup/guidepup` 0.40.0 and `@guidepup/playwright` 0.21.0, FETCHED from the web on
2026-12-04 (PST), or INFERRED. The run logs expire, so the key output is quoted here. The spike's workflow and test
stay on the unmerged branch `spike/voiceover-macos-429` (commit 877ed09), cut from record 009's commit f4cd184;
nothing of them is on main.

## What ran

- An ubuntu job built the test site. Three `macos-15` jobs, each on a fresh runner, served it, ran
  `guidepup setup --ci` and `guidepup install voiceover`, and drove Playwright's WebKit with no retries. The test read
  the plain page's table with VO-Command-T (next table), VO-Shift-Down (into it) and VO-Down (next row), with
  VoiceOver's usage hints turned off so that a hint arriving late could not change the logged text.
- Environment, MEASURED in all three jobs: runner image `macos15` 20261130.0572.1, macOS 15.8.2 (24H232), Darwin
  24.6.0, WebKit 27.2 (Playwright's build), SIP disabled, passwordless `sudo`, and the marker
  `/private/var/db/Accessibility/.VoiceOverAppleScriptEnabled` already present, dated Nov 30 03:47 (from the image's
  build, INFERRED from that date). The VoiceOver
  preferences are Guidepup's asset 0.0.1-VoiceOver4 for macOS 15 (READ, the manifest's version string).
- The workflow had read-only contents permission and no secrets, its actions were pinned by SHA, and Guidepup came
  from the spike's own lockfile. zizmor 1.32.0 reported no finding (MEASURED); a security review before the first
  push found none at medium or above.
- The verdict was fixed in the first commit's message, before the run: reliable when all three jobs pass the table
  test with no retry and VoiceOver's phrases for the three keys agree word for word. A failure in `guidepup setup` or
  in starting VoiceOver counts against the route; one fix was allowed only for a cause in the test's control.

## What `guidepup setup --ci` changes on macOS

READ, `lib/commands/setup/macOS/*` of `@guidepup/setup` 0.29.3:

- Through `sudo -n sqlite3`, it writes grants into the user TCC database (a failure stops setup with `--ci`) and
  tries the system TCC database (a failure is ignored; whether it succeeded is not logged), for `sshd`, `bash`, `zsh`,
  `osascript`, Terminal and GitHub's runner provisioner and hosted-compute-agent: sending keystrokes, Accessibility,
  Full Disk Access, Microphone and Screen Capture, and control by AppleEvents of System Events, VoiceOver, Finder,
  Safari and the common browsers.
- `defaults write`: VoiceOver's AppleScript control on, its welcome screen off, dictation auto-enable off.
- With `--ci`, Do Not Disturb, on macOS 15 by an AppleScript through Control Center.
- `guidepup install voiceover` downloads a VoiceOver preferences disk image from the guidepup/voiceover GitHub
  release and checks it against the sha256 in `@guidepup/guidepup`'s manifest; VoiceOver's start mounts it.

On a hosted runner all of this ends with the job's virtual machine. It is never run on a maintainer's own Mac.

## Result: not reliable

Run [47482600761](https://github.com/hniedner/sveltedt/actions/runs/47482600761) passed in one job of three.

In jobs 1 and 3, VoiceOver did not start: "Error: VoiceOver cannot be started", caused by
"spawnSync /usr/bin/osascript ETIMEDOUT" (MEASURED). Setup and the preferences install had passed in both. Guidepup
asks VoiceOver to start through `osascript`, which calls libScreenReader's private `_ScreenReaderStart`, with a 5 s
timeout, and makes two attempts, rethrowing only the last attempt's error (READ, `lib/macOS/VoiceOver/start.js`,
`VoiceOver.js`, `constants.js`). The logged cause is the last attempt's timeout; the first attempt's error is not
logged (the tests' 16 and 19 s fit two 5 s timeouts, INFERRED). The cause is in Guidepup, VoiceOver or the runner,
not in the test, so by the fixed verdict this run decides and no fix was made.

Job 2 passed. What VoiceOver said:

| Key                       | What VoiceOver said                                                 |
| ------------------------- | ------------------------------------------------------------------- |
| VO-Command-T (next table) | "Orders table 3 columns, 26 rows"                                   |
| VO-Shift-Down (interact)  | "In Orders table No selection. Name Name row 1 of 26 column 1 of 3" |
| VO-Down (next row)        | "row 2 of 26 Beta"                                                  |

The test asserted the size ("26 rows", "3 columns"), the column header ("Name") and the cell ("Beta"). The name and
the role were not counted: "Orders" and "table" also match the region around the table, labelled "Orders table".

Guidepup's own VoiceOver workflow (guidepup/guidepup-playwright `test-voiceover.yml`) runs on hosted `macos-15`,
`macos-26` and `xcode-27` runners with `retries: 5` in its example configs. Of its last ten runs up to 2026-12-04,
all succeeded, three of them on a second attempt of the whole run. Of those first attempts, one failed a `macos-26`
WebKit job, one had a cancelled job and one waited for a first-time contributor's approval; none is shown to be a
VoiceOver start failure (FETCHED, `gh run list` and the run attempts). Its newest `macos-15` WebKit job passed with
no retry (FETCHED). Unlike this spike, that workflow runs `@guidepup/setup` 0.29.2 with `--macos-record`.

## Cost

- MEASURED, job start to end: each macOS job took 1.5 to 1.7 minutes, and the ubuntu build 14 s.
- Within a job: `guidepup setup --ci` took 21 to 25 s, the preferences install 1 to 2 s, and WebKit's install 7 to
  13 s. The passing test took 45 s as Playwright reports it; the failing ones stopped after 16 and 19 s.

## Security

- Passwordless `sudo` puts the job's `GITHUB_TOKEN` (read-only contents, valid for the job) and the runner's
  `ACTIONS_RUNTIME_TOKEN` within reach of any package the job runs, not only of `guidepup setup` (INFERRED). The
  spike workflow uses no cache (READ), so at worst such a package could forge this run's artifacts (INFERRED).
- A cache written on a branch does not reach main's runs: "Workflow runs cannot restore caches created for child
  branches or sibling branches"; a cache of a feature branch "would not be accessible to a workflow run triggered on
  the parent `main` branch" (FETCHED, GitHub's "Dependency caching" reference). A job on main, as #432 would be, is
  a different case: runs on every branch can restore the caches the default branch writes (FETCHED, the same page).
- `playwright install webkit` also downloads Playwright's own FFmpeg build (MEASURED), as CI's `webkit-macos` job
  already does.

## Limits

- **One run:** three jobs, one runner image, one time of day. The failure rate of VoiceOver's start is not measured.
- **WebKit, not Safari:** "Playwright doesn't work with the branded version of Safari since it relies on patches"
  (FETCHED, playwright.dev/docs/browsers). Guidepup drives real Safari without Playwright (its example
  `examples/hello-voiceover/index.ts` activates Safari; FETCHED), but without Playwright's control of the page. Not
  tried here.
- **Small coverage:** one page, one table, three keys.
- **Not Guidepup's own set-up:** its CI runs `@guidepup/setup` 0.29.2 with `--macos-record`; this spike ran 0.29.3
  without it (recording needs ffmpeg, whose install script the spike's workspace denies).

## Decision

By the bar fixed before the run, VoiceOver driven by Guidepup on a hosted `macos-15` runner is not reliable: two of
three jobs could not start VoiceOver. PRD-A5's VoiceOver check stays a hand run. A route that retries the test, as
the example configs of Guidepup's CI do (`retries: 5`; that a retry restarts VoiceOver is INFERRED), would be a
different bar from PRD-A5's "kept only if three runs agree"; whether to try one is the owner's decision. The PRD
text of A5 changes only on his word.
