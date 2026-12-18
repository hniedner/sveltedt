---
"@coding_doc/sveltedt": patch
---

Some parts of the table now compute the same border style whether or not the page has a reset that gives every
element a solid zero border, such as Tailwind's Preflight. Under such a reset, the column grips, the resize separators,
the pager and the filter dialog's option boxes now compute `border-style: none`, as they already did without one, so
they match the other parts of the table. Nothing changes on screen.
