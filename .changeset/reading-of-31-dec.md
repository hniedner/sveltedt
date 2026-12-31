---
"@coding_doc/sveltedt": patch
---

Repairs from a second outside review. Most need unusual code in the application; the first three can meet ordinary pages.

- A filter dialog opened again right after its column has moved starts anew. Before, a text typed there and not applied yet could still be applied, and a tick the application had not taken over could join the next one.
- Keyboard focus stays in view in four more cases: on a filter button whose badge was cleared, beside a sticky column too wide to stick, as on a phone, and in a region scrolled down; on a separator, when the application changes the width inside the same column state; and in a column chooser that is scaled or zoomed.
- `createLocalSource` answers a change made in the same step as a new list from the new list. Before, a sort could be refused for a row that had just gone, and a page could be lost when the old sort did not fit the new list. A page asked for past the last one now gives the last page.
- `createConnection` shows only the answer to the request it sent last, also when an `abort` listener or a getter of the answer starts another request.
- `createConnection` sends a query once that `onerror` writes at mount, and calls `onerror` for a refused query before the replaced request is aborted.
- `emptyPage` is set only for a page within the total.
- A search setting that is no text is refused also where the entry is not enumerable.
