---
"@coding_doc/sveltedt": patch
---

A change of application state that only `rowClass` reads no longer calls `cellClass` for every drawn cell, and the other way round: marking a row of a large page from your own state costs far fewer calls.
