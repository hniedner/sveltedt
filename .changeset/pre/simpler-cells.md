---
"@coding_doc/sveltedt": patch
---

A large page takes less memory and time: 1,000 rows of 15 text columns hold 57 MB in Chromium where they held 81, and the first table, a sort and the first letter typed in the search take about 12 % less time, a new page 7 to 12 %. The elements, their classes and their texts are the same. One difference: a column object that had no `cell` at all and is then given one, as for an inline edit, draws that column's `<td>` elements anew; where your page keeps such an element, write `cell: undefined` from the start. The styling guide says why a long, wide table is quicker in a pane. And sticky cells keep their place when your page changes `rowHeader` in place in `$state` columns.
