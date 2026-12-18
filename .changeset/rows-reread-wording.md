---
"@coding_doc/sveltedt": patch
---

The reference for `createLocalSource`'s `rows` option no longer claims that the list is read again "before the page
updates": Svelte runs the source's effects and the page's update in one flush, so no application can observe an order
between them. The behaviour is unchanged: `rows` is read again whenever what it reads changes.
