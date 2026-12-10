## What changed for adopters

- A "Skip past table" link: every table now has a link as its first Tab stop, before the `heading` snippet's controls. It is hidden until it has focus; focused, it shows over the table's first corner, at least 24 by 24 CSS px. A press moves focus to an empty element at the end of the table that only script can focus, so the next Tab reaches the first control after the table (your `Pagination` placed after it included); it does not navigate, so the page's URL and history stay as they were. With selection a 1000-row page has over a thousand Tab stops; the link passes them in one step (WCAG 2.4.1). Its words come from the new `messages` key `skipTable` ("Skip past table").

## Upgrade impact

Not breaking. Every table has one more Tab stop, first: a test of yours that counts Tab presses from before the table, or expects the first stop inside it to be your `heading` or `actions` control, counts one more. The table's root element is now `position: relative`, so an absolutely positioned element of yours inside a snippet is placed against the root instead of a further ancestor.

## Security

None.

## Screen readers

The versions come from the Windows run of the pull request that adds the skip link.

- NVDA with Firefox: not run, deferred to the last milestone before 1.0.0 (owner, 2026-12-09).
- NVDA with Chrome: not run, the pull request's Windows run has not finished.
- NVDA with Edge: not run, the pull request's Windows run has not finished.
- VoiceOver with Safari: not run, VoiceOver is not driven in CI (decision 011).
