---
"@coding_doc/sveltedt": minor
---

In the local data source, `!` with one symbol leaves out the rows that hold it, whichever the symbol: `!%` and `!#` did nothing, while `!$` and `!+` left rows out. A letter or digit after `!` is still ignored, as in DataTables. And a column's text filter of marks alone, such as `"`, keeps the rows that hold them; before, every row stayed while the badge said that the filter applied.
