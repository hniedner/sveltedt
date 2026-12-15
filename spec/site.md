# Test site: site spec

- **Name:** the test site in `site/`, a private package that shows SvelteDT on pages a real browser can open. It is
  served by a TypeScript server on Node that uses only `node:http` (PRD section 5.3).
- **Status:** parts 1 to 18 of the site spec. Later parts add their statements to this file; the trace at the end says
  which requirements the statements so far cover.
- **Scope:** part 1: serving the built site to `GET` requests, the site's imports of SvelteDT, and the list page that
  shows the table with a fixed list of rows. Part 2: the strict policy on the site (the header, SRV-02; the listener,
  the canary page, no inline bootstrap, no violation on any page of the build). Part 3: the site server's start (SRV-05
  to SRV-07). Part 4: the views by URL parameter for the token set, the density and the variants (PRD-W7, in part). Part
  5: the full page, in part: the table that `spec/table.md` sections 16 and 18 run on. Part 6: the first part of
  PRD-W2's endpoint (the route of section 7) and the connection page that the connection helper loads through it
  (section 8). Part 7: the panels page (section 9), the example of a button that opens a panel in the table's `panels`
  snippet. Part 8: the release preview and its "New in this release" page (section 10). Part 9: the local data source's
  query function behind the route (section 7) and the local page (section 11). Part 10: the example page (section 12),
  the table the README shows. Part 11: the list page's long list and its page of 1000 rows (LIST-05). Part 12: PRD-W3's
  dataset (section 13), the people route over it (section 7) and the gallery's build and its index page (section 14).
  Part 13: the full page's `dir=rtl` view (FULL-08). Part 14: the full page's spacing view (FULL-09). Part 15: the full
  page's Shift range, its row and cell class rules and its footer row (FULL-10 to FULL-12). Part 16: the documentation
  pages (section 15). Part 17: the full page's `criteria` and actions snippets (FULL-13, FULL-14). Part 18: the full
  page's cell link and menu (FULL-15). Part 19: the full page's sticky header (FULL-16). Other request methods (beyond
  the header SRV-02 puts on every response), the rest of the JSON endpoint (its column filters and test-mode switches)
  and the other views of PRD-W7 come with later parts.

## Conventions

- **Statement form.** Each statement is one observable behaviour: an id, one MUST or MUST NOT sentence, an example
  (or an example table: the test runs every row), the reason, the test layer and a `Traces:` line naming the
  requirements of `docs/PRD.md` it serves. It says what happens, never how. Each test carries its statement's id.
- **Before its test.** A statement may land before the test that proves it; what an untested statement blocks is
  the method's rule (section 2, step 7).
- **Queries.** A test finds elements by role, accessible name and visible text, may read the tag, the ARIA and HTML
  attributes, the ancestors and the descendants of an element so found, and may assert that the component holds no
  element of a named tag or selector; never a test id or a class, except VIEW-02, which reads the table's classes
  `sdt-compact` and `sdt-cell-borders`, since `cellBorders` changes nothing the list page's one column draws, and
  SITEDOC-05, which reads a code block's token classes, the only carrier of their colours before a stylesheet applies.
- **Test layers.**
  - **HTTP**: the site server started in the test's own process and sent real requests through `node:http`, with
    each request path written to the wire exactly as the example gives it (a URL parser would remove `..` before
    sending); read as status, headers and body; no browser.
    *The start note.* SRV-01 to SRV-04 and POL-01 use the server for a build folder that the start is built on,
    given back before it listens, and listen on a port the system assigns, never 127.0.0.1:4173. SRV-05 to SRV-07
    test the site server's start, the one `node site/server.ts` performs for the folder `dist` beside the server
    file, by performing it in the test's own process for a folder the test names (the start gives back the
    listening server, or nothing when it refuses; importing the server file starts nothing). They read what is
    written to standard output and standard error (through the streams and every console method), the process's
    exit code once the start has settled (the start sets 1 when it refuses, so the program then ends with status
    1), and the address the server listens on. Afterwards, even when the test fails, the test closes every server
    and listener it started and restores the exit code and the capture. Every test of SRV-05 to SRV-07 is in one
    test file and runs one at a time; before it starts anything or listens itself, it checks that 127.0.0.1:4173
    is free, meaning a connection to it is refused, and otherwise fails as "could not check: 127.0.0.1:4173 is held
    by another process".
  - **component**: a site page component mounted in a simulated DOM.
  - **real browser**: a site page opened in a real engine, in Chromium, Firefox and WebKit unless the statement names
    fewer and says why.
  - **static check**: a scan of the site's source or of its build folder, run in the gate, behind a wrapper that must
    find a planted canary.
- **The build folder** is the folder the site's build writes and the server serves.
- **The strict policy** is the one of PRD section 4.4, sent as the value
  `default-src 'self'; script-src 'self'; style-src 'self'`.
- **The listener** is the site's script of PRD-S1: it adds each `securitypolicyviolation` event of its page, one entry
  per event, to the array `window.__csp`, which it creates and a test reads. "The listener's list" is that array.
- **The canary page** is a site page that breaks the strict policy on purpose (PRD-W4), served at `/canary.html`. It
  is built and served like every other page.
- **Loaded.** A page has loaded when its `load` event has fired.
- **The list page** is the site's first page, the build's `index.html`, served at `/`; it grows into page "plain" of
  PRD-W5 as later parts add sort, filters and the pager.
- **Data.** Example data is synthetic.
- **Ids.** A statement keeps its id while its meaning stays. A new behaviour takes the next free number in its group. A
  requirement id from `docs/PRD.md` is written `PRD-W5`.
