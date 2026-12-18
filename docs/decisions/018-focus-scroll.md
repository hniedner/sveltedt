# 018: The component scrolls a focused control clear of the sticky parts (PRD-A1, PRD-B14)

How the table keeps a control that receives keyboard focus from being hidden under the application's bar, the stuck
header or a sticky column (WCAG 2.4.11; #704; statement STK-08 of `spec/table.md`, section 14). Figures were measured on
2026-12-08 by probes that were never merged: plain pages with a 48 px fixed bar, a stuck header, two sticky columns and
30 columns, at 1280 by 800 CSS px, in Playwright 1.65's Chromium, Firefox and WebKit on the maintainer's Mac. Sources
were fetched the same day; each is marked.

- **Need:** PRD-A1 (WCAG 2.2 AA), PRD-B14 and PRD section 5.1: with design D the document scrolls under the stuck
  header and the sticky columns, so a control can come to rest under them.
- **Constraints:** the component styles nothing outside itself and nothing the application puts in a cell (PRD-B19);
  no listener on `window` or `document` (FOOT-02); a strict content-security policy (styles through the CSSOM only).
- **Practice (FETCHED 2026-12-08):**
  - WCAG technique C43 gives `scroll-padding` on the scroll container (its example sets it on `html`). The scroller here
    is the application's document, which the component must not style.
  - DataTables KeyTable (`js/KeyTable.ts`, master) scrolls the focused cell into view itself, on the window and on the
    table's scroll container, by comparing the cell's offset with the scroller's edges; it checks the top before the
    bottom and corrects the bottom only for a cell smaller than the view. It does not take FixedHeader or FixedColumns
    into account.

## Why not `scroll-margin`

PRD 5.1 first chose `scroll-margin` on the component's focusable elements. Measured: on Tab, all three engines honour
its block-start side, but Chromium and WebKit ignore its inline-start side (Firefox honours it); `scrollIntoView` with
`nearest` honours both. A remedy was needed for the inline axis anyway, and a rule that sets `scroll-margin` on what the
application renders in a cell would style its elements. So one remedy serves both axes, and no `scroll-margin` is set on
what the focus scroll moves to; the region alone has one, 3 px, for its own focus ring (THEME-71, added later).

## The remedy

A `focusin` handler on the component's root waits one animation frame, then measures and scrolls once:

- **Timing.** `focusin` fires before the browser's own focus scroll (the HTML focusing steps run the events first), so
  boxes read in the handler are stale. Measured: one frame later the browser's scroll has happened in all three
  engines, for Tab, Shift+Tab and `focus()`, and no later scroll of the browser undoes the correction.
- **Which focus.** Only focus that matches `:focus-visible`: a mouse click on a half-covered link or button does not
  move the page. A click into a text field does match it and is cleared, as the caret would sit under a sticky column.
  A control focused by the mouse that gains its ring on a later key gets no focus event; it was clickable, so 2.4.11
  holds.
- **The band.** The room a control must lie in: below the bar (`stickyTop`, with `stickyHeader`) and, for a control in
  a body or footer row while the header is stuck, below the header row; past the inline-end side of the last sticky
  cell of the control's own row; inside the viewport (or the region, which scrolls sideways without `stickyHeader`).
  Where the control is larger than the band its start sides win, as KeyTable's top-before-bottom order does.
- **The far side.** With `scroll-behavior: smooth` the frame comes before the animation has moved, and an instant
  `scrollBy` on one axis ended the other axis's animation short: measured, a link Tab reached ended below the viewport
  (Chromium in both runs, WebKit in one of two). Bringing the far side into the band too fixed it in all three engines,
  so a smooth-scrolling document needs nothing from the application.
- **Exemptions.** The `table` element and the region of any SvelteDT table (the focus hand-offs of A11Y-28, A11Y-30
  and FILT-50 take focus without scrolling, or where the browser scrolls, and match `:focus-visible` after a key press:
  measured, the page jumped from 1200 to 273 px without this). `focusin` bubbles, so a table nested in a detail row
  reaches the outer table's handler too, which must leave the nested one's hand-offs alone as well. A control inside a
  sticky cell on the inline axis, and inside the header row for the header (the bar still counts); a control in a row
  with no sticky cell on the inline axis (a detail row's or the message row's cell is under no sticky cell); a control
  inside a popover or a modal dialog that does not hold the table (the top layer is above the bar and the table). A
  layer that holds the table is not exempt: its sticky columns still cover its controls. A control of a nested table
  reaches both handlers: the outer one judges it by the outer table's row that holds it, the detail row.

## Limits

An element the application positions with `position: fixed` inside a cell is not exempt: its box does not move with the
scroll, so the remedy scrolls once for nothing. A control larger than the band keeps its start sides clear and its far
sides cut off. A table with `stickyHeader` inside a modal dialog that scrolls (its header cannot stick there, and
STK-10's warning names the dialog) has the window scrolled, not the dialog, so a control under its sticky columns is
not uncovered.
