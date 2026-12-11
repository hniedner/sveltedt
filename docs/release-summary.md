## What changed for adopters

- The live row count answers each search, filter and sort: after one, the count is spoken once, 400 ms after the last change of the query or the end of a load, also when the number stays the same (a search that still fills the page is answered again, though the count did not change). Quick steps in a row, such as typing or a sort pressed twice, are spoken once, 400 ms after the last. A table that sets `busy` while it loads, or `status` to `loading`, speaks the count 400 ms after the answer is shown. On a page load and in the server render the count is there at once and nothing is spoken.
- The live count says where the rows shown stand: a new `DataTable` prop, `pageInfo`, takes the four numbers the pager is given (`offset`, `limit`, `total` and `unfilteredTotal`, type `DataTablePageInfo`), and a table given it speaks the pager's own line in place of the row count ("Showing 11 to 20 of 57 rows", with "(filtered from 100 total rows)" where the pager's line has it). A change of the page or the page size is answered as a search, a filter or a sort is, 400 ms later. The local data source and the connection helper give it as `table.pageInfo`, so a table spread from either says the line, a page change that keeps the row count included; the pager's own props object may be passed too, as other keys are not read. A `pageInfo` that is not of its type is invalid input (the fault `pageInfoInvalid`, "The page position is not valid."). The line's words are the pager's `info` and `infoFiltered`, now also keys of the table's `messages` with the same defaults: give a translation to both components. A total that changes with no change of the query (rows pushed or polled) empties the count until the next search, filter, sort, page change or load, so it is not spoken; set `busy` while an answer is on its way, or a late answer's line is held unspoken too.
- A find field in the column chooser: with more than 10 columns, hidden ones included, the chooser shows a field "Find columns" above its entries, as a categorical filter's dialog does above more than 10 options. Typing narrows the entries shown to those whose label contains the text, ignoring case; it emits nothing, and the text is gone when the chooser reopens. While no entry matches, a status message says "No columns match.". A box or move button pressed while the list is narrowed acts on all columns: "Move earlier" steps past a column the text hides, and the move is announced with the column's place among all of them. The chooser opens with focus in the field. Its words are the new `messages` keys `findColumns` ("Find columns") and `noColumns` ("No columns match.").
- The table's script is about 2.2 KB smaller (gzip): body cells no longer use a dynamic element. The cells and what they hold are as before; a server-rendered table writes about 4 bytes more per body cell before compression, the same after it.

## Upgrade impact

The API is not breaking: `pageInfo` is a new optional prop. For types, a complete `DataTableMessages` object of yours (typed so, not `Partial`) now needs `info`, `infoFiltered`, `findColumns` and `noColumns`: add them or type it `Partial<DataTableMessages>`; the `messages` prop takes a partial object as before.

With more than 10 columns the chooser opens with focus on its new find field, the chooser's first Tab stop, before the first box: a test of yours that expects focus on the first box after a press on "Columns", or counts the chooser's stops, counts one more there.

The live row count waits 400 ms after a change of `sort`, `filters` or `search`, the end of a load, or (without `pageInfo`) a new count: a test of yours that reads it right after such a change now finds it empty and needs to wait (with fake timers, advance 400 ms). A table that loads without setting `busy` may have its old count spoken; set `busy` while an answer is on its way. A table spread from either data source now says the pager's line ("Showing 1 to 10 of 57 rows") where it said "10 rows displayed", and rows the local source is given with no change of the query (a list your page narrows outside the table) are no longer spoken: give that narrowing to the table as a search or filter.

## Security

None.

## Screen readers

The versions come from Windows run https://github.com/hniedner/sveltedt/actions/runs/48637083636, a run of the release's pull request (on d423241f), whose `nvda` jobs passed.

- NVDA with Firefox: not run, deferred to the last milestone before 1.0.0 (PRD-A5).
- NVDA with Chrome: run, NVDA 2026.3, Chrome 158.0.8127.89, Windows 10.0.26100, image win25-vs2026 20261129.326.1, https://github.com/hniedner/sveltedt/actions/runs/48637083636; rows not run: N15 (#753).
- NVDA with Edge: run, NVDA 2026.3, Edge 158.0.4370.45, Windows 10.0.26100, image win25-vs2026 20261129.326.1, https://github.com/hniedner/sveltedt/actions/runs/48637083636; rows not run: N15 (#753).
- VoiceOver with Safari: not run, VoiceOver is not driven in CI (decision 011).
