---
"@coding_doc/sveltedt": patch
---

From Svelte 5.62.0 on, Svelte's compiler warns that the template tag `{@const …}` is deprecated. The table used it, so a
build that shows the warnings of installed packages showed 20 of them for SvelteDT. The table now uses the tag that
replaces it, `{const …}`, and compiles without a warning. Nothing changes on the page, and Svelte 5.59.2 is still the
oldest version you can use.
