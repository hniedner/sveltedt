---
"@coding_doc/sveltedt": patch
---

A filter's dialog and "Columns" stay inside the window when their button stands partly past its edge, as on a page that
is scrolled sideways. Before, the dialog was cut by as much as the button. Near the far edge of the window a filter's
dialog now ends where its button ends; before, it lay against the edge.

In Chrome and Edge, a long dialog of a table whose text direction differs from the page's stands in the middle of the
window; before, its lower end was out of reach.
