import { untrack } from "svelte";

// A value the markup reads one step behind the props, so focus can leave an element before the change removes it
// (A11Y-28, A11Y-30, CHILD-13; #616), and so the table can find focus inside a row before the row moves (A11Y-51).
// `given` reads the value from the props; `before(next)` runs with the elements of the old value still in the
// document, then `current` becomes `next`. Each flush ends with `current` equal to `given()`, and no paint falls
// between: the write below makes the blocks that read `current` update in the same flush (measured with Svelte 5.59.2
// in both compiles, also while a template `await` holds the batch).
//
// Why a copy and not a pre-effect alone: in Svelte's default compile an `$effect.pre` of a props flush runs before the
// DOM update, but under `experimental.async` block effects ({#if}, {#each}) run first (svelte.dev/docs/svelte/
// await-expressions, "Breaking changes"), so the element would be gone before focus moved. A block that reads
// `current` cannot update before this effect has run. The docs advise against writing state in an effect, since it can
// update a block that should no longer exist; here the write is the point, and a table unmounted in the same flush
// leaves it unread (measured: no error, no warning).
//
// The markup reads `current`, which depends on `given()` too: in the default compile a write during a flush reaches only
// the blocks the flush still visits, those a change before it had marked; the others would update after the `$effect`s,
// so an effect that places what they draw would see the old elements (STK-05's rows in sticky-columns.spec.ts, Svelte
// 5.61.1). An `$effect` reads `drawn`, the same value written by an effect, so once more after the blocks: under
// `experimental.async` it else ran before they had drawn the new value, and new rows got no sticky offset.
//
// Built only while a component initialises (its effect needs that context). `current` starts at `given()`, so the
// server and hydration render the props as given.
export interface HandedOver<T> {
  readonly current: T;
  readonly drawn: T;
}
export function handOver<T>(
  given: () => T,
  before: (next: T) => void,
): HandedOver<T> {
  const next = $derived(given());
  let current = $state.raw(untrack(() => next));
  let drawn = $state.raw(untrack(() => next));
  $effect.pre(() => {
    void next;
    untrack(() => {
      before(next);
      current = next;
    });
  });
  $effect(() => {
    drawn = current;
  });
  return {
    get current() {
      void next;
      return current;
    },
    get drawn() {
      return drawn;
    },
  };
}

// The table's rows, handed over with what the body's blocks call with a row: under experimental.async those blocks run
// before the hand-over, so read from the props these would be called with the rows drawn before (RND-05).
//
// A row or a header cell that moves is taken out of the document and put back, which drops focus inside it to the page
// body (A11Y-51). So the element that holds focus in the table is found before the move: the active element of the
// table's document or shadow root, which stays while the window has lost system focus, where :focus matches nothing.
// Once the rows are drawn, focus goes back to that element, its row, the row in its place or the table (#1828, see
// `refocus`), unless it has gone elsewhere in the meantime, as for a moved column's button (COL-11). Every change of the
// rows finds it anew
export function handOverRows<T>(
  given: () => T,
  table: () => HTMLTableElement | null | undefined,
  take: (row?: HTMLElement) => void,
): HandedOver<T> {
  let held: (() => void) | undefined;
  // Rows that change again before focus is given back find it on the page body, so what held it is kept until then
  const shown = handOver(given, () => {
    const element = table();
    if (!element) return;
    const active = focusIn(element);
    if (active) held = refocus(element, active, take);
  });
  $effect(() => {
    void shown.drawn;
    untrack(() => {
      const back = held;
      held = undefined;
      // Its mutant is killed only in the unit run compiled with experimental.async (focus-handoff.test.ts, an
      // application effect that moves focus), which Stryker does not run
      // Stryker disable next-line ConditionalExpression: see above
      if (back && nowhere(table())) back();
    });
  });
  return shown;
}

// Focus is on the page body, or on nothing; for the page around a frame also on that frame, itself in a shadow root or not
const isIdle = ({ activeElement, body }: Document, frame?: Element): boolean =>
  activeElement === null ||
  activeElement === body ||
  (frame !== undefined &&
    (frame.getRootNode() as Document).activeElement === frame);

// The user may be typing in a page around the frame the table is in, which the frame's own document does not tell
function isIdleAround(at: Document): boolean {
  const frame = at.defaultView?.frameElement;
  if (!frame) return true;
  const around = frame.ownerDocument;
  return isIdle(around, frame) && isIdleAround(around);
}
export function nowhere(table?: HTMLElement | null): boolean {
  const at = table?.ownerDocument ?? document;
  return isIdle(at) && isIdleAround(at);
}

// What holds focus inside the table, itself not included
function focusIn(table: HTMLTableElement): HTMLElement | null {
  const { activeElement } = table.getRootNode() as Document | ShadowRoot;
  return activeElement !== table && table.contains(activeElement)
    ? (activeElement as HTMLElement | null)
    : null;
}

// The data rows, without the rows of open details
const dataRows = (table: HTMLTableElement): HTMLElement[] => [
  ...table.querySelectorAll<HTMLElement>(":scope > tbody > .sdt-row"),
];

const inPlace = (rows: HTMLElement[], at: number): HTMLElement | undefined =>
  rows[at] ?? rows.at(-1);

// Gives focus back once the table is drawn anew. Where it was in a row or its open details: to the control while it is
// there, else to the row, else to the one now in its place, or the last one. The row itself, never another control in
// it: typing, or a held Enter on "Delete", would go on in another record. From anywhere else in the table (a header
// control whose cell moves or goes, an open filter dialog, which the browser closes as its cell moves), or with no row
// left, to the table. A row that took focus takes it again as it moves: its tabindex went with the blur Chromium sends
function refocus(
  table: HTMLTableElement,
  active: HTMLElement,
  take: (row?: HTMLElement) => void,
): () => void {
  const rows = dataRows(table);
  // Focus was in the row, or in its details, which follow it. The last match: without details the next sibling is the next data
  // row, so the row before the focused one matches too
  const at = rows.findLastIndex(
    (row) => row.contains(active) || row.nextElementSibling?.contains(active),
  );
  // A grip has focus only from the mouse that drags it, whose user has no use for the table's
  if (at < 0) return () => active.matches(".sdt-grip") || take();
  const row = rows[at];
  return () => {
    if (active !== row && active.isConnected) active.focus();
    if (nowhere(table))
      take(row.isConnected ? row : inPlace(dataRows(table), at));
  };
}
