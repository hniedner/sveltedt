---
"@coding_doc/sveltedt": patch
---

One row without a value no longer stops the search of the others. With the local data source, a `filterValue` that returned null or undefined for a single row refused the whole search: the table went on showing every row as if all of them matched, or, when such a row came with a new list, said "The data could not be loaded." Now null and undefined count as no text, as they already did everywhere else.
