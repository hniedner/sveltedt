## What changed for adopters

- Focus inside a row that moves: when `rows` changes while focus is on an element inside a row that stays (its details button, its selection box, a link in its cell or in its open detail row), focus now stays on that element wherever the row moves. Until now, a row that the change moved to another place dropped focus to the page body, because a moved row's elements are taken out of the document and put back. The same holds where `expanded` closes a detail row that holds focus while its row moves in the same change: focus goes to the row's details button, as it already did for a row that stays in place. It holds in an application compiled with Svelte's `experimental.async` option too, where the move had already dropped focus before the table could hand it to the button. Where a row moves out of view, the window may follow focus to it. An element that the application's own snippet draws anew is not the same element, and focus on it falls as before.

## Upgrade impact

Not breaking. A table whose rows keep their order behaves as before; a focused element in a moved row receives one more `focus` event, as focus returns to it after the move.

## Security

None.
