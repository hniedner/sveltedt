---
"@coding_doc/sveltedt": patch
---

`createLocalSource` keeps a starting offset while the row list is still empty, so a link to a later page opens there when the rows arrive after creation; before, it opened the first page. An offset written to `query` in the meantime is kept the same way. An intent such as `table.onsearch` called in an `$effect` no longer makes the effect depend on the source, which undid a later page change.
