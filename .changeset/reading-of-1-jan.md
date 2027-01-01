---
"@coding_doc/sveltedt": patch
---

Three small repairs from a reading of the code.

- While a column is dragged in the column chooser, the line that shows where it will land is drawn at its full 3 pixels again. Since 1.4.1 only half of it was visible.
- "Reset table" ends a search that was typed and not sent yet. Before, it could still send the applied search once more, without its outer spaces, where the application had set one with spaces.
- When a local column with a declared `type` cannot sort a value, the error names only what that type can sort. Before, it could recommend a date for a column of type `string`, which fails in the same way.
