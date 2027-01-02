---
"@coding_doc/sveltedt": patch
---

The type of `filterValue` allows null and undefined, which the local data source reads as no text. And the connection helper leaves the answer to a request that was replaced unread.
