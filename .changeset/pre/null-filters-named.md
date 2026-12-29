---
"@coding_doc/sveltedt": patch
---

Calling the `onfilters` of `createConnection` or `createLocalSource` with `null` clears the filters as before, and the console now says so in development: a query whose filters are `null` is refused, so a slip that hands over `null` showed every row with nothing to tell why.
