## What changed for adopters

The local data source, for rows the application holds instead of a server.

- Its query function, `createLocalQuery`, from `@coding_doc/sveltedt/query`: it takes the rows, a column map and a locale, and answers a query with one page of rows and the counts the pager shows. A bad query or column map is refused with a message that names it and holds no row value. The same function runs in the browser, on a Node server (plain Node imports it, with no bundler) and in tests.
- Sorting in `createLocalQuery`, by one column or several: each value by its own kind (numbers, dates, booleans, text), text by a collator for the given locale ("item2" before "item10", case ignored), empty values first, and tied rows in DataTables' order. A column can declare its type (`number`, `date` or `string`) for values held as text, or give a `sortValue`. A locale the host cannot collate is refused rather than replaced by the host's own.
- Filters and the global search in `createLocalQuery`, as DataTables' smart search: words in any order, quoted phrases, `!` to exclude, case and accents ignored, the dotted and the dotless i alike. A categorical filter keeps the selected values, and its option for "no value" the rows without one. A column can give a `filterValue`, the text its filters and the search match, or keep the search out with `searchable: false`; dates are searched as `String(date)`, which depends on the time zone. An error the application's own column function throws is passed on as the `cause` of one that names the column and the row.
- `createLocalQuery` reuses its work between the queries of one function: a column's sort values are read once, a page change reads no row, and a sort change under the same filters and search does not filter again. It keeps only integers between queries (4 bytes per row for each sorted column, the order and the filtered rows), never a copy of a row or its text.
- `createLocalSource`, from `@coding_doc/sveltedt/local`, the local data source's reactive wrapper: it gives `DataTable` and `Pagination` the same props as the connection helper, without its transport, and answers each sort, filter, search and page change at once through `createLocalQuery`. Its rows come from a function, `rows: () => data.rows`, read again when what it reads changes, so rows from a `load` function, a prop or a fetch update the table; the server-rendered page shows the first page. A failure (an unknown column, a value no sort orders, rows that cannot be read) goes to `onerror`, or to the console without one; a refused change leaves the table as it was. New rows that leave the page past the end show the last page. Rows that arrive later (a fetch): pass `DataTable` the `status` `"loading"` until they arrive, as the README shows. Stated limit: a page change, or a search, filter or sort that keeps the number of rows on the page, is not announced to screen readers.
- `PaginationQueryProps`, the pager props a helper holds, exported from the package root; the connection helper's `pager` uses it.
- `DataTableQuery`, the query shape that the connection helper and the local data source read, exported from the package root. `ConnectionQuery` is now another name for it.
- On `DataTable`, `rowClass({ row })` adds classes to a body row's `tr` and `cellClass({ row, column })` to a body cell's `td`, after the column's `class`, from your data: each returns a string, or `undefined` or `null` for none, and is called again when a row is a new object or reactive state it reads changes. A hook that is not a function, returns anything else or throws shows the invalid-input alert and logs `classInvalid`; "Reset table" stays there, as for the column's `class`.

## Upgrade impact

Not breaking. Nothing changes for code written for 0.2.0.

## Security

None.

A server route that passes a client's query to `createLocalQuery` should cap the length of its search and filter texts first: a search's cost grows with the rows, the searchable cells and the words of its text, about 7 ns per row, cell and word (the README gives the measurements).
