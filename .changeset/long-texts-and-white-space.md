---
"@coding_doc/sveltedt": patch
---

The local search and sort take less time for long texts with many accents: of a letter's accents they read the first 30, and texts over 1,000 characters are sorted a piece at a time. White space alone, for example from a link, is no search and no filter. A query that sorts by one column twice is refused by the connection helper too, as it already was by the local data source.
