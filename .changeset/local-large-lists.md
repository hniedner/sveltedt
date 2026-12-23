---
"@coding_doc/sveltedt": patch
---

The local data source filters large lists faster: a categorical filter tries its selected values once for each distinct text of the column instead of once for each row, the global search looks only at the rows the column filters keep, and plain ASCII text is searched in about 40 % less time.
