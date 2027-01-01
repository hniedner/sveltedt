---
"@coding_doc/sveltedt": patch
---

Two small repairs from a second reading of the code.

- A table inside a detail row of a table with resizable columns keeps the padding of its own box and details columns. Before, the outer table took it away.
- When the page number that holds keyboard focus goes, focus moves to the current page's number also where a label you give the button for the first or the previous page reads the same, such as "Page 1". Before, that button took the focus.
