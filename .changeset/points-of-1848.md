---
"@coding_doc/sveltedt": patch
---

More repairs from the review of 1.6.0, for situations that are less common:

- **"Previous" leaves no rows out.** On a page that starts between two page borders, as from a link with `offset=25` and
  ten rows a page, "Previous" went to row 11 and skipped rows 21 to 25. It now goes to row 21.
- **A form's reset button.** Where a form around the table was reset, the boxes and the search field looked empty while
  the rows stayed selected and the search applied. They now keep what the table applies.
- **A column moved while its filter dialog is open.** The dialog closes, and the text typed there and not applied yet is
  no longer applied afterwards.
- **A wide sticky column in a table that is enlarged by CSS `zoom`** now lets go when it leaves the other columns too
  little room, also with `stickyHeader`.
- **A range by mistake.** In Safari, after a row was removed while Shift and Space were held on its box, the next box
  could select a range.
- **The connection helper:** the answer to a page is dropped when a later page change is refused, so its rows never stand
  under the wrong page number. A search that your code starts as "Cancel" ends a request is kept. "Reset table" works
  after an initial sort that named a column twice. Search settings given as a `Map` are refused, as documented.
- **The pager** shows its alert for a total given as a `bigint`, where it threw an error.
