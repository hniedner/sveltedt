---
"@coding_doc/sveltedt": minor
---

**One record that cannot be read no longer takes the whole table away.** When a function of yours throws for one row,
because a field is missing for example, only that row is affected:

- The cell of a column whose `value` throws reads "Not readable". Before, the error reached your application, and the rows
  of the page before could stay on screen.
- A throw in `rowClass`, `cellClass`, `detailName` or the selection's functions costs that row its class, its name or its
  box. Before, the table was replaced by "This table cannot be shown."
- With rows held in the page (`createLocalSource`), a search, a filter or a sort goes on for all other rows. The row that
  could not be read stays in the result, before all others, and a line under it says so, as nobody can tell whether it
  matches. The search is still refused where a column can be read in no row at all.

You can reword both texts (`messages.unreadable`, `messages.unreadableRow`). The console, or `onerror` of the local
source, names the column and the row's place in the list, never a value.

Two things to look at: a `<svelte:boundary>` around the table no longer catches what a column's `value` throws, only what
your snippets throw. And `createLocalQuery`, which a server uses, still refuses a query over a row it cannot read.
