---
"@coding_doc/sveltedt": minor
---

Filters that cannot be read are refused by every helper, where some took them for "no filter" and showed more rows without a word. `createLocalSource`, `createConnection` and `createConnectionRequest` now refuse `filters: null`, as `createLocalQuery` did; and all four refuse filters that are no plain object: a `Map`, a promise you forgot to await, `URLSearchParams`, an instance of a class. The table shows its alert for such `filters`. Who notices: code in plain JavaScript, or behind a cast. What to do: leave the field out, or write `filters: value ?? {}`. TypeScript refused all of these already. The table's own `filters` prop still takes `null` as "none".
