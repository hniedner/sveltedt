# What SvelteDT does not do yet

What SvelteDT does not do yet is listed here, in the order planned (the
[milestones](https://github.com/hniedner/sveltedt/milestones)), with the reason each part is absent. Each 0.x minor
release adds one feature group; what it already does is in [What SvelteDT does](features.md). The ids name requirements
of the [product requirements](PRD.md); a check fails when a required feature that no test names is missing from this
list (a feature tested in part is listed by hand).

Planned, in this order:

- **Accessibility beyond the automated checks**: forced colours (PRD-A8), 200 % zoom, 320 px width and text spacing
  (PRD-A11), right-to-left (PRD-I3), the "Skip past table" link (PRD-A9), the contrast check over the token pairs
  (PRD-A12), the target size of every control (PRD-A6), and the criterion-by-criterion proof of PRD section 4.3
  ([#100], [#120], [#309]). SvelteDT claims that axe finds no serious or critical violation in Chromium, Firefox and
  WebKit, not that every WCAG 2.2 AA criterion is proved.
- **Announcing a local page that keeps its row count** ([#414]): with the local data source, a page change, search
  or filter that leaves the number of rows on the page unchanged is not announced (LOCAL-35); the live count
  changes only with that number, as the source never sets `busy`.
- **Screen-reader runs beyond the first task script** (PRD-A5, [#749], [#750], [#751], [#752], [#753], [#754], [#759]):
  NVDA runs the first part of the [screen-reader task script](screen-reader-tasks.md) in Chrome and Edge in the Windows
  workflow (Firefox, until the last milestone before 1.0.0, only on a workflow dispatch with `firefox`, #789), which is
  not a required check; a filter's alert, status, description and row count, "Clear column filters", loading, selection,
  moving a column, a sort's rank and `aria-sort` heard through table navigation are not in the script yet, one filter
  row (a closed dialog's button heard as collapsed) is not run in any browser while Firefox says "expanded", VoiceOver
  is not driven in CI, the trace does not read the Windows run's results, and no screen reader is run by hand before the
  1.0 release. Each release's summary names the reader runs and their versions; they are copied by hand, and the check
  holds their shape, not that they are the run's ([#760]).
- **The browser floor and real Safari** (PRD-E1, [#181]): the tests run in the browsers' current versions, not in
  Chrome and Edge 114, Firefox 128 or Safari 17; those floor versions are covered only in part, by static checks of
  the JavaScript APIs and the stylesheet; WebKit stands for Safari, which Playwright cannot drive.
- **Styling variants, and the sort mark at an aligned edge** (PRD-T13, PRD-T10, PRD-T14 in part; [#720], [#400]):
  `orderColumn`, the proof that the compact view keeps the default view's accessibility, and the sort mark at the
  edge a column's `align` names. Until then the public classes and the class hooks of the [styling guide](styling.md)
  style the table.
- **The test site's page with every feature** (PRD-W6, [#172]): the page needs the features above.
- **The 50,000-row dataset on the site** (PRD-W3, [#596]): the generator and the synthetic-shape check of checked-in
  fixtures exist, but the site does not yet build its rows at start or page through them.
- **Recorded exchanges with four DataTables backends** (PRD-W11; [#248] to [#250], [#252]): the connection helper's
  tests use the answers of one backend, datatables-backend, not recordings of four.
- **The migration guide's answers** (PRD-D8; [#647], [#675]): the
  [migration guide](guides/migrate-from-datatables.md) answers every entry of DataTables' core reference index but
  one, every departure, StateRestore, CardView and Editor once each, by name (CardView's answer is open), every entry
  of AutoFill, KeyTable, RowGroup, Scroller and SearchBuilder, and the entries of Buttons, ColReorder, ColumnControl,
  FixedColumns, Responsive, RowReorder, SearchPanes and Select sorted equivalent or departure. Every other entry of
  the fourteen extensions, their API methods included, is listed as not answered yet, sorted open; the core's one,
  `orderClasses`, waits for `orderColumn` ([#720]).
- **The server guide's section for projects leaving DataTables** (PRD-D6, in part; [#645]): what each DataTables
  backend sends and expects through the connection helper. The [guide for your own server](guides/own-server.md) is
  written; until the section is, the [connection spec](../spec/connection.md) states the requests the helper sends
  and the answers it reads.

Not yet scheduled:

- **Easier column reordering, and the column state saved on the server** (PRD-B32, PRD-B33; [#460], [#461]): the
  reordering the columns group brings works but is awkward; the table emits its column state and the application keeps
  it where it chooses, with no help from the connection helper to load or save it on the server.
- **The readable and writable query of the connection helper and the local data source** (PRD-B20, PRD-B21; [#711]):
  both read the query once, when they are created; the application reads it back from the table's and the pager's
  props and changes it only through them.
- **The default words and the CSS names in the API report** (PRD-K1): the [API reference](api/README.md) is the
  report of the exported types and fails CI on an unreviewed change; the default-word map, the stylesheet's `--sdt-*`
  names and the public classes are not in it yet.
- **A public documentation site** (PRD-W10) on GitHub Pages; until then the documents live in this repository.

After the 1.0 release ([#611]):

- **Further screen readers and touch** (PRD-A13, PRD-A14, PRD-E2, each a should): the task script with JAWS and Chrome,
  with VoiceOver on iOS and with TalkBack on Android, and touch in emulated iOS Safari and Android Chrome.

Not planned (owner's decisions; each may follow if adopters ask):

- **A `layout` option**: the table keeps one fixed order of its parts, takes the application's content through
  snippets, and the application places the pager.
- **An advanced-search builder** (conditions combined with and/or): it stays the application's (PRD section 5.2),
  shown in the `panels` snippet; a separate optional component may follow.

[#100]: https://github.com/hniedner/sveltedt/issues/100
[#120]: https://github.com/hniedner/sveltedt/issues/120
[#172]: https://github.com/hniedner/sveltedt/issues/172
[#181]: https://github.com/hniedner/sveltedt/issues/181
[#248]: https://github.com/hniedner/sveltedt/issues/248
[#250]: https://github.com/hniedner/sveltedt/issues/250
[#252]: https://github.com/hniedner/sveltedt/issues/252
[#309]: https://github.com/hniedner/sveltedt/issues/309
[#400]: https://github.com/hniedner/sveltedt/issues/400
[#414]: https://github.com/hniedner/sveltedt/issues/414
[#460]: https://github.com/hniedner/sveltedt/issues/460
[#461]: https://github.com/hniedner/sveltedt/issues/461
[#596]: https://github.com/hniedner/sveltedt/issues/596
[#611]: https://github.com/hniedner/sveltedt/issues/611
[#645]: https://github.com/hniedner/sveltedt/issues/645
[#647]: https://github.com/hniedner/sveltedt/issues/647
[#675]: https://github.com/hniedner/sveltedt/issues/675
[#711]: https://github.com/hniedner/sveltedt/issues/711
[#720]: https://github.com/hniedner/sveltedt/issues/720
[#749]: https://github.com/hniedner/sveltedt/issues/749
[#750]: https://github.com/hniedner/sveltedt/issues/750
[#751]: https://github.com/hniedner/sveltedt/issues/751
[#752]: https://github.com/hniedner/sveltedt/issues/752
[#753]: https://github.com/hniedner/sveltedt/issues/753
[#754]: https://github.com/hniedner/sveltedt/issues/754
[#759]: https://github.com/hniedner/sveltedt/issues/759
[#760]: https://github.com/hniedner/sveltedt/issues/760
