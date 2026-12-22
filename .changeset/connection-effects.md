---
"@coding_doc/sveltedt": patch
---

`createConnection`: `reload()` and the intents (`table.onsearch`, `table.onretry`, `pager.onpage` and the others) can be called in an `$effect` without making it depend on the helper's own state. Before, the answer ran the effect again, which sent the request twice, and a failing server was asked again without end. `table.onsearchsettings` with settings equal to the current ones now sends nothing on a later page too, and keeps the page. `table.onsearch` reads `null` and `undefined` as no search and refuses any other value that is no text, as `table.onsort` and `table.onfilters` do.
