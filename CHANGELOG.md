# @coding_doc/sveltedt

## 1.4.0

A table whose page has no rows, though the total says there are some, now says so in words of its own.
The linked-views guide has a new section for [a table whose rows are
relations](https://github.com/hniedner/sveltedt/blob/main/docs/guides/linked-views.md#a-table-whose-rows-are-relations),
such as the edges of a graph, and the README names [SvelteKG](https://github.com/hniedner/sveltekg), a graph view for
Svelte 5 that can be the second view.

### Upgrading from 1.3.1

Nothing to change in English. If you pass your own `messages`, add `emptyPage`, or this one text stays English. A complete
translation typed as `DataTableMessages` does not compile until it has the new key.

### Minor Changes

- c285355: A page without rows says "No rows on this page." while the `total` of `pageInfo` says there are some, as past the last page. It said "No matching rows." or "No data." beside "Showing 0 to 0 of 34 rows". The words are the new entry `emptyPage` of `messages`: translate it where you translate `noMatch` and `empty`.

## 1.3.1

One correction, for tables whose rows come from a server through the connection helper: a page past the last one no
longer says that no row matches.

### Upgrading from 1.3.0

Nothing to change. If you copied the page that [keeps the query in the
address](https://github.com/hniedner/sveltedt/blob/main/docs/guides/connect-a-server.md#keeping-the-query-in-the-address),
take over its last `$effect`, or Back can return to a page that is no longer there and be sent forward again.

### Patch Changes

- 574657b: The connection helper asks for the last page when the page it asked for lies past it. Pressing "Last page" while a slower search was still loading, or opening a page whose rows were removed meanwhile, showed "No matching rows." although rows matched. An answer without rows whose `recordsFiltered` is above 0 and no more than `start` now sends one more request, for the last page of the new result, and the query follows it. A page that keeps the query in its address should replace the entry of such a page: the guide's example does.

## 1.3.0

The table can now be linked with a second view of the same records, such as a map, a chart or a graph. It reports the
row the user points at and draws the record pointed at in the other view. The new guide [Link the table with a second
view](https://github.com/hniedner/sveltedt/blob/main/docs/guides/linked-views.md) shows how to share that, the selection
and the filtering in both directions, for rows in the browser and from a server. The README now says what each import
adds to a page's download.

### Upgrading from 1.2.0

Nothing to change, unless your project sets TypeScript's `exactOptionalPropertyTypes`: the second entry below says
where your types may need a change.

### Minor Changes

- 082bbaf: Point at a row in the table and in a second view of the same records (a map, a chart, a graph) together. The new `onpointrow` prop is called with the id of the row under a mouse or a pen, else of the row that holds visible keyboard focus, once for each change and with `null` for none. The new `pointedRow` prop draws one row with the hover surface; a selected row keeps its own.
- b6db391: Under TypeScript's `exactOptionalPropertyTypes`, each optional field you only pass in takes an explicit `undefined`, which reads as the field left out: the props of the three components, column definitions, `messages` entries, and the options and column maps of both helpers. So `messages={{ empty: translate("empty") }}` compiles when `translate` may return `undefined`. The types the library also hands back (`DataTableQuery`, `DataTableColumnState`, `DataTablePageInfo` and the search settings) stay as they were. The new type `MessageOverrides` names what a `messages` prop takes. Nothing changes at run time.

  Only with that setting, code that reads such a field back from a type of ours now sees its `undefined`: type a variable that holds a `messages` prop as `MessageOverrides<DataTableMessages>` in place of `Partial<DataTableMessages>`, and wrap a field picked with `Required<Pick<...>>` in `NonNullable`.

### Patch Changes

- a1b12aa: A change of application state that only `rowClass` reads no longer calls `cellClass` for every drawn cell, and the other way round: marking a row of a large page from your own state costs far fewer calls.

## 1.2.0

Column widths for screen readers, and faster filtering of large local lists. A press on "Narrower" or "Wider" in the
column chooser is now announced with the column's new width, as a move already was. With 100,000 local rows of 20
columns, a categorical filter with most of 500 values selected answers in about 75 ms instead of 840, and a search in
about 660 ms instead of 1,050 (measured in Node 26). The table and the pager also hold under Svelte's
`experimental.async`: the library's whole unit suite now runs in that compile mode too.

### Upgrading from 1.1.1

Nothing to change for most applications. If you translate the table's words, add the new message `columnResized`,
called with the column's `label` and its new `width` in CSS px; without it the announcement is in English ("Name width
210 pixels"). An object you typed as the whole `DataTableMessages`, not as a part of it, needs the new entry to compile.

### Minor Changes

- 28c96e5: A press on "Narrower" or "Wider" in the column chooser is announced to screen readers with the column's new width ("Name width 210 pixels"), as a move already is. The new `columnResized` message replaces the words. An application that changes one entry of `columnState.order` or `columnState.widths` in place, in its own `$state` object, now gets the announcement of a move and of a new width; before, a move applied that way was not announced.

### Patch Changes

- b17da91: Compiled with Svelte's `experimental.async`, the table no longer throws when `rows` change together with a `getRowId`, a column's `cell`, a `detail` or a `selection` that cannot read the rows given before, and the pager no longer drops keyboard focus when its next props remove the focused page number.
- cd9742b: The descriptions your editor shows for the public types no longer name the project's internal requirement ids.
- 3bc9fcf: The local data source filters large lists faster: a categorical filter tries its selected values once for each distinct text of the column instead of once for each row, the global search looks only at the rows the column filters keep, and plain ASCII text is searched in about 40 % less time.

## 1.1.1

Fixes for both helpers, the pager and the filter dialogs, found in a review of the whole code base. The one to upgrade
for: an application that called the connection helper's `reload()` or an intent such as `table.onsearch` inside an
`$effect` sent its requests twice, and asked a failing server again without end. Links to a later page now work with
local rows that arrive after the page has loaded. The package also describes itself fully on npm, and the README starts
with the two short examples most applications need.

### Upgrading from 1.1.0

Nothing to change for most applications. Four things behave differently:

- An `$effect` that calls `reload()` or an intent of either helper follows only what the effect itself reads: not the
  helper's state, and not what your `send` or `onerror` reads. Read in the effect what it should follow.
- `connection.table.onsearch`, called from plain JavaScript with a value that is neither text nor `null` or `undefined`,
  is refused through `onerror`; before, the value was sent as text.
- `createLocalSource` keeps a starting or written offset until `rows` first gives a row. Until then, and for good if the
  list stays empty, `source.query.offset` and `source.pager.offset` read that offset, where they read 0 before, and the
  pager shows no current page. While your rows are on their way, leave the pager out, as the local-rows guide shows.
- The text of a filter dialog has normal weight, where it took the column header's bold.

### Patch Changes

- 9a6435d: `createConnection`: `reload()` and the intents (`table.onsearch`, `table.onretry`, `pager.onpage` and the others) can be called in an `$effect` without making it depend on the helper's own state. Before, the answer ran the effect again, which sent the request twice, and a failing server was asked again without end. `table.onsearchsettings` with settings equal to the current ones now sends nothing on a later page too, and keeps the page. `table.onsearch` reads `null` and `undefined` as no search and refuses any other value that is no text, as `table.onsort` and `table.onfilters` do.
- a64bc61: `createLocalSource` keeps a starting offset while the row list is still empty, so a link to a later page opens there when the rows arrive after creation; before, it opened the first page. An offset written to `query` in the meantime is kept the same way. An intent such as `table.onsearch` called in an `$effect` no longer makes the effect depend on the source, which undid a later page change.
- cdf0004: The package's description, keywords, home page and issue address are complete, it declares its stylesheet as its only side effect, and it ships `CHANGELOG.md`. The README starts with the two helpers, lists every feature, says when another library fits better, and states the version promise that holds since 1.0.0: only a major release may break.
- f89e998: Inside a shadow root the pager now keeps keyboard focus when the focused page button disappears: it moves to the current page's button, as it does elsewhere. In a filter dialog a long option without spaces, such as an e-mail address, wraps instead of making the dialog scroll sideways, and the dialog's text is no longer bold like the column header it belongs to.

## 1.1.0

Search options, and a recipe for ranked search. A table can now let its users choose how the search matches, for
example by the words or by their meaning: give `createConnection` (or `DataTable`) a list of `searchOptions`, and the
table shows one labelled select per option beside its search field. Declare an option only where your server supports
it, so the select appears only when there is something to choose. The connection helper keeps the choice in its query:
"Reset table" restores the starting choice, "Cancel" during a slow search restores the choice of the rows on screen,
and a saved query whose option or choice you later remove still loads, at the first choice. The helper hands the
choice to your `send` and adds nothing to the request itself, so the DataTables wire protocol is unchanged; your
`send` adds your server's own parameter.

The server guide's "Ranked search results" recipe shows it end to end: rows a semantic search ranks best first, a
"Match" select between meaning and words shown only where the server has search by meaning, the caption naming the
best-first order only while it applies, and the datatables-backend calls that answer it (`ranked=` from 1.6.0,
`query_vector=` from 2.1.0). The test site's ranked page proves each step in Chromium, Firefox and WebKit.

### Upgrading from 1.0.0

Nothing to change. Without `searchOptions` the table, the connection helper and the requests they send are as they
were. TypeScript: `DataTableQuery` is unchanged; `ConnectionQuery` is now `DataTableQuery & ConnectionSearchSettings`
and `connection.query` is typed `ConnectionHeldQuery`, which is still a `Required<DataTableQuery>`, so code that reads
or writes the query compiles as before. The table and pager's bundle grows by about 0.66 kB gzipped (its size budget is now
38 kB).

### Minor Changes

- b240b1f: `DataTable` shows search options beside its search field: with `searchOptions`, one labelled select per option, one
  entry per choice, showing `searchSettings`; a choice calls `onsearchsettings` with the whole next record. Give an
  option only where your server supports it, such as matching by meaning where the server has search by meaning: the
  table shows no control for an option it is not given. A change of a setting is spoken by the live count as a search
  is, and text typed in the search field but not applied yet stays. Options or settings that break their type, and
  options without `onsearchsettings`, show the invalid-input alert (`searchOptionsInvalid`, `searchSettingsInvalid`,
  `searchSettingsHandlerMissing`), with "Reset table" kept. The connection helper's `table` passes all three on.
  Without `searchOptions` the table looks and behaves as before (a server render holds two more of Svelte's empty
  block markers).
- 71448c6: The connection helper takes search options: `createConnection({ searchOptions })`, each a `DataTableSearchOption`
  with an `id`, a `label` and two choices or more, such as matching the words or the meaning. Declare an option only
  where your server supports it. The query then holds `searchSettings`: every option at one of its choices, the first
  for one given none, or given a value that is no choice of it, while an entry that names no option is dropped, so a
  stored query outlives an option or a choice you remove later. A change goes to the first page with the order kept.
  "Reset table" restores the initial settings, and "Cancel" restores the settings of the rows on screen. `send`
  receives the request's `query` in its context: add the setting to your request there, as the helper writes nothing
  new into it. `table` passes `searchOptions`, `searchSettings` and `onsearchsettings` on. Without `searchOptions`
  nothing changes. `DataTableQuery` is unchanged; `ConnectionQuery` is now `DataTableQuery & ConnectionSearchSettings`,
  and `connection.query` is typed `ConnectionHeldQuery`, which is still a `Required<DataTableQuery>`.

## 1.0.0

The stable release. Every must of SvelteDT's product requirements is met and proved by tests that pass in CI in each
browser engine it applies to; the 1.0.0 audit closed the last gaps (#1722). 1.0.0 adds no feature: since 0.20.0 the
tests and the documentation changed. The local-rows guide's example of rows that arrive later is now a tested page;
the styling guide now covers Tailwind class names in hook classes, cascade layers, the properties the table sets
inline and the tokens a hook class reaches; and the accessibility statement marks five more WCAG criteria as proved
(1.3.1, 1.4.3, 3.3.1, 4.1.2 and 4.1.3), with NVDA passing in Firefox, Chrome and Edge.

From this release on the interface is stable under semantic versioning. A breaking change comes only in a major
release: removing an `exports` path or condition; removing or renaming a prop, callback, snippet, message key or token;
changing a payload shape, a default role or a default English accessible name; raising the Svelte or browser floor;
removing or renaming one of the nine public classes or moving it to another element; removing a documented ARIA state
selector; changing a variant's default or the element a hook lands on. A change to a token's fallback value comes in a
minor release, named in its notes. A deprecation comes in a minor release, with a documented replacement and a warning
in development builds, and the removal only in the next major. Every other `sdt-*` class is internal and can change in
any release.

### Upgrading from 0.20.0

Nothing to change. Between v0.20.0 and 1.0.0 the package's source changed only in comments and in one internal rewrite
with the same output (the column separator's value text); the API reference, the stylesheet, the `exports` of
`package.json` and the Svelte peer range are as they were.

### Major Changes

- eb8407b: 1.0.0, the stable release. Nothing changes for an application on 0.20.0: since 0.20.0 the package's
  behaviour, types, stylesheet and exports are as they were. From this release on, a breaking change comes only in a
  major release.

## 0.20.0

A minor release with one accessibility change. A filter button no longer carries `aria-expanded`; its `popovertarget`
and the dialog it opens give the state. A screen reader hears the button collapsed once its dialog is closed; NVDA with
Firefox, which said "expanded" there, said "collapsed" in 7 of 8 test runs, and may still say "expanded" just after
the dialog closes, as Firefox can report the focus before the state change (#1714). An open dialog's button keeps its
marked border, so nothing changes on screen. A rule of yours that selects `[aria-expanded="true"]` on the filter button
should select `:has(+ [popover]:popover-open)` instead, which is why this is a minor release.

### Minor Changes

- d6b18a5: A filter button no longer carries `aria-expanded`: its `popovertarget` and its dialog give the open or closed state,
  which Firefox with NVDA then mostly reads as "collapsed" once the dialog is closed, where it read "expanded" (#1714). An application
  that styles `[aria-expanded="true"]` on the filter button selects `:has(+ [popover]:popover-open)` instead. The look
  is unchanged.

## 0.19.0

A minor release with two new public classes and one keyboard change. `sdt-control` (the cells of the selection column
and the details column) and `sdt-box` (the label around each selection box) are public classes now, nine in all: a rule
of yours may size those columns or style the box, and removing either class or moving it to another element is from
now on a breaking change. The table's scroll region is a Tab stop whenever the user can scroll it, on either axis: if
your application caps the region's height, Safari users now reach it with Tab, as Chromium and Firefox users already
did, and a region that scrolls nothing (as without the package stylesheet) is no longer a Tab stop. Under a reset such
as Tailwind's Preflight, four parts of the table now compute the same border style as without one; nothing changes on
screen.

### Minor Changes

- b580afb: `sdt-control` and `sdt-box` are public classes now, nine in all. `sdt-control` is on the header and body cells of the
  selection column and the details column, so `td.sdt-control, th.sdt-control { inline-size: 4rem }` sets their width
  while the columns are not resizable (with resizable columns the component pins both to its own width). `sdt-box` is the
  label around each selection box, the box's pointer target of at least 24 by 24 px; `.sdt-box > input` reaches the box.
  Removing either class or moving it to another element is now a breaking change. Nothing an application has written
  changes: both classes were already on those elements.

### Patch Changes

- 6ef4cbd: Some parts of the table now compute the same border style whether or not the page has a reset that gives every
  element a solid zero border, such as Tailwind's Preflight. Under such a reset, the column grips, the resize separators,
  the pager and the filter dialog's option boxes now compute `border-style: none`, as they already did without one, so
  they match the other parts of the table. Nothing changes on screen.
- b97dbbd: The table's scroll region is a Tab stop exactly while the user can scroll it, on either axis. If an application caps
  the region's height, its rows scroll vertically and the region is now a Tab stop, so keyboard users can reach and
  scroll it in Safari too. Before, it was a stop only while the table was wider than the region. A region that is no
  scroll container, as without the package stylesheet, is no longer a Tab stop when the table is wider than it.
- deef4f5: The reference for `createLocalSource`'s `rows` option no longer claims that the list is read again "before the page
  updates": Svelte runs the source's effects and the page's update in one flush, so no application can observe an order
  between them. The behaviour is unchanged: `rows` is read again whenever what it reads changes.

## 0.18.1

A patch release of fixes and corrections from a full review of the code base. The pager's page-size select is now at
least 24 px high in every engine (Safari drew it 23 px high, under the 24 px target size); a rule of yours that changes
its padding or border now sets `block-size` too, as its entry below says. The local data source reads a time after a
year or a year and month as a date; a starting `query` given to `createConnection` that is not an object now gets the
message "The query is not an object.", as `createConnectionRequest` gives; and the reference and the guides now say
exactly when requests are sent and values read again, with the connect-a-server guide's server load no longer passing an
error answer's rows and counts to the page.

### Patch Changes

- a045ee1: The local data source's `type: 'date'` now reads a time after a year or a year and month, as ECMAScript's date format
  allows (`'2024-02T10:00Z'` orders as 1 February 2024, 10:00 UTC); such text was ordered as empty before.
- 5128a7f: `createConnection` refuses an initial `query` that is not an object (such as `null`) with the same message
  `createConnectionRequest` throws for it, "The query is not an object.", instead of a message about its limit.
- 77e8726: The pager's page-size select is now at least 24 px high. In Safari it was drawn 23 px high, under the 24 px minimum of
  WCAG 2.5.8 (target size). Its height is the line, the padding and the border, or 24 px; a rule of yours that changes the
  select's padding or border sets `block-size` too (`block-size: auto` lets it grow), as docs/styling.md says.
- a60600c: Reference and guide corrections: `createConnection` names a write to `query` (one that changes it) among the calls that
  send a request and `answer` among the options read once; the `query` setter says that after unmount only a query that
  breaks its type is refused; `heading` renders after the "Skip past table" link; `cellBorders` draws its borders between
  the footer's cells too. The connect-a-server guide's `firstAnswer` no longer passes an error answer's rows and counts to
  the page, and the styling guide asks to check the muted marks against a surface your page paints on the header row.
- a045ee1: The reference and the local-rows guide now say when a table column's `value` is read again: at every change of the
  filters or the search while the global search or a text filter on that column reads it, once per row for each of the
  two; they said "at the next search" and "once per row".

## Earlier releases

The notes of 0.1.0 to 0.18.0 are on [the GitHub releases page](https://github.com/hniedner/sveltedt/releases).
