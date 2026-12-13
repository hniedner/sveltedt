## What changed for adopters

- Rows your application refuses: the new optional `selection.isSelectable({ row })` refuses a row's selection. A refused row's box keeps its Tab stop with `aria-disabled="true"`, shows what `isSelected` says, is named by `name` (which can say why) and emits nothing when pressed. The header box counts only the rows that can be selected, and is `aria-disabled` when none can. A server should still check the ids it is sent.
- A selection box (a row's or the header's) with `aria-disabled="true"` is drawn at half opacity unless it has keyboard focus, the header box of a page with no rows included.
- A grip in the column chooser: each entry whose column is not sticky has a grip before its box that drags the column, like the header's grip. A release over another entry moves the column to that entry's place, announced as a button's move is. Escape ends the drag and keeps the chooser open. The landing entry draws a line at its edge, and the drag follows a scroll of the chooser. A touch drag does not scroll the chooser, so on touch a far place in a long list is still reached with the move buttons.
- A column drag scrolls the table: a grip held within 50 px of the inline edge of the table's visible area scrolls the table that way (the document, with `stickyHeader`), speeding up over 400 ms to 900 px a second, and the drop line follows. The zones arm once the pointer has been outside them since the press.
- The drop line of a column drag takes the body text's colour, `--sdt-text` (`CanvasText` without it), so it no longer reads as the table's own border at the first or last edge.
- A new token, `--sdt-control-muted`, paints the controls' muted marks: the search placeholder, a sort mark's muted triangles, the grips, the column separators, the drag frame and the chooser's glyphs at rest. Without it they take `--sdt-control-border` as before, so a theme that sets only that token looks the same; set both, and the borders can be quieter than the marks. The styling guide lists the token and its contrast pairs.
- `createLocalQuery` and `createLocalSource` take an optional `tableColumns`, the table's columns as `{ id, value }`. The global search and a text filter then match the text a cell shows (a column's `filterValue`, else the table column's `value`), so a search for "37.50" finds an amount the table formats that way. The categorical filter and the sort read the column map as before.
- The connection helper and the local source copy the sort list, the filters record and the local column map they are given. A later in-place change of your own value, such as `sort.push(...)` on a `$state` list, no longer changes the next request or what Reset table restores.
- A refusal message that names a column id names it by one rule in both helpers: an id longer than 64 UTF-16 code units by its length alone, any other quoted, with control, format, line-separator and paragraph-separator characters escaped. A server route may log or return such a message.
- The server guide shows how to keep each visitor's column state on your server, with a working SvelteKit route in the consumer example.
- The examples gallery highlights its source tabs and gives each a Copy button.
- A release is published only after NVDA read the screen-reader task script in Chrome and Edge on the release's own commit.

## Upgrade impact

The API is not breaking. Two things look different: a selection box with `aria-disabled` is drawn at half opacity, and the drop line of a column drag is drawn in `--sdt-text` rather than `--sdt-control-border`, so it crosses the row surfaces in the text colour. An application that changed its sort list or filters record in place after passing it to a helper, which the documentation advised against, now has to pass a new value; the local source reads its column map once, at creation, so a later change to that map is not seen either.

## Security

None.

## Screen readers

The versions come from Windows run https://github.com/hniedner/sveltedt/actions/runs/48925422076, a run of the 0.15.0 release's pull request, whose `nvda` jobs passed; this pull request's own run replaces them.

- NVDA with Firefox: not run, deferred to the last milestone before 1.0.0 (PRD-A5).
- NVDA with Chrome: run, NVDA 2026.3, Chrome 158.0.8127.108, Windows 10.0.26100, image win25-vs2026 20261207.335.1, https://github.com/hniedner/sveltedt/actions/runs/48925422076; rows not run: N15 (#753).
- NVDA with Edge: run, NVDA 2026.3, Edge 158.0.4370.61, Windows 10.0.26100, image win25-vs2026 20261207.335.1, https://github.com/hniedner/sveltedt/actions/runs/48925422076; rows not run: N15 (#753).
- VoiceOver with Safari: not run, VoiceOver is not driven in CI (decision 011).
