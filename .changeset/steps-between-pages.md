---
"@coding_doc/sveltedt": patch
---

From an address that starts between two pages, such as `offset=4` with five rows a page, "Next" and "Previous" now show
the rows right after and right before those on screen. Before, "Next" showed some of the same rows again. This is how
DataTables steps too. "Next" is off as soon as the last row is on screen.
