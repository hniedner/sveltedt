## What changed for adopters

- A no-match message: while the table is ready with no rows and its search or a column filter applies, the body's one cell shows `messages.noMatch`, "No matching rows." by default, in place of "No data.". It answers DataTables' `language.zeroRecords`. "No data." (`messages.empty`) stays for every other empty table, including one whose rows the application's own criteria emptied: the table knows only its own search and filters, so the application words that case through `messages.empty`.

## Upgrade impact

Not breaking. A table whose search or column filter matches nothing now says "No matching rows." where it said "No data."; an application that replaced `messages.empty` for that case sets `messages.noMatch` as well.

## Security

None.
