---
"@coding_doc/sveltedt": minor
---

A filter button no longer carries `aria-expanded`: its `popovertarget` and its dialog give the open or closed state,
which Firefox with NVDA then reads as "collapsed" once the dialog is closed, where it read "expanded". An application
that styles `[aria-expanded="true"]` on the filter button selects `:has(+ [popover]:popover-open)` instead. The look
is unchanged.
