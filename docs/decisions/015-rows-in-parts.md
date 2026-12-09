# 015: Adding a large page's rows in parts (PRD-P1, PRD-P6)

How the table adds more than 250 new rows: the part sizes, the wait between parts, and how a server-rendered table is
told apart from a browser mount (#604; statements ROWS-01 to ROWS-06 of `spec/table.md`, section 19). Figures were
measured on 2026-12-07 by a probe that was never merged: the site's `table.html?cols=15` with 1000 rows and the shipped
stylesheet, at 1280 by 720 CSS px, on the maintainer's Mac, in Playwright 1.65.2's Chromium 159.0.8154.6, Firefox 159.0
and WebKit 27.2; three runs per cell, five for the final mechanism. Frames were read in a `ResizeObserver` on the body,
which runs after layout and before paint. Sources were fetched the same day; each is marked.

- **Need:** PRD-P1 (every given row renders, up to 1000, no virtualisation) and PRD-P6 (more than 250 new rows come in
  parts on a page rendered in the browser; the first part shows before the rest; 250 or fewer at once; a page
  rendered on the server holds all its rows). PRD-P6 leaves the part size and the scheduling to a probe.
- **Constraints:** no dependency; no virtualisation (find-in-page and table navigation need the rows); the rows keep
  their elements (PRD-B1, RND-15); a hidden page must still finish; hydration must not drop rows the server rendered.
- **Practice (FETCHED 2026-12-07):**
  - web.dev, "Optimize long tasks": "Any task that takes longer than 50 milliseconds is a long task"; with
    `setTimeout` the continuation "gets added to the end of the queue", and between tasks "layout and paint can run";
    `scheduler.yield()` "is not yet supported in all browsers, so a fallback is needed" (Safari has none).
  - The HTML standard, event loop processing model: "update the rendering" removes every document whose "visibility
    state is 'hidden'", so a hidden page gets no frame and no `requestAnimationFrame` callback.
  - DataTables' `deferRender` (default `true` in DataTables 2) creates "the nodes (rows and cells in the table body)
    only when they are needed for a draw", with paging on. A different mechanism: it skips rows a page does not show,
    where this table shows every row of its page (PRD-P1).
  - The owner's earlier tables (the spike table and ontoprism) have no progressive population (searched 2026-12-07).

## Scheduling: how a part waits for the next

| Candidate                                          | Measured                                                                                         | Result                  |
| -------------------------------------------------- | ------------------------------------------------------------------------------------------------ | ----------------------- |
| (i) `setTimeout(0)`                                | Chromium and WebKit never painted the first part alone: their first frame held 200 to 750 rows   | rejected                |
| (ii) `requestAnimationFrame`, then `setTimeout(0)` | the first part alone in every run, all three engines                                             | stalls in a hidden page |
| (iii) `scheduler.yield()`                          | Chromium (4x throttle) continued before any frame: first frame 350 to 600 rows; absent in WebKit | rejected                |
| (iv) (ii) raced with a 100 ms timer                | as (ii); the timer never won in a visible page                                                   | **chosen**              |

(iv) runs the next part after the frame that painted the last one, so each part is painted alone; a hidden page has no
frames (the standard, above), and the 100 ms timer finishes it there. The timer starts once the part is written (a
microtask after Svelte's update), so a part whose own render takes 100 ms or more on a slow device does not let the
timer overtake the frame, which would be candidate (i) again (review of #604). Browsers slow timers in a hidden page
further, so there a part may take a second or more. It costs about 10 B gzip over (ii).

## Part size

Unthrottled (PRD-P2's conditions), medians over the engines: part 100: first frame 24 to 39 ms, all rows 190 to
223 ms; part 200: 37 to 54 and 157 to 189 ms; part 250: 41 to 59 and 148 to 180 ms; all at once: 115 to 164 ms, with
a 70 to 73 ms long task in Chromium. No part of 250 or fewer gave a long task unthrottled.

At 4x CPU throttle (Chromium) no part size kept every task under 50 ms: each part's task grows with the rows already
drawn (part 50: 51 to 64 ms; part 100: 50 to 78 ms; part 250: 61 to 98 ms), so the cost is the table's layout of
every drawn row, not the part. **Chosen: 250**, the same number as PRD-P6's threshold: the fewest parts (four for
1000 rows), the earliest end, no long task unthrottled, a first frame at about a third of all at once. Since #709 the
first part is 100 and the later parts stay 250 (below), so 1000 rows come in five parts. The final mechanism, five runs per engine, mount and swap: the frames held exactly 250, 500, 750 and
1000 rows; all rows in 151 to 183 ms unthrottled, 497 to 518 ms at 4x in Chromium, longest task 110 ms.

## The first part made smaller (#709, 2026-12-08)

PRD-P2's first measurement on CI (pull request #707: GitHub's standard Linux runner, Playwright 1.65.2's Chromium 159,
the reference page of 1000 rows by 15 columns with selection) put the page swap's median at 198 ms, a budget of 300 ms
over its 200 ms target. A profile of the swap's first frame on the maintainer's Mac (62.5 ms) gave the script 36.5 ms,
about 60 % of it creating the 250 new rows and 40 % removing the 1000 old ones, and layout, paint and layerize most of
the rest; removing the old rows in one step (a new body for a list that keeps no drawn row) saved nothing measurable,
as the cost is the subtree, not the number of removals (MEASURED; #709). So the first part is now 100 rows and the
later parts stay 250; PRD-P6's threshold stays 250. Measured on the Mac, page swap 1000 to 1000 new ids, 30 runs each,
medians in ms, the first part confirmed in each run:

| Parts                  | First frame | All 1000 rows | First frame, 4x throttle | All rows, 4x throttle |
| ---------------------- | ----------- | ------------- | ------------------------ | --------------------- |
| 250 each (until now)   | 62.4        | 197.2         | 252.0                    | 819.7                 |
| 100, then 250 (chosen) | 39.3        | 213.5         | 165.4                    | 858.5                 |
| 100 each               | 40.0        | 264.3         | 164.6                    | 1088.3                |

The two with a first part of 100 have the same first frame; parts of 100 throughout take a quarter longer to draw all
the rows, since each part costs more with every row already drawn (above), so the later parts stay 250. Against
250 each, all the rows take 5 to 8 % longer, published here and in the release summary, not budgeted. 1000 rows now
come in five parts, not four: an application that waits for every row waits for one more frame. The TIME-01 test's
own runs on the Mac (30 each, medians) gave the first frame of a mount 27.0 ms with the first part of 100 against 44.0
and 44.7 ms in two runs with parts of 250, and of a page swap 50.2 against 66.4 and 68.8 ms: the swap fell by a quarter
there and by a third in the probe above (INFERRED: the test's harness does more work inside the frame).

## A page rendered on the server

Svelte's keyed each block removes, on hydration, a server row the client's first render lacks, without a warning
(read in Svelte's source). So the client's first render after a server render must list every row. The table's root
element carries an id made from `$props.id()` with the suffix `-table`, which is the same after hydration (ID-03);
when the script finds that element already in the document, the HTML came from the server and every row stays. A
later mount in the browser, a remount and a client-only render get a new id and come in parts. The suffix keeps the
root's id apart from the bare ids Svelte gives (`c1`, `s1`), which an application's own markup may also use. Limits:
a server-rendered table inside a shadow root, or hydrated into an element not yet in the document, is not found from
`document`, and re-adds its rows after the first part on hydration; an application element that carries the root's
id makes a browser mount draw its rows at once.

## Consequences

- An application or test that reads every row right after a large page renders must wait for the parts (a frame per
  part, or a timer of 100 ms or more in a hidden page); the release summary and the API docs say how.
- The rows drawn are a derived value keyed by the given list: a list the table's pre-effect has not seen yet gets
  its first part from the derived itself, as the effect then writes it. So the first part does not depend on the order
  in which Svelte runs the effect and the blocks; under the `experimental.async` compile option blocks update first
  (#688, measured: before, a change to 600 new rows drew all 600 and removed 350 again in the same update). The
  simulated-DOM rows of ROWS-03 to ROWS-09 run in both compiles.
- Where new rows land between rows already drawn, those rows may change while parts are added: the stripe counts
  drawn rows, so it flips; an open detail row's id follows its place. Columns of automatic width may widen as parts
  land.
- Size (MEASURED with `scripts/check-size.ts` on the probe): +268 B gzip on the probe, 0 B on the stylesheet.
