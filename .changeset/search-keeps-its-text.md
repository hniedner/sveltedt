---
"@coding_doc/sveltedt": patch
---

The search field keeps what the user types while the application sets `search` later than the field reports it, as with each answer or in an application compiled with Svelte's `experimental.async`: letters could go missing. A text typed into a server-rendered page before its scripts have come stays in the field and is searched for; it was cut or lost. "Reset table" also ends a search that still waits for its pause, and clears a refused text; until now the search was sent after the reset. Dragging a column shows its landing place also while a detail row holds a table with sticky columns. A blank musical note or hieroglyph counts as a blank label.
