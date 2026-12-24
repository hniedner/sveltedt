# What SvelteDT does not do yet

What SvelteDT does not do yet is listed here, in the order planned (the
[milestones](https://github.com/hniedner/sveltedt/milestones)), with the reason each part is absent. What it already
does is in [What SvelteDT does](features.md). An id that begins with PRD- names a requirement of the product
requirements, retired at 1.0.0 and kept [as last
held](https://github.com/hniedner/sveltedt/blob/39fb219ec7a9021d751a9a6ddf030a24b7d5770e/docs/PRD.md).

Planned, in this order:

- **A sticky header inside a scrolling region** ([#1826]), for a table in a pane of limited height, beside today's
  `stickyHeader`, with which the page scrolls (PRD-X5, DEP-16). Planned for 1.6.0.
- **Screen-reader runs beyond the first task script** (PRD-A5, [#753]): NVDA runs the first part of the [screen-reader
  task script](screen-reader-tasks.md) in Firefox, Chrome and Edge in the Windows workflow, which is not a required
  check, VoiceOver is not driven in CI, and no screen reader has been run by hand yet; hand runs, with NVDA and with
  VoiceOver in Safari, are planned. Each release's summary names the reader runs and their versions; they are
  copied by hand, and the check holds their shape, not that they are the run's ([#760]). NVDA with Firefox may announce
  a control's previous state when focus moves to it at the same moment the state changes: the table's busy state after
  Try again or Cancel, and a filter button's expanded state right after its dialog closes. Firefox reports the focus
  before the state change that came with it (a Firefox limitation, [#1714], [Mozilla bug 2107606]); on the next visit
  the state is current. Chrome and Edge announce the current state.
- **A header hover outline token** (PRD-T9, a should; [#1325]): PRD-T9 names a colour token for an outline on a header
  cell under the pointer, among those that match DataTables'. The header has no such outline and the stylesheet has no
  such token (`--sdt-selected`, `--sdt-selected-text` and `--sdt-progress`, the others PRD-T9 names, exist), so the
  [styling guide's token table](styling.md) does not list one.

Later ([#611]):

- **Further screen readers and touch** (PRD-A13, PRD-A14, PRD-E2, each a should): the task script with JAWS and Chrome,
  with VoiceOver on iOS and with TalkBack on Android, and touch in emulated iOS Safari and Android Chrome.

Not planned (owner's decisions; each may follow if adopters ask):

- **A `layout` option**: the table keeps one fixed order of its parts, takes the application's content through
  snippets, and the application places the pager.
- **An advanced-search builder** (conditions combined with and/or): it stays the application's (PRD section 5.2),
  shown in the `panels` snippet; a separate optional component may follow.
- **The rest of the product requirements' Later list**: fitting a column's width to its content (PRD-X2, DEP-40),
  columns sticky at the inline end (PRD-X3, DEP-83), a vocabulary helper for the local data source (PRD-B30), a built-in number or date range filter
  (PRD-X6, DEP-26) and column groups, multi-row headers (PRD-X8, DEP-79).
- **Tests in the floor versions and in real Safari** (PRD-E1, decided in [#181]): the browser tests run in
  Playwright's Chromium, Firefox and WebKit at the lockfile's versions, in the stable Google Chrome and in WebKit on
  macOS; Chrome and Edge 114, Firefox 128 and Safari 17 are covered only by static checks of the JavaScript APIs and
  the stylesheet, and WebKit stands for Safari, which Playwright cannot drive ([What SvelteDT does](features.md) says
  the same). Runs in the floor versions may follow if adopters ask; real Safari cannot while Playwright cannot drive
  it.

[#181]: https://github.com/hniedner/sveltedt/issues/181
[#611]: https://github.com/hniedner/sveltedt/issues/611
[#753]: https://github.com/hniedner/sveltedt/issues/753
[#760]: https://github.com/hniedner/sveltedt/issues/760
[#1325]: https://github.com/hniedner/sveltedt/issues/1325
[#1714]: https://github.com/hniedner/sveltedt/issues/1714
[#1826]: https://github.com/hniedner/sveltedt/issues/1826
[Mozilla bug 2107606]: https://bugzilla.mozilla.org/show_bug.cgi?id=2107606
