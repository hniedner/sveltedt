---
"@coding_doc/sveltedt": minor
---

The guide's page that keeps the query in the address no longer loses a press made during Back, or a history entry of a page turned right after a search, where a layout loads something for each address: it writes the address with a shallow navigation (SvelteKit 3). Copied that page? Take the new one, and note that `page.url` then stays the address the page was loaded with; the guide says what that means for a layout and for a `beforeNavigate` guard.
