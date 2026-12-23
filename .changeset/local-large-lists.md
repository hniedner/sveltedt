---
"@coding_doc/sveltedt": patch
---

The local data source filters large lists faster: a categorical filter's time no longer grows with the number of selected values times the rows, the global search looks only at the rows the column filters keep, and plain ASCII text is searched in about 40 % less time.