- **One milestone per statement.** Every example of a statement can be run inside the milestone that owns the
  statement. A part written for a later milestone never adds a row, a page or a view to an earlier statement; it
  writes a new statement with the next free id in its own group, which may cite the earlier one ("as POL-04, for
  page full"). A statement's test arrives with the pull request that makes its last example runnable.
- **What a statement covers.** A statement covers what its examples show; an earlier statement is never widened to
  anticipate a later part's pages. POL-01 and POL-04 are the deliberate exception: their rows name every `.html` file
  of the build, so a page joins them by existing. A later part whose page cannot meet their rows (a page with no
  table) changes their rows before that page is built, by a reviewer's ruling, knowing that this changes their hashes
  and makes their tests stale on purpose.

## 1. Serving (SRV)

**SRV-01** The site server MUST answer each file its build folder held when it started at that file's path, `/` with
`index.html`, and every other path with 404, the routes of section 7 (`/api/orders` and `/api/people`) excepted.
- Examples (the test runs every row; the build folder holds `index.html` and `assets/app.js` when the server starts,
  its parent folder holds a `package.json`, and the test adds `late.html` to the build folder afterwards; "no file"
  means the body holds the bytes of none of these files):

  | Request | Status | Body |
  |---|---|---|
  | `GET /` | 200 | the bytes of `index.html` |
  | `GET /?dir=rtl` | 200 | the bytes of `index.html` |
  | `GET /index.html` | 200 | the bytes of `index.html` |
  | `GET /assets/app.js` | 200 | the bytes of `assets/app.js` |
  | `GET /assets/` | 404 | no file |
  | `GET /no-such-page` | 404 | no file |
  | `GET /late.html` | 404 | no file |
  | `GET /../package.json` | 404 | no file |
  | `GET /%2e%2e/package.json` | 404 | no file |
  | `GET /assets/..%2f..%2fpackage.json` | 404 | no file |

- Reason: the pages must be served to be tested. A path that is not a built file is a mistake or an attack, and
  answering only the files listed at start means no request text ever becomes a file path.
- Layer: HTTP.
- Traces: PRD-W5.

**SRV-02** Every response of the site server MUST carry exactly one `Content-Security-Policy` header, whose value is
the strict policy.
- Examples (the test runs every row, with the build folder of SRV-01; the value is compared as a string, exactly):

  | Request | Status | `Content-Security-Policy` |
  |---|---|---|
  | `GET /` | 200 | `default-src 'self'; script-src 'self'; style-src 'self'` |
  | `GET /assets/app.js` | 200 | `default-src 'self'; script-src 'self'; style-src 'self'` |
  | `GET /no-such-page` | 404 | `default-src 'self'; script-src 'self'; style-src 'self'` |
  | `GET /../package.json` | 404 | `default-src 'self'; script-src 'self'; style-src 'self'` |
  | `POST /` | any (not asserted here) | `default-src 'self'; script-src 'self'; style-src 'self'` |

  A `Content-Security-Policy-Report-Only` header in its place fails: the browser then reports and blocks nothing.
  Break that turns it red: the header set only on answers with status 200.
- Reason: the policy is proven only where the browser enforces it, and that is every response, a 404 page included.
- Layer: HTTP.
- Traces: PRD-W4.

**SRV-03** Each file the site server answers MUST carry the content type of its kind.
- Examples (the test runs every row, with a build folder holding one file of each kind):

  | File | `Content-Type` |
  |---|---|
  | `index.html` | `text/html; charset=utf-8` |
  | `assets/app.js` | `text/javascript; charset=utf-8` |
  | `assets/app.css` | `text/css; charset=utf-8` |
  | `assets/notes.xyz` (a kind not listed) | `application/octet-stream` |

- Reason: browsers act on the content type, not the file name: a module script or a stylesheet of the wrong type is
  refused or ignored, and the page shows blank while every status is 200.
- Layer: HTTP.
- Traces: PRD-W5.

**SRV-04** The site server MUST NOT answer a file that it reaches through a symbolic link in its build folder.
- Examples (the test runs every row; the build folder and its parent are those of SRV-01; each row plants its link in
  the build folder, a symbolic link's target written relative to the link, and then starts its own server; "no
  file" as in SRV-01):

  | Link planted | Request | Status | Body |
  |---|---|---|---|
  | `linkdir`, to the build folder's parent | `GET /linkdir/package.json` | 404 | no file |
  | `outside.json`, to the parent's `package.json` | `GET /outside.json` | 404 | no file |
  | `same.js`, to `assets/app.js` | `GET /same.js` | 404 | no file |
  | `same.js`, to `assets/app.js` | `GET /assets/app.js` | 200 | the bytes of `assets/app.js` |
  | `loop`, to the build folder itself | the server starts, then `GET /` | 200 | the bytes of `index.html` |
  | `loop`, to the build folder itself | `GET /loop/index.html` | 404 | no file |
  | `hard.js`, a hard link to `assets/app.js` | `GET /hard.js` | 200 | the bytes of `assets/app.js` |

  A symbolic link is not a file the build folder holds (SRV-01); a hard link is one: it is the file under a second
  name. A symbolic link that points back into the build folder is refused too; its target is answered only at the
  target's own path. Break that turns it red: the server follows links and answers a file at the link's path.
- Reason: a build tool or a careless copy can leave a link in the build folder, and a server that follows it serves
  files outside the build folder, up to the whole repository, or never starts when the link loops.
- Layer: HTTP.
- Traces: PRD-W5.

**SRV-05** The site server's start, for a build folder that holds a file, MUST listen on `127.0.0.1` port 4173 only.
- Examples (the test runs every row, as the Conventions' start note says, for a build folder holding `index.html`):

  | Check | Result |
  |---|---|
  | the address the listening server reports | address `127.0.0.1`, family IPv4, port 4173 |
  | `GET http://127.0.0.1:4173/` | 200, the bytes of `index.html` |

  Break that turns it red: the server listens on all addresses (`0.0.0.0` or `::`).
- Reason: the tests and the maintainer find the site at one known address, and a test site that will serve test
  switches (PRD-W2) must not be reachable from the network; the real-browser runs of PRD-W9 need that address. Vite's
  `preview` listens on `localhost` by default and on all addresses only when asked, on port 4173 (FETCHED
  https://vite.dev/config/preview-options and https://vite.dev/config/server-options, 2026-11-18); SvelteKit's
  adapter-node listens on `0.0.0.0` by default (FETCHED https://svelte.dev/docs/kit/adapter-node, 2026-11-18), which
  suits a production server, not a test site. The port is fixed: no requirement asks for a setting. The real program,
  `node site/server.ts`, is not started by SRV-05 to SRV-07; its first real run belongs to the harness of the
  real-browser layer, specified with the part that brings it.
- Layer: HTTP.
- Traces: PRD-W9.

**SRV-06** The site server's start MUST refuse when its build folder is missing or holds no file, or when
127.0.0.1:4173 is in use, checking the folder before the port, and name the cause.
- Examples (the test runs every row, as the Conventions' start note says; `<build folder>` is the path of the folder
  as the test passed it; "refused" means: exactly the one line named, ending in a newline, on standard error,
  nothing of the site's server listening on 127.0.0.1:4173 afterwards, and the exit code 1):

  | Before the start | The line on standard error |
  |---|---|
  | no folder at `<build folder>` | "The site: no build folder at <build folder>; build the site first." |
  | an empty folder at `<build folder>` | "The site: the build folder <build folder> holds no file; build the site first." |
  | a folder holding only an empty folder `assets` | the same line as the row above |
  | a folder holding only a symbolic link `index.html` to a file outside it (not a file, SRV-04) | the same line as the row above |
  | no folder at `<build folder>`, and the test itself listening on 127.0.0.1:4173 | the no-folder line |
  | an empty folder at `<build folder>`, and the test itself listening on 127.0.0.1:4173 | the holds-no-file line |
  | the build folder of SRV-05, and the test itself listening on 127.0.0.1:4173 | "The site: 127.0.0.1:4173 is in use." |

  In the last three rows the test's own listener is what still holds the port: the control that the port was taken.
  Other failures to read the folder (a file at its path, a folder the process may not read) are not part of this
  statement.
  Break that turns it red: the server tries the next free port when 4173 is in use.
- Reason: a site with no files serves nothing, and the real-browser tests would chase a missing page instead of a
  missing build (a folder that holds files but no `index.html` is a build mistake this rule does not catch); a server
  that moved to another port would leave the tests talking to whatever holds 4173. Refusing at once with the cause
  follows the stricter practice: Vite's `preview`, when started from the command line, refuses a missing
  output folder ("The directory … does not exist. Did you build your project?") and tries the next port unless
  `strictPort` is set (FETCHED https://vite.dev/config/preview-options and
  https://github.com/vitejs/vite/blob/main/packages/vite/src/node/preview.ts, 2026-11-18); adapter-node does not
  document either case at the date fetched (FETCHED https://svelte.dev/docs/kit/adapter-node, 2026-11-18).
  Refusing a folder that holds no file is this site's own rule.
- Layer: HTTP.
- Traces: PRD-W9.

**SRV-07** The site server's start MUST write exactly "The site: http://127.0.0.1:4173/" and a newline to standard
output when it listens, and MUST write nothing there when it refuses.
- Examples (the test runs every row, as the Conventions' start note says): the build folder of SRV-05: standard
  output holds exactly that line; each row of SRV-06: standard output holds nothing.
  Break that turns it red: the line is written before the port check, so the start that finds the port in use shows
  it.
- Reason: the maintainer starts the site and needs its address; a line from a start that then refuses would send the
  maintainer to an address where nothing answers.
- Layer: HTTP.
- Traces: PRD-W9.

## 2. Imports (IMP)

**IMP-01** The site's source MUST import SvelteDT only through the package's public exports.
- Examples (the lint covers every `.ts`, `.js`, `.mjs` and `.svelte` file under `site/` except its build folder, and
  reads the static `import` and `export ... from` of each. It finds a relative path that, as written, runs up through
  `../` into a `src/lib` or `dist` folder, which from the site is the repository's own (the repository's `src/` holds
  only `src/lib/`), and a subpath of `@coding_doc/sveltedt` into `src/` or `dist/`. The site's block of the lint
  repeats record 004's pattern (no part or `view.svelte.ts` through `src/lib/`), which it replaces for the site. The
  test plants each row in a site file and each must be found):

  | Canary |
  |---|
  | `import { DataTable } from '../../src/lib/DataTable.svelte'` in a `.ts` file of `site/src/` |
  | `export { DataTable } from '../../src/lib/index.ts'` in a `.ts` file |
  | `import { DataTable } from './../../src/lib'` in a `.ts` file |
  | `import '../../src/lib/styles.css'` in a `.ts` file |
  | `import { DataTable } from '../../dist/index.js'` in a `.ts` file |
  | `import { DataTable } from '../src/lib/index.ts'` in `site/server.ts` |
  | `import { DataTable } from '../../src/lib/DataTable.svelte'` inside the `<script>` of a `.svelte` file |
  | `import { DataTable } from '@coding_doc/sveltedt/src/lib/DataTable.svelte'` |
  | `import { DataTable } from '@coding_doc/sveltedt/dist/index.js'` |
  | `import P from 'lib/src/lib/parts/Pager.svelte'` (record 004's own pattern) |

  These stay clean: `@coding_doc/sveltedt`, `@coding_doc/sveltedt/connection` and `@coding_doc/sveltedt/styles.css`;
  `./columns.ts` and a planted `../lib/rows.ts` from `site/src/`; `../src/release.ts` from `site/browser/` (the site's
  own `src/`); `../../scripts/check-stylesheet.ts` and `../../test/date-texts.ts`. Every tracked site source file is
  linted with both patterns.

  Stated limits: the lint reads no dynamic `import()` and no CSS `@import`, and it does not see a bundler alias or a
  TypeScript `paths` entry that redirects the package name; the site has none (`site/vite.config.ts` and the
  repository's `tsconfig.json`, MEASURED 2026-12-07), and review holds them. A relative path is read as written, not
  resolved, so a folder of the site's own named `src/lib` or `dist` would be found too; the site keeps none.
- Reason: the site may use only what a consumer can; a deep import hides a missing or broken export, and the site
  takes the stylesheet as a consumer does (PRD-W5). The lint is the static scan PRD-W1 names, at the cost of a
  pattern; a scanner that resolves every path was not built (#189), as the consumer project already proves the
  exports themselves from the packed package.
- Layer: static check.
- Traces: PRD-W1.

## 3. The list page (LIST)

**LIST-01** The list page MUST show one table, named by its caption, holding the first page of the site's long list.
- Example: the list page component mounted: exactly one table, whose accessible name is its caption "Orders", with
  25 body rows, the first 25 entries of the long list: the 20 of LIST-02's fixed list, then "Order 21" to "Order 25".
  The long list is 1200 orders: the fixed list, then "Order 21" to "Order 1200" in ascending order.
- Reason: it is the first look at the table on a site page; the long list is long enough for a page of 1000 rows
  (LIST-05) and a second page after it.
- Layer: component.
- Traces: PRD-W5.

**LIST-02** The list page MUST show the rows in the order of the site's fixed list.
- Example: the fixed list holds "Order 07", "Order 03", "Order 15", "Order 01", "Order 20", "Order 11", "Order 05",
  "Order 18", "Order 09", "Order 13", "Order 02", "Order 17", "Order 06", "Order 14", "Order 10", "Order 19",
  "Order 04", "Order 12", "Order 16", "Order 08", in that order, and the first cells of the first 20 body rows read
  the same, in the same order. The order is neither ascending nor descending, so a table that sorts fails.
- Reason: the table keeps the order it is given (the server's order); the page proves that where a consumer uses it.
- Layer: component.
- Traces: PRD-W5.

**LIST-03** The list page's Order column MUST be sortable both ways by the order's number, the page sorting its own
long list.
- Example: the list page component mounted; press "Order" three times: the first cells read "Order 01" to
  "Order 25", then "Order 1200" down to "Order 1176", then the first 25 of the long list (LIST-01).
  - Break that turns it red: a sort by text, which puts "Order 100" before "Order 11".
- Reason: the page shows the sort at work where a consumer uses it; the site's server answers files (SRV-01) and the
  protocol route of section 7; the list page does not call that route, so the page's handler sorts, as an
  application asks its server to. Order numbers of two to four digits read in numeric order, as a user expects.
- Layer: component.
- Traces: PRD-W5.

**LIST-04** The list page MUST page its rows with the pager after the table, the page itself going back to the
first page on a sort and, on a size change, to the page of the new size that holds the first row shown.
- Examples (the test runs the rows in order on one mounted list page, which starts at offset 0, size 25, sizes 5, 10,
  25, 100 and 1000; the pager is the `nav` named "Orders pages", after the table):

  | Step | First cells of the body rows | Information line |
  |---|---|---|
  | mounted | the first 25 of the long list (LIST-01) | "Showing 1 to 25 of 1,200 rows" |
  | choose 5 in "rows per page" | "Order 07", "Order 03", "Order 15", "Order 01", "Order 20" | "Showing 1 to 5 of 1,200 rows" |
  | press "Page 4" | "Order 19", "Order 04", "Order 12", "Order 16", "Order 08" | "Showing 16 to 20 of 1,200 rows" |
  | choose 10 in "rows per page" | the 11th to 20th of LIST-02, "Order 02" to "Order 08" | "Showing 11 to 20 of 1,200 rows" |
  | press "Order" | "Order 01" to "Order 10" | "Showing 1 to 10 of 1,200 rows" |

  The size row tells the rules apart: a page that kept offset 15 would show the 16th to 20th rows, one that went
  back to offset 0 the 1st to 10th. The sort row starts at offset 10: a sort that kept the page would show "Order 11"
  to "Order 20".
- Reason: the pager is a separate component the application wires; the page shows that wiring where a consumer
  uses it. A sort draws from the first page and a size change keeps the first row shown on the shown page, as
  DataTables does (3.1.5 source: a sort redraws without holding its position, `displayStart = 0`; a size change sets
  `start -= start % len`), and as CONN-27 states for the connection helper.
- Layer: component.
- Traces: PRD-W5.

**LIST-05** The list page MUST show a page of 1000 rows whole, once its rows are added.
- Example: open `/`, choose "1,000" in "rows per page": once the rows are added (they come in parts, ROWS-01 and
  ROWS-02 of `spec/table.md`), the table holds 1000 body rows, whose first cells read the first 1000 of the long list
  in its order (LIST-01), and the information line reads "Showing 1 to 1,000 of 1,200 rows".
  - Break that turns it red: the page's long list cut to 999 orders.
- Reason: PRD-W5 asks the plain page for sizes up to 1000, the largest page the table draws whole (PRD-P1, PRD-P6);
  the page shows such a page where a consumer uses it.
- Layer: real browser.
- Traces: PRD-W5.

## 4. The strict policy on the site (POL)

**POL-01** Each HTML page the build folder holds MUST load the listener from the site's own origin so that it runs
before every other script of the page.
- Examples (the test runs every row against the site's real build; it lists the build folder's `.html` files, reads
  each as the server answers it at its path, and reports "could not check" when the list lacks `index.html` or
  `canary.html`):

  | Page | The listener | Every other `script` element |
  |---|---|---|
  | `index.html` (`GET /`) | present | after the listener, or a module script without `async` |
  | `canary.html` (`GET /canary.html`) | present | after the listener, or a module script without `async` |
  | any other `.html` file of the build, at its path | present | after the listener, or a module script without `async` |

  "The listener" here means: a `script` element whose `src`, resolved against the page's own URL, is on the site's
  origin (`/csp-listener.js` on a page at the root, `./csp-listener.js` on a gallery page of section 14), which the
  server answers with 200 and `text/javascript; charset=utf-8`, and which has no `async`, no `defer` and no `type`
  attribute. Such a script runs as the parser reaches it, and a module script
  without `async` runs only after parsing ends, so either way the listener runs first. Break that turns it red: the
  listener's element given `defer`, or a classic script placed before it.
- Reason: the listener must record every violation the bundle causes from its first statement; a listener that
  starts late misses them, and the 0 of POL-04 would then prove nothing.
- Layer: HTTP.
- Traces: PRD-W4, PRD-S1.

**POL-02** On the canary page, the listener's list MUST hold at least one policy violation once the page has loaded.
- Example: the canary page, whose markup gives one of its elements a `style` attribute (inline style the strict policy
  blocks). In each engine, in this order: the response carries the strict policy (SRV-02); the listener's list exists;
  after the page has loaded, the list holds at least one entry. Break that turns it red: the canary's `style`
  attribute removed.
- Reason: it proves the proof can fail. A violation raised as the page is parsed and starts is in the list once the
  page has loaded, so a listener that records late, or never, shows up here before it can make POL-04's 0
  meaningless.
- Layer: real browser.
- Traces: PRD-W4, PRD-S1.

**POL-03** The HTML files of the site's build MUST NOT hold an inline script (a `script` element with text, an
event-handler attribute, a `javascript:` or `vbscript:` URL, or a `data:` URL that a script or an embedded document is
loaded from) or an inline `style` element.
- Examples (the scan reads every `.html` file of the build folder; the test runs every row as a canary planted in a
  copy of the built `index.html`, which must be found):

  | Canary |
  |---|
  | `<script>window.start = 1</script>` |
  | `<script type="module">import './assets/app.js'</script>` |
  | `<script type="importmap">{"imports":{}}</script>` |
  | `<style>body { margin: 0 }</style>` |
  | `<body onload="start()">` (an event-handler attribute) |
  | `<a href="javascript:start()">Start</a>` |
  | `<a href="vbscript:start()">Start</a>` |
  | `<script src="data:text/javascript,start()"></script>` |
  | `<iframe src="data:text/html,start"></iframe>` |
  | `<embed src="data:text/html,start">` |
  | `<object data="data:text/html,start"></object>` |

  A `script` element with a `src` and no text, a `link rel="stylesheet"` to a file of the build, and an `img` whose
  `src` is a `data:` URL (Vite writes small assets so; an image runs no script), pass. A `style`
  attribute is not this scan's: POL-04 finds it in the browser. The scan reports how many HTML files it read; when it
  reads none, it reports "could not check", which blocks like a finding. Break that turns it red: the build writes
  its entry script into `index.html` instead of a file.
- Reason: the strict policy blocks inline script and style, so an inline bootstrap either leaves the page blank or
  pushes someone to add `'unsafe-inline'`, which voids the policy; the scan names the file before a browser run does.
- Layer: static check.
- Traces: PRD-W4.

**POL-04** Each HTML page the build folder holds, other than the canary page, MUST raise no policy violation by the
time it has loaded and shows what its row below names.
- Examples (the test lists the build folder's `.html` files and reports "could not check" when the list lacks
  `index.html`; it runs every row in each engine, in this order: the response carries the strict policy (SRV-02);
  the listener's list exists; the page has loaded; the page shows what the row names; then the list holds 0 entries.
  A page that does not show it within the test's time limit fails):

  | Page | The page shows |
  |---|---|
  | `index.html` (`GET /`) | the table's 25 body rows (LIST-01) |
  | `new.html`, the new page of section 10 (it holds no table) | the heading "New in this release" |
  | `gallery/index.html`, the gallery's index of section 14 (it holds no table) | its navigation "Examples" |
  | `budget-memory.html`, the memory page of `spec/local.md` section 9 (it holds no table) | the heading "Local source memory" |
  | each `.html` file under `gallery/docs/`, the documentation pages of section 15 (they hold no table) | the level-1 heading its title names (SITEDOC-01) |
  | any other `.html` file of the build except `canary.html`, at its path | at least one region of a table (A11Y-09) or the alert of RND-05 |

  Break that turns it red: a `style` attribute on an element inside the `body` of the list page's `index.html`.
- Reason: the component claims 0 violations under the strict policy on a client-rendered page (PRD-S1); the order of
  the reads means a 0 cannot come from a page without the header, without the listener or without the table.
- Layer: real browser.
- Traces: PRD-S1, PRD-W4.

**POL-05** As POL-04, for a step a user takes: the page of each row below MUST raise no policy violation after the
row's step, once the page shows what that row names in its last column.
- Examples (the test runs every row in each engine, in this order: POL-04's reads up to the page showing what its
  POL-04 row names; the step; the page shows what the row below names; two animation frames pass; then the list
  holds 0 entries):

  | Page | Step | The page then shows |
  |---|---|---|
  | `index.html` (`GET /`) | a click on the sort button "Order" | the header "Order" sorted ascending and "Order 01" in the first body row |
  | `filter-dialog.html` | a click on "Filter Name" | the dialog "Name filter" with its field "Filter Name text" |

  The loading, stopped and alert states need no step: FULL-06, FULL-07 and SWEEP-01 read the list in them.

  Break that turns it red: a `style` attribute that the component sets with `setAttribute` in the sort button's
  press handler, or one on an element the filter dialog draws only while it is open. A dynamic `style={...}`
  binding on the header cell raised no violation when measured in Chromium, so it is no break for this statement.
- Reason: a step runs code that loading does not (the press handler, the sort mark, the dialog's content), so a
  style the component sets only then escapes POL-04 (PRD-S1).
- Layer: real browser.
- Traces: PRD-S1, PRD-W4.

**POL-06** Under Trusted Types enforcement, the pages and steps below MUST raise no policy violation, and on each of
them a plain string written to an HTML sink MUST be refused.
- Examples (the test sets, on each page's document response, the strict policy followed by
  `require-trusted-types-for 'script'; trusted-types svelte-trusted-html`, the name of the policy Svelte's client
  runtime creates as it loads; it runs every row in each engine, in POL-04's order of reads up to the page showing
  what its POL-04 row names, then, for a step row, the step and what POL-05's row names; two animation frames pass;
  the list holds 0 entries; then the test writes a plain string to an HTML sink of the page, and the list holds
  exactly one entry, directive `require-trusted-types-for` and blocked `trusted-types-sink`):

  | Page | Step | The page shows |
  |---|---|---|
  | `gallery/plain.html`, a gallery example (the gallery's bundle) | none | its POL-04 row |
  | `index.html` (`GET /`, the site's bundle) | POL-05's sort row | that row's last column |
  | `filter-dialog.html` | POL-05's dialog row | that row's last column |

  One row per Svelte bundle (the documentation pages load none): Svelte sends every template's HTML through the one
  policy (READ, Svelte 5.60 `reconciler.js`), and the table has no other HTML sink. Every other page of POL-04 also
  raised 0 entries under this policy, in all four engines (MEASURED once 2026-12-14, after load and a short wait).
  Each engine the browser tests run enforces Trusted Types (MEASURED 2026-12-14: Chromium, Firefox, WebKit and
  Chrome); the last read makes an engine that does not fail, not pass.
  - Break that turns it red: `trusted-types 'none'` in the test's policy (Svelte's policy is refused as the bundle
    loads: an entry `trusted-types`, and the page draws nothing).
- Reason: PRD-S6 asks for the behaviour under Trusted Types to be measured before it is claimed; the strict policy
  alone does not require them, so POL-04 and POL-05 do not show it.
- Layer: real browser.
- Traces: PRD-S6, PRD-S1.

## 5. Views by URL parameter (VIEW, milestone 8)

These statements add the views of PRD-W7 that the theming statements of `spec/table.md` (section 18) name: the token
set and the table's density and variants, each chosen by a URL parameter of the list page. The parameters are
`tokens` (`light`, the default, `dark` or `none`), `density` (passed as given) and the booleans `striped`, `hover`,
`cellBorders` and `orderColumn` (present with no value or the value `1` means `true`; absent means not given; any
other value is passed as the given text, so the table's own fault handling shows it). The table page takes them
too, with no token set by default (VIEW-06).
"The example token set" is that of `spec/table.md` section 18. The `dir=rtl` view and the spacing view are the full
page's (FULL-08, FULL-09); the other views of PRD-W7 (the planted slowdowns, two tables on one page) come with the
parts that need them.

**VIEW-01** The list page MUST define the `--sdt-*` properties of the token set its `tokens` parameter names.
- Examples (the test runs every row; it reads, for every name of the token table of `spec/table.md` THEME-02,
  `getComputedStyle(...).getPropertyValue(name)`, trimmed, on the element of role `table`; the expected values are
  read, per name, from the example token set's own stylesheet, THEME-34):

  | URL | Each name's value |
  |---|---|
  | `/` | the light set's value |
  | `/?tokens=light` | the light set's value |
  | `/?tokens=dark` | the dark set's value |
  | `/?tokens=none` | the empty string |

  The light and dark rows differ in at least one name, so the test can tell them apart.
- Reason: section 4.3's checks run with the example tokens, light and dark, and with none (PRD-W7); the site ships
  the example token set (PRD-T4).
- Layer: real browser.
- Traces: PRD-W7, PRD-T4.

**VIEW-02** The list page MUST pass `density`, `cellBorders` and `orderColumn` from its URL to its table.
- Examples (the test runs every row with `tokens=light`; it reads the table's classes, as THEME-61 reads `sdt-striped`
  and `sdt-hover`: the page has one column, so its cells share only row edges, which carry the row divider of
  THEME-59 with or without `cellBorders`; THEME-19 reads the compact padding and THEME-36 the borders on their own
  pages):

  | URL | The page shows |
  |---|---|
  | `/?density=compact` | the table with the class `sdt-compact` and without `sdt-cell-borders` |
  | `/?cellBorders` | the table with the class `sdt-cell-borders` and without `sdt-compact` |
  | `/?cellBorders=1` | the same |
  | `/?density=compact&cellBorders` | the table with both classes |
  | `/?density=dense` | the alert of THEME-38 for `density` and no table (the value is passed as given) |
  | `/?cellBorders=true` | the alert of THEME-38 for the variants and no table (the text "true" is passed as given) |
  | `/?orderColumn=yes` | the alert of THEME-38 for the variants and no table |
  | `/` | the table with neither class |

  The two alerts share their text; only their development console line differs, which THEME-38's own test reads, so
  here the URL alone tells them apart.

- Reason: one page serves every variant view, normal and compact (PRD-W7, PRD section 4.3's variant views); passing
  a value unchanged lets the table's own fault handling show a typo instead of the page hiding it. The surface of
  `orderColumn` is shown by its own statement (a later theming branch; THEME-25's examples sort by Name, Code and Date,
  while the list page sorts only its Order column, LIST-03); here its alert row shows that it reaches the table. A
  boolean parameter is read as VIEW-05 reads `striped`.
- Layer: real browser.
- Traces: PRD-W7.

**VIEW-03** A `tokens` value other than `light`, `dark` or `none` MUST make the list page show "Unknown tokens value:
" followed by the value, and no table.
- Examples (the test runs every row; the text is compared after trimming):

  | URL | The page shows |
  |---|---|
  | `/?tokens=sepia` | "Unknown tokens value: sepia", and no `table` element |
  | `/?tokens=Dark` | "Unknown tokens value: Dark", and no `table` element (values are case-sensitive) |
  | `/?tokens=` | "Unknown tokens value:", and no `table` element |
  | `/?tokens=sepia&density=dense` | "Unknown tokens value: sepia", and no `table` element (no table, so no alert) |

- Reason: a mistyped view that fell back to the light set would let a dark-view test pass without checking (PRD rule
  4.0).
- Layer: real browser.
- Traces: PRD-W7.

**VIEW-04** Each URL in the examples of VIEW-01 to VIEW-03, VIEW-05 and VIEW-06 MUST raise no policy violation.
- Example: as POL-04, in its order of reads (the policy header, the listener present, the page loaded, the table
  rendered, then the listener's list), for each such URL; "the table rendered" is, as the URL's row says, a table,
  the alert of THEME-38 or THEME-61 (the alert rows of VIEW-02, VIEW-05 and VIEW-06) or the unknown-value text
  (VIEW-03). The list is empty for each.
- Reason: the views switch tokens and props without inline styles or scripts (PRD-W4, PRD-S1).
- Layer: real browser.
- Traces: PRD-W7, PRD-S1, PRD-W4.

**VIEW-05** The list page MUST pass `striped` and `hover` from its URL to its table: a parameter not in the URL is not
given, an empty value or `1` is `true`, `0` is `false`, and any other value is passed as given.
- Examples (the test runs every row with `tokens=light`; what it reads is the behaviour the named statement of
  `spec/table.md` states for that prop):

  | URL | The table shows |
  |---|---|
  | `/` | the stripe on the first and third rows (THEME-62) and the hover surface under the pointer (THEME-63), the defaults |
  | `/?striped=0` | no stripe |
  | `/?striped` or `/?striped=1` | the stripe on the first and third rows |
  | `/?hover=0` | no hover surface under the pointer |
  | `/?hover` | the hover surface under the pointer |
  | `/?striped=true` | the alert of THEME-61 (the text "true" is passed as given) |
  | `/?hover=yes` | the alert of THEME-61 |

- Reason: the variant views of PRD section 4.3 turn each variant on and off on one page (PRD-W7); passing a value
  unchanged lets the table's own fault handling show a typo instead of the page hiding it.
- Layer: real browser.
- Traces: PRD-W7.

**VIEW-06** The table page (`table.html`) MUST take `tokens`, `density`, `striped`, `hover`, `cellBorders` and
`orderColumn` from its URL as VIEW-01 to VIEW-03 and VIEW-05 state them for the list page, except that with no
`tokens` it defines no token set.
- Examples (the test runs every row):

  | URL | The page shows |
  |---|---|
  | `/table.html` | the empty string for each name |
  | `/table.html?tokens=light` | the light set's values |
  | `/table.html?tokens=dark` | the dark set's values |
  | `/table.html?tokens=none` | the empty string for each name |
  | `/table.html?tokens=light&density=compact&striped&cellBorders` | the compact padding, the stripe and the borders (VIEW-02) |
  | `/table.html?tokens=sepia` | "Unknown tokens value: sepia", and no `table` element (VIEW-03) |
  | `/table.html?hover=yes` | the alert of THEME-61 (the text "yes" is passed as given) |
  | `/table.html?orderColumn=yes` | the alert of THEME-38 |

  - Break that turns it red: the page passing no `density` to its table.
- Reason: A11Y-06's states run on this page, and THEME-44 runs them in the compact view; with no `tokens` it stays the
  page the table statements of `spec/table.md` read today.
- Layer: real browser.
- Traces: PRD-W7.

## 6. The full page (FULL, milestones 7 to 9)

The full page is page "full" of PRD-W6, the build's `full.html`, served at `/full.html`. This part gives it the table
that `spec/table.md` section 16 (milestone 7: FULL-01, FULL-02; milestone 9: FULL-08, FULL-09) and section 18 (milestone
8: FULL-03 to FULL-06) run on, with the page's own Shift range, row and cell class rules and footer row (FULL-10 to
FULL-12), its `criteria` and actions snippets (FULL-13, FULL-14), its cell actions (FULL-15) and its sticky header by URL
(FULL-16). "The second fixed list" is the site's list of 30 rows r1 to r30 (rk is its k-th row) with
the columns Name, Code and Date, sorted by no column; Name holds 10 values three times each; each row has details
(CHILD-01), r1 and r2 hold the smallest Name (so a sort by Name keeps them first, THEME-41), and r2's Code cell holds
five lines of text.

**FULL-01** The full page MUST show one table holding the second fixed list, with every feature of `spec/table.md`
section 16's list on.
- Examples (the test runs every row on the full page component mounted):

  | Feature | The table shows |
  |---|---|
  | rows | 30 body rows, r1 to r30, in the list's order |
  | sort | "Name", "Code" and "Date" |
  | pager | the pager at 30 rows per page of 30 in all, offering the page sizes 3 and 30 |
  | filters | "Filter Name text", a categorical filter on Code and the search field |
  | reset and chooser | "Reset table" and "Columns" |
  | selection | a row box on each row and the header box |
  | child rows | a details button on each row, all closed |

- Reason: section 16's examples assume one table with every feature on and 30 rows (PRD-W6); a fixed list makes them
  exact. `oncancel` and `onretry` show only in the loading and stopped states, which the page reaches by URL
  (FULL-07).
- Layer: component.
- Traces: PRD-W6.

**FULL-02** The full page MUST sort its own list as the table's sort asks, by one column or more.
- Examples (the test runs every row on the full page component mounted; rows with equal keys keep the list's order
  ascending and its reverse descending (LOCAL-13)):

  | Presses | Body rows |
  |---|---|
  | "Name" | by Name ascending |
  | "Name" twice | by Name descending |
  | "Name", then "Code" with Shift | by Name ascending, then by Code ascending among equal Names |

- Reason: the site's server answers files (SRV-01) and the protocol route of section 7; the full page does not call
  that route, so the page sorts, as LIST-03; section 16's sort intents and THEME-25's sorts by more than one column
  need a table that follows (PRD-W6).
- Layer: component.
- Traces: PRD-W6.

**FULL-03** The full page MUST take `tokens`, `density`, `striped`, `hover`, `cellBorders` and `orderColumn` from its
URL as VIEW-01 to VIEW-03 state them for the list page.
- Examples (the test runs every row with the check of the statement it names):

  | URL, then | The page shows |
  |---|---|
  | `/full.html` | the light set's values (VIEW-01) |
  | `/full.html?tokens=dark` | the dark set's values (VIEW-01) |
  | `/full.html?tokens=none` | the empty string for each name (VIEW-01) |
  | `/full.html?density=compact&striped&cellBorders` | the compact padding, the stripe and the borders (VIEW-02) |
  | `/full.html?orderColumn`, then "Name" | the rank 1 surface on Name's body cells (THEME-25) |
  | `/full.html?hover=yes` | the alert of THEME-61 (VIEW-05) |
  | `/full.html?tokens=sepia` | "Unknown tokens value: sepia", and no `table` element (VIEW-03) |

- Reason: section 18's views run on this page (PRD-W7); THEME-25 sorts by Name, Code and Date, which the list page
  cannot (LIST-03), so `orderColumn` on shows its surface here.
- Layer: real browser.
- Traces: PRD-W7, PRD-W6.

**FULL-04** The full page MUST show the rows its `rows`, `pageSize` and `page` parameters ask for.
- Examples (the test runs every row; the stripe's views need the first two):

  | URL | Body rows |
  |---|---|
  | `/full.html?rows=none` | the empty message (the table is given `rows []`) |
  | `/full.html?pageSize=3&page=2` | r4, r5, r6 |
  | `/full.html?pageSize=3` | r1, r2, r3 |
  | `/full.html?rows=some` | none: the page shows "Unknown rows value: some", and no `table` element (as VIEW-03) |
  | `/full.html?pageSize=4` | r1 to r4, and the pager shows the alert of PAGE-16 and writes the console line `SvelteDT: limitNotInSizes` (PAGE-41; the site is a production build) |

  `rows` takes only `none`; `pageSize` and `page` reach the table and the pager unchecked, so a typo shows by their own
  fault handling, as the `pageSize=4` row shows.

- Reason: the stripe is viewed on an empty page and on a later page (THEME-62); a URL reaches each in one step.
- Layer: real browser.
- Traces: PRD-W6.

**FULL-05** The full page MUST give its Name column `sticky`.
- Example: the 320 view of PRD section 4.3, `/full.html` (no `stickyHeader`, FULL-16; the region scrolls sideways,
  section 14's intro); the test first asserts that the region's `scrollWidth` exceeds its `clientWidth`, then scrolls it sideways to
  its end: Name's header and body cells keep their inline-start offset, within 1 px of the width of the box and details
  columns before them (STK-13, section 14's intro), while Date's cells have moved.
- Reason: THEME-43 checks focus under the pointer on a sticky cell; PRD-W6 asks for sticky leading columns.
- Layer: real browser.
- Traces: PRD-W6.

**FULL-06** Each URL in the examples of FULL-03, FULL-04, FULL-08, FULL-09 and FULL-16 MUST raise no policy violation.
- Example: as VIEW-04, for each such URL, read after the row's last step. The list is empty for each.
- Reason: the full page switches tokens, props, rows, direction and stylesheets without inline styles or scripts
  (PRD-W4, PRD-S1).
- Layer: real browser.
- Traces: PRD-W6, PRD-S1, PRD-W4.

**FULL-07** The full page MUST show the table's loading state with "Cancel" for `status=loading` and its stopped state
with "Try again" for `status=stopped`, and MUST raise no policy violation in either.
- Examples (the test runs every row; the page clock installed before the page loads; the policy read as VIEW-04, after
  the row's last step, is empty for each URL):

  | URL, then | The page shows |
  |---|---|
  | `/full.html?status=loading`, then the clock run 1 second | the progress indicator (STATE-09) and no body row; no "Still loading" yet |
  | `/full.html?status=loading`, then the clock run 6 seconds | the progress indicator, "Still loading" and "Cancel" |
  | `/full.html?status=stopped` | the stopped message and "Try again" |
  | `/full.html?status=ready` | "Unknown status value: ready", and no `table` element (as VIEW-03) |

  The page passes `oncancel` with `loading` and `onretry` with `stopped`, each a callback that changes nothing, so the
  state stays for every check that reads it; the rows are the second fixed list, as FULL-01's. Any other value of
  `status` is shown instead of the table, as `rows` is (FULL-04).
- Reason: A11Y-11's "Cancel", "Try again" and progress-indicator rows, and the views statements that read the
  progress indicator, need the full page in these states; a URL reaches each in one step (PRD-W6).
- Layer: real browser.
- Traces: PRD-W6, PRD-S1.

**FULL-08** The full page MUST take its direction from its URL's `dir` parameter.
- Examples (the test runs every row; it reads the `dir` attribute of the page's `html` element once the page is
  drawn):

  | URL | The page shows |
  |---|---|
  | `/full.html?dir=rtl` | the table, and `dir="rtl"` |
  | `/full.html` | the table, and no `dir` attribute |
  | `/full.html?dir=rlt` | "Unknown dir value: rlt", no `table` element, and no `dir` attribute |

  `dir` takes only `rtl` (left to right is the page's default): the table follows the direction the page gives it, so
  a typo would show the left-to-right view under the right-to-left name, and the page shows it instead (as VIEW-03).

- Reason: the right-to-left statements of `spec/table.md` (I18N-02) run on this page in the `dir=rtl` view of
  PRD-W7; a URL reaches it in one step.
- Layer: real browser.
- Traces: PRD-W7, PRD-W6.

**FULL-09** The full page MUST link the spacing stylesheet while its URL has the parameter `spacing`, with any value
or none.
- Examples (the test runs every row; once the table is drawn it reads the page's style sheets, the computed style of
  r1's Name cell, whose computed `font-size` is f, and of a `p` element it adds to the page's `main` with
  `line-height` 1, `letter-spacing`, `word-spacing` and `margin-bottom` 0 set through the CSSOM without priority, so
  only a rule with `!important` overrides them; +-0.5 px):

  | URL | The page shows |
  |---|---|
  | `/full.html?spacing` | the spacing stylesheet linked from the page's origin; on the cell and on the `p`, each of its own `font-size`, `line-height` 1.5, `letter-spacing` 0.12 and `word-spacing` 0.16 times it; the `p`'s `margin-bottom` twice it |
  | `/full.html` | no spacing stylesheet, and the cell's `letter-spacing` not 0.12 f |

  "The spacing stylesheet" is the build's file `assets/spacing-<hash>.css`, linked from the page's origin, that sets the
  WCAG 1.4.12 values on every element with `!important` (line height 1.5, letter spacing 0.12 em, word spacing 0.16 em)
  and a bottom margin of 2 em on every paragraph, as the WCAG text-spacing bookmarklet does.

- Reason: the spacing view of PRD-W7 and section 4.3 (A11Y-42, A11Y-49) runs on this page; a same-origin stylesheet
  passes `style-src 'self'`, so the policy listener stays on (PRD section 4.3).
- Layer: real browser.
- Traces: PRD-W7, PRD-W6.

**FULL-10** On a press of a row's box with Shift held, the full page MUST give every row shown from its anchor to the
pressed row, both included and in the order shown, the state the pressed box takes; the anchor is the row whose box
was pressed last, with or without Shift. With no anchor, or an anchor not among the rows shown, the press changes the
pressed row only.
- Examples (the test runs every row from a freshly loaded page with no row selected; "r3" is a press on r3's box
  itself, "Shift r6" the same press with Shift held; it reads the selected rows from the checked row boxes):

  | URL, then | The rows selected |
  |---|---|
  | `/full.html`, r3, Shift r6 | r3, r4, r5, r6 |
  | `/full.html`, r6, Shift r3 | r3, r4, r5, r6 |
  | `/full.html`, r3, Shift r6, Shift r4 | r3 (r4 was selected: r4 to r6 are cleared) |
  | `/full.html`, r3, r6, r3, Shift r5 | r3, r4, r5, r6 (the anchor is r3, though its press cleared it) |
  | `/full.html`, Shift r4 | r4 |
  | `/full.html`, "Name" (ascending), r1, Shift r13 | r1, r2, r13 (shown together; r3 to r12 not) |
  | `/full.html?pageSize=3`, r2, the next page, Shift r5 | r2, r5 |

- Reason: the table only reports `range: true`; the application keeps the anchor and works out the range (PRD-W6,
  `spec/table.md` section 13, SEL-04). The anchor rule is the one of a mail client's list of boxes; a range runs over
  the rows the user sees, so a sort or another page decides what it holds.
- Layer: real browser.
- Traces: PRD-W6.

**FULL-11** The full page MUST mark the rows whose Name is "Oak" in italics through `rowClass`, and underline the Date
cells of 1 to 7 April 2026 through `cellClass`.
- Examples (the test runs every row on `/full.html`, reading computed styles; "every cell" is each data cell of the
  row):

  | Row | It shows |
  |---|---|
  | r3, r14, r23 (Oak) | every cell's `font-style` `italic` |
  | r1 (Ash) | no cell's `font-style` `italic` |
  | r30, r13, r26, r9, r22, r5, r18 (1 to 7 April) | the Date cell's `text-decoration-line` `underline`; its Name and Code cells' not |
  | r1 (8 April) | the Date cell's `text-decoration-line` not `underline` |

- Reason: PRD-W6 asks for a `rowClass` and a `cellClass` rule on the full page; italics and an underline change no
  colour and no line height, so the contrast and forced-colours views that `spec/table.md` sections 16 and 18 read on
  the page stay as they are, and its clipping check passes with them on.
- Layer: real browser.
- Traces: PRD-W6.

**FULL-12** The full page MUST end its table with a footer row holding "April 2026" under Date.
- Examples (the test runs every row):

  | URL | The table shows |
  |---|---|
  | `/full.html` | one footer row: "April 2026" in the cell under Date, every other cell of the row empty |
  | `/full.html?pageSize=3&page=2` | the same footer row |

- Reason: PRD-W6 asks for a footer row; every date of the second fixed list is in April 2026, so the footer stays true
  on every page, sort and filter, and the page computes nothing for it (as `footer` states).
- Layer: real browser.
- Traces: PRD-W6.

**FULL-13** The full page MUST pass a `criteria` snippet holding the select "Dates", with the options "All of April"
(chosen at load), "1 to 15 April" and "16 to 30 April", and MUST give its table only the rows of the second fixed list
whose date falls in the option chosen, from the first page on each change; "Reset table" MUST choose "All of April"
again.
- Examples (the test runs every row from a freshly loaded `/full.html`, or the URL the row names; "the rows" are the
  body rows shown, by id, and the line the pager's information line):

  | Then | The page shows |
  |---|---|
  | nothing | "All of April" chosen; the rows r1 to r30; the line "Showing 1 to 30 of 30 rows" |
  | "1 to 15 April" | the rows r1, r2, r5, r6, r9, r10, r13, r14, r18, r19, r22, r23, r26, r27, r30; the line "Showing 1 to 15 of 15 rows" |
  | "16 to 30 April" | the other 15 rows, r3 first; the line "Showing 1 to 15 of 15 rows" |
  | "1 to 15 April", then Name's text filter "Oak" | the rows r14, r23; the line "Showing 1 to 2 of 2 rows (filtered from 15 total rows)" |
  | "1 to 15 April", then "Reset table" | "All of April" chosen; the rows r1 to r30 |
  | `/full.html?pageSize=3`, the next page twice, then "1 to 15 April" | the rows r1, r2, r5; the line "Showing 1 to 3 of 15 rows" |

  The line's totals are those of the rows the page gives the table: the table knows only its own search and filters
  (STATE-30's reason), so the criterion adds no "filtered from" of its own.
- Reason: PRD-W6 asks for the `criteria` snippet; a range of dates is the application's own criterion (DEP-26: a range
  goes through the application's criteria). A new criterion starts at the first page, as the table's own sort,
  filters and search do; "Reset table" brings the table back to its first view, so the page clears its own criterion
  with it.
- Layer: real browser.
- Traces: PRD-W6.

**FULL-14** The full page MUST pass an `actions` snippet holding the button "Clear selection", whose press clears
every selected row, on every page.
- Examples (the test runs every row from a freshly loaded page; it reads the selected rows from the checked row boxes,
  on each page):

  | URL, then | The rows selected |
  |---|---|
  | `/full.html`, r1, r2, "Clear selection" | none |
  | `/full.html?pageSize=3`, r1, the next page, r4, "Clear selection", the page before | none |
  | `/full.html`, "Clear selection" | none, and the page shows no fault |

- Reason: PRD-W6 asks for the actions snippet; the application keeps the selected set across pages, so only it can
  clear the set, rows on other pages included.
- Layer: real browser.
- Traces: PRD-W6.

**FULL-15** The full page MUST give its Date column a `cell` snippet holding, after the date, for rows r1 to r3 the
link "Open rk" and the button "Actions for rk", which opens the page's own menu of two items that act on row rk and
close the menu.
- Examples (the test runs every row in Chromium, Firefox and WebKit, by keys and by Tab as A11Y-10 and A11Y-43 state
  them; "the menu" is the one of r1, its items "Show details of r1" and "Add r1 to selection"):

  | URL, then | The page shows |
  |---|---|
  | `/full.html?pageSize=3`, Tab from "Details for r1" | "Open r1", then "Actions for r1", then "Select r2" (A11Y-10's reading order) |
  | `/full.html`, Enter on "Actions for r1" | the menu open, each item wholly inside the viewport and the topmost element at its centre; the next Tab on "Show details of r1", the one after on "Add r1 to selection" |
  | `/full.html`, Enter on "Actions for r1", then Escape | the menu closed, focus on "Actions for r1" |
  | `/full.html`, Enter on "Actions for r1", Tab, Enter | r1's details open, the menu closed, focus on "Actions for r1"; opened again, its first item is "Hide details of r1" |
  | `/full.html`, Enter on "Actions for r1", Tab, Tab, Space | "Select r1" checked, the menu closed, focus on "Actions for r1"; the same steps again, on "Remove r1 from selection": "Select r1" not checked |
  | `/full.html`, "a" pressed on "Open r1", on "Actions for r1" and on the open menu's first item | the page's text unchanged, the menu still open after the last, and no callback of the table called (A11Y-43) |
  | the 320 view, `/full.html`, the region scrolled so that "Open r1" lies half under Name, then Tab from "Details for r1" | "Open r1" focused, its inline-start side within 1 px of Name's inline-end side or after it (STK-08) |
  | `/full.html`, each row above | no policy violation (as VIEW-04, read after the row's last step) |

- Reason: PRD-W6 asks for cell actions, a link and a menu in a cell snippet; a menu the page builds itself from a
  popover needs no script and no inline style, so it holds under the strict policy (PRD-S1), and the browser's top
  layer keeps the scrolling region from clipping it. It is a list of buttons, not an ARIA `menu`, whose arrow keys
  the page would have to supply; the table leaves the arrow keys to the screen reader (A11Y-04). Three rows show the
  duty: on all 30, the page's walks of every control (A11Y-45, A11Y-11, THEME-43) outgrow their time limits.
- Layer: real browser.
- Traces: PRD-W6, PRD-S1.

**FULL-16** The full page MUST give its table `stickyHeader` while its URL has the parameter `stickyHeader`, with any
value or none, and only then.
- Examples (the test runs every row in Chromium, Firefox and WebKit, in a 1280 by 600 CSS px viewport; it first
  asserts that the document can scroll at least 200 px past the table's top, then scrolls the window so that the
  table's top lies 200 px above the viewport top):

  | URL | The page shows |
  |---|---|
  | `/full.html?stickyHeader` | the header cells' top edge within 1 px of the viewport top; the first body row below the header is not r1; at the centre of Name's header cell the topmost element is in the header (STK-16); the region's computed `overflow-x` "visible" (STK-09) |
  | `/full.html?stickyHeader=0` | the header cells' top edge within 1 px of the viewport top (any value turns it on) |
  | `/full.html` | the header cells scrolled out of view with the table |

- Reason: PRD-W6 asks the page for a sticky header. A URL reaches it in one step, as the page's other views; off by
  default, the page's other statements and the views of `spec/table.md` sections 16 and 18 keep the region that
  scrolls sideways (section 14's intro). In design D a wide table scrolls the page sideways (PRD-A11), so the 320
  view's page-width check (A11Y-52) runs without `stickyHeader`.
- Layer: real browser.
- Traces: PRD-W6.

## 7. The protocol route (API, milestone 3)

- "The route" is the site server's answer at `/api/orders`. It reads its request from the query string, whatever the
  method (as SRV-02's `POST` row).
- "The fixed list" is LIST-02's 20 orders as rows `{ id, name }`.
- The route's columns are, by index, 0 `id` and 1 `name`. It reads a column by its index into its own list, never by
  the sent `columns[i][data]`, as `ssp.class.php` does (READ ad98978 l.130-138).
- "B" is the request the helper builds for the map F = `[{ data: 'id', name: 'id' }, { data: 'name', name: 'name',
  id: 'name' }]`, the query `{ limit: 10 }` and `draw=1`: 17 pairs. A row names only the pairs it changes, adds or
  removes.
- Read in this part: `draw`, `start`, `length`, `order[0][column]`, `order[0][dir]` and the ordered column's
  `columns[c][orderable]` (a repeat of either column's `orderable` key is refused, API-04).
- Stated limits, not tested:
  - a search or column search is not read;
  - order entries after `order[0]` are not read (the fixed list has no ties);
  - ids order as names do, so whether column 0 or 1 is read cannot be told apart on this data;
  - the route orders and pages with PRD-B21's query function, `createLocalQuery` imported from
    `@coding_doc/sveltedt/query` (PRD 5.3, part 9); on the fixed list its answers equal any correct ordering's, so no
    row tells it from the route's own sort, and a review reads the import. The release preview (PREV-01) serves this
    server file, so its route runs the workspace's query function, not the tarball's;
  - it reads the bracketed form only; a dotted or JSON request is not read.
- Layer: HTTP (`siteServer` on a port the system assigns).

**API-01** A request to the route MUST be answered with status 200, the content type `application/json` and a body
whose `data` holds the rows of the fixed list from `start`, at most `length` of them, and whose `recordsTotal` and
`recordsFiltered` are both 20.
- Examples (the test runs every row):

  | B with | `data`, by id |
  |---|---|
  | `start=0`, `length=10` | o07, o03, o15, o01, o20, o11, o05, o18, o09, o13 |
  | `start=10`, `length=10` | o02, o17, o06, o14, o10, o19, o04, o12, o16, o08 |
  | `start=15`, `length=10` | o19, o04, o12, o16, o08 |
  | `start=20`, `length=10` | none (`[]`) |
  | `start=0`, `length=1000` | the 20, in the fixed order |

  Each row of `data` is exactly `{ id, name }`; the content type is exactly `application/json`. Break that turns it
  red: `recordsFiltered` set to the length of `data`.
- Reason: the helper maps `data` and the two counts (CONN-17). With no filter, `ssp.class.php` pages with
  `LIMIT start, length` and gives equal counts (READ ad98978 l.101-110, l.262-316). RFC 8259 §11: "No "charset"
  parameter is defined for this registration" (FETCHED).
- Layer: HTTP.
- Traces: PRD-W2.

**API-02** The answer's `draw` MUST be the request's `draw`, as a number.
- Examples (the test runs every row): `draw=1` gives `1`, `draw=7` gives `7`, `draw=007` gives `7`, each a JSON
  number. Break that turns it red: `draw` echoed as the text sent.
- Reason: the helper compares the answer's `draw` with the one it sent (CONN-18). The manual says "it is strongly
  recommended for security reasons that you cast this parameter to an integer ... in order to prevent Cross Site
  Scripting (XSS) attacks" (FETCHED datatables.net/manual/server-side). `ssp.class.php` answers
  `intval($request['draw'])` (READ l.311-313).
- Layer: HTTP.
- Traces: PRD-W2.

**API-03** An `order[0]` entry on column 0 or 1, sent as orderable, MUST order the rows ascending or descending as
`order[0][dir]` says, before `start` and `length` take the page.
- Examples (the test runs every row):

  | B with | Answer |
  |---|---|
  | `order[0][column]=1`, `order[0][dir]=asc` | `data` o01 to o10 |
  | `order[0][column]=1`, `order[0][dir]=desc` | `data` o20 down to o11 |
  | `order[0][column]=1`, `order[0][dir]=asc`, `start=10` | `data` o11 to o20 |
  | `order[0][column]=0`, `order[0][dir]=desc` | `data` o20 down to o11 |
  | `order[0][column]=1`, `order[0][dir]=asc`, `columns[1][orderable]=false` | `data` in the fixed order of API-01's first row |
  | `order[0][column]=1`, `order[0][dir]=asc`, no `columns[1][orderable]` sent | `data` in the fixed order of API-01's first row (only the exact text `true` makes a column orderable) |
  | R0: B with `order[0][column]=1`, `order[0][dir]=asc`, `order[0][name]=name` (the request the helper builds for F, sort `[name asc]`, limit 10) | the body `{ draw: 1, recordsTotal: 20, recordsFiltered: 20, data: [the rows o01 to o10] }`, as READ from `ssp.class.php` ad98978 (nothing run) |

- Reason:
  - A server orders before it pages: `ssp.class.php` builds `ORDER BY` before `LIMIT` (READ l.272-283).
  - It orders only by a column sent as orderable (l.140).
  - R0 is the helper's own first request for a sorted page. Its answer is written by hand from the source of
    `ssp.class.php` ad98978; nothing was run.
- Layer: HTTP.
- Traces: PRD-W2.

**API-04** A request whose `draw`, `start` or `length` is missing or not the decimal text of a safe non-negative
integer, whose `length` is 0 or above 1000, whose `order[0]` names a column other than 0 and 1 or a direction other
than `asc` and `desc`, whose `order[0]` has only one of its two keys, or that sends a key the route can read (`draw`,
`start`, `length`, `order[0][column]`, `order[0][dir]`, `columns[0][orderable]`, `columns[1][orderable]`) more than
once, MUST be answered with status 400 and an empty body.
- Examples (the test runs every row; each is B with one change):

  | Change | Status |
  |---|---|
  | `draw` removed; `draw=`; `draw=1a`; `draw=-1` | 400 |
  | `draw=0x1`; `start=1.0`; `length=1e1` (numbers JavaScript reads, not decimal integer text) | 400 |
  | `start=`; `start=-1`; `start=1.5`; `start=%201` (raw: a space, then 1); `start=%2B1` (raw); `start=9007199254740992` | 400 |
  | `start=9007199254740991` | 200, `data` `[]` |
  | `length` removed; `length=0`; `length=-1`; `length=1001` | 400 |
  | `length=1000`; `length=1` | 200 (`length=1`: the first row only) |
  | `order[0][column]=2` with `order[0][dir]=asc`; `order[0][column]=x` with `asc` | 400 |
  | `order[0][column]=1` with `order[0][dir]=ASC`; `order[0][column]=1` and no `order[0][dir]`; `order[0][dir]=asc` and no `order[0][column]` | 400 |
  | each of the seven keys sent twice: `length=0` added to B (so `length=10` and `length=0`); `draw=2` added to B; `order[0][dir]=asc` added to B with `order[0][column]=1` and `order[0][dir]=desc`; and likewise `start`, `order[0][column]`, `columns[0][orderable]`, `columns[1][orderable]` | 400 |

  In every 400 the body is empty, so no text of the request comes back. Break that turns it red: `length` above 1000
  answered.
- Reason:
  - PRD-W2: the endpoint "refuses unknown columns, directions or sizes with an error"; the limit is at most 1000.
  - RFC 9110 §15.5.1: 400 means "the server cannot or will not process the request due to something that is
    perceived to be a client error (e.g., malformed request syntax ...)" (FETCHED).
  - The manual's `length` -1 ("all records should be returned", which it says "negates any benefits of server-side
    processing", FETCHED) is above the limit.
  - `ssp.class.php` reads malformed text with `intval` and orders an unknown direction descending (READ l.106,
    l.141-143); the route refuses, as PRD-W2 asks.
  - A key the route can read, sent more than once, is refused, not read first or last (both columns' `orderable` keys
    count, though only the ordered column's is used): `ssp.class.php` reads PHP `$_GET`, where the last
    value wins, and this route reads the first with `URLSearchParams.get`; neither is chosen silently for an
    ambiguous request, so it is a client error as the rows above.
- Layer: HTTP.
- Traces: PRD-W2.

**API-05** Every answer of the route MUST carry exactly one `Content-Security-Policy` header, whose value is the strict
policy.
- Examples (the test runs every row): B gives 200 with the policy; B with `length=0` gives 400 with the policy. Break
  that turns it red: the route answered before the header is set.
- Reason: PRD-W4 asks for the policy on every response, and the PRD-W4 trace row promised the endpoint a statement of
  its own.
- Layer: HTTP.
- Traces: PRD-W4.

### The people route (#596)

- "The people handler" is `answerPeople(query)` of `site/src/people.ts`: it takes a request's query string as
  `URLSearchParams` and gives `{ status: 200, body }` or `{ status: 400 }`. "The people route" is the site server's
  answer at `/api/people`: the handler's status, and its body as JSON with the content type `application/json` (an
  empty body with 400). The gallery's static data mode will call the same handler in the browser, so the code the
  gallery shows as its server handler is the code that answers.
- "The rows" are the dataset's first 50,000 rows, `syntheticRows(50_000)` (section 13), built once when the module
  loads, so at the server's start. The handler orders, searches and pages them with PRD-B21's query function,
  `createLocalQuery` from `@coding_doc/sveltedt/query`, created once over them.
- The handler's columns are, by index, 0 `name`, 1 `position`, 2 `office`, 3 `age`, 4 `start`, 5 `salary`. Like the
  orders route, it reads a column by its index into its own list, never by the sent `columns[i][data]`. `age` and
  `salary` order as numbers and `start` as an ISO date; the search reads each column's own text (a salary by its
  digits, as `48000`).
- Each row of `data` is exactly `{ id, name, position, office, age, start, salary }` of the dataset's row.
- "P" is the request the connection helper builds for the six columns, each mapped as `{ data, name, id }` with its
  column's name, the query `{ limit: 10 }` and `draw=1`. A row names only the pairs it changes, adds or removes.
- Read: `draw`, `start`, `length`, `search[value]`, `search[regex]`, `order[i][column]` and `order[i][dir]` for i
  from 0 to 5, and `columns[c][orderable]` and `columns[c][search][value]` for c from 0 to 5. No other key is read.
- Stated limits, not tested: `columns[c][searchable]` is not read, so the search reads all six columns; column
  filters and PRD-W2's test-mode switches are later parts.
- Layer: unit (vitest, Node) for the handler; HTTP (`siteServer` on a port the system assigns) for the route.

**API-06** For P, the people handler MUST answer status 200 with the request's `draw` as a number (1 for P),
`recordsTotal` and `recordsFiltered` both 50,000, and `data` the rows from `start`, at most `length` of them, in the
dataset's order.
- Examples (the test runs every row):

  | P with | `data`, by id |
  |---|---|
  | (as is) | p000001 to p000010 |
  | `length=1` | p000001 |
  | `start=49000`, `length=1000` | p049001 to p050000, 1000 rows: page 50 at 1000 rows per page |
  | `start=50000`; `start=9007199254740991` | none (`[]`) |
  | `draw=7` | p000001 to p000010, with `draw` 7 |

  Each row of `data` has exactly the seven keys above, with the dataset row's values. Break that turns it red: the rows
  built as `syntheticRows(1000)`.
- Reason: PRD-W3: "50 pages even at 1000 rows proves server paging; one page cannot fake it." The rows of `data` hold
  only what the six columns and the row id need.
- Layer: unit.
- Traces: PRD-W2, PRD-W3.

**API-07** `order[i]` entries on the handler's columns, sent as orderable, MUST order the rows by the first entry, then
by each next entry among rows equal on the ones before, before `start` and `length` take the page; an entry whose column
is not sent as orderable (its `columns[c][orderable]` is not the exact text `true`, or is absent) is skipped; rows equal
on all keep the dataset's order, reversed when the first entry not skipped is descending, as the query function orders
them (LOCAL-13, LOCAL-14 of `spec/local.md`).
- Examples (the test runs every row; it computes the expected rows over the 50,000 rows with `Intl.Collator("en")`
  for text, numbers by value, ISO dates as text and the tie rule above):

  | P with | Ordered by |
  |---|---|
  | `order[0][column]=0`, `order[0][dir]=asc` | name ascending |
  | `order[0][column]=3`, `order[0][dir]=desc` | age descending (70 first) |
  | `order[0][column]=2`, `order[0][dir]=asc`, `order[1][column]=5`, `order[1][dir]=desc` | office, then salary descending |
  | `order[0][column]=4`, `order[0][dir]=asc`, `start=49990` | start date ascending, the last 10 rows |
  | `order[0][column]=3`, `order[0][dir]=asc`, `columns[3][orderable]=false` | the dataset's order |
  | `order[0][column]=3`, `order[0][dir]=asc`, `columns[3][orderable]` removed | the dataset's order |
  | `order[0][column]=3`, `order[0][dir]=desc`, `columns[3][orderable]=false`, `order[1][column]=0`, `order[1][dir]=asc` | name ascending, ties in the dataset's order |
  | `order[0][column]=3`, `order[0][dir]=asc`, `columns[3][data]=salary` | age ascending (the column by its index, not its `data`) |
  | `order[01][column]=3`, `order[01][dir]=asc` (no key the handler reads) | the dataset's order |

  Break that turns it red: the second entry not read.
- Reason: PRD-W2 asks for multi-column sort. `ssp.class.php` orders by every `order[i]` entry in turn, skipping one
  whose column is not sent as orderable (READ ad98978 l.128-146).
- Layer: unit.
- Traces: PRD-W2.

**API-08** A `search[value]` MUST keep only the rows the query function's search keeps for that text over the six
columns, `recordsFiltered` counting them and `recordsTotal` staying 50,000; an empty `search[value]` keeps every row.
- Examples (the test runs every row; it computes the expected rows and count with its own `createLocalQuery` over the
  rows and the six columns, so the statement is about what the handler hands the query function):

  | P with | Answer |
  |---|---|
  | `search[value]=` an office name of the staff list | the rows holding that word in any column, counted |
  | `search[value]=` that office in upper case, a space and a position name | the rows holding both words |
  | `search[value]=` a word no row holds | `recordsFiltered` 0, `data` `[]` |
  | `search[value]=` each of `48000`, `70`, a last name, `2019-03`, an office, a position | the rows whose name, position, office, age, start or salary, as text and ignoring case, holds it, computed by the test with a plain filter; each column holds one of these words alone in some row |

  Break that turns it red: `search[value]` not read; a column left out of the search.
- Reason: PRD-W2 asks for a global search; the gallery's search field must search the server's rows (PRD-W10).
- Layer: unit.
- Traces: PRD-W2.

**API-09** The people handler MUST answer status 400 and no body for a request:
- that API-04 would refuse for its `draw`, `start` or `length`;
- whose `order[i]` names a column outside 0 to 5, a direction other than `asc` and `desc`, or only one of its two
  keys, or names a column a second time;
- that has an `order[i]` key with i above 0 and no `order[i-1]` (a seventh entry always names a column a second time);
- whose `search[regex]` is `true`, whose `search[value]` is over 255 code points, or whose `columns[c][search][value]`
  is not empty;
- that sends a read key more than once.
- Examples (the test runs every row; each is P with one change):

  | Change | Status |
  |---|---|
  | `draw` removed; `draw=`; `draw=1a`; `draw=0x1`; `start=-1`; `start=1.0`; `start=1.5`; `start=%201` (raw: a space, then 1); `start=%2B1` (raw); `start=9007199254740992`; `length=0`; `length=1001`; `length=-1`; `length=1e1` | 400 |
  | `order[0][column]=6` with `asc`; `order[0][dir]=ASC` with column 0; `order[0][column]=0` alone | 400 |
  | `order[0]` and `order[1]` both on column 3 | 400 |
  | `order[1][column]=0`, `order[1][dir]=asc` and no `order[0]`; `order[6][column]=0`, `order[6][dir]=asc` | 400 |
  | `search[regex]=true`; `search[value]=` 256 letters; `columns[c][search][value]=Tokyo` for each c from 0 to 5 | 400 |
  | `search[value]=` 255 letters no row holds | 200, `recordsFiltered` 0 |
  | one of each group of read keys added to P beside its own: `draw`, `start`, `length`, `search[value]`, `search[regex]`, `columns[0][orderable]`, `columns[5][orderable]`, `columns[5][search][value]`; and `order[0][column]` or `order[0][dir]` added beside an order entry | 400 |

  Break that turns it red: a column ordered twice handed to the query function (it throws).
- Reason: PRD-W2: the endpoint refuses what it cannot answer with an error. The query function throws on a column
  sorted twice. A regex search and column filters are not built in this part, and answering them as if they were
  absent would show rows the user did not ask for. 255 is the search field's default `maxLength` (DEP-66).
- Layer: unit.
- Traces: PRD-W2.

**API-10** The people route MUST answer each request with the handler's status and body, and the strict policy.
- Examples (the test runs every row): P gives 200, `application/json`, the body of API-06's first row and one
  `Content-Security-Policy` header with the strict policy; P with `length=0` gives 400, an empty body and the policy.
  Break that turns it red: the route not registered (404).
- Reason: the code the gallery shows as the server handler is the code that answers at `/api/people` (PRD-W10); PRD-W4
  asks for the policy on every response.
- Layer: HTTP.
- Traces: PRD-W2, PRD-W4.

## 8. The connection page (CPAGE, milestone 3)

- The connection page is the build's `connection.html`, served at `/connection.html`.
- Its script calls `createConnection`, imported from `@coding_doc/sveltedt/connection`, with:
  - the map F;
  - the query `{ limit: 10 }`;
  - an `onerror`;
  - a `send` that fetches `/api/orders?` plus the request with the signal, resolves with the parsed body for a 2xx
    status and rejects otherwise.
- It renders `DataTable` (caption "Orders", one column "Order" showing `name`, sortable both ways, row id `id`) with
  the returned table props, `sort` and `onsort` included, and, once the pager props are given, `Pagination` ("Orders
  pages", `sizes` 5, 10 and 25) after the table with the returned pager props, `onsize` included.
- With the URL parameter `fail` (present, any value), the page's `send` rejects its first call with an `Error` before
  sending anything; every later call fetches as above. The page shows the failed state the way a server that refuses
  would leave it, without a request the browser logs as failed.
- "A route request" is a request of the page to `/api/orders`, read through the engine's request events, which are
  attached before the page is opened.
- Layer: real browser, in Chromium, Firefox and WebKit.

**CPAGE-01** The connection page MUST show the first page of the fixed list, loaded with one route request.
- Example: open `/connection.html`.
  - The table "Orders" shows 10 body rows whose first cells read "Order 07", "Order 03", "Order 15", "Order 01",
    "Order 20", "Order 11", "Order 05", "Order 18", "Order 09", "Order 13".
  - Exactly one route request was sent, its query holding `draw=1`, `start=0` and `length=10`.
  - Break that turns it red: the page given the fixed list as rows, without the helper.
- Reason: this is the first point where a person sees the helper work, imported through its export path and talking
  to a real server over the protocol (PRD-B20).
- Layer: real browser.
- Traces: PRD-B20.

**CPAGE-02** Pressing a page in the connection page's pager MUST load that page with one more route request.
- Example: after CPAGE-01's rows, in the same page session, the pager "Orders pages" after the table reads "Showing 1
  to 10 of 20 rows". Press "Page 2":
  - exactly one more route request is sent (two in all), with `draw=2`, `start=10` and `length=10`;
  - the first cells read "Order 02", "Order 17", "Order 06", "Order 14", "Order 10", "Order 19", "Order 04",
    "Order 12", "Order 16", "Order 08";
  - the pager reads "Showing 11 to 20 of 20 rows".
  - Break that turns it red: `onpage` not passed to `Pagination`.
- Reason: the helper gives the pager's props and sends the page pressed (PRD-B20, PRD-B9).
- Layer: real browser.
- Traces: PRD-B20, PRD-B9.

**CPAGE-03** The connection page MUST raise no policy violation by the time its first page of rows is shown.
- Example, in POL-04's order of reads:
  1. the response carries the strict policy;
  2. the listener's list exists;
  3. the page has loaded;
  4. CPAGE-01's 10 body rows are shown;
  5. the listener's list holds 0 entries.
  - Break that turns it red: a `style` attribute on the page's `main`. It is INFERRED to raise a report in each
    engine; the break is run by hand.
- Reason: the helper's requests go out through the page's own `fetch` under the strict policy. POL-04 reads the list
  once a table region shows, and DataTable renders its region while loading (`src/lib/DataTable.svelte`, the
  `sdt-region` div, not behind the status; MEASURED), so on this page POL-04 can read before the answer (PRD-S1,
  PRD-S3).
- Layer: real browser.
- Traces: PRD-S1, PRD-W4.

**CPAGE-04** Pressing the connection page's "Order" header MUST load the first page in that order with one more route
request.
- Example: after CPAGE-01's rows, in the same session, press "Page 2" (two route requests), then press "Order". Then:
  - exactly one more route request (three in all), with `draw=3`, `start=0`, `length=10`, `order[0][column]=1` and
    `order[0][dir]=asc`;
  - the first cells read "Order 01" to "Order 10";
  - the pager reads "Showing 1 to 10 of 20 rows".
  - Break that turns it red: `onsort` not passed to `DataTable`.
- Reason: the helper sends the order pressed and returns to the first page, as CONN-13 says, and the route orders by
  it (API-03).
- Layer: real browser.
- Traces: PRD-B20, PRD-B4.

**CPAGE-05** Choosing a size in the connection page's pager MUST load the page of that size that holds the first row
shown, with one more route request.
- Example: after CPAGE-01's rows, in the same session:
  - choose 5 in "rows per page": request 2 with `start=0` and `length=5`;
  - press "Page 4": request 3 with `start=15` and `length=5`;
  - choose 10: exactly one more route request (four in all), with `draw=4`, `start=10` and `length=10`. The first cells
    read "Order 02", "Order 17", "Order 06", "Order 14", "Order 10", "Order 19", "Order 04", "Order 12", "Order 16",
    "Order 08", and the pager reads "Showing 11 to 20 of 20 rows".
  - A helper that kept the offset would send `start=15`; one that went back to the first page would send `start=0`.
  - Break that turns it red: `onsize` not passed to `Pagination`.
- Reason: the page size changes what a page holds, so the user keeps the row they were looking at, as CONN-27 says
  (PRD-B20, PRD-B9).
- Layer: real browser.
- Traces: PRD-B20, PRD-B9.

**CPAGE-06** With `?fail`, the connection page MUST show the failed state with "Try again", and pressing it MUST load
the first page with one route request.
- Example: open `/connection.html?fail`.
  - The alert reads "The data could not be loaded.", the button "Try again" is shown, the table shows no body row,
    no route request was sent, and the console holds exactly one error, the page's `onerror` logging the rejection.
  - axe reports no violation on the page.
  - Press "Try again": exactly one route request is sent, with `draw=2` (the call that failed used draw 1),
    `start=0` and `length=10`, and the first cells read as CPAGE-01's.
  - Break that turns it red: `?fail` ignored (CPAGE-01's rows are shown at once and the alert never shows).
- Reason: the owner's acceptance of the helper's failure handling needs a view that fails on purpose and recovers
  through "Try again" (#140, #145), and the failed state's controls stay accessible (PRD-B20). The one console
  error is the one the release sweep (#169) expects on this view.
- Layer: real browser.
- Traces: PRD-B20.

## 9. The panels page (PANEL, milestone 4)

- The panels page is the build's `panels.html`, served at `/panels.html`: the example of a button that opens a panel
  in the `panels` snippet of `spec/table.md` (EXP-04 to EXP-06).
- It renders `DataTable` (caption "Items", region "Items table", one column "Name", three rows, no filter, no `onreset`
  and no `onsearch`, so the toolbar holds no control) with:
  - an `actions` snippet holding the button "Advanced search" (the toggle), with `aria-expanded` and `aria-controls`;
  - a `panels` snippet holding the element that `aria-controls` names (the panel), which holds a "Close" button.
- The page, not the table, keeps whether the panel shows. "Hidden" means the panel is in the document and not shown, so
  `aria-controls` names an element in either state; "shown" means it is visible.
- "The next stop" is where one press of the key that moves focus on lands: Tab, or Option+Tab in WebKit on macOS,
  where Tab skips buttons under the system's default setting.
- Layer: real browser, in Chromium, Firefox and WebKit.

**PANEL-01** Pressing the panels page's toggle with Enter or Space MUST show its panel when it is hidden and hide it
when it shows, with `aria-expanded` saying which and focus staying on the toggle.
- Examples (the test runs every row; open `/panels.html`, focus on the body; the stop after the table's skip link
  (A11Y-36) is the toggle, its `aria-expanded` "false" and its panel hidden; press the key, then press it again):

  | Key | After the first press | After the second press |
  |---|---|---|
  | Enter | the panel shown, `aria-expanded` "true", focus on the toggle | the panel hidden, `aria-expanded` "false", focus on the toggle |
  | Space | as for Enter | as for Enter |

  - Breaks that turn it red: the toggle given `tabindex="-1"` (not the first stop); `aria-expanded` fixed at
    "false"; the panel's `hidden` fixed at true; the panel rendered only while open (not in the document when hidden).
- Reason: Enter and Space toggle a disclosure, and its button says with `aria-expanded` whether the content shows and
  names it with `aria-controls` (WAI-ARIA APG disclosure pattern, FETCHED 2026-11-25; its example moves no focus). The
  table keeps no open state for its panels (PRD-B31), so the page shows an application doing it with the table's own
  snippets (PRD-D4).
- Layer: real browser.
- Traces: PRD-B31, PRD-D4.

**PANEL-02** Pressing the panel's "Close" button with Enter or Space MUST hide the panel and put focus on the toggle.
- Examples (the test runs every row; open `/panels.html`, focus on the body; the stop after the skip link is the
  toggle; Enter shows the panel; the next stop is "Close", since the toolbar holds no control; press the key):

  | Key | Then |
  |---|---|
  | Enter | the panel hidden, the toggle's `aria-expanded` "false", focus on the toggle |
  | Space | as for Enter |

  - Break that turns it red: "Close" hides the panel without moving focus (focus is then not on the toggle).
- Reason: a control that hides itself would not return focus to the toggle (where it goes differs by browser), so a
  keyboard user loses their place (WCAG 2.4.3); the table moves no focus when a panel opens or closes, so the
  application returns it to the button that opened the panel (PRD-B31, PRD-D4).
- Layer: real browser.
- Traces: PRD-B31, PRD-D4.

## 10. The release preview (NEW, PREV, SWEEP, milestone 5)

- "The release list" is the data of `site/src/release.ts`: the version it describes and, in order, one entry per new
  feature of that release, each with a name, one sentence and its links. A link has a label, a site path (`href`,
  starting with `/`, optionally with a query) and `shows`, a text the view it leads to shows.
- "The new page" is the build's `new.html`, served at `/new.html`, built from the release list.
- "The preview" is `node scripts/preview.ts`: it packs the package (as `scripts/check-package.ts` does), builds the
  site in a copy whose `@coding_doc/sveltedt` is that tarball, and serves the build as the site's start does (SRV-05 to
  SRV-07). The owner opens it before approving a release (PRD-S7).
- "The release sweep" is SWEEP-01: every view the new page links, checked in the browser step on the site's build.
  The commit a release is tagged from has passed the gate (tag.yml), so the sweep has run on the release's views; the
  preview's own build differs only in taking the package from the tarball, which PREV-01 checks.

**NEW-01** The new page MUST show the heading "New in this release" and, for each entry of the release list in order,
its name as a heading, its sentence and one link per entry link, named by its label and leading to its `href`.
- Example: the page component mounted with a list of two entries, the first with two links, the second with one:
  - the level-1 heading reads "New in this release"; the level-2 headings read the two names in order;
  - each sentence is shown; the links read the three labels, each `href` as given.
  - Break that turns it red: the page renders the first link of each entry only.
- Each sentence is true of the views it links; where a test page only records a press, the sentence says so (a
  review reads it; no test can).
- Reason: the owner reads the list and opens each feature's example from it (PRD-S7).
- Layer: component.
- Traces: PRD-S7.

**NEW-02** Every entry of the release list MUST have at least one link, and every link's `href` MUST be a site path
whose path part names an HTML page of the build folder (`/` names `index.html`). A site path starts with one `/`;
`//` and `/\` name another host.
- Examples (the test runs every row against the build folder):

  | Release list | Then |
  |---|---|
  | the real list | no finding |
  | plus an entry with no link | a finding naming the entry |
  | plus a link `/nope.html` | a finding naming the link |
  | plus a link `https://example.com/` | a finding naming the link |
  | plus a link `sort.html` (no leading `/`) | a finding naming the link |
  | plus a link `//example.com/sort.html` | a finding naming the link |
  | plus a link `/?tokens=dark` | no finding |

- Reason: a dangling entry would send the owner to no view during acceptance (PRD-S7). A query key cannot be checked
  here; NEW-03 opens every link.
- Layer: unit test over the build folder.
- Traces: PRD-S7.

**NEW-03** The new page MUST raise no policy violation and no axe violation, and each of its links MUST lead to a view
that shows the link's `shows` text.
- Example: open `/new.html`. In POL-04's order of reads the listener's list holds 0 entries; axe reports no violation
  inside `main`. Then open every link's `href` in turn: the text (or a control labelled by it) is
  visible within the default timeout.
  - Breaks that turn it red: a `style` attribute on the page's `main` (INFERRED to report in each engine; run by
    hand); a link `/table.html?status=empty` with `shows` "No data." (the unknown status shows the invalid-input
    alert instead).
- Reason: the page is the owner's entry to the release; a link whose query is misspelt opens a default or faulty
  view that NEW-02 cannot see (PRD-S7, PRD-S1).
- Layer: real browser.
- Traces: PRD-S7, PRD-S1.

**PREV-01** The preview's build MUST take the package from the tarball, its scripts and its stylesheet both.
- Example: the build given tarball contents whose `dist/styles.css` gains the declaration
  `:root{--sdt-preview-marker:1}` and whose `dist/messages.js` reads "Try again (preview marker)" for "Try again":
  - the build folder's `sdt/styles.css` and a stylesheet under `assets/` hold `--sdt-preview-marker`;
  - a script under `assets/` holds "Try again (preview marker)".
  - the build folder's `gallery/docs/index.html` exists, and its link "Source of this page" names GitHub at the
    commit the checkout's `HEAD` names (the documentation pages are built from the checkout, section 15).
  - Break that turns it red: the build made in the repository's site (the workspace package).
- Reason: the owner accepts what will be published, not the workspace (PRD-S7).
- Layer: static check (node:test).
- Traces: PRD-S7.

**PREV-02** The preview MUST name the version it shows, and MUST refuse when HEAD's version tag names another version
than the release list's or the tree differs from the tag.
- The list's version is a plain x.y.z. A `v*` tag at HEAD matches it when the tag without its prerelease part (from the
  first `-`) is `v` and that version. "Uncommitted changes" are changes to tracked files.
- Examples (the test runs every row in a scratch git repository; the release list's version is 0.1.0):

  | HEAD | The preview's line or refusal |
  |---|---|
  | tagged `v0.1.0` | "The release preview of v0.1.0." |
  | tagged `v0.1.0-rehearsal.0` | "The release preview of v0.1.0-rehearsal.0." |
  | tagged `v0.0.9` and `v0.1.0` | "The release preview of v0.1.0." |
  | no `v*` tag, commit `abc1234` | "The release preview of commit abc1234 (no version tag); the list is for v0.1.0." |
  | no `v*` tag, uncommitted changes | "The release preview of commit abc1234 (no version tag, uncommitted changes); the list is for v0.1.0." |
  | tagged `v0.2.0` | refused, exit 3: "The list is for v0.1.0, HEAD is v0.2.0." |
  | tagged `v0.1.0`, uncommitted changes | refused, exit 3: "HEAD is v0.1.0, but tracked files have uncommitted changes." |

  - Break that turns it red: the version read from `package.json` (0.0.0).
- Reason: the owner is told the version he accepts, and accepts what the tag holds (PRD-S7); a list left from the last
  release would show old features as new. Without a tag (a development run) the line says what is shown.
- Layer: static check (node:test).
- Traces: PRD-S7.

**SWEEP-01** Every view the release list links, and every view of the sweep's list of earlier views, MUST, opened at its
`href`, raise no policy violation, log no console error, fail no request and have no serious or critical axe violation;
the connection page, with and without `?fail`, MUST have no axe violation at all, and `/connection.html?fail` MUST log
exactly one console error, its `onerror` logging the planned rejection.
- "The sweep's list of earlier views" is the views the release lists of earlier releases linked, each with the text it
  shows, kept in the sweep's test: the release list holds only what is new since the last published release
  (CONTRIBUTING), and a view it no longer links stays swept.
- Example (the test runs every distinct `href` of the release list and of the earlier views, in each engine; from before
  the page opens it counts as a console error a console message of type error or an uncaught page error, and as a failed
  request an answer of 400 or more or a request with no answer): the response carries the strict policy and the
  listener's list exists (POL-04); the page shows the link's `shows` text (as NEW-03 finds it); axe passes as the
  browser specs run it (a rule passed inside the table, or the pager on the pager page); then, two frames later, the
  listener's list holds 0 entries, no request failed and the console errors are those named above.
  - Breaks that turn it red, each in the three engines: `style="--planted: 1"` on the panels page's toggle (a policy
    violation); a `console.error` at the top of the sort page's script (a console error); an `img` of a missing file
    on the pager page (a failed request); a button with no name on the slow page (axe's critical `button-name`).
  - The dark view sets its background and text colour (`Canvas`, `CanvasText`): left to the canvas, axe took the
    background for white and Firefox's light text failed `color-contrast` (MEASURED; Chromium and WebKit left it
    unchecked).
- Scope: the state a view opens in. It presses nothing, and does not wait for a state that comes later on a timer (the
  progress bar after a second, "Still loading" after 6): `spec/table.md` A11Y-06 and A11Y-25 run axe in those states;
  their policy and console are not swept.
- Reason: single statements prove single views; a late change can break an earlier view, and the release asks the
  strict policy and axe clean in Chromium, Firefox and WebKit on every view the owner accepts (PRD-S7, PRD-S1).
- Layer: real browser.
- Traces: PRD-S7, PRD-S1.

## 11. The local page (LPAGE, part 9)

- The local page is the build's `local.html`, served at `/local.html`: the example of the local data source (PRD-B21),
  whose wrapper sorts, filters, searches and pages rows the page holds, in the browser.
- "The items" are 25 synthetic rows `{ id, name, region, amount }`, given in this order of `name`: Item 1, 8, 15, 22,
  4, 11, 18, 25, 7, 14, 21, 3, 10, 17, 24, 6, 13, 20, 2, 9, 16, 23, 5, 12, 19. For Item n: `region` is `''` when n is
  a multiple of 5, else North, South, East or West for n modulo 4 = 0, 1, 2 or 3; `amount` is ((17n modulo 25) + 1)
  times 12.5. So each region, and no region, holds 5 items.
- Its script calls `createLocalSource`, imported from `@coding_doc/sveltedt/local`, with `rows` returning the items,
  the locale `'en'`, the query `{ limit: 10 }` and the column map: `name`, `region`, and `amount` with a
  `filterValue` giving the text the cell shows (two decimals).
- It renders `DataTable` (caption "Items", region "Items table", row id `id`) with every table prop the source returns,
  and columns "Name" (sortable both ways, a text filter), "Region" (sortable both ways, a categorical filter of North,
  South, East and West with `emptyOption`) and "Amount" (sortable both ways, aligned to the end, two decimals); and,
  once the pager props are given, `PageSize` (`sizes` 5, 10 and 25, with the source's `limit` and `onsize`) as the
  table's `actions` snippet, at the start of the line above the table (PRD-B9), and `Pagination` ("Items pages", no
  `sizes`) after the table with every other pager prop the source returns. The page holds a column state of its own,
  at first `{ hidden: [] }`, passed as `columnState`, and its `oncolumnstate` stores the next state it is given, as an
  application does.
- "A data request" is a request of the page to the site's route `/api/orders`, read through the engine's request
  events, attached before the page is opened. "The first cells" are the "Name" cells of the body rows, in order.
- Layer: real browser, in Chromium, Firefox and WebKit.

**LPAGE-01** The local page MUST show the first 10 items in their given order, with no data request.
- Example: open `/local.html`. The first cells read Item 1, 8, 15, 22, 4, 11, 18, 25, 7, 14; the pager "Items pages"
  reads "Showing 1 to 10 of 25 rows"; no data request was sent.
  - Break that turns it red: the page given the items as `rows` without the source (25 body rows).
- Reason: this is where a person sees the wrapper page rows the application holds, imported through its export path
  (PRD-B21).
- Layer: real browser.
- Traces: PRD-B21.

**LPAGE-02** Pressing a column's header on the local page MUST show the first page of all the items in that column's
order, and a page of the pager the next page in it.
- Examples (the test runs every row; open `/local.html`, then press, in order):

  | Press | The first cells |
  |---|---|
  | "Name" | Item 1 to Item 10 |
  | "Name", then "Page 2" | Item 11 to Item 20 |
  | "Amount" | Item 25, 3, 6, 9, 12, 15, 18, 21, 24, 2 |

  - "Item 2" sorts before "Item 10": text compared character by character would put Item 10 to Item 19 after Item 1.
  - Breaks that turn it red: `onsort` not passed to `DataTable`; `onpage` not passed to `Pagination`.
- Reason: the source sorts all rows before it pages, text by a collation that orders digit groups by value, a number
  by its value (PRD-B21).
- Layer: real browser.
- Traces: PRD-B21.

**LPAGE-03** Typing in the local page's search MUST show only the items whose text holds it, and the pager MUST say
how many of all.
- Examples (the test runs every row; open `/local.html`, type the text in "Search"):

  | Text | The first cells | The pager reads |
  |---|---|---|
  | `north` | Item 8, 4, 24, 16, 12 | "Showing 1 to 5 of 5 rows (filtered from 25 total rows)" |
  | `37.50` | Item 4, 6, 5 (amounts 237.50, 37.50, 137.50) | "Showing 1 to 3 of 3 rows (filtered from 25 total rows)" |

  - Breaks that turn it red: `onsearch` not passed to `DataTable` (the field is then not shown); `tableColumns` not
    passed to `createLocalSource` (the search then reads the number's own text, "37.5", and finds no row).
- Reason: the source searches every searchable column, ignoring case, by the text its cell shows, since the page passes
  the table's columns as `tableColumns` (LOCAL-58); its `searchDelay` is 0 since it makes no request (PRD-B21,
  PRD-B6). That the search applies with no delay is not timed here.
- Layer: real browser.
- Traces: PRD-B21.

**LPAGE-04** Selecting the option for no value in the local page's "Region" filter MUST show only the items with no
region.
- Example: open `/local.html`, press "Filter Region" and, in the dialog "Region filter", the checkbox "(empty)". The
  first cells read Item 15, 25, 10, 20, 5; the pager reads "Showing 1 to 5 of 5 rows (filtered from 25 total rows)".
  - Break that turns it red: `onfilters` not passed to `DataTable`.
- Reason: a categorical filter's option for no value keeps the rows whose value is empty (PRD-B21, PRD-B29).
- Layer: real browser.
- Traces: PRD-B21.

**LPAGE-05** The local page MUST raise no policy violation and have no axe violation, opened and after a search.
- Example, in POL-04's order of reads: the response carries the strict policy; the listener's list exists; the page
  has loaded; LPAGE-01's rows are shown; axe reports no violation (any impact) on the page. Then type
  `north` as in LPAGE-03; once its 5 rows are shown, axe again reports no violation and the listener's list holds 0
  entries.
  - Break that turns it red: a `style` attribute on the page's `main` (INFERRED to raise a report in each engine; run
    by hand).
- Reason: the release asks the strict policy and axe clean on the page in Chromium, Firefox and WebKit (PRD-S1); the
  sweep (SWEEP-01) reads only the state a view opens in, and serious or critical impacts only.
- Layer: real browser.
- Traces: PRD-S1, PRD-W4.

**LPAGE-06** The local page MUST mark, from the item, the body row of an item with no region (its `rowClass` gives the
Tailwind class `bg-amber-100`) and the Amount cell of an item whose amount is 250 or more (its `cellClass` gives
`font-bold`), each in a style a reader sees, and the marks MUST stay with their items when the rows change.
- Examples (the test runs every row; "marked" is: each cell of a marked row has the computed background colour of
  `bg-amber-100`, read from an element the test gives that class, and no cell of an unmarked row has it; a marked
  Amount cell's computed font weight is 700, an unmarked one's 400; the cells are read, not the row, because a cell
  is what a reader sees, THEME-64):

  | Open `/local.html`, then | The marked rows | The marked Amount cells |
  |---|---|---|
  | nothing | Item 15, 25 | Item 22 (312.50), Item 7 (250.00) |
  | press "Name" | Item 5, 10 | Item 7 (250.00), Item 10 (262.50) |
  | press "Page 2" | Item 10, 20 | Item 10 (262.50), Item 13 (275.00) |

  - Breaks that turn it red: `rowClass` not passed to `DataTable`; the package's stylesheet loaded outside Tailwind's
    components layer, so its row surface beats the utility (`docs/styling.md`, "Import"); `cellClass` marking every
    column's cell, not the Amount cell only (the Name cell of Item 22 is then bold); the rows marked by their place on
    the page, not by the item (after "Name" the third and eighth rows, Item 3 and Item 8, would stay marked).
- Reason: the owner's preview of the release that brought the class hooks (PRD-T8) opens a view of them (PRD-S7); a
  Tailwind class from the page's own source is how an application gives them. LPAGE-05's axe read covers the marked
  rows' contrast (Item 15 and 25 are on the first page).
- Layer: real browser.
- Traces: PRD-T8, PRD-S7.

**LPAGE-07** The local page's column chooser MUST hide and show its columns, keeping the order of the rows.
- Example: open `/local.html` and press "Name" twice: the first cells read Item 25 down to Item 16. Press
  "Columns", the box "Name", then Escape: the chooser is closed; the header row holds two cells, Region and Amount;
  the text "Sort: Name (hidden column) descending" comes before the table; and the body rows hold the Region and
  Amount cells they held before, in the same order. Press "Columns", the box "Name" and Escape again: the header row
  holds Name, Region and Amount, the first cells read Item 25 down to Item 16 again, and no text starts "Sort:".
  - Break that turns it red: hiding Name drops the sort, so the rows return to the items' given order.
- Reason: the owner's preview of the release that brought the column chooser (PRD-B10) opens a view of it
  (PRD-S7); the page holds the column state, as an application does.
- Layer: real browser.
- Traces: PRD-B10, PRD-S7.

**LPAGE-08** The local page's rows-per-page select MUST stand at the start of the line above the table and page the
items by the size chosen.
- Example: open `/local.html` at a width of 1024 px: the label "rows per page" starts where the table's root starts,
  within 1 px, on the line of the search field, above the table's region, and the pager holds no select. Choose 5 in
  "rows per page": the select shows 5, the first cells read Item 1, 8, 15, 22 and 4, and the pager reads "Showing 1
  to 5 of 25 rows".
  - Break that turns it red: the page passes `sizes` to `Pagination` again (the select leads the pager's line).
- Reason: PRD-B9 has the test site place the select where DataTables' zero-configuration example shows its length
  menu; the page proves that `PageSize` pages the local data source through its `onsize`.
- Layer: real browser.
- Traces: PRD-B9, PRD-B21.

## 12. The example page (EXPAGE, part 10)

- The example page is the build's `example.html`, served at `/example.html`: the table the README shows, in the
  manner of DataTables' zero-configuration example (FETCHED 2026-12-06,
  https://datatables.net/examples/basic_init/zero_configuration.html: six columns of staff data, with searching,
  ordering and paging on). `scripts/readme-screenshot.ts` takes the README's image from it (PRD-T17).
- "The staff" are 48 synthetic rows `{ id, name, position, office, age, start, salary }` (`site/src/staff.ts`): for
  row i from 0 to 47, `id` is "s" and i + 1 in two digits; `name` is entry (5i modulo 16) of 16 first names and entry
  (7i modulo 12) of 12 last names; `position` entry (4i modulo 9) of 9 positions; `office` entry (3i modulo 7) of 7
  cities; `age` 22 + (17i modulo 43); `start` the ISO date of year 2014 + (7i modulo 12), month 1 + (5i modulo 12)
  and day 1 + (11i modulo 28); `salary` 48000 + 3000 times (37i modulo 48). The 48 names are distinct, as are the 48
  salaries.
- The page's root element carries `data-theme="light"`; the page loads the package's stylesheet and the site's example
  token set (PRD-T4) as plain CSS, with no Tailwind, and gives its body a system sans-serif font.
- Under the heading "Staff" (`h1`, which the README's image leaves out), its script calls `createLocalSource` with
  `rows` returning the staff, the locale `'en'`, the query `{ limit: 10, sort: [{ id: "name", direction: "asc" }] }`
  and the column map: `name`, `position`, `office`, `age`,
  `start` (type `'date'`) and `salary` with a `filterValue` giving the text the cell shows. It renders `DataTable`
  (caption "Staff", region "Staff table", row id `id`) with the source's rows, status, busy, search delay, sort and
  search props and the columns Name, Position, Office, Age (aligned to the end), Start date and Salary (aligned to the
  end, shown as "$" and the amount in thousands, as "$123,000"), each sortable both ways, with no filter, no column
  state and no row or cell class; `PageSize` (`sizes` 10, 25 and 50) as the table's `actions` snippet; and
  `Pagination` ("Staff pages") after the table.
- "The first cells" are the "Name" cells of the body rows, in order.
- Layer: real browser, in Chromium, Firefox and WebKit.

**EXPAGE-01** The example page MUST show the first 10 staff in the order of their names, under the light example
token set, with no data request.
- Example: open `/example.html`. The header row holds Name, Position, Office, Age, Start date and Salary; the first
  cells read Aiko Ashford, Aiko Ellison, Aiko Lindqvist, Amara Dalton, Amara Kimura, Amara Okafor, Ben Castillo, Ben
  Haddad, Ben Novak and Carlos Brooks; the first row's Salary cell reads "$48,000"; the pager "Staff pages" reads
  "Showing 1 to 10 of 48 rows"; the table's root element computes `--sdt-surface` as the light set's `#fff`; no data
  request was sent.
  - Break that turns it red: the page without the token set (`--sdt-surface` is not defined).
- Reason: the README's image is this page; what it shows is what an adopter gets from the stylesheet and the example
  token set, with no class of a test page (PRD-T17).
- Layer: real browser.
- Traces: PRD-T17, PRD-T4.

**EXPAGE-02** The example page MUST raise no axe violation, opened and after a press on "Salary".
- Example: open `/example.html`: axe reports no violation, colour contrast included. Press "Salary": the first three
  first cells read Aiko Ashford, Amara Kimura and Ben Castillo ($48,000, $51,000 and $54,000), and axe again reports
  none.
  - Break that turns it red: the light set's `--sdt-stripe` given as `#475569` (colour contrast on the striped rows).
- Reason: the README's example is the first table a visitor sees; it meets PRD-A1 with the example token set.
- Layer: real browser.
- Traces: PRD-A1, PRD-T17.

## 13. The synthetic dataset (DATA)

- "The dataset" is `syntheticRows(count)` of `site/src/dataset.ts`: PRD-W3's rows, built from one stream of numbers
  seeded with a fixed seed and drawn in row order, with integer and text arithmetic and one division of an integer by
  10 (no date object, no locale formatting, no unseeded random number), so the rows are the same on every machine and
  in every time zone.
- "A row" has 16 fields, for row i counted from 0:
  - `id` is "p" and i + 1 in six digits ("p000001");
  - `name` is a first name and a last name from the staff's lists (section 12);
  - `position` and `office` are from the staff's lists; `age` is an integer from 18 to 70; `start` is an ISO date
    text from 2000-01-01 to 2025-12-28 with a day from 1 to 28; `salary` is an integer from 30000 to 250000;
  - `email` is the name in lower case with a dot for the space, a dot, i + 1 and "@example.com", "@example.org" or
    "@example.net";
  - `department`, `status` ("active", "on leave" or "left"), `team` and `region` are each from a fixed list of the
    module;
  - `rating` is a number from 0 to 5 with one decimal; `extension` is an integer from 1000 to 9999;
  - `note` is, where i is a multiple of 97, one unbroken text of 120 to 400 letters with no white space, else a short
    phrase of the module's words;
  - `label` is, where i is a multiple of 13, one of the module's markup-looking texts (such as `<b>Amara</b>`,
    `a &amp; b`, `<img src=x onerror=alert(1)>` and `{@html x}`), else one of its words.
- Layer: unit (vitest, Node).

**DATA-01** The dataset MUST give the same rows for the same count, on every call and on every machine.
- Example: `syntheticRows(50_000)` called twice gives equal rows. Row 0's `id` is "p000001", its `note` has no white
  space and 120 to 400 characters, and its `label` is markup-looking. A digest of the 50,000 rows equals the value
  pinned from the first run. The test's comment says that changing the digest means re-recording the backend fixture
  sets (PRD-W11).
  - Break that turns it red: one field drawn from `Math.random()` (two calls differ).
- Reason: the budgets (PRD-P4), the gallery and the backend recordings compare runs over the same rows (PRD-W3).
- Layer: unit.
- Traces: PRD-W3.

**DATA-02** The dataset MUST take the row count, give the first n rows of a longer dataset for a count n, and refuse a
count that is not an integer from 0 to 100,000.
- Example table:

  | Call | Result |
  |---|---|
  | `syntheticRows(10_000)` | the first 10,000 rows of `syntheticRows(50_000)` |
  | `syntheticRows(1)` | the first row of `syntheticRows(50_000)` |
  | `syntheticRows(0)` | no rows |
  | `syntheticRows(100_000)` | 100,000 rows, the first 50,000 of them the rows of `syntheticRows(50_000)` |
  | `syntheticRows(-1)`, `syntheticRows(1.5)`, `syntheticRows(100_001)`, `syntheticRows(NaN)` | a RangeError |

  - Break that turns it red: a draw that depends on the count (the 10,000 rows differ from the first 10,000).
- Reason: PRD-P4 measures at 10,000 and 100,000 rows; its numbers compare with the 50,000 only when the smaller set is
  the same rows.
- Layer: unit.
- Traces: PRD-W3, PRD-P4.

**DATA-03** Each row of the dataset MUST hold the 16 fields of their kinds, with ids distinct and in sequence and every
word from its list.
- Example: in `syntheticRows(50_000)` every row has exactly the 16 fields; the ids are "p000001" to "p050000" in order;
  every `name` is a first and a last name from the staff's lists; every `position`, `office`, `department`, `status`,
  `team` and `region` is from its list, and every word of the last four lists occurs; every number is within its
  range and both ends of each range occur; every `start` is a valid date in its range; every `email` ends in a
  reserved domain of RFC 2606.
  - Break that turns it red: one name drawn from a list outside the staff's.
- Reason: reserved shapes only (PRD-W3); the lists' words are the only ones reviewed for not pointing at a real
  person or place.
- Layer: unit.
- Traces: PRD-W3.

**DATA-04** The dataset MUST hold long unbroken values and markup-looking texts, and every value MUST survive a JSON
round trip.
- Example: `syntheticRows(50_000)` holds 516 notes of 120 or more characters with no white space (rows 0, 97, 194 and
  so on; every other note holds white space and is under 120 characters) and 3,847 labels that are one of the
  module's markup-looking texts (rows 0, 13, 26 and so on; every other label is one lower-case word);
  `JSON.parse(JSON.stringify(rows))` deep-equals the rows.
  - Break that turns it red: notes made of words joined by spaces.
- Reason: long values test wrapping and markup-looking values test that text stays text (PRD-W3); a backend is seeded
  from the rows as JSON (PRD-W11).
- Layer: unit.
- Traces: PRD-W3, PRD-W11.

### The synthetic-shape check

- "The check" is `syntheticShape(files)` of `scripts/check-synthetic.ts`. It takes files as path and text and gives
  a result of `scripts/gate-step.ts`: pass, finding (one detail line per finding, naming the file) or could not check.
  `repoInput(root)` gives every file that `git ls-files test/fixtures` lists, with its text; a listed path with no file
  to read, or a file that is not UTF-8 text (a NUL byte counts as not text), is could not check.
- Licence and notice files (named `LICENSE` or `NOTICE`, alone or with `.md` or `.txt`, or ending in `.license`) are
  exempt. Each other file's text is scanned as it is, once more with each JSON escape (such as `\n` or `\uXXXX`)
  decoded, and each of these once more with each run of percent escapes decoded (in a run that does not decode as
  UTF-8, each ASCII escape is decoded alone). A `.json` file (in any case) is also read as JSON: its strings, keys
  included, are scanned as they are and percent-decoded, and its values are checked by rule 3.
- The check is could not check, and the details name every finding too, when it has no file, when every file is
  exempt, or when a `.json` file does not parse.
- The rules:
  1. The domain of every email address (its last label starts with a letter, so `left-pad@1.3.0` and
     `react@19.0.0-rc.1` are none), and the host (in lower case) of
     every URL (a scheme followed by `://`), is reserved: one of example.com, example.net and example.org, or
     example, test, invalid and localhost, or a name under one of them (RFC 2606, RFC 6761). A URL's host may also be
     one of the sources the fixtures cite: github.com, packagist.org, pypi.org, repo1.maven.org and datatables.net.
     The host is read with `URL`; a URL whose host cannot be read is a finding, and one with no host (`file:///`) has
     only its path read, by rule 4.
  2. Every IP address, standing alone or as a URL's host, is in a documentation or loopback range: 192.0.2.0/24,
     198.51.100.0/24, 203.0.113.0/24, 127.0.0.0/8, 2001:db8::/32, 3fff::/20 or ::1. Addresses are read with
     node:net, not by hand. An IPv4 address standing alone does not follow a letter, a digit, `_` or a dot, nor a
     slash or a hyphen that follows a letter or `_` (so `Chrome/120.0.0.0`, `v1.2.3.4` and `ip-10.1.2.3` are read as
     versions, while `192.0.2.1-10.1.2.9` and `//10.1.2.3/x` are read); it is not followed by a digit or a dot and a
     digit (`10.1.2.3.5` is none), but may end a sentence; one with leading zeros is read as its numbers.
  3. Every `id` or `DT_RowId` of an object that is an element of an array under a `data` or `rows` key, at any depth,
     matches `^[a-z]+[-_]?\d+$` (such as "r01", "p000001" or DataTables' "row_1").
  4. No absolute user or server path: `/Users/`, `/home/`, `C:\Users\` or `/var/www/`, unless it follows a letter,
     a digit, `_`, a dot or a hyphen (so a URL's path such as `https://site.example/home/` is not one).
- Not checked, so review reads them: names (a dictionary cannot tell a real name), a host name standing alone,
  without a scheme or an `@`, and an email domain of one label (`ann@intranet`). CONTRIBUTING.md says so.
- Layer: unit (node:test, run by `pnpm static`).

**DATA-05** The dataset's rows MUST pass the check.
- Example: `syntheticShape` of one file `rows.json` holding `JSON.stringify(syntheticRows(50_000))` passes.
  - Break that turns it red: one email domain of the dataset changed to "@mail.com".
- Reason: the dataset seeds the backend fixture sets (PRD-W11), so it keeps the shapes the fixtures must keep (PRD-W3).
- Layer: unit.
- Traces: PRD-W3.

**DATA-06** The check MUST give a finding for each value outside the reserved shapes and pass the value's reserved
counterpart, and it MUST report could not check for a file set it cannot fully check.
- Example table (each row is one file `f.json` holding the value in a JSON string, or as said):

  | Value | Result | Reserved counterpart that passes |
  |---|---|---|
  | `ann@mail.com` | finding, rule 1 | `ann@example.com`, `ann@hr.example.org`, `ann@Example.COM` |
  | `ann@notexample.com` | finding, rule 1 | `ann@site.test` |
  | `ann@x.attest` | finding, rule 1 | `ann@nowhere.invalid`, `http://localhost/`, `left-pad@1.3.0`, `react@19.0.0-rc.1` |
  | `https://shop.io/x` | finding, rule 1 | `https://api.example.net/x`, each source's `https://<source>/x`, `git+ssh://GitHub.com/x` |
  | `wss://live.shop.io/x` | finding, rule 1 | `wss://live.example.com/x`, `file:///srv/data` |
  | `http://[::1` | finding, rule 1 (no host that can be read) | |
  | `ann@github.com` | finding, rule 1 (the sources are allowed in URLs only) | `https://github.com/ann` |
  | `ann%40mail.com` | finding, rule 1 (after percent-decoding) | `ann%40example.com` |
  | `%FF%61%6E%6E%40mail.com` | finding, rule 1 (each ASCII escape decoded alone) | `%FF%61%6E%6E%40example.com` |
  | `"ann\u0040mail.com"` as the file | finding, rule 1 (the JSON string) | `"ann\u0040example.com"` as the file |
  | `{"ann@mail.com":1}` as the file | finding, rule 1 (a key) | `{"ann@example.com":1}` as the file |
  | `"ann\u0040mail.com"` as the file `f.JSON` | finding, rule 1 | |
  | `"ann\u0040mail.com"` as the file `f.jsonl` | finding, rule 1 | |
  | `{"a":"x\n10.1.2.3"}` as the file `f.jsonl` | finding, rule 2 | `{"a":"x\n192.0.2.7"}` as the file `f.jsonl` |
  | `10.1.2.3` | finding, rule 2 | `192.0.2.7`, `198.51.100.9`, `203.0.113.9`, `127.0.0.2`, `Chrome/120.0.0.0`, `v1.2.3.4` |
  | `Reached from 10.1.2.3.` | finding, rule 2 | `Reached from 192.0.2.7.` |
  | `192.0.2.1-10.1.2.9` | finding, rule 2 | `192.0.2.1-192.0.2.9` |
  | `//10.1.2.3/x` | finding, rule 2 | `//192.0.2.7/x` |
  | `010.001.002.003` | finding, rule 2 | `192.000.002.007` |
  | `2001:4860::1` | finding, rule 2 | `2001:db8::1`, `3fff:fff::1`, `::1` |
  | `3fff:1000::1` | finding, rule 2 | |
  | `http://[2001:4860::1]/` | finding, rule 2 | `http://[2001:db8::1]/`, `http://[::1]/` |
  | `http://3232235777/` (the URL reads it as 192.168.1.1) | finding, rule 2 | `http://3221225991/` (192.0.2.7) |
  | `{"data":[{"id":"42"}]}` as the file | finding, rule 3 | `{"data":[{"id":"r42"}]}`, `{"columns":[{"id":"name"}]}` |
  | `{"result":{"rows":[{"DT_RowId":"1r"}]}}` as the file | finding, rule 3 | `{"result":{"rows":[{"DT_RowId":"row_1"}]}}` |
  | `/Users/x/data` | finding, rule 4 | `/srv/data`, `https://site.example/Users/x` |
  | `/home/x`, `/var/www/x`, `C:\Users\x` (each its own file) | finding, rule 4 | `https://site.example/home/x` |
  | `ann@mail.com` in a file `LICENSE`, `sub/NOTICE.md` or `a.json.license`, beside a file `f.json` holding `"r1"` | pass (exempt) | |
  | `ann@mail.com` in a file `LICENSE-data.json` or `NOTLICENSE.json` | finding, rule 1 (not exempt) | |
  | no file; only the file `LICENSE` | could not check | |
  | `{"data":` as the file; it beside a file holding `"ann@mail.com"` | could not check, the details naming both files | |

  - Break that turns it red: the scan without percent-decoding (`ann%40mail.com` passes).
- Reason: fixtures use a reserved identifier shape that a check enforces (method section 9); a fixture that cannot be
  read is unchecked, not clean.
- Layer: unit.
- Traces: PRD-W3.

**DATA-07** The repository's fixtures MUST pass the check, and the check MUST read every file git tracks under
`test/fixtures/`, or report could not check for one it cannot read.
- Example: `syntheticShape(repoInput(root))` passes, and the paths of `repoInput(root)` equal the lines of
  `git ls-files test/fixtures`. In a scratch repository, a tracked fixture deleted from the working tree, and one
  holding a NUL byte, each make `repoInput` could not check, naming the file.
  - Break that turns it red: `repoInput` reading a fixed list of file names that leaves one tracked fixture out.
- Reason: a fixture in a new folder or of a new kind is checked without a change to the check (gates.md, G11).
- Layer: unit.
- Traces: PRD-W3.

## 14. The gallery (GAL, #596, #597, #792, #598, #599, #600, #601, #871, #879, #937)

- "The gallery" is the public site's examples gallery (PRD-W10): the pages under `site/gallery/`, built by their own
  Vite configuration, `site/gallery/vite.config.ts`, into the build folder's `gallery/` folder. The site's build runs
  it after its own, so `pnpm site:build`, the gate's `site` step and the release preview (PREV-01) all write it. Only
  this folder is published to GitHub Pages; the test site's other pages (the canary, the host pages, the views) never
  are.
- Pages serves the gallery under the repository's path (`/sveltedt/`), and the site's server under `/gallery/`, so the
  gallery's own URLs are relative: a page writes its listener and its links relative, Vite's `base: "./"` writes the
  bundled files' URLs relative once a page has one (part two), and a link names its file (`index.html`): Pages answers
  a folder's path with its `index.html`, the site's server only `/`.
- Pages sends no headers, so each gallery page carries the strict policy as a `<meta http-equiv>` element. The site's
  server sends the header too, as on every answer (SRV-02), and the browser tests run the header-served site only
  (PRD section 8, Q5). There the header's policy applies, so a browser test cannot tell a missing meta element; this
  section's static check holds the meta element to the header's text.
- "A gallery page" is an `.html` file of the build folder's `gallery/` folder.
- Part one: the gallery's build and its index page (GAL-01). Part two: the static data mode, the page frame and the
  staff example (GAL-02 to GAL-07). Part three: the plain CSS page (GAL-08 to GAL-10), the scheme switch (GAL-11, #792),
  the Tailwind 4 page (GAL-12, GAL-13, #598), the shadcn-svelte page (GAL-14, GAL-15, #599), the daisyUI page (GAL-16,
  GAL-17, #600) and the Bootstrap 5.3 page (GAL-18, GAL-19, #601). Part four: the entry page and the frame's centring
  (GAL-20 to GAL-22, #871). Part five: the highlighted source and "Copy" (GAL-23 to GAL-26, #879). Part six: the way
  back and the staff page's "Request" and "Response" tabs (GAL-27, GAL-28, #937). The deploy comes with #681.
- "The static data mode" is `createStaticSend(record)` of `site/src/static-send.ts`: it returns a `send` for
  `createConnection` (bracketed form) that answers each request in the browser with `answerPeople` (section 7), so the
  handler a page shows is the one that answers, and sends no network request. It passes each exchange to `record`
  before it settles: the request's query string as `URLSearchParams` writes it (brackets percent-encoded), the
  answer's status and, for 200, its body. It resolves with the body of a 200 and rejects with an `Error` naming the
  status for a 400, as a failed `fetch` does in the connection page's transport. `people.ts` builds the dataset's
  first 50,000 rows when it loads (PRD-W3): about 70 to 90 ms more to the first row than the example page's 48 rows
  (MEASURED 2026-12-08, median of five, Chromium, Firefox and WebKit on an Apple-silicon Mac).
- "The staff example" is `site/gallery/StaffExample.svelte`, with one prop, `send`; its comment shows the `fetch`
  form for a real server. It calls `createConnection` with that `send`, the six columns `name`, `position`, `office`,
  `age`, `start` and `salary` in the handler's order, and the query
  `{ limit: 10, sort: [{ id: "name", direction: "asc" }] }`, and renders `DataTable` (caption "Staff", region "Staff
  table", row id `id`) with the helper's props, the columns of the example page (section 12) with search, `PageSize`
  (`sizes` 10, 100 and 1000) as the table's `actions` snippet and `Pagination` ("Staff pages") after the table.
- "The staff page" is the gallery's `staff.html`, titled "SvelteDT stylesheet: SvelteDT examples": after the way back
  and the scheme switch, under the heading "SvelteDT stylesheet" (`h1`, the name of its styling stack: the package's
  stylesheet with the example token set), the staff example given the static data mode's `send`, then the heading
  "Source" (`h2`), which names a tab list of four tabs, in this order: "Component" (the text of `StaffExample.svelte`),
  "Server handler" (the text of `site/src/people.ts`), "Request" (the last exchange's request as one JSON object: each
  parameter's decoded name a key and its decoded value a string, as the server receives them, in the order sent,
  indented by two spaces; the bracketed form sends each name once and none is a bare number, which a JSON object would
  move first) and "Response" (the last exchange's answer: "Status" and the status on one line, and for 200 the body as
  JSON indented by two spaces on the lines after it); before the first exchange "Request" reads "No request yet." and
  "Response" "No response yet.". A panel shows its text as text (never as markup) in a `pre` under a button "Copy"
  (GAL-26); the panel, which is focusable, scrolls the text under "Copy", which stays at its top. The files' texts come
  from the build, so a tab cannot drift from its file.
- "The way back" is a paragraph at the start of each example page's `main` (the staff page and the five styling
  examples), before the scheme switch and the heading, holding one link "All examples" to `index.html`: an arrow "←"
  before its words, hidden from assistive technology, so the link's name stays "All examples"; the gallery's frame
  sets it in bold, the same on every page.
- "The tabs" follow the ARIA Authoring Practices' tabs pattern with automatic activation (FETCHED 2026-12-08,
  https://www.w3.org/WAI/ARIA/apg/patterns/tabs/): the selected tab alone is in the tab sequence, Right and Left
  arrows select the next and previous tab (wrapping), Home and End the first and last; each tab has `aria-selected`
  and `aria-controls` naming its panel (`role="tabpanel"`, named by its tab). Each panel stays focusable, as before
  "Copy", by choice: Tab reaches the text itself, which a keyboard user then scrolls without passing through the
  button (Svelte allows `tabindex` on the panel's `div`, not on a `pre`). Tab from the selected tab reaches the panel,
  then "Copy".
- "Copy" copies its panel's text as written (a highlighted tab's, rebuilt from its tokens, never the markup) with
  `navigator.clipboard.writeText`, and a status beside it (`role="status"`) reads "Copied" once the browser has taken
  it, or "Copy failed: the browser refused the clipboard" when `navigator.clipboard` is missing or the write is
  refused. A press empties every panel's status before its result, so only the newest shows and a second press is
  announced again; the status is emptied 3 seconds after. The button and its status take the code's own colours (the
  theme's text on its surface), its border too, and stay in view when the code scrolls either way.
- "The entry page" is the gallery's index, `index.html`: in the gallery's frame, with the scheme switch, the heading
  "SvelteDT examples" (`h1`) and a navigation "Examples" holding one tile per example, in this order: the staff page
  as "SvelteDT stylesheet" (`staff.html`), then "Plain CSS" (`plain.html`), "Tailwind 4" (`tailwind.html`),
  "shadcn-svelte" (`shadcn.html`), "daisyUI" (`daisyui.html`) and "Bootstrap 5.3" (`bootstrap.html`). A tile is one
  link to its page holding the example's preview (an image with alt text), the name of its styling stack and one line
  on how it is styled. The page loads the gallery's frame and the example token set, which it reads through
  `data-theme` as the staff page does.
- "The previews" are the committed files `site/gallery/previews/<page>-light.png` and `<page>-dark.png`, `<page>` the
  example's file name without `.html`: its table as the built gallery draws it in the browser's light and dark scheme,
  written by `scripts/gallery-previews.ts` (as the README's image is by `scripts/readme-screenshot.ts`) and redone
  when an example changes how it looks. A tile shows the preview of the scheme in effect. Vite bundles them as files,
  never inlined as `data:` URLs, which the strict policy refuses.
- "The highlighted source" is a tab's text coloured at build time: the "Stylesheet" (CSS), "Component" (Svelte) and
  "Server handler" (TypeScript) tabs of every example page. The gallery's build reads each file through a `?highlight`
  import (`site/gallery/highlight.ts`), which Shiki (a development dependency of the site, decision 022) splits into
  tokens; the page renders each token as a `span` with a class, as text, and the classes' colours come from a
  stylesheet, since `style-src 'self'` refuses a `style` attribute. The code paints the themes' own surface, GitHub's
  "light default" in the light scheme and "dark default" in the dark one, chosen by the styling examples' two
  conditions (`prefers-color-scheme: dark` unless `data-scheme` is `light`, and `data-scheme="dark"`).
- "The highlighted exchange" is the staff page's "Request" and "Response" tabs, coloured in the browser, since their
  text is made there: the page's own few lines (`site/gallery/exchange.ts`, no grammar and no highlighter) split the
  text into tokens, and the page renders them as it renders the build's (a `span` with a class, its text as text, never
  `{@html}`). Both show JSON: in each, each key, each string, each number, `true`, `false` and `null`, and each brace,
  bracket, colon and comma is a token, and in "Response" the status too; white space is none. The classes take the
  colours GitHub's two themes give those kinds in JSON (a key, a string, a number, and the code's own colour for the
  punctuation), on the same surface. A page ships no Shiki and no grammar. A highlighted tab shows its tokens while it
  is selected and its text plain while hidden: a response of 1000 rows is some 30,000 tokens, which behind a hidden tab
  made a sort 2.5 times slower (MEASURED 2026-12-13, Chromium and Firefox).
- The gallery's frame (`gallery.css`) centres each page's `main` in the window and paints the page a tint of its
  `--sdt-surface` toward its `--sdt-text`, so the table and the entry page's tiles stand out from it in either scheme.
  A styling example's stylesheet paints its own page in its library's terms, a step off the card the table stands on.
- "The plain CSS page" is the gallery's `plain.html`, the first of PRD-W10's styling examples (#597): after the way back
  and the scheme switch, under the heading "Plain CSS" (`h1`), the staff example given the static data mode's `send`, in
  a card of the page's own markup, then the heading "Source" (`h2`), which names a tab list of three tabs, in this
  order: "Stylesheet" (the text of `site/gallery/plain.css`), "Component" and "Server handler" (as on the staff page).
  The page loads the package's stylesheet, the gallery's frame (`gallery.css`) and `plain.css`, no other styling.
  `plain.css` gives the tokens a light set and, under `prefers-color-scheme: dark` unless `data-scheme` is `light`, and
  under `data-scheme="dark"`, a dark set with `color-scheme: dark`, so the page follows the user's scheme and the scheme
  switch; its selectors name the public classes, the state attributes and the controls' selectors of the styling guide
  (`docs/styling.md`, "Classes"), and elements of the page's own markup.
- "The Tailwind 4 page" is the gallery's `tailwind.html`, the second styling example (#598): laid out as the plain CSS
  page, under the heading "Tailwind 4", with `TailwindExample.svelte` in place of the staff example and its card, and
  the tabs "Stylesheet" (the text of `site/gallery/tailwind.css`), "Component" (the text of `TailwindExample.svelte`)
  and "Server handler". `TailwindExample.svelte` is the staff example with Tailwind utilities given through the class
  hooks (a column's `class` and `headerClass`, `cellClass`) and on its own markup. The page loads the gallery's frame
  and `tailwind.css`, which imports Tailwind and the package's stylesheet in the components layer (PRD-T3), sets the
  tokens from Tailwind's palette in the light and dark sets of the plain CSS page's two conditions, and gives the
  `dark` variant the same two.
- "The shadcn-svelte page" is the gallery's `shadcn.html`, the third styling example (#599): laid out as the plain CSS
  page, under the heading "shadcn-svelte", with the tab "Stylesheet" holding the text of `site/gallery/shadcn.css`. The
  page loads the package's stylesheet, the gallery's frame and `shadcn.css`, no library code. `shadcn.css` holds
  shadcn-svelte's "Neutral" theme (the variables the map reads, copied with its MIT notice) in the light and dark sets
  of the plain CSS page's two conditions, and maps them onto the tokens.
- "The daisyUI page" is the gallery's `daisyui.html`, the fourth styling example (#600): laid out as the plain CSS
  page, under the heading "daisyUI", with the tab "Stylesheet" holding the text of `site/gallery/daisyui.css`. The page
  loads the package's stylesheet, the gallery's frame and `daisyui.css`, no library code. `daisyui.css` holds
  daisyUI's "light" and "dark" themes (the variables the map reads, copied with its MIT notice) in the light and dark
  sets of the plain CSS page's two conditions, and maps them onto the tokens.
- "The Bootstrap 5.3 page" is the gallery's `bootstrap.html`, the fifth styling example (#601): laid out as the plain
  CSS page, under the heading "Bootstrap 5.3", with the tab "Stylesheet" holding the text of
  `site/gallery/bootstrap.css`. The page loads the package's stylesheet, the gallery's frame and `bootstrap.css`, no
  Bootstrap CSS or JavaScript. `bootstrap.css` holds Bootstrap 5.3.9's light and dark colour modes (the `--bs-*`
  variables the map reads, copied with its MIT notice) in the light and dark sets of the plain CSS page's two
  conditions, and maps them onto the tokens.
- "The token pairs" are the rows of the styling guide's token-pair table, each read as the two tokens' computed values
  on the table's root element; "the page" is the computed background colour of the table root's nearest ancestor
  that paints an opaque one (on the plain CSS page, the card around the table and its pager).
- "The scheme switch" is the gallery frame's select "Colour scheme" on the entry page and each example page (the staff
  page and the five styling examples), above the heading, with the options "System" (the default), "Light" and "Dark".
  "Light" and "Dark" set the root element's `data-scheme` to `light` or `dark`; "System" removes it. The choice is kept
  in the session's storage and read again when a gallery page loads. A styling example's stylesheet honours
  `data-scheme` beside its `prefers-color-scheme` query; the staff page and the entry page, whose example token set
  reads `data-theme`, set `data-theme` to the scheme in effect (for "System", the browser's `prefers-color-scheme`).
- GAL-02 to GAL-06, GAL-08, GAL-09, GAL-11 to GAL-22 and GAL-24 to GAL-26 run on the site's server (`/gallery/`).

**GAL-01** Each gallery page MUST have, as the first child of its `head`, a `meta` element whose `http-equiv` is
`Content-Security-Policy` and whose `content` is exactly the strict policy, and MUST hold no `src` or `href` that
starts with `/` and no relative `href` that ends with `/`; the gallery's pages MUST be exactly the pages its
configuration builds and the documentation pages (section 15); no HTML, script or stylesheet of the gallery's folder MAY hold a `data:` URL.
- Examples (the test runs every row; it lists the gallery's `.html` files and reports "could not check" when the list
  is empty; each canary is planted in a copy of the built `gallery/index.html` and must be found):

  | The built page, or the canary in it | Result |
  |---|---|
  | each gallery page as built | passes |
  | the meta element moved after `<meta charset>` | found: not the first child |
  | the meta element's `content` with `'unsafe-inline'` added to `style-src` | found: not the strict policy |
  | `<script src="/csp-listener.js"></script>` | found: a root path |
  | `<a href="./">Examples</a>` | found: a link to a folder |
  | `<a href="https://github.com/hniedner/sveltedt/">` | passes (not relative) |
  | a file `canary.html` beside the gallery's pages | found: a page the configuration does not build |
  | a file `docs/canary.html` beside the documentation pages | found: a page the configuration does not build |
  | a file `canary.js` holding a preview as `data:image/png;base64,...` | found: a data: URL |

  Break that turns it red: the index page's listener written `/csp-listener.js`.
- Reason: on Pages the meta element is the only policy; it applies from where the parser meets it, so it must come
  first. A root path or a folder link works under the site's server and breaks under `/sveltedt/`, or the reverse.
  A test page of the site in the published folder would publish its planted violations. The policy refuses a `data:`
  URL, which Vite writes for an asset under 4 KB unless its configuration says otherwise; today's assets are larger,
  so the row guards a later small one.
- Layer: static check (vitest, Node, over the real build folder).
- Traces: PRD-W10, PRD-S1.

**GAL-02** The staff page MUST show the first 10 of the dataset's 50,000 rows by name, answered in the browser, with
no request outside the gallery's folder.
- Example: open `/gallery/staff.html`. The header row holds Name, Position, Office, Age, Start date and Salary; the
  ten first cells (the "Name" cells) each read "Aiko Ashford"; the first row's Salary cell reads "$109,500"; the pager
  "Staff pages" reads "Showing 1 to 10 of 50,000 rows"; every request the page made has a path that starts with
  `/gallery/`.
  - Break that turns it red: the page's `send` fetches `/api/people` (the rows match; the request does not).
- Reason: Pages has no server; Q5's static data mode runs the same generator and handler in the browser.
- Layer: real browser, in Chromium, Firefox and WebKit.
- Traces: PRD-W10, PRD-W3.

**GAL-03** The "Component" and "Server handler" tabs MUST hold exactly the text of `site/gallery/StaffExample.svelte`
and `site/src/people.ts`.
- Example: select "Component": its panel's text equals the file's text, read from disk by the test; select "Server
  handler": the same for `people.ts`.
  - Break that turns it red: the "Server handler" tab given `count.ts`.
- Reason: the code a visitor copies is the code that runs.
- Layer: real browser, in Chromium, Firefox and WebKit.
- Traces: PRD-W10.

**GAL-04** The "Request" and "Response" tabs MUST show the last exchange.
- Example: on `/gallery/staff.html`, press "Salary" in the table's header: "Request" holds one JSON object whose
  `"order[0][column]"` is `"5"` and `"order[0][dir]"` `"asc"`; "Response" holds the line "Status 200", then a body
  whose `"draw"` is the request's and whose first row's `"salary"` is the table's first Salary amount. Their colours
  are GAL-24's and their copy GAL-26's.
  - Break that turns it red: `record` called before the first request only.
  - Break that turns it red: the body in "Request".
- Reason: the protocol a server must speak is shown by the request it receives and the answer it gives, each in a tab
  of its own (#937).
- Layer: real browser, in Chromium, Firefox and WebKit.
- Traces: PRD-W10.

**GAL-05** The tabs MUST follow the tabs pattern.
- Example: Tab from the pager's last button reaches "Component" (selected, `tabindex` 0, the others -1); Right selects
  "Server handler" and shows its panel only; End selects "Response"; Right wraps to "Component"; Left wraps to
  "Response"; Home selects "Component"; Tab from the selected tab focuses its panel, and Tab again its "Copy". Each
  tab's `aria-controls` names the panel whose `aria-labelledby` names the tab.
  - Break that turns it red: every tab with `tabindex` 0.
- Reason: a visitor on the keyboard reaches the source the same way as with a mouse (PRD-A1).
- Layer: real browser, in Chromium, Firefox and WebKit.
- Traces: PRD-W10, PRD-A1.

**GAL-06** The gallery's index and the staff page MUST raise no axe violation.
- Example: open `/gallery/index.html`: its navigation "Examples" holds the tile "SvelteDT stylesheet" linking to
  `staff.html`, and axe reports no violation. Open `/gallery/staff.html`: none; again after a press on "Name"
  (descending), a search for "Tokyo", a press on the pager's next page, and with each tab selected.
  - Break that turns it red: the tab list without its `tablist` role (each tab then lacks its required parent).
- Reason: the gallery is a page set a visitor uses, held to PRD-A1 as the test site's pages are.
- Layer: real browser, in Chromium, Firefox and WebKit.
- Traces: PRD-W10, PRD-A1.

**GAL-07** The static data mode MUST record each exchange, resolve a 200 with its body and reject a 400.
- Examples (the test runs every row, over `answerPeople` in Node):

  | The request | `record` gets | `send` |
  |---|---|---|
  | `draw=3&start=0&length=10&search[value]=&search[regex]=false` | the query string, 200 and the body | resolves with that body (draw 3, 10 rows) |
  | `draw=4&start=0&length=0` | the query string and 400, no body | rejects with an `Error` whose message names 400 |

  - Break that turns it red: a 400 resolved with `undefined`.
- Reason: a refusal must reach the table's failed state, never an empty table.
- Layer: unit (vitest, Node).
- Traces: PRD-W10.

**GAL-08** The plain CSS page MUST meet PRD-A1 in the light and in the dark scheme, with no policy violation.
- Examples (the test runs every row in each scheme, set by the browser's `prefers-color-scheme`, once the first rows
  are drawn, and the token pairs and the luminance row once more in a light browser with "Dark" chosen in the scheme
  switch, GAL-11, since the stylesheet writes the dark set a second time for it):

  | Check | Result |
  |---|---|
  | axe | no violation |
  | each token pair | its contrast ratio at least the table's ratio |
  | the pager's current page, its text on its background as painted | at least 4.5:1 |
  | the first body cell's background | relative luminance above 0.5 in the light scheme and below 0.1 in the dark |
  | the policy's violations | none |

  A token that is not set or is no colour, no opaque background behind the table, a body cell that is not opaque, or
  no current page in the pager or one whose text or background is not opaque is "could not check"; a pair below its
  ratio is reported by its row's role.
  - Break that turns it red: the dark set's `--sdt-text` given the light set's value.
  - Break that turns it red: the same in the `data-scheme="dark"` copy of the dark set alone.
- Reason: the styling examples are the look adopters copy (PRD-W10); each must be accessible in both schemes (PRD-A1)
  and run under the strict policy (PRD-S1). The luminance row keeps a page that ignores the scheme from passing.
- Layer: real browser, in Chromium, Firefox and WebKit.
- Traces: PRD-W10, PRD-A1, PRD-S1.

**GAL-09** The plain CSS page's "Stylesheet" tab MUST hold exactly the text of `site/gallery/plain.css`.
- Example: select "Stylesheet": its panel's text equals the file's text, read from disk by the test.
  - Break that turns it red: the tab given `gallery.css`.
- Reason: the styling a visitor copies is the styling the page runs.
- Layer: real browser, in Chromium, Firefox and WebKit.
- Traces: PRD-W10.

**GAL-10** The styling examples' stylesheets and the Tailwind 4 example's components MUST name no `sdt-` class but
the seven public ones.
- Examples (the test runs every row; in a stylesheet it reads each class name of the selectors that starts with `sdt`,
  written as a class or as an attribute selector on `class`, and reports "could not check" when the file names no
  public class; in a component, each word `sdt` or `sdt-...` or a bare `sdt-` outside its comments, a token
  `--sdt-...` being none):

  | The file | Result |
  |---|---|
  | `plain.css` as it is | passes |
  | a copy with a rule for `.sdt-region` added | found: `sdt-region` |
  | a copy with `.sdt-th` written `.sdt-th-x` | found: `sdt-th-x` |
  | a copy with a rule for `[class*="sdt-"]` added | found: `sdt-` |
  | `shadcn.css` as it is | passes |
  | `daisyui.css` as it is | passes |
  | `bootstrap.css` as it is | passes |
  | `tailwind.css`, `TailwindExample.svelte` and `TailwindPage.svelte` as they are | passes |
  | a copy of `TailwindExample.svelte` with `sdt-region` added to a class string | found: `sdt-region` |
  | `var(--sdt-text)`, and `sdt-region` in a comment | passes |
  | a class built as `` `sdt-${part}` ``, or an arbitrary variant `[&_[class*=sdt-]]:p-0` | found: `sdt-` |

- Reason: PRD-W10's examples style the table through PRD-K3's surface only; an internal class can change in any
  release (the styling guide's "Classes"), and an example that names one teaches adopters to break.
- Layer: static check (vitest, Node).
- Traces: PRD-W10, PRD-K3.

**GAL-11** The scheme switch MUST set the scheme each example page's table is painted in, and keep it for the session.
- Examples (the test runs every row on each example page: the staff page and the five styling examples;
  "light" and "dark" are read from the computed backgrounds of the first body cell and of what the table stands on
  ("the page"), both of relative luminance above 0.5 or both below 0.1, never from the attribute):

  | The browser's `prefers-color-scheme`, then | The table |
  |---|---|
  | `light`, "Dark" chosen | dark |
  | `dark` (the table dark first), "Light" chosen | light |
  | `dark`, "System" (the default), nothing chosen | dark |
  | `light`, "Dark" chosen, then the page reloaded | dark, and the switch reads "Dark" |
  | `light`, "Dark" chosen, then "System" chosen | light |
  | `light`, "System", then the browser's scheme set to `dark` | dark |

  With "Dark" chosen, axe reports no violation and the policy none.
  - Breaks that turn it red: `plain.css`'s dark set under the media query only; the staff page's `data-theme` left as
    its HTML gives it.
- Reason: the owner judges each styling example in both schemes at the release preview (PRD-W10); a switch on the
  page shows both without changing the operating system's setting.
- Layer: real browser, in Chromium, Firefox and WebKit.
- Traces: PRD-W10, PRD-A1, PRD-S1.

**GAL-12** The Tailwind 4 page MUST meet PRD-A1 in the light and in the dark scheme, with no policy violation.
- Examples: GAL-08's rows, on the Tailwind 4 page.
  - Break that turns it red: the dark set's `--sdt-text` given the light set's value.
- Reason: as GAL-08; Tailwind's utilities and preflight are the parts this page adds.
- Layer: real browser, in Chromium, Firefox and WebKit.
- Traces: PRD-W10, PRD-A1, PRD-S1.

**GAL-13** The Tailwind 4 page's "Stylesheet" tab MUST hold exactly the text of `site/gallery/tailwind.css`.
- Example: as GAL-09, on the Tailwind 4 page.
- Reason: the styling a visitor copies is the styling the page runs.
- Layer: real browser, in Chromium, Firefox and WebKit.
- Traces: PRD-W10.

**GAL-14** The shadcn-svelte page MUST meet PRD-A1 in the light and in the dark scheme, with no policy violation.
- Examples: GAL-08's rows, on the shadcn-svelte page.
  - Break that turns it red: the dark set's `--card-foreground` given the light set's value, in both copies of the set
    (the browser's scheme reads the media query's copy, the scheme switch the other, GAL-11).
- Reason: as GAL-08; a library's theme mapped onto the tokens must keep the token pairs, the muted marks'
  `--sdt-control-muted` among them.
- Layer: real browser, in Chromium, Firefox and WebKit.
- Traces: PRD-W10, PRD-A1, PRD-S1.

**GAL-15** The shadcn-svelte page's "Stylesheet" tab MUST hold exactly the text of `site/gallery/shadcn.css`.
- Example: as GAL-09, on the shadcn-svelte page.
- Reason: the map a visitor copies is the map the page runs.
- Layer: real browser, in Chromium, Firefox and WebKit.
- Traces: PRD-W10.

**GAL-16** The daisyUI page MUST meet PRD-A1 in the light and in the dark scheme, with no policy violation.
- Examples: GAL-08's rows, on the daisyUI page.
  - Break that turns it red: the dark set's `--color-base-content` given the light set's value, in both copies of the
    set (the browser's scheme reads the media query's copy, the scheme switch the other, GAL-11).
- Reason: as GAL-14; daisyUI's dark primary button is 4.14:1, so the map draws the pager's current page as its neutral
  button.
- Layer: real browser, in Chromium, Firefox and WebKit.
- Traces: PRD-W10, PRD-A1, PRD-S1.

**GAL-17** The daisyUI page's "Stylesheet" tab MUST hold exactly the text of `site/gallery/daisyui.css`.
- Example: as GAL-09, on the daisyUI page.
- Reason: the map a visitor copies is the map the page runs.
- Layer: real browser, in Chromium, Firefox and WebKit.
- Traces: PRD-W10.

**GAL-18** The Bootstrap 5.3 page MUST meet PRD-A1 in the light and in the dark scheme, with no policy violation.
- Examples: GAL-08's rows, on the Bootstrap 5.3 page.
  - Break that turns it red: the dark set's `--bs-emphasis-color` given the light set's value, in both copies of the
    set (the browser's scheme reads the media query's copy, the scheme switch the other, GAL-11).
- Reason: as GAL-14; Bootstrap's current page, white on `#0d6efd`, is 4.5008:1, so the pair is compared unrounded.
- Layer: real browser, in Chromium, Firefox and WebKit.
- Traces: PRD-W10, PRD-A1, PRD-S1.

**GAL-19** The Bootstrap 5.3 page's "Stylesheet" tab MUST hold exactly the text of `site/gallery/bootstrap.css`.
- Example: as GAL-09, on the Bootstrap 5.3 page.
- Reason: the map a visitor copies is the map the page runs.
- Layer: real browser, in Chromium, Firefox and WebKit.
- Traces: PRD-W10.

**GAL-20** The entry page MUST show one tile per example, in the entry page's order, each named after its styling
stack, each one link to its page holding its preview; the staff page MUST carry its stack's name as its title and
heading.
- Example: open `/gallery/index.html` in a light browser: the navigation "Examples" holds six links; each has its page
  as `href`, its stack's name first and a line on its styling after it, and exactly one image with alt text and a URL
  that resolves to a `.png` file of the gallery's folder (never `data:`), drawn inside the link's box and loaded, the
  light preview of its page; a press on the Bootstrap 5.3 tile's image opens `bootstrap.html`. Open
  `/gallery/staff.html`: the title reads "SvelteDT stylesheet: SvelteDT examples" and the `h1` "SvelteDT stylesheet".
  - Break that turns it red: the first tile named "Staff".
  - Break that turns it red: a tile's image outside its link, beside the link.
- Reason: a visitor picks an example by its look and by the stack they use; "Staff" names the dataset, which every
  example shares.
- Layer: real browser, in Chromium, Firefox and WebKit.
- Traces: PRD-W10.

**GAL-21** The entry page MUST follow the scheme switch, its tiles showing the previews of the scheme in effect, with
no axe violation and no policy violation.
- Examples (the test runs every row; "light" and "dark" are the computed background of the page's `body`, of relative
  luminance above 0.5 or below 0.1):

  | The browser's `prefers-color-scheme`, then | The page | Each tile shows |
  |---|---|---|
  | `light`, nothing chosen | light, no axe violation | its `-light` preview |
  | `light`, "Dark" chosen | dark, no axe violation, no policy violation | its `-dark` preview |
  | `dark`, "System" (the default) | dark, no policy violation | its `-dark` preview |

  - Break that turns it red: `gallery.css` without the rule that hides the other scheme's preview (both show).
  - Break that turns it red: the dark previews shown under `prefers-color-scheme` only.
- Reason: a light picture on a dark page misrepresents the dark example, and the switch is how the owner judges both
  (GAL-11).
- Layer: real browser, in Chromium, Firefox and WebKit.
- Traces: PRD-W10, PRD-A1, PRD-S1.

**GAL-22** Each gallery page's `main` MUST be centred in a window wider than it.
- Example (the test runs every row, in a window 1600 pixels wide): on the entry page and each example page, `main` is
  narrower than the layout's width (the root element's `clientWidth`, without a scrollbar) by more than 200 pixels,
  and its left and right margins in it differ by at most one pixel.
  - Break that turns it red: `gallery.css`'s `main` without its inline margins.
- Reason: the owner's direction (#871); an example at the window's left edge leaves a wide window half empty.
- Layer: real browser, in Chromium, Firefox and WebKit.
- Traces: PRD-W10.

**GAL-23** No script of the gallery's folder MAY hold Shiki or a grammar.
- Examples (the test runs every row; a grammar is a script holding the word `scopeName`, which every TextMate grammar
  names itself by, and Shiki a script holding `ShikiError`, its error's name, both kept by minification; the canaries
  are planted in a copy of the built folder and must be found):

  | The built folder, or the canary in it | Result |
  |---|---|
  | the gallery as built | passes |
  | a file `canary.js` holding `"scopeName":"source.css"` | found: a grammar |
  | a file `canary.js` holding `name = "ShikiError"` | found: Shiki |

  Break that turns it red: a page importing `shiki` instead of a `?highlight` module.
- Reason: highlighting the source is a build step (#879); a grammar in the page would cost every visitor its size for
  a colouring that never changes. The highlighted exchange's few lines (about 0.3 kB compressed, against Shiki's
  run-time core with a JSON grammar at about 69 kB, MEASURED 2026-12-13 with Vite's minifier) are no grammar: JSON
  from `JSON.stringify` needs none (#937).
- Layer: static check (vitest, Node, over the real build folder), in `site/gallery.test.ts` beside GAL-01's.
- Traces: PRD-W10.

**GAL-24** Each highlighted tab of each example page MUST show its code in at least three token colours, each at
least 4.5:1 against the code's surface, on the surface of the scheme in effect.
- Examples (the test runs every row, on the staff page and the five styling examples, each highlighted tab, the
  staff page's "Request" and "Response" after the first answer among them; "light"
  and "dark" are the `pre`'s computed background, of relative luminance above 0.5 or below 0.1; each distinct token
  colour is compared with that background, unrounded):

  | The browser's `prefers-color-scheme`, then | The code |
  |---|---|
  | `light`, nothing chosen | light, at least three distinct token colours, each at least 4.5:1 |
  | `dark`, nothing chosen | dark, at least three distinct token colours, each at least 4.5:1 |
  | `light`, "Dark" chosen | dark, at least three distinct token colours, each at least 4.5:1 |
  | `dark`, "Light" chosen (the staff page only: the rule is the frame's) | light, the same |

  On the staff page no policy violation is logged (the styling examples' own rows hold theirs, GAL-08 and the like).
  - Break that turns it red: the tabs given `?raw` text again (one colour).
  - Break that turns it red: `code-colours.css` without its `data-scheme="dark"` rule (light code under "Dark" chosen).
  - Break that turns it red: the media rule without `:not([data-scheme="light"])` (dark code under "Light" chosen).
  - Break that turns it red: the dark theme "github-dark" (its comments 3.05:1).
- Reason: the issue's first addition (#879); a visitor reads markup faster in colour, a light block on a dark page
  breaks the scheme the visitor chose, and WCAG 1.4.3 holds for code as for any text (PRD-A1). The surface is the
  themes', not the page's, so a styling example's palette cannot move a ratio; the least are 4.55 (light) and 6.15
  (dark), both comments (MEASURED 2026-12-12 on the gallery's eight sources), so a source that brings a new token kind
  is checked where it shows.
- Layer: real browser, in Chromium, Firefox and WebKit.
- Traces: PRD-W10, PRD-A1, PRD-S1.

**GAL-25** Under forced colours the highlighted source's tokens MUST take the system's text colour.
- Example: Chromium alone, forced colours on, the staff page's "Component" tab (three distinct token colours or more
  before forced colours, else "could not check"): every token's computed colour equals the `pre`'s.
  - Break that turns it red: the tokens with `forced-color-adjust: none`.
- Reason: the forced-colours user's own palette (PRD-A1). A11Y-11's stated limits: Chromium's emulation paints;
  Firefox's flips the query only; WebKit has none.
- Layer: real browser, in Chromium.
- Traces: PRD-W10, PRD-A1.

**GAL-26** "Copy" MUST put its panel's text, exactly as written, on the clipboard and say so, or say that it could
not.
- Examples (the test runs every row, on the staff page):

  | The clipboard, then | A press on "Copy" in | The written text | The status |
  |---|---|---|---|
  | `writeText` recorded by the page (every engine) | "Component" | `StaffExample.svelte`'s text, read from disk | "Copied" |
  | the same | "Response", after the first answer | the panel's text | "Copied" |
  | the real clipboard, write and read granted (Chromium) | "Server handler" | `people.ts`'s text, read back | "Copied" |
  | `writeText` rejecting (every engine) | "Component" | none | "Copy failed: the browser refused the clipboard" |
  | `navigator.clipboard` missing (every engine) | "Component" | none | the same |
  | `writeText` recorded, a second press after "Copied" | "Component" | the text again | emptied, then "Copied" |
  | `writeText` recorded, the page clock run 3 s after "Copied" | "Component" | the text | emptied |
  | `writeText` recorded, "Component" pressed, then "Server handler" | both | both texts in turn | "Component"'s emptied, "Server handler"'s "Copied" |

  - Break that turns it red: the button copying the `pre`'s `innerHTML`.
  - Break that turns it red: a rejected write left unhandled (the status stays empty).
  - Break that turns it red: `navigator.clipboard?.writeText` (a missing clipboard reads "Copied").
  - Break that turns it red: only the pressed panel's status emptied (the first panel keeps "Copied").
- Reason: the issue's second addition (#879); a visitor takes the example's code as it runs, and is told when the
  browser refused, instead of finding an empty clipboard later. Chromium alone grants the clipboard to a test (A11Y-11's
  kind of limit); the other engines' rows record the call.
- Layer: real browser, in Chromium, Firefox and WebKit; the real clipboard in Chromium.
- Traces: PRD-W10, PRD-A1.

**GAL-27** Each example page MUST show the way back before its heading.
- Example: on each of `staff.html`, `plain.html`, `tailwind.html`, `shadcn.html`, `daisyui.html` and `bootstrap.html`
  under `/gallery/`, the `main`'s first link, which the first Tab reaches, is named "All examples", links to
  `index.html` and reads "← All examples"; its bottom is at or above the `h1`'s top, and its computed `font-weight` is
  600 or more.

  - Break that turns it red: the link left as a paragraph under the heading.
- Reason: the owner found the way back easy to miss under the heading (#937); a visitor looks for it at the top, as
  on most sites with an index of examples.
- Layer: real browser, in Chromium, Firefox and WebKit.
- Traces: PRD-W10, PRD-A1.

**GAL-28** The highlighted exchange's tokens MUST join to the tab's text and give each kind its own class.
- Examples (the test runs every row on the module's functions, which take the request's query string, or the status
  and the body as the static data mode records them; "kinds" are each token's class; the punctuation's tokens, of
  their own class, and the white space, of none, are not listed):

  | Input | Tokens, as text and kind |
  |---|---|
  | the request `order%5B0%5D%5Bdir%5D=asc&draw=1&q=a%20b%22` | an object on five lines, indented by two spaces, in that order: `"order[0][dir]"`, `"draw"` and `"q"` keys, `"asc"`, `"1"` and `"a b\""` strings |
  | the status 400 | `Status `, `400` number, and no body |
  | the status 200 and the body `{ "draw": 3, "data": [{ "name": "Aiko \"A\"", "ok": true, "x": null, "n": -1.5, "e": 1e21, "a:b": "c: d" }] }` | `Status `, `200` number, then the body indented by two spaces with `"draw"`, `"data"`, `"name"`, `"ok"`, `"x"`, `"n"`, `"e"` and `"a:b"` keys, `"Aiko \"A\""` and `"c: d"` strings, `3`, `true`, `null`, `-1.5` and `1e+21` numbers |

  In every row the tokens' texts, joined, equal the tab's text.
  - Break that turns it red: a key told from a string by a colon anywhere in it (`"c: d"` reads as a key).
- Reason: "Copy" copies the text rebuilt from the tokens (GAL-26), so a token may not drop or add a character; the
  colours must follow JSON's kinds, as the source tabs' follow their grammars.
- Layer: unit (vitest, Node), in `site/gallery/exchange.test.ts`.
- Traces: PRD-W10.

## 15. The documentation pages (SITEDOC, #924)

- "The documentation pages" are the HTML pages the gallery's build writes into the gallery folder's `docs/` folder,
  one per published document, so the deploy that publishes the gallery (REL-12) publishes them from the same release
  tag (PRD-W10). Each is a gallery page (section 14); GAL-01's and POL-04's rows take the documentation pages in the
  change that builds them ("What a statement covers").
- "The published documents" are `README.md`, `SECURITY.md`, `CONTRIBUTING.md` and every `.md` file directly in
  `docs/`, `docs/guides/` and `docs/api/`, except `docs/PRD.md`, `docs/datatables-index.md` (PRD-D8's licensed
  snapshot) and `docs/release-summary.md` (a release's input).
- "A document's page": `README.md` is `docs/index.html`; another root file `X.md` is `docs/X.html`; `docs/<p>.md` is
  `docs/<p>.html`, except that a folder's `README.md` is that folder's `index.html`.
- "The documents' root" is the folder `SDT_SITE_DOCS` names when it is set (the release preview's build), else the
  repository that holds the site; the published documents and their images are files git tracks there. "The build's
  commit" is the commit `HEAD` names in that root.
- A heading's id on a page is its anchor on GitHub, by the link check's rule (REF-04 of `spec/package.md`).
- A page path in this section's examples is a path in the gallery folder; a document's path is one in the repository.

**SITEDOC-01** Each published document MUST have one page, at its path, titled "<its first heading's text>: SvelteDT
documentation", with the document's raw HTML shown as text, its HTML comments outside code shown as nothing, its
relative images beside the pages and its images from elsewhere shown as their alt text; the build MUST fail rather
than publish a document or image that git tracks as a symbolic link, or an image that is not a PNG, JPEG, GIF, WebP or
AVIF file.
- Examples (the test runs every row over the build folder; a fixture row builds the documents of a temporary folder):

  | The document | Result |
  |---|---|
  | `README.md` | `docs/index.html`, title "SvelteDT: SvelteDT documentation" |
  | `SECURITY.md`, `CONTRIBUTING.md` | `docs/SECURITY.html`, `docs/CONTRIBUTING.html`, the first titled "Security policy: SvelteDT documentation" |
  | `docs/api/README.md` | `docs/api/index.html` |
  | `docs/guides/own-server.md`, `connect-a-server.md`, `local-rows.md`, `migrate-from-datatables.md` | each `docs/guides/<name>.html` |
  | `docs/departures.md`, `docs/styling.md` | `docs/departures.html`, `docs/styling.html` |
  | `docs/PRD.md`, `docs/release-summary.md`, `docs/datatables-index.md`, `docs/engineering/method.md` | no page |
  | fixture: a line `<!-- quick start: begin -->`, and `x <!-- note --> y` in a paragraph | nothing shown for either comment |
  | fixture: `<!-- note -->` inside a code fence | shown as written |
  | fixture: `<script>alert(1)</script>` on lines of its own | the text shown, no `script` element |
  | fixture: `x <img src=x onerror=alert(1)> y` in a paragraph | the text shown, no `img` element |
  | fixture: a first heading `A <b> & "c"` | the title's text `A <b> & "c": SvelteDT documentation` |
  | fixture: `![table](images/t.png)` and `[![badge](https://img.shields.io/x.svg)](https://example.org/)` | an `img` naming the copied `images/t.png`; the link's text "badge", no `img` |
  | fixture: a table column aligned right | its cells carry no `style` attribute |
  | fixture: `![x](../x.png)` naming a file git does not track | the build fails, naming the file |
  | fixture: `SECURITY.md` and `docs/SECURITY.md`; or images `img/a.png` and `docs/img/a.png` | the build fails, naming both |
  | fixture: an image `x.svg`, or an image `x.png` or a document `SECURITY.md` that git tracks as a symbolic link | the build fails, naming it |
  | fixture: no `README.md` | the build fails |

  - Break that turns it red: the published set built from `docs/guides/` only (README's row has no page).
  - Break that turns it red: markdown-it's `html` option on with only `html_block` escaped (the `img` row).
- Reason: PRD-W10 puts the documents on the public site beside the gallery; the strict policy forbids inline styles
  and a document's HTML is text a reader of the source sees, never markup the page runs (PRD-S1).
- Layer: static check (vitest, Node, over the real build folder and a fixture build).
- Traces: PRD-W10, PRD-S1.

**SITEDOC-02** Every link of a documentation page MUST resolve on the site or be an `http:` or `https:` link to a page
elsewhere, never to the site's own address; a link to a file on GitHub (`https://github.com/hniedner/sveltedt/blob/`
or `tree/`) MUST name the build's commit and a path that is not a published document, except the page's own link
"Source of this page" in its footer; every image MUST be a file of the gallery folder.
- Examples (the test runs every row; the canaries are planted in a copy of the built folder and must be found; the
  fixture row builds the documents of a temporary folder at the commit `<commit>`):

  | The link, or the canary | Result |
  |---|---|
  | each `a href` and `img src` of each page as built | passes |
  | `<a href="https://example.org/">` | passes (another site) |
  | `<a href="https://github.com/hniedner/sveltedt/issues/1">` | passes (a page of GitHub, not a file) |
  | `<a href="mailto:a@example.org">` | found: not a web link |
  | fixture: README's links `docs/b.md#x`, `LICENSE`, `src/`, `https://github.com/hniedner/sveltedt/blob/main/LICENSE`, `https://hniedner.github.io/sveltedt/staff.html` and `https://hniedner.github.io/sveltedt/docs/javascript:alert(1)` | `b.html#x`; GitHub `blob/<commit>/LICENSE`, `tree/<commit>/src`, `blob/<commit>/LICENSE`; `../staff.html`; `./javascript:alert(1)` |
  | fixture: `docs/guides/g.md`'s links `../b.md#x`, `/LICENSE`, `#g`, `../../src/lib/` and `../../` (only `src/lib/a.ts` tracked under `src/`) | `../b.html#x`; GitHub `blob/<commit>/LICENSE`; `#g`; GitHub `tree/<commit>/src/lib` and `tree/<commit>/` |
  | `<a href="styling.md">` | found: a Markdown file, not a page |
  | `<a href="styling.html#no-such-heading">` | found: no such id on the page |
  | `<a href="https://github.com/hniedner/sveltedt/blob/main/src/lib/index.ts">` | found: not the build's commit |
  | `<a href="https://github.com/hniedner/sveltedt/blob/<commit>/docs/styling.md">` | found: a published document on GitHub |
  | `<img src="https://img.shields.io/x.svg">` | found: an image outside the folder |
  | `<a href="https://hniedner.github.io/sveltedt/index.html">` | found: the site's own address, not relative |

  - Break that turns it red: links to `.md` files left as written (the first canary's kind, on the real pages).
- Reason: a reader follows a link to a page of the same release, or to the source at the commit the pages were built
  from, never to a file that moved since; the strict policy blocks an image from elsewhere.
- Layer: static check (vitest, Node, over the real build folder and a fixture build).
- Traces: PRD-W10, PRD-S1.

**SITEDOC-03** The entry page and the documentation pages MUST link to each other, and a documentation page MUST
show the scheme chosen in the gallery.
- Example: on the entry page, "Documentation" opens `docs/index.html`; its "Examples" opens the entry page again;
  `docs/guides/connect-a-server.html` loads its listener and its stylesheet (no failed request); after "Dark" is
  chosen on the entry page, a documentation page's root element has `data-scheme="dark"`.
  - Break that turns it red: a guide's page writing `csp-listener.js` without `../../`.
- Reason: a visitor moves between the examples and the documents of one release; a scheme chosen once holds.
- Layer: real browser, in Chromium, Firefox and WebKit.
- Traces: PRD-W10.

**SITEDOC-04** A documentation page MUST hold no serious or critical axe violation, in either scheme.
- Example (the test runs every row in a light and a dark browser, and with "Dark" chosen in the gallery under a light
  browser and "Light" under a dark one): `docs/index.html`, `docs/api/sveltedt.html` and
  `docs/guides/connect-a-server.html`.
  - Break that turns it red: the code colours of the light scheme under dark (low contrast).
- Reason: the documentation is read by everyone the table serves (PRD-A1).
- Layer: real browser, in Chromium, Firefox and WebKit.
- Traces: PRD-W10, PRD-A1.

**SITEDOC-05** A code block of a documentation page MUST show its text as written, its tokens coloured by the grammar
its fence names (`svelte`, `ts` and `typescript` alike, `css`; lower case), plain for any other fence.
- Examples (the test runs every row; "as written" is the text a browser shows after parsing the markup):

  | The fence, and its text | Result |
  |---|---|
  | `svelte`: `<script lang="ts">`, `&&`, `<`, `</script>` and `<img src=x onerror=alert(1)>` | as written, no `script` or `img` element, two or more token classes, each in the stylesheet |
  | `ts`: `"<b>"` and `&amp;` | the same |
  | `typescript`: `Array<string>` | the same |
  | `css`: `content: "</style>"` | the same |
  | `sh`, `markdown`, none or `constructor`: `echo "<b>x</b>" &lt; && cat <a.md`, `</code></pre><img src=x>` | as written, no `b` or `img` element, no token class, no stylesheet |
  | one text (a `<style>` element and a TypeScript line) under `svelte`, `ts`, `typescript` and `css` | the same markup under `ts` and `typescript`, three different ones under `svelte`, `ts` and `css` |

  - Break that turns it red: a token's text not escaped (markdown-it inserts a highlighter's markup as it is).
  - Break that turns it red: `ts` mapped to the CSS grammar (the last row).
- Reason: 11 of the documents' fences are Svelte components opening with `<script>`; a page that ran one would break
  the strict policy and show a reader the wrong code (PRD-S1, PRD-W10).
- Layer: unit (vitest, jsdom).
- Traces: PRD-W10, PRD-S1.

## Trace

### Statement -> PRD

| Statement | PRD ids |
|---|---|
| SRV-01 | PRD-W5 |
| SRV-02 | PRD-W4 |
| SRV-03 | PRD-W5 |
| SRV-04 | PRD-W5 |
| SRV-05 | PRD-W9 |
| SRV-06 | PRD-W9 |
| SRV-07 | PRD-W9 |
| IMP-01 | PRD-W1 |
| LIST-01 | PRD-W5 |
| LIST-02 | PRD-W5 |
| LIST-03 | PRD-W5 |
| LIST-04 | PRD-W5 |
| LIST-05 | PRD-W5 |
| POL-01 | PRD-W4, PRD-S1 |
| POL-02 | PRD-W4, PRD-S1 |
| POL-03 | PRD-W4 |
| POL-04 | PRD-S1, PRD-W4 |
| POL-05 | PRD-S1, PRD-W4 |
| POL-06 | PRD-S6, PRD-S1 |
| VIEW-01 | PRD-W7, PRD-T4 |
| VIEW-02 | PRD-W7 |
| VIEW-03 | PRD-W7 |
| VIEW-04 | PRD-W7, PRD-S1, PRD-W4 |
| VIEW-05 | PRD-W7 |
| VIEW-06 | PRD-W7 |
| FULL-01 | PRD-W6 |
| FULL-02 | PRD-W6 |
| FULL-03 | PRD-W7, PRD-W6 |
| FULL-04 | PRD-W6 |
| FULL-05 | PRD-W6 |
| FULL-06 | PRD-W6, PRD-S1, PRD-W4 |
| FULL-07 | PRD-W6, PRD-S1 |
| FULL-08 | PRD-W7, PRD-W6 |
| FULL-09 | PRD-W7, PRD-W6 |
| FULL-10 | PRD-W6 |
| FULL-11 | PRD-W6 |
| FULL-12 | PRD-W6 |
| FULL-13 | PRD-W6 |
| FULL-14 | PRD-W6 |
| FULL-15 | PRD-W6, PRD-S1 |
| FULL-16 | PRD-W6 |
| API-01 | PRD-W2 |
| API-02 | PRD-W2 |
| API-03 | PRD-W2 |
| API-04 | PRD-W2 |
| API-05 | PRD-W4 |
| API-06 | PRD-W2, PRD-W3 |
| API-07 | PRD-W2 |
| API-08 | PRD-W2 |
| API-09 | PRD-W2 |
| API-10 | PRD-W2, PRD-W4 |
| CPAGE-01 | PRD-B20 |
| CPAGE-02 | PRD-B20, PRD-B9 |
| CPAGE-03 | PRD-S1, PRD-W4 |
| CPAGE-04 | PRD-B20, PRD-B4 |
| CPAGE-05 | PRD-B20, PRD-B9 |
| CPAGE-06 | PRD-B20 |
| PANEL-01 | PRD-B31, PRD-D4 |
| PANEL-02 | PRD-B31, PRD-D4 |
| NEW-01 | PRD-S7 |
| NEW-02 | PRD-S7 |
| NEW-03 | PRD-S7, PRD-S1 |
| PREV-01 | PRD-S7 |
| PREV-02 | PRD-S7 |
| SWEEP-01 | PRD-S7, PRD-S1 |
| LPAGE-01 | PRD-B21 |
| LPAGE-02 | PRD-B21 |
| LPAGE-03 | PRD-B21 |
| LPAGE-04 | PRD-B21 |
| LPAGE-05 | PRD-S1, PRD-W4 |
| LPAGE-06 | PRD-T8, PRD-S7 |
| LPAGE-07 | PRD-B10, PRD-S7 |
| LPAGE-08 | PRD-B9, PRD-B21 |
| EXPAGE-01 | PRD-T17, PRD-T4 |
| EXPAGE-02 | PRD-A1, PRD-T17 |
| DATA-01 | PRD-W3 |
| DATA-02 | PRD-W3, PRD-P4 |
| DATA-03 | PRD-W3 |
| DATA-04 | PRD-W3, PRD-W11 |
| DATA-05 | PRD-W3 |
| DATA-06 | PRD-W3 |
| DATA-07 | PRD-W3 |
| GAL-01 | PRD-W10, PRD-S1 |
| GAL-02 | PRD-W10, PRD-W3 |
| GAL-03 | PRD-W10 |
| GAL-04 | PRD-W10 |
| GAL-05 | PRD-W10, PRD-A1 |
| GAL-06 | PRD-W10, PRD-A1 |
| GAL-07 | PRD-W10 |
| GAL-08 | PRD-W10, PRD-A1, PRD-S1 |
| GAL-09 | PRD-W10 |
| GAL-10 | PRD-W10, PRD-K3 |
| GAL-11 | PRD-W10, PRD-A1, PRD-S1 |
| GAL-12 | PRD-W10, PRD-A1, PRD-S1 |
| GAL-13 | PRD-W10 |
| GAL-14 | PRD-W10, PRD-A1, PRD-S1 |
| GAL-15 | PRD-W10 |
| GAL-16 | PRD-W10, PRD-A1, PRD-S1 |
| GAL-17 | PRD-W10 |
| GAL-18 | PRD-W10, PRD-A1, PRD-S1 |
| GAL-19 | PRD-W10 |
| GAL-20 | PRD-W10 |
| GAL-21 | PRD-W10, PRD-A1, PRD-S1 |
| GAL-22 | PRD-W10 |
| GAL-23 | PRD-W10 |
| GAL-24 | PRD-W10, PRD-A1, PRD-S1 |
| GAL-25 | PRD-W10, PRD-A1 |
| GAL-26 | PRD-W10, PRD-A1 |
| GAL-27 | PRD-W10, PRD-A1 |
| GAL-28 | PRD-W10 |
| SITEDOC-01 | PRD-W10, PRD-S1 |
| SITEDOC-02 | PRD-W10, PRD-S1 |
| SITEDOC-03 | PRD-W10 |
| SITEDOC-04 | PRD-W10, PRD-A1 |
| SITEDOC-05 | PRD-W10, PRD-S1 |

### PRD must -> statements

| PRD id | Statements | Coverage |
|---|---|---|
| PRD-W1 | IMP-01 | in full for static imports and exports; a dynamic `import()`, a CSS `@import` and a bundler alias are IMP-01's stated limits, held by review |
| PRD-W4 | SRV-02, POL-01, POL-02, POL-03, POL-04, POL-05, VIEW-04, FULL-06, API-05, API-10, CPAGE-03, LPAGE-05 | in part: SRV-02 binds every response, the JSON endpoint's included, but its examples show page paths only; API-05 and API-10 prove the header on the routes' responses |
| PRD-W10 | GAL-01, GAL-02, GAL-03, GAL-04, GAL-05, GAL-06, GAL-07, GAL-08, GAL-09, GAL-10, GAL-11, GAL-12, GAL-13, GAL-14, GAL-15, GAL-16, GAL-17, GAL-18, GAL-19, GAL-20, GAL-21, GAL-22, GAL-23, GAL-24, GAL-25, GAL-26, GAL-27, GAL-28, SITEDOC-01, SITEDOC-02, SITEDOC-03, SITEDOC-04, SITEDOC-05 | in part: the gallery's build, its policy as a meta element, its relative URLs, the static data mode, the staff example with its four tabs, the five styling examples (plain CSS, Tailwind 4, shadcn-svelte, daisyUI, Bootstrap 5.3), the scheme switch, the entry page with its previews, the highlighted source and exchange, "Copy", the way back and the documentation pages; the deploy is `spec/release.md`'s REL-12 |
| PRD-W5 | SRV-01, SRV-03, SRV-04, LIST-01, LIST-02, LIST-03, LIST-04, LIST-05 | in part: sort by more than one column, both filter kinds, clear and reset and the fixed 48 px app bar come with later parts |
| PRD-S1 | POL-01, POL-02, POL-04, POL-05, POL-06, VIEW-04, FULL-06, FULL-07, FULL-15, CPAGE-03, NEW-03, SWEEP-01, LPAGE-05, GAL-01, GAL-08, GAL-11, GAL-12, GAL-14, GAL-16, GAL-18, GAL-21, GAL-24, SITEDOC-01, SITEDOC-02, SITEDOC-05 | in part: the client-rendered half, on every HTML page of the site's build; the server-rendered half is `spec/package.md`'s (CON-07, CON-57) |
| PRD-S6 | POL-06 | in part: on the site's client-rendered pages, two pages and POL-05's two steps by test, every other page of POL-04 measured once; the consumer apps under Trusted Types are `spec/package.md`'s (CON-57) |
| PRD-S7 | NEW-01, NEW-02, NEW-03, PREV-01, PREV-02, SWEEP-01, LPAGE-06, LPAGE-07 | in part: the preview and its "New in this release" page; the workflow's statements are in `spec/release.md`, and the owner's acceptance is his step |
| PRD-W6 | FULL-01, FULL-02, FULL-03, FULL-04, FULL-05, FULL-06, FULL-07, FULL-08, FULL-09, FULL-10, FULL-11, FULL-12, FULL-13, FULL-14, FULL-15, FULL-16 | in full: the table that `spec/table.md` sections 16 and 18 run on, with its loading and stopped states by URL (FULL-07), its Shift range, its row and cell class rules and its footer row (FULL-10 to FULL-12), its `criteria` and actions snippets (FULL-13, FULL-14), its cell link and menu (FULL-15) and its sticky header by URL (FULL-16) |
| PRD-W7 | VIEW-01, VIEW-02, VIEW-03, VIEW-04, VIEW-05, VIEW-06, FULL-03, FULL-08, FULL-09 | in part: the token set, the density, the variants, `dir=rtl` and the spacing view; the planted slowdowns and two tables on one page come with the parts that need them |
| PRD-T4 | VIEW-01, EXPAGE-01 | in part: the site ships the set; its values and pairs are `spec/table.md`'s THEME-17, THEME-33 and THEME-34 |
| PRD-W2 | API-01, API-02, API-03, API-04, API-05, API-06, API-07, API-08, API-09, API-10 | in part: the orders route answers the first part of the endpoint, with paging, one ordering column, a refusal of malformed requests and a fixed list; the people route adds multi-column sort and the global search over PRD-W3's rows (#596); column filters and the test-mode switches come with later parts; both order and page with PRD-B21's query function, as PRD 5.3 asks |
| PRD-B20 | CPAGE-01, CPAGE-02, CPAGE-04, CPAGE-05, CPAGE-06 | in part: the connection page shows the helper loading, paging, sorting, changing the page size of a fixed list through the route and recovering from a failed load; filters on that page come with the helper's later parts |
| PRD-W9 | SRV-05, SRV-06, SRV-07 | in part, enabling only: SRV-05 to SRV-07 give the real-browser runs one known address; none of W9's own text (the runs, the three engines, CI, the consumer project's journeys, P2) is proven until a statement proves it |
| PRD-B31 | PANEL-01, PANEL-02 | in part: the panels page shows an application's toggle and panel; the slot itself is spec/table.md's EXP-04 to EXP-06 |
| PRD-B21 | LPAGE-01, LPAGE-02, LPAGE-03, LPAGE-04 | in part: the local page shows the wrapper sorting, searching, filtering and paging the site's items; the source's own statements are `spec/local.md`'s |
| PRD-T8 | LPAGE-06 | in part: the local page shows one rule of each hook; the hooks' own statements are `spec/table.md`'s (section 17) |
| PRD-B10 | LPAGE-07 | in part: the local page shows the chooser hiding and showing a column; the columns' own statements are `spec/table.md`'s (section 12) |
| PRD-A1 | EXPAGE-02, GAL-05, GAL-06, GAL-08, GAL-11, GAL-12, GAL-14, GAL-16, GAL-18, GAL-21, GAL-24, GAL-25, GAL-26, GAL-27, SITEDOC-04 | in part: the example page, the gallery's pages and the documentation pages hold no axe violation, the styling examples in both schemes with their token pairs at their ratios, the highlighted source's tokens at 4.5:1 in both schemes and under forced colours, and the gallery's tabs follow the tabs pattern; the criteria's own statements are `spec/table.md`'s |
| PRD-T17 | EXPAGE-01, EXPAGE-02 | in part: the page the README's image is taken from shows the finished look with the stylesheet and the example token set; the look's own statements are `spec/table.md`'s |
| PRD-D4 | PANEL-01, PANEL-02 | in part: the guide `docs/guides/panels.md` links the panels page's source; quoting the source waits for a check that holds a quote to its file |
| PRD-K3 | GAL-10 | in part: the plain CSS example names only the public classes; the public surface itself is `spec/table.md`'s and `spec/package.md`'s |
| PRD-W3 | DATA-01, DATA-02, DATA-03, DATA-04, DATA-05, DATA-06, DATA-07, API-06, GAL-02 | in part: the generator, its rows and the synthetic-shape check; the people route builds the rows at the server's start and pages past page 50 at 1000 rows (API-06); the gallery builds them in the browser (GAL-02) |

PRD musts of the site left to later parts: PRD-W2 (in part), PRD-W3 (in part, see above), PRD-W7 (in part, see
above), PRD-W8, PRD-W9 (all of its own text; SRV-05 to SRV-07 only enable it), PRD-W10 (in part, see
above).
