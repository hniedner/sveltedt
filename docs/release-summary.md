## What changed for adopters

- The component draws its own focus ring: its controls, the region and the table show a solid 2 px outline in the new token `--sdt-focus` (else `--sdt-text`, else `CanvasText`), 1 px outside the control (a column separator's 4 px inside its own box), where the browsers' own rings fall short of 3:1 on some surfaces. The ring stays whole beside sticky cells and inside scrolled regions. Keep a few pixels between the region and the viewport's edge, or the edge of a container that clips its overflow, or that side of the ring is cut. The styling guide lists the token, its fallback and its contrast pairs.
- A refused query has its own name: the local query function's and the connection helper's refusals of what a query says are an `Error` named `QueryRefusal`, and `isQueryRefusal(error)` tells them from faults (rows, map, options, host, network), which keep their own name. `./query` and `./connection` each export the guard, and each accepts the other's refusals. The server guide says to answer a refusal of the server's own query with HTTP 400.
- The connection helper refuses a malformed sort or filters through `onerror`: an `onsort` entry with no id, or one that breaks its type, no longer throws a `TypeError` or is named "undefined", and `onsort(null)` or `onfilters(null)` clears the sort or the filters as an empty value does. `createConnectionRequest` reads the query it is given once.
- Escape in a filter dialog or the column chooser gives focus back to its button without scrolling the window.
- In Firefox, the centred filter dialog stays in view on a scrolled page when the page lays out again.
- A sticky table's focus scroll lands on whole pixels, so WebKit keeps the focused control's ring whole, and the skip link no longer scrolls the region sideways.
- The Svelte peer floor is 5.59.2 (see Upgrade impact and Security).
- New documentation: an accessibility statement (WCAG 2.2 criteria, what proves each, known limits); the API reference's pages of the default words (`docs/api/words.md`) and of the stylesheet's tokens and public classes (`docs/api/css.md`); how Svelte's runtime meets a Trusted Types policy; and how a column whose value throws reaches your application's own error boundary.
- Each release's notes now record two manual accessibility reviews, the default words (WCAG 1.3.3) and axe's undecidable items, under Accessibility reviews; a failed review stops the release.

## Upgrade impact

This release is breaking for an application on Svelte 5.57.1 to 5.59.1: the peer range is now `^5.59.2`, so update Svelte to 5.59.2 or later. The API is otherwise not breaking. The focus ring looks different: the component's controls, region and table no longer show the browser's ring but their own in `--sdt-focus`; set that token with your other colour tokens, above all on a page that is dark by its own colours without `color-scheme: dark`. An application that checked a refusal's `name` for `"Error"` now sees `"QueryRefusal"`; use `isQueryRefusal`.

## Security

Svelte published two advisories on 2026-11-25 for Svelte 5.59.1 and earlier, both fixed in 5.59.2: GHSA-p965-6jxv-r66x (cross-site scripting via spread attributes in Svelte's client runtime) and GHSA-6mgr-mcq2-29qx (unbounded allocation in array destructuring). The old peer range `^5.57.1` admitted them; the new one asks for 5.59.2 or later, but pnpm and Yarn only warn about an unmet peer, so check that your lockfile resolves Svelte to 5.59.2 or later. Neither advisory is in GitHub's advisory database yet, so `npm audit`, `pnpm audit` and Dependabot do not report them. No advisory applies to SvelteDT's own code: it spreads no attributes and destructures no `$state` or `$derived` value.

## Screen readers

The versions come from Windows run https://github.com/hniedner/sveltedt/actions/runs/49101705499, a run of the 0.16.0 release's pull request, whose `nvda` jobs passed; this pull request's own run replaces them.

- NVDA with Firefox: not run, deferred to the last milestone before 1.0.0 (PRD-A5).
- NVDA with Chrome: run, NVDA 2026.3, Chrome 158.0.8127.108, Windows 10.0.26100, image win25-vs2026 20261207.335.1, https://github.com/hniedner/sveltedt/actions/runs/49101705499; rows not run: N15 (#753).
- NVDA with Edge: run, NVDA 2026.3, Edge 158.0.4370.61, Windows 10.0.26100, image win25-vs2026 20261207.335.1, https://github.com/hniedner/sveltedt/actions/runs/49101705499; rows not run: N15 (#753).
- VoiceOver with Safari: not run, VoiceOver is not driven in CI (decision 011).

## Accessibility reviews

The axe items come from the browser steps of CI run https://github.com/hniedner/sveltedt/actions/runs/49571461570 on `main` (eee570e8); this pull request's own run replaces them.

- Default words (WCAG 1.3.3): reviewed, pass, no word of `src/lib/messages.ts` relies on shape, size, position, orientation or sound, and none changed since v0.16.0.
- axe incomplete items: reviewed, 39 elements, https://github.com/hniedner/sveltedt/actions/runs/49571461570, pass, the pager's four buttons show only hidden glyphs, so their names have no visible text to contain; the table with no rows has header cells and no data cells by its state; the column chooser's find field and status sit on the dialog's opaque background in `--sdt-dialog-text`, a 4.5:1 pair; the 31 partly covered elements are header cells scrolled under sticky columns and the site's code tokens and links under a scroll edge, each in a colour pair axe decided where it is not covered; the last is the site's own hidden link glyph, outside the component.
