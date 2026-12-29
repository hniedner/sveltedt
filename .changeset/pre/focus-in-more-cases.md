---
"@coding_doc/sveltedt": patch
---

Keyboard focus stays in the table in two more cases. A table your script mounts into an iframe or a popup keeps focus as any other, and leaves it where the user goes in the page around it. And with `stickyHeader="region"` what holds focus stays in view: as the rows of another query come, and under Tab where the region reaches past the window. The features page now names what it does not do: a button you disable while its request runs loses focus, so give it `aria-disabled` instead. The repairs of this version add 0.3 kB to the table and pager and 0.5 kB with `./local`; their size limits are 39 and 45.5 kB, 0.5 kB more each, Svelte's runtime included.
