---
"@coding_doc/sveltedt": patch
---

The reference and the local-rows guide now say when a table column's `value` is read again: at every change of the
filters or the search while the global search or a text filter on that column reads it, once per row for each of the
two; they said "at the next search" and "once per row".
