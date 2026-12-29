import { columnOfCell } from "./cells.js";
import { scrollStep, type Band } from "./drag.js";
import { innerBox, viewport } from "./sticky.js";
import { nextFrame } from "./widths.js";

// What a header grip's drag reads of its table: the table and its region (a grip shows only with both), whether the
// document scrolls the table (`flow`, STK-09), the sticky columns' ids, the columns' ids in their order, and the move
// a release emits (COL-14)
export interface ColumnDragHost {
  readonly table: () => HTMLTableElement | null;
  readonly region: () => HTMLDivElement | null;
  readonly flow: () => boolean;
  readonly pinned: () => readonly string[];
  readonly orderIds: () => readonly string[];
  readonly move: (id: string, to: number) => void;
}

// The header grips' drag of a column, one per table (COL-14, COL-39, COL-47). Built only while a component
// initialises (its effect needs that context). `current` and `scrolled` are read by the table's markup and its drop
// line, so they are state
export class ColumnDrag {
  // The column whose grip holds a drag, one at a time, so a second pointer cannot start another (COL-14), and the
  // column a release would place it at, for the marks (COL-39)
  current = $state<{ id: string; over: string | null } | null>(null);
  // A scroll of the region, counted: the table's drop line is placed again, as one held at the sticky columns' end
  // does not scroll with the cells
  scrolled = $state(0);
  // The drag's last point, from its press on, read again when the region scrolls under a still pointer. Read only
  // during a drag, and a drag's start sets it first
  // Stryker disable next-line ObjectLiteral: equivalent, see above
  #last = { x: 0, y: 0 };
  // The auto-scroll of a drag held at an inline edge (COL-47): one frame loop while the pointer is in a zone, which
  // arms once the pointer has been outside the zones since the press, so a grip grabbed near an edge does not run off.
  // The scroller is the region, or the document in flow (STK-09), whose scroll the region's onscroll does not see, so
  // the loop follows it itself. `entered` is the frame time the pointer came into the zone (the ramp), `carry` the
  // fraction of a pixel not yet scrolled
  // Equivalent as true: grip.start sets `armed` before anything reads it
  // Stryker disable next-line BooleanLiteral: see above
  #armed = false;
  // Cancels the frame the loop waits for, null while it waits for none
  #cancelFrame: (() => void) | null = null;
  #entered: number | null = null;
  #previous = 0;
  #carry = 0;
  readonly #host: ColumnDragHost;

  constructor(host: ColumnDragHost) {
    this.#host = host;
    // Equivalent: the loop runs only during a drag, and a table that goes takes the dragged grip with it, whose
    // pointerDrag cleanup cancels the drag, which stops the loop; this cleanup stays as the loop's own guard
    // Stryker disable next-line ArrowFunction: see above
    $effect(() => () => this.#cancelFrame?.());
  }

  // What the header cells' grips report: a press, a move and a release at a point, and a drag ended with no drop
  // (Escape, a cancelled pointer, the grip gone). A release over another column moves the dragged one to its place
  // (COL-14); a move marks that column, as the release would place it (COL-39)
  readonly grip = {
    start: (id: string, x: number, y: number): boolean => {
      if (this.current !== null) return false;
      this.current = { id, over: null };
      this.#last = { x, y };
      // A press outside the zones arms them at once, so a flick whose first move lands in one scrolls
      this.#armed = !this.#inZone();
      return true;
    },
    move: (x: number, y: number): void => {
      // Made false, the mutant is unreachable: a grip's pointerDrag moves only after its start returned true, `follow`
      // only during a drag, and a drop or cancel ends both the drag and the grip's pointer
      // Stryker disable next-line ConditionalExpression: see above
      if (this.current === null) return;
      this.#last = { x, y };
      // Over the dragged column itself, its own mark shows and no landing mark (markOf)
      this.current.over = this.#columnAt(x, y);
      this.#armScroll();
    },
    drop: (id: string, x: number, y: number): void => {
      this.#stopScroll();
      this.current = null;
      const target = this.#columnAt(x, y);
      if (target !== null && target !== id)
        this.#host.move(id, this.#host.orderIds().indexOf(target));
    },
    cancel: (): void => {
      this.#stopScroll();
      this.current = null;
    },
  };

  // A scroll of the region, or of the document in flow, under the pointer: the landing is read again and the line
  // placed again (COL-39), as one held at the sticky columns' end does not scroll with the cells. With no drag there is
  // no line, so a scroll writes no state and reruns no effect
  readonly follow = (): void => {
    // Made false, equivalent on screen: `move` returns with no drag, and the line effect the count reruns draws nothing
    // with no landing; only the work this guard saves is lost
    // Stryker disable next-line ConditionalExpression: see above
    if (this.current === null) return;
    this.grip.move(this.#last.x, this.#last.y);
    // `--` is equivalent: the count is only the line effect's dependency (`void drag.scrolled`); any change reruns it
    // Stryker disable next-line UpdateOperator: see above
    this.scrolled++;
  };

  // The mark of a header cell during a drag (COL-39): the dragged column's, and the landing edge of the column a release
  // would place it at, its end when the column moves later, its start when earlier
  markOf(id: string): "dragged" | "start" | "end" | null {
    const drag = this.current;
    if (drag === null) return null;
    if (drag.id === id) return "dragged";
    if (drag.over !== id) return null;
    const orderIds = this.#host.orderIds();
    // Equal places are the dragged column's own, which returned above, so `>=` is equivalent. The directive also
    // disables `<=`, which swaps the marks and COL-39's rows kill
    // Stryker disable next-line EqualityOperator: equivalent, see above
    return orderIds.indexOf(id) > orderIds.indexOf(drag.id) ? "end" : "start";
  }

  // The column of the header cell, body cell or footer cell at a point of the viewport, null for anything else: outside
  // the table, the caption, the cell that spans the row when there are no rows, or a footer cell of the box or details
  // column, which names no column (FTR-09). The elements at the point include the cell's
  // ancestors, so a cell of another table that a cell's snippet holds is passed over for the cell that holds it. They
  // are read from the table's own root, which sees into a shadow root the table is in, where the document does not.
  // A grip shows only with the table, so the table is there. A sticky column is no place to land: no drop places a
  // column before or between the sticky ones, and none marks them (STK-07)
  #columnAt(x: number, y: number): string | null {
    const table = this.#host.table();
    const root = table?.getRootNode() as Document | ShadowRoot;
    const cell = root
      .elementsFromPoint(x, y)
      .find(
        (el) =>
          el.matches(".sdt-th, .sdt-row > .sdt-cell, tfoot > tr > td") &&
          el.closest("table") === table,
      );
    const id = cell ? columnOfCell(cell as HTMLTableCellElement) : null;
    // A drop on a sticky column is held by STK-07's drag rows in the browser (sticky-columns.spec.ts), which Stryker
    // does not run; `id !== null` made true is equivalent, as `pinned` holds only ids
    // Stryker disable next-line ConditionalExpression,EqualityOperator: see above
    return id !== null && this.#host.pinned().includes(id) ? null : id;
  }

  #stopScroll(): void {
    this.#cancelFrame?.();
    this.#cancelFrame = null;
    this.#entered = null;
    this.#carry = 0;
  }

