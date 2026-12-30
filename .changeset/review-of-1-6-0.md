---
"@coding_doc/sveltedt": patch
---

Repairs of faults that a review of 1.6.0 found:

- **A page without rows.** Where a server counts more rows than it can give, as a search engine does past its first
  10,000, the last pages are empty. The line below the table, and the text a screen reader speaks, said "Showing 10,001
  to 10,010" there. They now say "Showing 0 to 0". The connection helper tells the pager so by a new property,
  `emptyPage`; if you fill the pager yourself, you can set it too.
- **Dates without hyphens.** A column of `type: "date"` read `20240105`, as many exports write a date, as no date and
  sorted it first. It now sorts as 5 January 2024.
- **New rows and a page in one step.** Where your code gave `createLocalSource` new rows and wrote its `query` right
  after, the page was checked against the old rows, and the table could open at the first page instead.
- **Keyboard focus out of view.** In a table wider than its place, the filter button that takes focus after its badge is
  cleared, and a column's separator after a key made the column wider, could lie outside the visible part. So could the
  button "Move to end" in a long list of columns. They are now scrolled into view.
- **The hint of a sorted column.** The description of its sort button said that Shift+Enter adds the column to the sort.
  It is in the sort already, so the description now says that this changes only this column in the sort.
