---
"@coding_doc/sveltedt": patch
---

Found by two outside readings of 1.7.0:

- **A cleared search without matches.** When a search had found nothing and the reader cleared it, the table said "No data." until the rows came. It now keeps "No matching rows." for that time. The same held for a cleared column filter.
- **Guides and reference.** They now say which date texts `type: "date"` reads (a time needs its colons), that a sort as number or string refuses a `Date`, that a changed row needs a new object as well as a new list, how to let a third sorted column do nothing, and that a dialog on the page's own path needs a condition of its own in the example that keeps the query in the address. The README's first example passes `pageInfo`, so a page turn is announced to screen readers. In the example with a transport of your own, the pager no longer names rows that an empty page does not have. The example that reads rows in pieces starts its total again at 0 for a new list.
