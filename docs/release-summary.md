## What changed for adopters

- Large pages show their first rows sooner: when more than 250 rows with ids not drawn yet come at once (a mount or a new page), the table now draws the first 100 at once and then 250 more after each frame, where it drew 250 each time. On the reference page of 1,000 rows by 15 columns, the first frame of a page swap took a quarter to a third less time and a mount's about 40 % less (Chromium on a developer machine, medians of 30). Drawing all the rows takes slightly longer, about 5 to 8 % on that page, and 1,000 rows come in five parts, not four. 250 or fewer new rows are still drawn at once.

## Upgrade impact

Not breaking. An application or a test that reads the rows right after a change of more than 250 new rows finds 100 drawn, not 250, and one that waits for every row waits for one more part: wait for the last row (`waitFor`, `expect.poll`), or run the timers with an async call in a test with fake timers (`await vi.runAllTimersAsync()`), as before.

## Security

None.
