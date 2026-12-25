---
"@coding_doc/sveltedt": patch
---

A small query to `createLocalQuery` can no longer hold a server for seconds. The values selected in a filter are looked up, where each was compared with each text of the column, and the words a search excludes (`!word`) are looked for together, where each was looked for in every cell. A search and the text filters of one query may have at most 255 words together: more are refused with a `QueryRefusal`, which a route answers with HTTP 400. The table's own fields send at most 128. A selected value of any length is compared now, where one of about 32,000 characters was refused.