  // The band of COL-47 in viewport pixels: the scroller's visible box from the inline end of the sticky header cells,
  // cut to the table's visible block extent. A grip shows only with the table and its region
  #band(): Band {
    const table = this.#host.table() as HTMLTableElement;
    const box = table.getBoundingClientRect();
    const scroller = this.#host.region() as HTMLDivElement;
    const { flow } = this.#host;
    // Cut to the viewport, so a region wider than it has its zones where the pointer can reach them
    const views = [
      viewport(0, scroller),
      box,
      ...(flow() ? [] : [innerBox(scroller)]),
    ];
    const band = {
      left: Math.max(...views.map((view) => view.left)),
      right: Math.min(...views.map((view) => view.right)),
      top: Math.max(...views.map((view) => view.top)),
      bottom: Math.min(...views.map((view) => view.bottom)),
    };
    const rtl = getComputedStyle(table).direction === "rtl";
    for (const cell of table.querySelectorAll(":scope > thead .sdt-sticky")) {
      const edge = cell.getBoundingClientRect();
      if (rtl) band.right = Math.min(band.right, edge.left);
      else band.left = Math.max(band.left, edge.right);
    }
    return band;
  }

  // The pointer is in a zone or past its outer line: a step at full ramp would move
  #inZone(at = this.#band()): boolean {
    return scrollStep(this.#last.x, this.#last.y, at, 400, 50) !== 0;
  }

  // The window the table is in: a page can mount it into a frame's
  get #window(): Window {
    const table = this.#host.table() as HTMLTableElement;
    return table.ownerDocument.defaultView as Window;
  }

  #position(): number {
    return this.#host.flow()
      ? this.#window.scrollX
      : (this.#host.region() as HTMLDivElement).scrollLeft;
  }

  // A pointer move: outside the zones it arms them; in one, armed, it starts the loop unless it runs
  #armScroll(): void {
    const zoned = this.#inZone();
    this.#armed ||= !zoned;
    if (this.#armed && zoned && this.#cancelFrame === null) this.#nextStep();
  }

  #nextStep(): void {
    const table = this.#host.table() as HTMLTableElement;
    this.#cancelFrame = nextFrame(table, this.#autoScroll);
  }

  // The next frame is asked for first, so a move the frame itself causes (follow) finds the loop running
  readonly #autoScroll = (now: number): void => {
    if (this.current === null) return this.#stopScroll();
    const at = this.#band();
    if (!this.#inZone(at)) return this.#stopScroll();
    this.#nextStep();
    if (this.#entered === null) this.#entered = this.#previous = now;
    this.#carry += scrollStep(
      this.#last.x,
      this.#last.y,
      at,
      now - this.#entered,
      now - this.#previous,
    );
    this.#previous = now;
    const whole = Math.trunc(this.#carry);
    this.#carry -= whole;
    if (whole !== 0) this.#scrollOn(whole);
  };

  // Scrolls by whole pixels; at the scroller's end the scroll stops, and the next pointer move starts it again. The
  // document scrolls only while the table reaches past the viewport on that side: a page wider for other content
  // does not move under a table that is all in view
  #scrollOn(by: number): void {
    const before = this.#position();
    const step = { left: by, behavior: "instant" } as const;
    const flow = this.#host.flow();
    if (!flow) (this.#host.region() as HTMLDivElement).scrollBy(step);
    else if (this.#beyond(by)) this.#window.scrollBy(step);
    if (this.#position() === before) this.#stopScroll();
    else if (flow) this.follow();
  }

  #beyond(by: number): boolean {
    const table = this.#host.table() as HTMLTableElement;
    const box = table.getBoundingClientRect();
    // `>=` is equivalent: scrollOn is only called with `whole !== 0`, so `by` is never 0
    // Stryker disable next-line EqualityOperator: see above
    return by > 0 ? box.right > viewport(0, table).right : box.left < 0;
  }
}
