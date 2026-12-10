## What changed for adopters

- A "Skip past table" link: every table now has a link as its first Tab stop, before the `heading` snippet's controls. It is hidden until it has focus; focused, it shows over the table's first corner, at least 24 by 24 CSS px. A press moves focus to an empty element at the end of the table that only script can focus, so the next Tab reaches the first control after the table (your `Pagination` placed after it included); it does not navigate, so the page's URL and history stay as they were. With selection a 1000-row page has over a thousand Tab stops; the link passes them in one step (WCAG 2.4.1). Its words come from the new `messages` key `skipTable` ("Skip past table").
- A fix: a hidden live region no longer widens the page by 1 px in Chromium and WebKit. The table's visually hidden elements (the live row count, the caption and the hidden skip link) now sit at the start of their containing block instead of at the end of the line above the table, where a table as wide as the viewport made the page scroll sideways by one pixel, also at 320 px.

## Upgrade impact

Not breaking. Every table has one more Tab stop, first: a test of yours that counts Tab presses from before the table, or expects the first stop inside it to be your `heading` or `actions` control, counts one more. The table's root element is now `position: relative`, so an absolutely positioned element of yours inside a snippet is placed against the root instead of a further ancestor.

## Security

None.

## Screen readers

The versions come from Windows run https://github.com/hniedner/sveltedt/actions/runs/48519153657, a run of the pull request that adds the skip link (on 416809ff), whose `nvda` jobs passed.

- NVDA with Firefox: not run, deferred to the last milestone before 1.0.0 (PRD-A5).
- NVDA with Chrome: run, NVDA 2026.3, Chrome 158.0.8127.89, Windows 10.0.26100, image win25-vs2026 20261129.326.1, https://github.com/hniedner/sveltedt/actions/runs/48519153657; rows not run: N15 (#753).
- NVDA with Edge: run, NVDA 2026.3, Edge 158.0.4370.45, Windows 10.0.26100, image win25-vs2026 20261129.326.1, https://github.com/hniedner/sveltedt/actions/runs/48519153657; rows not run: N15 (#753).
- VoiceOver with Safari: not run, VoiceOver is not driven in CI (decision 011).
