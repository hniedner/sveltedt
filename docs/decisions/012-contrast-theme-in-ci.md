# 012: A Windows contrast theme on a GitHub-hosted runner, in Firefox, Chrome and Edge

The spike of issue #428 for PRD-A8: can a real Windows contrast theme be turned on in a GitHub-hosted Windows runner, so
that Firefox, Google Chrome and Microsoft Edge, driven by Playwright, render a page in forced colours? Facts were
MEASURED on 2026-12-05 (UTC) in one workflow run, READ from the published code of Playwright 1.65.1, its Firefox build's
preferences and the Gecko source that build is cut from, FETCHED from the web on 2026-12-05, or INFERRED. The run logs
expire, so the key output is quoted here. The spike's workflow, script and test stay on the unmerged branch
`spike/contrast-theme-428`, cut from main at c496cea: the run's commit is ff04da5, and commit 9dde4b9 keeps one job's
screenshots and theme colours. Nothing of them is on main.

## What ran

- An ubuntu job built the test site. Three `windows-latest` jobs, each on a fresh runner, served it and ran five phases
  on the plain page (`/table-plain.html`), four of them Playwright runs of their own with no retries:
  1. control: no theme, no media emulation;
  2. emulated: Playwright's `forcedColors: 'active'`, no theme;
  3. the theme step;
  4. system theme: the theme on, no media emulation;
  5. defaults: the theme on, Playwright's default media options, Firefox and Chrome only, recorded only.
- The page and its stylesheet set no text or background colour for the table's cells (READ), so the test adds a probe
  paragraph with an author colour, green `rgb(0, 128, 0)` on red `rgb(255, 0, 0)`, set through the CSSOM. Forced
  colours replace both; the computed style shows by what.
