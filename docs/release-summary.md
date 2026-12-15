## What changed for adopters

- The component draws its own focus ring: its controls, the region and the table show a solid 2 px outline in the new token `--sdt-focus` (else `--sdt-text`, else `CanvasText`), 1 px outside the control, where the browsers' own rings fall short of 3:1 on some surfaces. The ring stays whole beside sticky cells and inside scrolled regions. Keep a few pixels between the region and the viewport's edge, or the edge of a container that clips its overflow, or that side of the ring is cut. The styling guide lists the token, its fallback and its contrast pairs.
- A refused query has its own name: the local query function's and the connection helper's refusals of what a query says are an `Error` named `QueryRefusal`, and `isQueryRefusal(error)` tells them from faults (rows, map, options, host, network), which keep their own name. `./query` and `./connection` each export the guard, and each accepts the other's refusals. The server guide says to answer a refusal of the server's own query with HTTP 400.
- The connection helper refuses a malformed sort or filters through `onerror`: an `onsort` entry with no id, or one that breaks its type, no longer throws a `TypeError` or is named "undefined", and `onsort(null)` or `onfilters(null)` clears the sort or the filters as an empty value does. `createConnectionRequest` reads the query it is given once.
- Escape in a filter dialog or the column chooser gives focus back to its button without scrolling the window.
- In Firefox, the centred filter dialog stays in view on a scrolled page when the page lays out again.
- A sticky table's focus scroll lands on whole pixels, so WebKit keeps the focused control's ring whole, and the skip link no longer scrolls the region sideways.
- The Svelte peer floor is 5.59.2 (see Upgrade impact and Security).
- New documentation: an accessibility statement (WCAG 2.2 criteria, what proves each, known limits), how Svelte's runtime meets a Trusted Types policy, and how a column whose value throws reaches your application's own error boundary.

## Upgrade impact

This release is breaking for an application on Svelte 5.57.1 to 5.59.1: the peer range is now `^5.59.2`, so update Svelte to 5.59.2 or later. The API is otherwise not breaking. The focus ring looks different: the component's controls, region and table no longer show the browser's ring but their own in `--sdt-focus`; set that token with your other colour tokens, above all on a page that is dark by its own colours without `color-scheme: dark`. An application that checked a refusal's `name` for `"Error"` now sees `"QueryRefusal"`; use `isQueryRefusal`.

## Security

Svelte published two advisories on 2026-11-25 for Svelte 5.59.1 and earlier, both fixed in 5.59.2: GHSA-p965-6jxv-r66x (cross-site scripting via spread attributes in Svelte's client runtime) and GHSA-6mgr-mcq2-29qx (unbounded allocation in array destructuring). The old peer range `^5.57.1` let an application install them; the new floor does not. No advisory applies to SvelteDT's own code.

## Screen readers

The versions come from Windows run https://github.com/hniedner/sveltedt/actions/runs/49101705499, a run of the 0.16.0 release's pull request, whose `nvda` jobs passed; this pull request's own run replaces them.

- NVDA with Firefox: not run, deferred to the last milestone before 1.0.0 (PRD-A5).
- NVDA with Chrome: run, NVDA 2026.3, Chrome 158.0.8127.108, Windows 10.0.26100, image win25-vs2026 20261207.335.1, https://github.com/hniedner/sveltedt/actions/runs/49101705499; rows not run: N15 (#753).
- NVDA with Edge: run, NVDA 2026.3, Edge 158.0.4370.61, Windows 10.0.26100, image win25-vs2026 20261207.335.1, https://github.com/hniedner/sveltedt/actions/runs/49101705499; rows not run: N15 (#753).
- VoiceOver with Safari: not run, VoiceOver is not driven in CI (decision 011).
