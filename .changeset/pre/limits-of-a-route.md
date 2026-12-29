---
"@coding_doc/sveltedt": patch
---

The two functions of the guides that limit what a client may ask of your server route, `readQuery` and `tooMuch`, no longer refuse normal use. **If you copied one, copy it again.** Words are counted as the search reads them: five full names in quotes are five words, no longer 20, and neither a double space nor the same word again counts, so a pasted title passes more often. And 100 long options, or ones in Cyrillic or Korean, pass: a request may have 32,000 bytes, where it had 4,000. Three limits are new or stricter, so that no request takes longer than before: 16 words in the search and all text filters together, where each text could have as many; 255 characters for a selected value, as a longer one could hold a server for 0.7 s; and filters on 8 columns at once. A sort by two columns stays the most; `readQuery` has its numbers in one place now, `MOST`, and a refusal names the one it went over.
