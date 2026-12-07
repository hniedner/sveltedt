## What changed for adopters

- Every row given is drawn, with no virtualisation, so find-in-page and a screen reader's table navigation reach every row (proved up to 1,000 rows).
- In the browser, more than 250 rows whose ids are not drawn yet, at a mount or on a new page, are added in parts: the first 250 at once, then 250 more after each frame, so a page of 1,000 rows is complete after three frames. A hidden page gets no frames, so there each part comes after 100 ms. Rows already drawn stay, and 250 or fewer new rows are drawn at once.
- A table rendered on the server holds every row in its HTML and keeps every row element on hydration; a table mounted later in the browser adds its rows in parts.
- A change of `rows` while parts are being added ends with exactly the newest rows; unmounting the table cancels the parts still to come.
- The table's outer element (`.sdt`) now carries an id, made from Svelte's `$props.id()` with the suffix `-table`, by which a page rendered on the server is recognised on hydration. An element of your own that carries the same id makes the table draw its rows at once.

## Upgrade impact

No prop or type changes. One behaviour changes: a page or a test that reads every row right after the table renders more than 250 new rows sees the first 250 only, and must wait for the parts. In a test with fake timers, run them with an async call (`await vi.runAllTimersAsync()`), as each part's timer starts in a microtask; otherwise wait until the last row is in the document (`waitFor`, `expect.poll`).

## Security

None.
