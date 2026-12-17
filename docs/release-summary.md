## What changed for adopters

- Breaking for one kind of code: `DataTableMessages` gained two required keys, `endOfTable` and `columnWidthValue`, so a complete translation typed as `DataTableMessages` fails to compile until it gives both. The `messages` prop takes a `Partial` and is not affected.
- This is the release of the full codebase review: most changes are bug fixes. Input the table cannot draw now shows its invalid-input alert instead of a render crash or a wrong table: a hole in the columns, the sort list, `expanded`, `columnState.hidden`, a filter's options or an applied entry's selected list; the connection helper and the local data source refuse a page or size that breaks its type, naming the field, before the query changes.
- The connection helper sends nothing before mount or after unmount, and an intent before mount is a write; a refused reset changes nothing; "Reset table" stays beside the alert of a row or answer fault, as the application's way back. The local data source recovers from a sort list with a hole and reads a null sort or filters intent as clearing.
- Keyboard and focus: a press on a selection box or on the page-size select no longer submits a form around the table; Escape in a filter dialog or the column chooser stops at the dialog, so an application's own listener on an element around the table does not also close; when new props remove the focused page button, focus goes to a page button; the skip link's target now has a name (`messages.endOfTable`).
- Rows added in place to your own `$state` list with `push` or `splice` are drawn; `getRowId` is read only for the rows it was given with, so changing it no longer throws; `panels` given as `null` renders nothing; the sticky header check works past a shadow root.
- Forced colours: the current page of the pager is underlined, since border and fill no longer told it apart there.
- Words: a message function that returns no text takes the English default, and an empty text is kept for display only, never for a control's name or the too-long alert; the column separator's value text comes from `messages.columnWidthValue`.
- Types: `unfilteredTotal` takes `null` and `pageInfo` takes `undefined`; the pager helpers' props are typed exactly.
- Performance: a press on a selection box calls no class hook, `cellClass` is not called for hidden columns, and a scroll sets no state.
- New documentation: a "Testing a page that holds the table" note in the README (what a simulated DOM lacks and how a test opens a dialog), and the server guide's note on a backend that ignores `regex` or compiles the pattern with the `u` or `v` flag.

## Upgrade impact

This release is breaking for the types of one kind of code: a complete translation typed as `DataTableMessages` must now give `endOfTable` (the skip link's target) and `columnWidthValue` (a column separator's value text), or it fails to compile. Add both keys; an application that passes the `messages` prop, which takes a `Partial`, needs no change. The runtime API is otherwise not breaking.

## Security

None.

## Screen readers

The versions come from Windows run https://github.com/hniedner/sveltedt/actions/runs/49615478144, a run of the 0.17.0 release's pull request (on 66f9e927), whose `nvda` jobs passed; the run of this release's own pull request replaces these lines before the release is merged.

- NVDA with Firefox: not run, deferred to the last milestone before 1.0.0 (PRD-A5).
- NVDA with Chrome: run, NVDA 2026.3, Chrome 158.0.8127.108, Windows 10.0.26100, image win25-vs2026 20261207.335.1, https://github.com/hniedner/sveltedt/actions/runs/49615478144; rows not run: N15 (#753).
- NVDA with Edge: run, NVDA 2026.3, Edge 158.0.4370.61, Windows 10.0.26100, image win25-vs2026 20261207.335.1, https://github.com/hniedner/sveltedt/actions/runs/49615478144; rows not run: N15 (#753).
- VoiceOver with Safari: not run, VoiceOver is not driven in CI (decision 011).

## Accessibility reviews

The axe items come from the browser steps of CI run https://github.com/hniedner/sveltedt/actions/runs/49615478140, a run of the 0.17.0 release's pull request (on 66f9e927); the run of this release's own pull request replaces this line before the release is merged.

- Default words (WCAG 1.3.3): reviewed, pass, no word of `src/lib/messages.ts` relies on shape, size, position, orientation or sound; the one text added since v0.17.0, "End of table", names an element and says nothing of how it looks or where it is, and the other added key, the width's number, is a number.
- axe incomplete items: reviewed, 39 elements, https://github.com/hniedner/sveltedt/actions/runs/49615478140, pass, the pager's four buttons show only hidden glyphs, so their names have no visible text to contain; the table with no rows has header cells and no data cells by its state; 25 header cells, partly under the opaque sticky columns, draw `--sdt-text` on the header row's `--sdt-surface` (STK-17), and the column chooser's find field and status draw `--sdt-dialog-text` on `--sdt-dialog-background`, both 4.5:1 pairs of the token table that THEME-17 checks; the other 7 are the test site's own code tokens, links and a hidden link glyph, outside the component.
