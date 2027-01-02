---
"@coding_doc/sveltedt": patch
---

One row without a value no longer stops the search of the others. With the local data source, a `filterValue` that returned null or undefined for a single row refused every search, and every filter on that column: the table went on showing the rows it showed before, as if they matched, or, when such a row came with a new list during a search, said "The data could not be loaded." Now null and undefined count as no text, as they already did for a column's plain value and for the text its cell shows.
