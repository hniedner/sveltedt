## What changed for adopters

- A no-match message: while the table is ready with no rows and its search or a column filter applies, the body's one cell shows `messages.noMatch`, "No matching rows." by default, in place of "No data.". It answers DataTables' `language.zeroRecords`. "No data." (`messages.empty`) stays for every other empty table, including one whose rows the application's own criteria emptied: the table knows only its own search and filters, so the application words that case through `messages.empty`.
- A search placeholder: `messages.searchPlaceholder` gives the global search box a placeholder text, none by default; the label "Search" stays the box's name, and a column's text filter gets none. It answers DataTables' `language.searchPlaceholder` and `search.placeholder`. The stylesheet colours a placeholder with `--sdt-control-border` at full opacity, so it needs 4.5:1 against the page, not the border's 3:1 (the styling guide's token pairs list it).

## Upgrade impact

Not breaking. A table whose search or column filter matches nothing now says "No matching rows." where it said "No data."; an application that replaced `messages.empty` for that case sets `messages.noMatch` as well. A table without `messages.searchPlaceholder` shows no placeholder, as before; an application that sets `--sdt-control-border` and gives a placeholder checks that colour at 4.5:1 against its page.

## Security

None.
