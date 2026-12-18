---
"@coding_doc/sveltedt": patch
---

`createConnection` refuses an initial `query` that is not an object (such as `null`) with the same message
`createConnectionRequest` throws for it, "The query is not an object.", instead of a message about its limit.
