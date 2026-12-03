## What changed for adopters

The first release of SvelteDT: a server-driven, accessible data table for Svelte 5 that runs under a strict content-security policy.

- The table: columns, text or snippet cells, a caption, and the loading, failed, empty, busy and stopped states, with a progress indicator and a "Still loading" note on slow loads.
- Sorting by one or more columns, the pager with a page-size choice, the global search and the column filters.
- The connection helper, which talks to a server that answers DataTables' server-side protocol.
- One stylesheet, `@coding_doc/sveltedt/styles.css`, with prefixed tokens that work with any CSS approach, Tailwind 4 included.

What this release does not do yet is listed in the README: [What 0.1.0 does not do yet](https://github.com/hniedner/sveltedt/blob/v0.1.0/README.md#what-010-does-not-do-yet).

## Upgrade impact

Not breaking. This release replaces the empty placeholder `0.0.0`; there is nothing to migrate. Install it with `npm install @coding_doc/sveltedt` and follow the README's quick start.

## Security

None.
