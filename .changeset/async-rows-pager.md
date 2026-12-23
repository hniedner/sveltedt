---
"@coding_doc/sveltedt": patch
---

Compiled with Svelte's `experimental.async`, the table no longer throws when `rows` change together with a `getRowId`, a column's `cell`, a `detail` or a `selection` that cannot read the rows given before, and the pager no longer drops keyboard focus when its next props remove the focused page number.
