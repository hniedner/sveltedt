---
"@coding_doc/sveltedt": patch
---

Keyboard focus is kept in more cases: when the options of an open filter dialog change or its filter goes, and, in Chromium, when a row that holds focus moves while its columns change too; and, in an application compiled with Svelte's `experimental.async`, in the pager as its page numbers change. `onpointrow` reports nothing for a row that only moves, and is called just after the table has drawn a change. The box of a row or a page goes back to what is selected also when your `onselectrow` or `onselectpage` throws.
