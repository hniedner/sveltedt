---
"@coding_doc/sveltedt": patch
---

The search over rows that your page holds takes less of the browser's time: about half in Chromium, measured with
10,000 rows and 8 columns. Since 1.6.0 the table looked at the clock for each row and column it read, in order to end a
query at its time limit (`maxTime`), also where no limit is set, which is the default in a browser. It now does so only
where there is a limit. The rows a search finds and their order are the same.
