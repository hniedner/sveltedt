---
"@coding_doc/sveltedt": minor
---

The connection helper takes search options: `createConnection({ searchOptions })`, each a `DataTableSearchOption`
with an `id`, a `label` and two choices or more, such as matching the words or the meaning. Declare an option only
where your server supports it. The query then holds `searchSettings`: every option at one of its choices, the first
for one given none, or given a value that is no choice of it, while an entry that names no option is dropped, so a
stored query outlives an option or a choice you remove later. A change goes to the first page with the order kept.
"Reset table" restores the initial settings, and "Cancel" restores the settings of the rows on screen. `send`
receives the request's `query` in its context: add the setting to your request there, as the helper writes nothing
new into it. `table` passes `searchOptions`, `searchSettings` and `onsearchsettings` on. Without `searchOptions`
nothing changes. `DataTableQuery` is unchanged; `ConnectionQuery` is now `DataTableQuery & ConnectionSearchSettings`,
and `connection.query` is typed `ConnectionHeldQuery`, which is still a `Required<DataTableQuery>`.
