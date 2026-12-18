---
"@coding_doc/sveltedt": patch
---

The pager's page-size select is now at least 24 px high. In Safari it was drawn 23 px high, under the 24 px minimum of
WCAG 2.5.8 (target size). Its height is the line, the padding and the border, or 24 px; a rule of yours that changes the
select's padding or border sets `block-size` too (`block-size: auto` lets it grow), as docs/styling.md says.
