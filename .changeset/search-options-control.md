---
"@coding_doc/sveltedt": minor
---

`DataTable` shows search options beside its search field: with `searchOptions`, one labelled select per option, one
entry per choice, showing `searchSettings`; a choice calls `onsearchsettings` with the whole next record. Give an
option only where your server supports it, such as matching by meaning where the server has search by meaning: the
table shows no control for an option it is not given. A change of a setting is spoken by the live count as a search
is, and text typed in the search field but not applied yet stays. Options or settings that break their type, and
options without `onsearchsettings`, show the invalid-input alert (`searchOptionsInvalid`, `searchSettingsInvalid`,
`searchSettingsHandlerMissing`), with "Reset table" kept. The connection helper's `table` passes all three on.
Without `searchOptions` the table looks and behaves as before (a server render holds two more of Svelte's empty
block markers).
