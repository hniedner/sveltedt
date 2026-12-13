# What SvelteDT does not do yet

What SvelteDT does not do yet is listed here, in the order planned (the
[milestones](https://github.com/hniedner/sveltedt/milestones)), with the reason each part is absent. Each 0.x minor
release adds one feature group; what it already does is in [What SvelteDT does](features.md). The ids name requirements
of the [product requirements](PRD.md); a check fails when a required feature that no test names is missing from this
list (a feature tested in part is listed by hand).

Planned, in this order:

- **Non-text contrast on the selected and sorted-column surfaces in the browser** (PRD-A12, [#922]): the unit check
  over the example tokens' pairs is done; the browser check of computed colours is traced for the surface, the stripe
  and the hover surface only. SvelteDT claims that axe finds no serious or critical violation in Chromium,
  Firefox and WebKit, not that every WCAG 2.2 AA criterion is proved.
- **Screen-reader runs beyond the first task script** (PRD-A5, [#749], [#750], [#751], [#752], [#753], [#754]):
  NVDA runs the first part of the [screen-reader task script](screen-reader-tasks.md) in Chrome and Edge in the Windows
  workflow (Firefox, until the last milestone before 1.0.0, only on a workflow dispatch with `firefox`, #789), which is
  not a required check; a filter's alert, status, description and row count, "Clear column filters", loading, selection,
  moving a column, a sort's rank and `aria-sort` heard through table navigation are not in the script yet, one filter
  row (a closed dialog's button heard as collapsed) is not run in any browser while Firefox says "expanded", VoiceOver
  is not driven in CI, and no screen reader is run by hand before the 1.0 release. Each release's summary names the
  reader runs and their versions; they are copied by hand, and the check holds their shape, not that they are the run's
  ([#760]).
- **Recorded exchanges with four DataTables backends** (PRD-W11; [#248] to [#250], [#252]): the connection helper's
  tests use the answers of one backend, datatables-backend, not recordings of four.
- **The server guide's section for projects leaving DataTables** (PRD-D6, in part; [#645]): what each DataTables
  backend sends and expects through the connection helper. The [guide for your own server](guides/own-server.md) is
  written; until the section is, the [connection spec](../spec/connection.md) states the requests the helper sends
  and the answers it reads.

Not yet scheduled:

- **The full page's remaining duties** (PRD-W6, [#932], [#933]): the full page has selection with a Shift range
  worked out by the page, the column chooser, reordering, resizing, a sticky leading column, child rows, a `rowClass`
  and a `cellClass` rule and a footer row; the `criteria` and actions snippets ([#932]) and a link and a menu in a
  cell snippet ([#933]) are not on it yet.
- **The default words and the CSS names in the API report** (PRD-K1, [#923]): the [API reference](api/README.md) is the
  report of the exported types and fails CI on an unreviewed change; the default-word map, the stylesheet's `--sdt-*`
  names and the public classes are not in it yet.
- **An accessibility statement** (PRD-D3, [#935]): no document states the claim, the criteria proved so far, what
  the application must supply, the policy allowance for SvelteKit's route announcer and the known limits in one
  place; they are spread over the [product requirements](PRD.md), the README and the [styling guide](styling.md).
- **A public documentation site** (PRD-W10, [#924]): the gallery is on GitHub Pages; the documents live in this
  repository until they join it.

After the 1.0 release (placed there in [#611]):

- **Further screen readers and touch** (PRD-A13, PRD-A14, PRD-E2, each a should): the task script with JAWS and Chrome,
  with VoiceOver on iOS and with TalkBack on Android, and touch in emulated iOS Safari and Android Chrome.

Not planned (owner's decisions; each may follow if adopters ask):

- **A `layout` option**: the table keeps one fixed order of its parts, takes the application's content through
  snippets, and the application places the pager.
- **An advanced-search builder** (conditions combined with and/or): it stays the application's (PRD section 5.2),
  shown in the `panels` snippet; a separate optional component may follow.
- **Tests in the floor versions and in real Safari** (PRD-E1, decided in [#181]): the browser tests run in
  Playwright's Chromium, Firefox and WebKit at the lockfile's versions, in the stable Google Chrome and in WebKit on
  macOS; Chrome and Edge 114, Firefox 128 and Safari 17 are covered only by static checks of the JavaScript APIs and
  the stylesheet, and WebKit stands for Safari, which Playwright cannot drive ([What SvelteDT does](features.md) says
  the same). Runs in the floor versions may follow if adopters ask; real Safari cannot while Playwright cannot drive
  it.

[#181]: https://github.com/hniedner/sveltedt/issues/181
[#248]: https://github.com/hniedner/sveltedt/issues/248
[#250]: https://github.com/hniedner/sveltedt/issues/250
[#252]: https://github.com/hniedner/sveltedt/issues/252
[#611]: https://github.com/hniedner/sveltedt/issues/611
[#645]: https://github.com/hniedner/sveltedt/issues/645
[#749]: https://github.com/hniedner/sveltedt/issues/749
[#750]: https://github.com/hniedner/sveltedt/issues/750
[#751]: https://github.com/hniedner/sveltedt/issues/751
[#752]: https://github.com/hniedner/sveltedt/issues/752
[#753]: https://github.com/hniedner/sveltedt/issues/753
[#754]: https://github.com/hniedner/sveltedt/issues/754
[#760]: https://github.com/hniedner/sveltedt/issues/760
[#922]: https://github.com/hniedner/sveltedt/issues/922
[#923]: https://github.com/hniedner/sveltedt/issues/923
[#924]: https://github.com/hniedner/sveltedt/issues/924
[#932]: https://github.com/hniedner/sveltedt/issues/932
[#933]: https://github.com/hniedner/sveltedt/issues/933
[#935]: https://github.com/hniedner/sveltedt/issues/935
