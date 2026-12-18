# @coding_doc/sveltedt

## 0.18.1

A patch release of fixes and corrections from a full review of the code base. The pager's page-size select is now at
least 24 px high in every engine (Safari drew it 23 px high, under the 24 px target size); a rule of yours that changes
its padding or border now sets `block-size` too, as its entry below says. The local data source reads a time after a
year or a year and month as a date; a starting `query` given to `createConnection` that is not an object now gets the
message "The query is not an object.", as `createConnectionRequest` gives; and the reference and the guides now say
exactly when requests are sent and values read again, with the connect-a-server guide's server load no longer passing an
error answer's rows and counts to the page.

### Patch Changes

- a045ee1: The local data source's `type: 'date'` now reads a time after a year or a year and month, as ECMAScript's date format
  allows (`'2024-02T10:00Z'` orders as 1 February 2024, 10:00 UTC); such text was ordered as empty before.
- 5128a7f: `createConnection` refuses an initial `query` that is not an object (such as `null`) with the same message
  `createConnectionRequest` throws for it, "The query is not an object.", instead of a message about its limit.
- 77e8726: The pager's page-size select is now at least 24 px high. In Safari it was drawn 23 px high, under the 24 px minimum of
  WCAG 2.5.8 (target size). Its height is the line, the padding and the border, or 24 px; a rule of yours that changes the
  select's padding or border sets `block-size` too (`block-size: auto` lets it grow), as docs/styling.md says.
- a60600c: Reference and guide corrections: `createConnection` names a write to `query` (one that changes it) among the calls that
  send a request and `answer` among the options read once; the `query` setter says that after unmount only a query that
  breaks its type is refused; `heading` renders after the "Skip past table" link; `cellBorders` draws its borders between
  the footer's cells too. The connect-a-server guide's `firstAnswer` no longer passes an error answer's rows and counts to
  the page, and the styling guide asks to check the muted marks against a surface your page paints on the header row.
- a045ee1: The reference and the local-rows guide now say when a table column's `value` is read again: at every change of the
  filters or the search while the global search or a text filter on that column reads it, once per row for each of the
  two; they said "at the next search" and "once per row".
