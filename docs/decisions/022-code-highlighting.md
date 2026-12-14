# 022: Highlighting the gallery's source tabs (Shiki)

Library-first evaluation (method section 8) for issue #879, whose first comment holds the measured comparison; the
owner chose Shiki there. Facts of 2026-12-12: MEASURED on main 5afba0bf, or FETCHED from the npm registry, OSV and the
OpenSSF Scorecard API.

- **Need:** GAL-23 to GAL-25 of `spec/site.md`: the CSS, Svelte and TypeScript tabs coloured at build time, light and
  dark, at 4.5:1, under `style-src 'self'` (no `style` attribute) and with no highlighter in the page.
- **Shiki 4.6.1** (MIT), taken: VS Code's grammars colour Svelte's blocks and the TypeScript in `<script lang="ts">`;
  dual themes give each token both colours. A development dependency of the site: 41 packages, all MIT, lockfile +315
  lines (MEASURED). 18 releases in 12 months; no OSV advisory for `shiki` or `@shikijs/*`; Scorecard 5.2 (FETCHED).
- **highlight.js 11.12.0 + highlightjs-svelte 1.0.6**, rejected: 2 packages and class output, but the Svelte plugin
  (last published 2022-05) leaves `{#snippet}` and `{#if}` uncoloured and reads the script as JavaScript.
- **Shiki's `transformerStyleToClass`**, the issue's first route, rejected: its HTML would enter the page as markup
  (`{@html}`, an error by RND-04), it adds a package, and its shared class registry makes names depend on load order.
  `site/gallery/highlight.ts` instead returns tokens as text with classes named after a hash of their style.
- **Shiki 3.23.0**, sharing TypeDoc's languages and themes, rejected: it saves 48 lockfile lines (MEASURED) and ties
  the gallery to TypeDoc's version.
- **Themes:** GitHub's "light default" and "dark default", least token contrast 4.55 and 6.15 on their own surface
  (MEASURED, the gallery's eight sources); "github-dark" (3.05), "min", "one", "vitesse" (2.3 to 3.7) fail. The
  high-contrast pair (5.04, 9.23) is the fallback.
- **Exit cost:** `highlight.ts`, its declaration, the code rules of `code-colours.css`, and `?raw` again in the pages.
