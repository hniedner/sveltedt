---
"@coding_doc/sveltedt": minor
---

`multiSort={false}` lets people sort by one column only: a press with Shift does the same as one without it, and the sort
buttons' descriptions for screen readers no longer name Shift. Without the property nothing changes. If you translate
`messages.sortDescription`, it now gets `multiSort` too: leave out what you say of Shift where that is false.
