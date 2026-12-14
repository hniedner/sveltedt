# What SvelteDT does not do yet

What SvelteDT does not do yet is listed here, in the order planned (the
[milestones](https://github.com/hniedner/sveltedt/milestones)), with the reason each part is absent. Each 0.x minor
release adds one feature group; what it already does is in [What SvelteDT does](features.md). The ids name requirements
of the [product requirements](PRD.md); a check fails when a required feature that no test names is missing from this
list (a feature tested in part is listed by hand).

Planned, in this order:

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

- **The full page's last duty** (PRD-W6, [#933]): the full page has selection with a Shift range worked out by the
  page, the column chooser, reordering, resizing, a sticky leading column, child rows, a `rowClass` and a `cellClass`
  rule, a footer row and the `criteria` and actions snippets; a link and a menu in a cell snippet are not on it yet.
- **Keyboard, focus and hover traced for the later groups** (PRD-A3, PRD-A10, [#964]): focus and the window's
  scroll after the later groups' intents, and what their controls show on hover or focus, are not yet traced to
  these two requirements, so WCAG 2.1.1, 2.4.3 and 1.4.13 are proved in part in the
  [accessibility statement](accessibility.md).
- **axe with the example tokens in the default view** (PRD-A1, [#965]): axe runs in every state of A11Y-06 in the
  default view with no tokens and in the compact view with the light, dark and no-token sets; in the default view with
  the example tokens it runs on a ready table only (such as the example page and the gallery's staff page), not yet
  in the loading, failed, empty and other states.
- **Two manual reviews in the release record** (PRD section 4.3, [#961]): the review of the default words for WCAG
  1.3.3 and the review of axe's undecidable (incomplete) items are not recorded in a release yet; the
  [accessibility statement](accessibility.md) lists each criterion's proof and what is missing.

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
[#933]: https://github.com/hniedner/sveltedt/issues/933
[#961]: https://github.com/hniedner/sveltedt/issues/961
[#964]: https://github.com/hniedner/sveltedt/issues/964
[#965]: https://github.com/hniedner/sveltedt/issues/965
