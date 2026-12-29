---
"@coding_doc/sveltedt": patch
---

`createLocalQuery` and `createLocalSource` read texts with many combining marks quicker: each run of marks is looked at once, where it was looked at again from each of its marks. Ordinary texts take about the same time.
