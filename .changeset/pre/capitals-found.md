---
"@coding_doc/sveltedt": patch
---

`createLocalSource` and `createLocalQuery` ignore the case of the capitals ẞ and ϴ and of the letters of Adlam, Osage, Deseret and the like: "straße" finds "STRAẞE", in the search, a text filter and a selection. In Safari this holds for a few letters new to Unicode too. All else compares as before.