- Environment, MEASURED in all three jobs: runner image `win25-vs2026` 20261129.326.1 (Windows Server 2025, Windows
  10.0.26100), Themes service running, Google Chrome 158.0.8127.89 and Microsoft Edge 158.0.4370.45 (the image's,
  through Playwright's `chrome` and `msedge` channels), and Playwright's Firefox 159.0 (build 1572); all three run
  headed (READ, the spike's configuration).
- The workflow had read-only contents permission and no secrets, its actions were pinned by SHA, and Playwright came
  from the spike's own lockfile, with the same integrities as the root's. zizmor 1.32.0 and actionlint reported no
  finding (MEASURED); a security review before the first push found none at medium or above.
- The verdict was fixed in the first commit's message, before the run: the real theme works for a browser when, in each
  of the three jobs, with no retry, the control finds forced colours off; the theme step's call succeeds and a system
  colour changes within 30 s; with no media emulation, `matchMedia('(forced-colors: active)')` is true; and the probe
  computes to the Window and WindowText colours Windows reports. The screenshots illustrate and decide nothing. At most
  one fix was allowed; none was needed.

## How the theme is turned on

- A PowerShell script calls `SystemParametersInfoW(SPI_SETHIGHCONTRAST)` with `SPIF_UPDATEINIFILE | SPIF_SENDCHANGE`,
  passing back the structure read by `SPI_GETHIGHCONTRAST` with only `HCF_HIGHCONTRASTON` added. With
  `SPIF_UPDATEINIFILE` the call wrote the HighContrast setting in the registry,
  `HKCU\Control Panel\Accessibility\HighContrast` (MEASURED: its `Flags` read 126 before and 127 after). A registry
  write alone would take effect only at the next sign-in, and a `.theme` file is applied through the Settings app
  (both INFERRED); neither was needed.
- Microsoft documents that "an application must specify all structure members when using the SPI_SETHIGHCONTRAST value"
  (FETCHED, Microsoft Learn, `HIGHCONTRASTW`). Public repositories use the same call on hosted runners; one reports
  forced colours in WebView2 on `windows-2022` (FETCHED, a web search's summary; their code was not read). None was
  found for Playwright's browsers.
- `SPI_GETHIGHCONTRAST` may only report the flag just written (INFERRED), so the script waits until one of six system
  colours changes, at most 30 s, then reads the theme's colours for the test.

The theme step's output in job 1, the same in all three jobs apart from the times (MEASURED; the colour lines are in the
table below):

```text
hc1.theme
hc2.theme
hcblack.theme
hcwhite.theme
Before: SPI_GETHIGHCONTRAST: flags 0x7E on False scheme ""
CurrentTheme : C:\Windows\resources\Themes\aero.theme
A system colour changed after 345 ms
After: SPI_GETHIGHCONTRAST: flags 0x7F on True scheme "High Contrast Black"
High Contrast Scheme : High Contrast Black
CurrentTheme : C:\Windows\resources\Ease of Access Themes\hcblack.theme
```

| System colour | Before               | After                |
| ------------- | -------------------- | -------------------- |
| Window        | `rgb(255, 255, 255)` | `rgb(32, 32, 32)`    |
| WindowText    | `rgb(0, 0, 0)`       | `rgb(255, 255, 255)` |
| Highlight     | `rgb(0, 120, 212)`   | `rgb(142, 227, 240)` |
| HotLight      | `rgb(0, 102, 204)`   | `rgb(117, 233, 252)` |
| BtnFace       | `rgb(240, 240, 240)` | `rgb(32, 32, 32)`    |
| GrayText      | `rgb(109, 109, 109)` | `rgb(166, 166, 166)` |

The change took 343 to 365 ms. The script chose no scheme: the scheme name was empty before the call, and Windows
applied "High Contrast Black" (MEASURED; that the empty name made it the one is INFERRED). It is a dark scheme, so this
run says nothing of a light one.

## Two Playwright settings hide the theme

- Playwright Test emulates `forced-colors: none`, `prefers-contrast: no-preference` and `prefers-color-scheme: light`
  unless a project says otherwise; `null` sends no override (READ, `playwright` 1.65.1 `lib/index.js`, the
  `forcedColors`, `contrast` and `colorScheme` fixtures, and `playwright-core` `lib/coreBundle.js`). In Chromium the
  `none` overrides the OS for the media query and the computed style: Chrome with Playwright's defaults reported forced
  colours off under the theme (MEASURED, phase 5). In Firefox it does not: Playwright's Firefox protocol sets the
  override to `none`, which Gecko treats as no override (READ, `browser_patches/firefox/juggler/TargetRegistry.js` at
  v1.65.1; Gecko's `nsPresContext::UpdateForcedColors` acts only on `active`), and Firefox with Playwright's defaults
  reported forced colours on (MEASURED, phase 5).
- Playwright's Firefox build sets `pref("ui.use_standins_for_native_colors", true)` (READ, its `playwright.cfg`). Gecko
  then paints forced colours with its stand-in colours instead of the theme's; in the light scheme, which Playwright's
  default `colorScheme` gives, Window `#FFFFFF` and Windowtext `#000000` (READ, Gecko `layout/style/PreferenceSheet.cpp`
  and `widget/nsXPLookAndFeel.cpp` at Playwright's upstream revision 9a2dc53). Under the theme, Firefox with
  Playwright's defaults computed the probe as black on white (MEASURED, phase 5). The system-theme projects therefore
  set the three media options to `null`, and Firefox's turns the pref off through `firefoxUserPrefs`. That pref is
  Playwright's, not Windows behaviour.

## Result: the real theme works in all three browsers

Run [47527076819](https://github.com/hniedner/sveltedt/actions/runs/47527076819) (commit ff04da5) passed in all three
jobs, every phase. What the page reported, the same in every job (MEASURED; each job's screenshots are byte-identical to
the other jobs' by md5):

| Phase                | Browser   | forced-colors | Probe computed                            |
| -------------------- | --------- | ------------- | ----------------------------------------- |
| 1 control            | all three | off           | `rgb(0, 128, 0)` on `rgb(255, 0, 0)`      |
| 2 emulated           | all three | active        | `rgb(0, 0, 0)` on `rgb(255, 255, 255)`    |
| 4 system theme       | all three | active        | `rgb(255, 255, 255)` on `rgb(32, 32, 32)` |
| 5 defaults, theme on | Chrome    | off           | `rgb(0, 128, 0)` on `rgb(255, 0, 0)`      |
| 5 defaults, theme on | Firefox   | active        | `rgb(0, 0, 0)` on `rgb(255, 255, 255)`    |

Under the theme with no media emulation, all three browsers also reported `prefers-contrast: more` and
`prefers-color-scheme: dark`. The screenshots of phase 4, which illustrate only, show the page white on dark grey in all
three browsers, including the table's text, the separators and the Export button. By the bar fixed before the run, a
real Windows contrast theme works on a hosted runner in Firefox, Chrome and Edge.

## Emulation in the screenshots

The computed style and the screenshot disagreed in Chrome and Edge (MEASURED, all three jobs):

- **Phase 2, emulated:** both computed the probe as black on white, but their screenshots are byte-identical to the
  control's: the probe is painted green on red.
- **Phase 5, Chrome with Playwright's defaults under the theme:** it computed the probe as green on red, but the
  screenshot paints the probe and every line of text on a dark backplate.
- **Firefox:** its screenshots matched its computed style in every phase. Under emulation, with Playwright's stand-in
  pref left on, the probe is painted black on white.

So in headed Chrome and Edge, Playwright's emulation changed the media query and the computed style but not what the
screenshot shows; in Chrome, the OS theme was painted even where emulation turned it off. Edge's defaults were not run;
that Edge does the same is INFERRED (the same engine and the same Playwright mapping). Why is not measured. Bundled
Chromium (headless, as in the repository's browser tests) was not run. This touches two texts:

- The PRD's section 4.3 table says Chromium's emulation "renders forced colours" and Firefox's "only flips the media
  query". This run showed the reverse for the screenshots of headed Chrome and Edge, and of Playwright's Firefox.
- Spec A11Y-11 (no test on main at c496cea) proves visibility with screenshots under Chromium's emulation. A screenshot
  that does not show forced colours would let a focus ring drawn with `box-shadow`, which forced colours remove, pass
  (INFERRED).

## Cost

- MEASURED, job start to end: each Windows job took 1 min 51 s to 1 min 59 s, and the ubuntu build 18 s.
- Within a job: Firefox's download about 7 s; as Playwright reports them, the control 14.7 to 15.9 s, the emulated phase
  7.9 to 9.0 s, the system-theme phase 8.1 to 11.3 s and the defaults 5.7 to 7.5 s; the theme switch under 0.4 s.

## Limits

- **One run:** three jobs, one runner image, one scheme ("High Contrast Black"). A light scheme was not tried.
- **Edge's defaults not run:** phase 5 ran Firefox and Chrome only.
- **Playwright's Firefox, not branded Firefox:** the Firefox result is Playwright's patched Firefox 159.0 build with one
  of its preferences reverted, as record 011's is WebKit, not Safari. Chrome and Edge are the image's own browsers.
- **Small coverage:** one page and a probe; the computed colours, not the component's states, focus or sort marks.
- **Runner state:** the theme stays on for the rest of a job, so a job that needs it off afterwards would have to turn
  it off (INFERRED); each job's virtual machine is discarded.

## Decision

By the bar fixed before the run, a real Windows contrast theme works on a hosted `windows-latest` runner in Firefox,
Chrome and Edge. PRD-A8's proof can run under the real theme, and the emulation fallback is not needed. Its projects
need the three media options at `null` and, for Playwright's Firefox, `ui.use_standins_for_native_colors` off; otherwise
Chrome does not see the theme (Edge INFERRED) and Firefox paints stand-ins. The PRD names Firefox for A8; adding Chrome
and Edge, and correcting the section 4.3 table's statements about emulation, change PRD text, which changes only on the
owner's decision. Which issue builds the CI job is open.
