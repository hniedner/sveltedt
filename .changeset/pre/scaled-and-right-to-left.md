---
"@coding_doc/sveltedt": patch
---

Inside an element your CSS scales, by `zoom` or `transform: scale`, a column's width follows the pointer, the sticky columns stand side by side without a gap or an overlap, the focus scroll moves only as far as it must, and the line of a dragged column stands at the column's edge. And for a wide table with a sticky header inside an element with `dir="rtl"` in a left-to-right page, whose last columns cannot be scrolled to, use the new `stickyHeader="region"`: its region scrolls to each column there too. `dir="rtl"` on `html` helps as before.
