---
"@coding_doc/sveltedt": minor
---

The table can scroll in a pane of its own: with `stickyHeader="region"` the rows scroll inside the table's region, under a header row that sticks to its top, while the search field and the buttons above stay in place. Give the table's root a `max-block-size` or a `block-size` in your stylesheet. After a new page, page size, sort, filter or search the region goes back to its top, unless focus is in a row, which then comes into view. The page still scrolls by default, and `stickyHeader={true}` is as before.
