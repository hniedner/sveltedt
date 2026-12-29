---
"@coding_doc/sveltedt": patch
---

A table your script mounts into an iframe or a popup goes by that window's size, not by the page's around it: whether the header and the columns stick, and the scroll while a column is dragged to the edge. And in a pane inside an element your CSS scales by two factors, as `scale(1, 0.5)`, Tab scrolls down just as far as it must.
