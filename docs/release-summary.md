## What changed for adopters

- A first page loaded on the server: `createConnection` takes a new option, `answer`, the answer body your server loaded for the initial `query` (in a SvelteKit `load` function, for example). The table shows it from the start, so the server's HTML already holds its rows and the pager, and no request goes out on mount; the helper's first request then sends `draw=2`, as DataTables does after `deferLoading`. An `answer` that cannot be read, or a query that sorts or filters by a column id no map entry serves, starts the table in its failed state with "Try again", and `onerror` is called once, at mount, so never on the server.
- `createConnectionRequest(options, query)`, a new export of `@coding_doc/sveltedt/connection`: the request the helper sends for a query with the given column map and `form`, as `draw=1`, so a server load can fetch the first page from a DataTables backend with exactly that request. It returns `URLSearchParams` in the bracketed or dotted form and the plain object for `form: "json"`, typed by the `form` you pass, and throws, with the message `onerror` would receive, when the query names a column id no map entry serves.

## Upgrade impact

Not breaking. A connection created without `answer` behaves as before.

## Security

None.
