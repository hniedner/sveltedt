---
"@coding_doc/sveltedt": patch
---

What a text of your data holds no longer replaces the table by "This table cannot be shown." Two options with the same label are two choices, two with the same value are one; an option without a visible label, a value selected twice, and a row whose name for its box or its details button is blank are now shown: the option by its value, the row by its id. The alert still shows for a prop of the wrong shape, and where two things cannot be told apart: two rows with one id, two columns with one id or label. Any kind of value your data holds, a null, a number, a list or an object, is read as text in a cell, in an option's value or label, in a row's name and as a row's or cell's class. The local source searches, filters and sorts by that text, where one list or object in a column refused all three. In a `number` or `date` column a value that is none counts as empty, and a number in a `date` column is a time in milliseconds.
