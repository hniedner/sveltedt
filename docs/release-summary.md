## What changed for adopters

The local data source, for rows the application holds instead of a server.

- Its query function, `createQuery`: it takes the rows, a column map and a locale, and answers a query with one page of rows and the counts the pager shows. A bad query or column map is refused with a message that names it and holds no row value. The same function runs in the browser, on a Node server and in tests.
- `DataTableQuery`, the query shape that the connection helper and the local data source read, exported from the package root. `ConnectionQuery` is now another name for it.

## Upgrade impact

Not breaking. Nothing changes for code written for 0.1.0.

## Security

None.
