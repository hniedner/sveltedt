---
"@coding_doc/sveltedt": minor
---

**A search, filter or sort that cannot be done no longer looks like a result.** With rows held in the page
(`createLocalSource`), the table kept the old rows without a word when one of your functions threw for a row, a search
took longer than `maxTime`, or a column held values that no sort can order. The search field said "lung", and all rows
were still there. Now the table says "The data could not be loaded." and shows no rows. The search text, filters and sort
stay as asked, so the user can change them or press "Reset table". You can reword the sentence with `messages.failed`.
`source.query` then holds the refused request: a page that copies it into its address should look at
`source.table.status` first.
