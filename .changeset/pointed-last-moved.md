---
"@coding_doc/sveltedt": minor
---

`onpointrow` reports the row of whichever moved last, the pointer or visible keyboard focus. Until now the row under a mouse or a pen always came first, so a mouse left resting on the table hid the row the user reached by keyboard. When the one that moved last ends, the other's row is reported if it still holds. Rows that move under a resting pointer no longer take over from the keyboard.
