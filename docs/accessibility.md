# Accessibility statement

What SvelteDT claims for accessibility, the conditions the claim holds under, how far each WCAG 2.2 AA criterion is
proved today, what your application must supply, the one policy allowance SvelteKit needs, and the known limits. An id
that begins with PRD- names a requirement of the product requirements, retired at 1.0.0 and kept [as last
held](https://github.com/hniedner/sveltedt/blob/39fb219ec7a9021d751a9a6ddf030a24b7d5770e/docs/PRD.md). An id such as
FILT-07 names the tests that carry it: search the repository for the id to find them. The sentence each id stood for is
in the retired spec files, [as they were last
held](https://github.com/hniedner/sveltedt/tree/2d664e77e093aa25ce6dd16c38570898d83987a0/spec).

## The claim

SvelteDT aims to meet every applicable WCAG 2.2 A and AA criterion (PRD-A1). What is proved today: axe finds no serious
or critical violation in Chromium, Firefox and WebKit in every state the tests open, and the criteria below are proved
by the statements named for them. That is not yet proof of every criterion: the rows marked "in part" or "not yet"
say what is missing. AAA criteria are not claimed.

The claim holds for the component with its shipped stylesheet, with each of its variants (`striped`, `hover`,
`cellBorders`, `orderColumn`) and `density="compact"`, with the example token set in light and dark, and with no
tokens at all. It does not cover token values, classes or styles your application supplies: a colour you set is yours
to check, and the [styling guide](styling.md) lists each token's contrast pairs to check it against.

## WCAG 2.2 AA, criterion by criterion

The proof path of each criterion is [PRD section
4.3](https://github.com/hniedner/sveltedt/blob/39fb219ec7a9021d751a9a6ddf030a24b7d5770e/docs/PRD.md). "Proved" means
every part of the criterion that section names has a statement and its passing test; "in part" names what is missing and
the issue that holds it.

| Criterion                                          | State today | Proved by                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| -------------------------------------------------- | ----------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1.1.1 Non-text content                             | Proved      | Marks hidden from assistive technology (SORT-05, SORT-13, PAGE-11, COL-13, STATE-11); icon-only buttons named (COL-43); axe (A11Y-06)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| 1.3.1 Info and relationships                       | Proved      | Native table, caption, header scope, row headers and region (A11Y-01, A11Y-02, A11Y-09, A11Y-13, THEME-67); axe (A11Y-06). Screen readers: NVDA in Firefox, Chrome and Edge (see the last section); NVDA hears `aria-sort` on the lead header through table navigation, and none on the second, which carries none (A11Y-03; N42, N43)                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| 1.3.2 Meaningful sequence                          | Proved      | DOM order is reading order, right-to-left included (A11Y-10, I18N-02)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| 1.3.3 Sensory characteristics                      | Proved      | A manual review of the default English words, done for each release and recorded in its release pull request's description (0.17.0 and 0.18.0 recorded it in their notes, Accessibility reviews section; [#961])                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| 1.4.1 Use of colour                                | Proved      | The current page, sort, selection and errors carry text or attributes (PAGE-04, A11Y-03, SORT-05, FILT-15, FILT-48)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| 1.4.3 Contrast (minimum)                           | Proved      | The example tokens' pairs (THEME-17 over THEME-33's list); axe in every state of A11Y-06 (such as loading, failed, empty and busy) in the default view with the light, dark and no-token sets (A11Y-06), with the package stylesheet alone (THEME-03) and in the compact view with every set (THEME-44); with the example tokens also on the example page (light, EXPAGE-02) and on the gallery's staff page (light, sorted, searched and paged, GAL-06; dark, GAL-11); text on the no-token surfaces (THEME-64); the search placeholder (THEME-66). axe's undecidable (incomplete) items are reviewed by hand for each release, in its release pull request's description (before 0.19.0, in the notes' Accessibility reviews section), first in 0.17.0's, which passed ([#961]) |
| 1.4.4 Resize text                                  | Proved      | 200 % zoom view, each dialog open in turn (A11Y-40, A11Y-49)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| 1.4.10 Reflow                                      | Proved      | 320 CSS px view, each dialog open in turn; the page is not widened (A11Y-41, A11Y-49, A11Y-52)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| 1.4.11 Non-text contrast                           | In part     | Token pairs (THEME-17); computed colours of surfaces, marks, the details button and the focus ring in every view (THEME-64, THEME-69, THEME-70, THEME-71), the selected and sorted-column surfaces in the light view (THEME-41). Two limits remain, under [Known limits](#known-limits); cell borders are not claimed                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| 1.4.12 Text spacing                                | Proved      | The WCAG spacing values, asserted on a cell before the check (A11Y-42, A11Y-49)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| 1.4.13 Content on hover or focus                   | Proved      | Nothing appears on hover or focus but the focus indicator: the cells, the sort buttons, the pager, and the later groups' controls with each dialog open in turn, the chooser's line of more actions included (A11Y-16, SORT-18, PAGE-28, A11Y-55); the skip link shows only while focused (A11Y-46); dialogs open on a press (FILT-02, COL-26). The browser's own tooltip of a chooser button's `title` (COL-43) is the user agent's, which 1.4.13 excepts                                                                                                                                                                                                                                                                                                                        |
| 2.1.1 Keyboard, 2.1.2 No keyboard trap             | Proved      | Each intent of the component is run by keyboard, but the page-size choice (made by script: engines differ on the keys of a closed select), focus kept inside the component and the window not scrolled (A11Y-37, A11Y-38); a range by Shift and Space on a box (SEL-04); every drag has buttons and keys (COL-08, COL-22); the region scrolls by the arrow keys (A11Y-08); Tab leaves an open dialog (FILT-20). The controls in your snippets are yours                                                                                                                                                                                                                                                                                                                           |
| 2.1.4 Character key shortcuts                      | Proved      | A printable key acts only in a focused text field (A11Y-43)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| 2.2.2 Pause, stop, hide                            | Proved      | The progress indicator stops after 5 seconds, and does not move under reduced motion (STATE-13, STATE-14)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| 2.4.3 Focus order                                  | Proved      | Tab follows reading order (A11Y-10, A11Y-36), with every control of the later groups on the full page and a moved column's header (A11Y-54); a moved column's cells and an open detail row keep the document's order (COL-09, CHILD-16); focus after each intent stays on the control or inside the component (A11Y-37); "Cancel" and "Try again" take no focus (A11Y-27, A11Y-29)                                                                                                                                                                                                                                                                                                                                                                                                |
| 2.4.6 Headings and labels                          | Proved      | Names unique within the component, the measure PRD section 4.3 sets (A11Y-44)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| 2.4.7 Focus visible                                | Proved      | Every control and the region, also under the pointer and in the compact view (A11Y-07, A11Y-45, THEME-43, THEME-70)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| 2.4.11 Focus not obscured (minimum)                | Proved      | A focused control is scrolled clear of your bar, the stuck header and sticky columns (STK-08). Not inside `transform: scale`: use `zoom`, or the pane (`stickyHeader="region"`)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| 2.5.1 Pointer gestures, 2.5.7 Dragging movements   | Proved      | Every drag has buttons and keys (COL-08, COL-32, COL-22)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| 2.5.2 Pointer cancellation                         | Proved      | Buttons act on release; Escape or a cancelled pointer ends a drag with nothing emitted (A11Y-18, COL-16, COL-31, COL-51)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| 2.5.3 Label in name                                | Proved      | Visible words inside the names (SORT-09, PAGE-24, FILT-08)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| 2.5.8 Target size (minimum)                        | Proved      | 24 by 24 CSS px at both densities, spacing not relied on (A11Y-39, THEME-22)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| 3.2.1 On focus, 3.2.2 On input                     | Proved      | Focus and typing change no context (A11Y-27, A11Y-29, FILT-67)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| 3.3.1 Error identification, 3.3.3 Error suggestion | Proved      | `aria-invalid` and an error text that says what to change (FILT-15, FILT-48). Screen readers: NVDA hears a refused filter text's alert in the task script (N47)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| 3.3.2 Labels or instructions                       | Proved      | Fields named; a refused text described (FILT-15, FILT-71, PAGE-24)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| 4.1.2 Name, role, value                            | Proved      | The table pattern, not a grid (A11Y-04); axe (A11Y-06). Screen readers: NVDA in Firefox, Chrome and Edge (see the last section)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| 4.1.3 Status messages                              | Proved      | Every message of PRD-A4 (A11Y-05, A11Y-14, A11Y-20, A11Y-22, COL-12, COL-46, FILT-64). Screen readers: the new width after a press on "Narrower" or "Wider" (#1759) is proved in the browser tests; NVDA hears a column move, the row count after a filter and a find field's "No options match." and "No columns match." in the task script (N39, N40, N45, N48, N51)                                                                                                                                                                                                                                                                                                                                                                                                            |
| Forced colours (PRD-A8, not a WCAG criterion)      | In part     | Chromium's emulation (A11Y-11); Firefox, Chrome and Edge under a real Windows contrast theme in CI, for the A11Y-11 rows the test site's pages serve (A11Y-11's examples list them). WebKit: see [Known limits](#known-limits)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |

Not applicable at component level (PRD section 4.3): 1.2 (no media), 1.3.4 (a component cannot lock orientation),
1.3.5 (filter fields collect no personal data), 1.4.2, 1.4.5, 2.2.1 and 2.3 (no audio, images of text, time limits or
flashes), 2.5.4 (no motion actuation), 2.4.4 (links are your snippets), 3.3.4, 3.3.7 and 3.3.8 (no submissions or
authentication). 2.4.1, 2.4.2, 2.4.5, 3.1, 3.2.3, 3.2.4 and 3.2.6 belong to the page, so they are yours.

## What your application supplies

- **A caption and names.** `caption` names the table; an empty one shows the alert for invalid input instead of the
  table. `regionLabel` names the scrolling region: give it the caption's text unless the page has a reason to differ
  (the [README](../README.md#quick-start) says why). Column labels must be unique. Every name you give is yours to make
  unique and meaningful: `selection.name`, `detailName`, `Pagination`'s `label` and the controls in your snippets. The
  component checks the uniqueness only of the names it gives itself (A11Y-44).
- **`stickyTop` equal to your app bar.** With `stickyHeader`, pass the height of your fixed top bar in CSS px, so the
  header sticks below it and a focused control is scrolled clear of it (STK-08).
- **The layout duty of the sticky header** (design D of PRD section 5.1). With `stickyHeader`, no ancestor of the table
  may set `overflow` other than `visible` or `clip`, or the header cannot stick; a development build warns in the
  console naming that ancestor (STK-10). No fixed bar may sit at the inline start (the left in a left-to-right page):
  sticky columns stick to the viewport's inline start, and the focus scroll counts only your top bar. A wide table
  scrolls the page sideways, so give it a container that can grow. With `stickyHeader="region"` none of this applies:
  the table scrolls in its own region, which is then a Tab stop, so the arrow keys scroll it.
- **No inline `style` in your page shell.** Under the strict policy a `style` attribute raises a report. SvelteKit's
  default `src/app.html` wraps the body in `<div style="display: contents">`; the
  [consumer project](../consumer/src/app.html) has no wrapper and puts `%sveltekit.body%` directly in `body`. If you
  want a wrapper, give it a class and set `display: contents` in your stylesheet. CON-03 holds the consumer's server
  HTML free of `style` attributes, and turns red when the default wrapper is kept.
- **The keys that nothing on the page tells.** Say these in your application's help, as far as you use the feature:

  | On                       | Keys                                          | What they do                                                                |
  | ------------------------ | --------------------------------------------- | --------------------------------------------------------------------------- |
  | a column's sort button   | Shift+Enter, Shift+Space                      | add the column to the sort                                                  |
  | a row's box              | Shift+Space                                   | select or clear all rows since the last one                                 |
  | a column's separator     | Left, Right, Home, End                        | narrower, wider, narrowest, widest                                          |
  | "Columns", in the dialog | Space on an entry's box, Enter on its buttons | hide a column; move and resize it, which the header's grips do by a pointer |
  | an open dialog           | Escape                                        | closes it, with the focus back on its button                                |

- **What a finger cannot do:** a second sort column and a range of rows need Shift. Where your users work by touch, offer
  the second sort column as a control of your own that sets `sort`, and let them tick the rows one by one.
- **The page's own criteria**: the page title, its language, headings, a skip link to the main content, consistent
  navigation, and the contrast of everything outside the table.

## The route announcer's policy allowance

The component itself needs no allowance: it runs under `default-src 'self'; script-src 'self'; style-src 'self'`
(PRD section 4.4). SvelteKit does not: after hydration its route announcer, `#svelte-announcer`, carries a `style`
attribute, which raises one `style-src-attr` violation on each first load of a page, and none on a client-side
navigation (PRD-W8, measured in Chromium, Firefox and WebKit on SvelteKit 2.21.1 and 3.2.0). The allowance is your
application's, for that upstream defect ([sveltejs/kit#11747]). The consumer project's
[`vite.config.js`](../consumer/plain/vite.config.js) adds it to SvelteKit's `csp` option:

```js
"style-src-attr": [
  "unsafe-hashes",
  "sha256-S8qMpvofolR8Mpjy4kQvEm7m1q8clzU4dfDH0AmvZjo=",
  "report-sample",
],
```

- `'unsafe-hashes'` lets a hash allow a `style` attribute, which a hash alone does not.
- The hash allows only the announcer's exact style, so any other `style` attribute is still blocked: CON-04 holds that
  the policy carries this hash and nothing else, and the measurement below shows another style blocked under it.
- `'report-sample'` makes a blocked style's report carry its first characters, which helps find it. It is a help,
  not a proof: measured on 2026-12-14 with a `style="color: red; margin: 0"` blocked under this allowance, the
  violation event's `sample` held `color: red; margin: 0` in Playwright's Chromium 159 and Firefox 159 and was empty
  in its WebKit 27.2 on macOS; without `'report-sample'` it was empty in all three.
  It is optional and allows nothing. SvelteKit's types do not name it (3.7.0): in a `vite.config.ts`, leave it out or
  write `// @ts-expect-error` on the line above it. If you add a reporting endpoint (`report-uri` or `report-to`), the
  sample is sent there, so leave it out if a `style` attribute of yours can carry user data.

**Computing the hash.** It is the base64 SHA-256 of the announcer's `style` value, without the quotes. In SvelteKit
3.4.1 (measured on 2026-12-14; `consumer/package.json` names the version the consumer project pins now), the announcer
is in `src/runtime/components/root.svelte` of the `@sveltejs/kit` package; from your app's folder:

```sh
grep -o 'style="[^"]*"' node_modules/@sveltejs/kit/src/runtime/components/root.svelte \
  | sed 's/^style="//; s/"$//' | tr -d '\n' | openssl dgst -sha256 -binary | base64
```

In SvelteKit 3.4.1 this prints `S8qMpvofolR8Mpjy4kQvEm7m1q8clzU4dfDH0AmvZjo=` (measured 2026-12-14; CON-07 checks the hash on the pinned version). Another version
may keep the announcer in another file: search the package for `svelte-announcer`. The recipe joins every `style`
attribute of the file, so first check that its first stage, `grep -o 'style="[^"]*"' <file>`, prints exactly one
line; if not, hash the announcer's value by hand.

**When it is re-checked.** The consumer project's browser tests run in CI on every pull request, Dependabot's weekly
update of the consumer's SvelteKit included (Svelte stays at the package's peer floor). If SvelteKit changes the
announcer's style, the hash no longer matches and CON-07 turns red on a first load with "the route announcer's style
no longer matches the allowance's hash: recompute it", naming this section; recompute the hash as above.

**When it is removed.** A control run builds the plain app without the allowance and expects exactly one
`style-src-attr` violation on a first load and none after a client-side navigation (CON-30). When SvelteKit's announcer
no longer needs an inline style, the first load raises none and the run fails with "the allowance is no longer needed:
remove it (PRD-D3, sveltejs/kit#11747)". These are SvelteDT's own checks, on the SvelteKit version its consumer
project pins. On yours, recompute the hash after each SvelteKit update, and drop the entry once a first load without
it raises no `style-src-attr` violation.

## Known limits

- **The browser floor.** SvelteDT supports Chrome and Edge 114 or later, Firefox 128 or later and Safari 17 or later,
  but the browser tests run only in Playwright's Chromium, Firefox and WebKit at the lockfile's versions and in
  WebKit on macOS. The floor versions are covered by static checks of the JavaScript APIs
  and the stylesheet only, and WebKit stands for Safari, which Playwright cannot drive
  ([What SvelteDT does](features.md) gives the details).
- **Forced colours in WebKit.** Nothing proves forced colours in WebKit: macOS has no forced-colours setting
  (inferred), so there is nothing to render them with.
- **Non-text contrast.** The row selection box is the browser's own checkbox; its contrast was measured by hand, not by
  a test (THEME-33). A region flush with the edge of the viewport, or of an ancestor that clips its overflow, has that
  side of its focus ring cut there (THEME-71); keep some space around the table. Cell borders are not claimed under
  1.4.11: they carry no information, and the default draws none.
- **Your tokens and classes.** The claim does not cover colours, classes or styles your application supplies.

## Screen readers: the latest record

NVDA reads the [screen-reader task script](screen-reader-tasks.md) in Firefox, Chrome and Edge in CI, weekly and by
hand; a release does not wait for them (PRD-A5). A release pull request whose
release ran them names the run, the versions and the rows not run in its description; 0.17.0's and 0.18.0's notes hold a
"Screen readers" section. On 2026-12-18 the task script passed in three agreeing runs each with Firefox, Chrome and
Edge. Not done yet: VoiceOver is not driven in CI; no screen reader has been run by hand yet. NVDA with
Firefox may announce a control's previous state when focus moves to it at the same moment the state changes: the table's
busy state after Try again or Cancel, and a filter button's expanded state right after its dialog closes. Firefox
reports the focus before the state change that came with it (a Firefox limitation, [#1714], [Mozilla bug 2107606]); on
the next visit the state is current. Chrome and Edge announce the current state. N15 and N27, which hear such a state,
are not run with Firefox ([#1714]).

[#961]: https://github.com/hniedner/sveltedt/issues/961
[#1714]: https://github.com/hniedner/sveltedt/issues/1714
[Mozilla bug 2107606]: https://bugzilla.mozilla.org/show_bug.cgi?id=2107606
[sveltejs/kit#11747]: https://github.com/sveltejs/kit/issues/11747
