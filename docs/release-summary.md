## What changed for adopters

- A 24 px target for every selection box: each row's box and the header box now sit in a `label` with the class
  `sdt-box`, a band across the selection cell's width and at least 24 px tall, so a press anywhere on it is the box's
  press, as WCAG 2.5.8 asks. The label draws nothing and the box keeps its size. On a line of 24 px or more the box
  keeps its place and no row grows; on a shorter line the box sits (24 - line) / 2 px higher. In a table without
  resizable columns, the box and details columns are now only as wide as their content (44 and 54 px on the test
  site's selection page, where Chromium drew them 111 and 181 px wide before), and the data columns get the space:
  Name, Code and Date there are about 20 % wider. In Firefox, Shift-click the box itself for a range: Firefox does
  not forward a Shift-click on the area around it.
- Sorted columns painted by rank, and selected rows painted: with the new prop `orderColumn` the body cells of each
  sorted column show `--sdt-sorted-1` (the lead), `--sdt-sorted-2` (the second) or `--sdt-sorted-3` (the third and
  later); the header cells are not painted. A selected row now shows `--sdt-selected`, with its text in
  `--sdt-selected-text`, with or without `orderColumn`. Each body cell shows one opaque surface, the first that
  applies of the selected surface, the hover surface, the sorted column, the stripe and the surface, so a sorted
  column shows no stripe and the row under the pointer no sorted column. With no token the ranks are `CanvasText`
  mixed into `Canvas` at 7 %, 6.5 % and 6 %, between the stripe (4 %) and the hover surface (8 %), and the selected
  surface at 10 %, light enough that the browser's checked box keeps 3:1 against it.
- A readable and writable query for the connection helper: `createConnection` returns `query`. Reading it gives the
  current query (`sort`, `filters`, `search`, `offset` and `limit`, every field given) as one object that stays the same
  until the query changes; read it from the returned object, not destructured. Writing `connection.query = { ... }`
  replaces the whole query, each field left out taking its default (`{ ...connection.query, offset: 20 }` changes one),
  and sends one request for it, aborting one still running; a query equal to the current one does nothing (`reload()`
  sends it again). A write before mount, in the component's script or a server render, only sets the query and the mount
  sends it; a different query written there drops a first page given as `answer`. A write in an `$effect` never makes
  that effect depend on the helper. See "Reading and writing the query" in
  https://github.com/hniedner/sveltedt/blob/main/docs/guides/connect-a-server.md.
- A query is checked against its type: a written one, the `query` option and the query given to
  `createConnectionRequest`. One whose sort, filters, search, offset or limit the type does not allow (a sort direction
  other than `asc` and `desc`, an object as the search, a negative offset, a limit of 0) is refused: the helper
  calls `onerror` once with an `Error` naming the field and nothing changes or is sent, and `createConnectionRequest`
  throws that `Error`. A written query refused before mount, and a refused `query` option, are reported at mount,
  where the option leaves the table `'failed'`. "Reset table" restores no sort when the initial one breaks its type.
  Build a query read from the page's address field by field from your table's columns and page sizes, and never pass
  parsed JSON through: anyone can put text in a link.
- A readable and writable query for the local data source: `createLocalSource` returns `query` as the connection
  helper does, the query held with every field given, the same object until it changes. Writing
  `source.query = { ... }` replaces the whole query and answers it at once, also in the component's script and during
  a server render; a query equal to the one held does nothing, and one the rows cannot answer (one that breaks its
  type, a column the map lacks, values no sort orders) calls `onerror` once and changes nothing. An offset at or past
  the total starts at the first page, as at creation; the connection helper keeps a written offset as given, because
  only its server knows the total. "Reset table" restores no sort when the initial one breaks its type. See "Reading and
  writing the query" in https://github.com/hniedner/sveltedt/blob/main/docs/guides/local-rows.md.

## Upgrade impact

Not breaking. The row boxes are now inside `td > label.sdt-box` and the header box inside `th > label.sdt-box`,
instead of directly in their cell: a selector of yours that expects the checkbox as the cell's child (for example
`td > input[type="checkbox"]` or `th > input[type="checkbox"]`) needs `.sdt-box > input` instead. Without resizable
columns, the box and details columns no longer take a share of the free width; a layout of yours that relied on their
width sets it with a rule such as `td.sdt-control, th.sdt-control { inline-size: 4rem }`.
The connection helper's `query` is new and changes nothing for a page that does not use it.
`createConnectionRequest` now throws for a query that breaks its type instead of sending it, with the message `onerror`
gets, which names the field; a `query` option that breaks its type is now refused at mount instead of sent. Neither is
breaking for queries of the declared type.
The local source's `query` is new and changes nothing for a page that does not use it; an initial `query` given as
`null`, which made `createLocalSource` throw, is now reported through `onerror` like any query the rows cannot answer,
and "Reset table" after an initial sort that breaks its type now shows the rows unsorted instead of being refused again.

A default look change: selected rows now show the selected surface, where before they showed the row's own. An
application's row class with a background still wins over it, and a cell of a sorted column keeps its rank's surface
over an application's row colour; set the five new tokens with the example set's others (`docs/styling.md`).

## Security

None.

## Screen readers

The versions come from Windows run https://github.com/hniedner/sveltedt/actions/runs/48456413087, the last run on main whose three `nvda` jobs passed.

- NVDA with Firefox: run, NVDA 2026.3, Firefox 159.0, Windows 10.0.26100, image win25-vs2026 20261129.326.1,
  https://github.com/hniedner/sveltedt/actions/runs/48456413087; rows not run: N15 (#753).
- NVDA with Chrome: run, NVDA 2026.3, Chrome 158.0.8127.89, Windows 10.0.26100, image win25-vs2026 20261129.326.1,
  https://github.com/hniedner/sveltedt/actions/runs/48456413087; rows not run: N15 (#753).
- NVDA with Edge: run, NVDA 2026.3, Edge 158.0.4370.61, Windows 10.0.26100, image win25-vs2026 20261207.335.1,
  https://github.com/hniedner/sveltedt/actions/runs/48456413087; rows not run: N15 (#753).
- VoiceOver with Safari: not run, VoiceOver is not driven in CI (decision 011).
