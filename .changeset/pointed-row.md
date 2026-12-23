---
"@coding_doc/sveltedt": minor
---

Point at a row in the table and in a second view of the same records (a map, a chart, a graph) together. The new `onpointrow` prop is called with the id of the row under a mouse or a pen, else of the row that holds visible keyboard focus, once for each change and with `null` for none. The new `pointedRow` prop draws one row with the hover surface.
