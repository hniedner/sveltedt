---
"@coding_doc/sveltedt": minor
---

Under TypeScript's `exactOptionalPropertyTypes`, each optional field you only pass in takes an explicit `undefined`, which reads as the field left out: the props of the three components, column definitions, `messages` entries, and the options and column maps of both helpers. So `messages={{ empty: translate("empty") }}` compiles when `translate` may return `undefined`. The types the library also hands back (`DataTableQuery`, `DataTableColumnState`, `DataTablePageInfo` and the search settings) stay as they were. The new type `MessageOverrides` names what a `messages` prop takes. Nothing changes at run time.

Only with that setting, code that reads such a field back from a type of ours now sees its `undefined`: type a variable that holds a `messages` prop as `MessageOverrides<DataTableMessages>` in place of `Partial<DataTableMessages>`, and wrap a field picked with `Required<Pick<...>>` in `NonNullable`.
