---
"@coding_doc/sveltedt": patch
---

The connection helper asks for the last page when the page it asked for lies past it. Pressing "Last page" while a slower search was still loading, or opening a page whose rows were removed meanwhile, showed "No matching rows." although rows matched. An answer without rows whose `recordsFiltered` is above 0 and no more than `start` now sends one more request, for the last page of the new result, and the query follows it. A page that keeps the query in its address should replace the entry of such a page: the guide's example does.
