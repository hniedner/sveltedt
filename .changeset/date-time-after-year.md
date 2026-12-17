---
"@coding_doc/sveltedt": patch
---

The local data source's `type: 'date'` now reads a time after a year or a year and month, as ECMAScript's date format
allows (`'2024-02T10:00Z'` orders as 1 February 2024, 10:00 UTC); such text was ordered as empty before.
