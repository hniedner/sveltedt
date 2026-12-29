---
"@coding_doc/sveltedt": minor
---

A query over texts that someone stored to be slow no longer holds a server for minutes. On a server, `createLocalQuery` stops a query that takes longer than 10 seconds and 0.1 ms for each row, and so does `createLocalSource` as it renders the first page: it throws an `Error` that names the column at work and what to do. The new option `maxTime`, in milliseconds, sets another limit, and `Infinity` none. In a browser there is no limit unless you set one; a web worker counts as a server, as it has no `window`. Who notices: a server or a web worker whose own rows need longer than that, where such a query was answered before; set `maxTime` there. Each request that is stopped still takes that long, so keep the limits on requests, and let `sortValue` and `filterValue` read only the beginning of texts that strangers can store.
