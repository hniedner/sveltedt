---
"@coding_doc/sveltedt": patch
---

Reference and guide corrections: `createConnection` names a write to `query` (one that changes it) among the calls that
send a request and `answer` among the options read once; the `query` setter says that after unmount only a query that
breaks its type is refused; `heading` renders after the "Skip past table" link; `cellBorders` draws its borders between
the footer's cells too. The connect-a-server guide's `firstAnswer` no longer passes an error answer's rows and counts to
the page, and the styling guide asks to check the muted marks against a surface your page paints on the header row.
