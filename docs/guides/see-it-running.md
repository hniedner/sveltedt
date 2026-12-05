# See it running

The test site shows the table on a list page of synthetic orders. With Node (the major version in `.node-version`)
and pnpm (the version in `package.json`'s `packageManager`):

```sh
pnpm install --frozen-lockfile
pnpm site:build
pnpm site:serve
```

Then open <http://127.0.0.1:4173>, or <http://127.0.0.1:4173/connection.html> for the page whose rows come from the
site's route `/api/orders` through the connection helper, or <http://127.0.0.1:4173/local.html> for the page whose items
the local data source sorts, filters, searches and pages in the browser, or <http://127.0.0.1:4173/panels.html> for a
button that opens a panel. The list page takes the example token set's light set by default; add `?tokens=dark` for the
dark set or `?tokens=none` for no token at all ([styling guide](../styling.md)). The site listens on that address only
and sends the strict content-security policy (`default-src 'self'; script-src 'self'; style-src 'self'`) with every
answer.

The browser tests open the built site in Chromium, Firefox and WebKit (stop `pnpm site:serve` first: they start the
server on that address themselves; on Linux, `pnpm exec playwright install --with-deps` also installs the system
libraries):

```sh
pnpm exec playwright install
pnpm site:build
node scripts/check-repo.ts browser
```
