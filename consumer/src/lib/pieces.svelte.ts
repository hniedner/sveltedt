// A list of rows that comes in pieces until it is complete, for a table that sorts and searches it in the browser. The
// first rows show as soon as they are there. Without a sort, later ones join at the end and move none. While the table is
// sorted they can belong above the row being read, so they wait until the user asks for them, or until all are there:
// the rows then move once, instead of with every piece.
import { untrack } from "svelte";

export interface Piece<Row> {
  rows: Row[];
  // How many rows there are in all
  total: number;
}

export class Pieces<Row> {
  // The rows for the table, all that came, and how many there are in all: 0 before the first piece
  shown = $state.raw<Row[]>([]);
  #came = $state.raw<Row[]>([]);
  total = $state(0);
  state = $state<"reading" | "failed" | "done">("reading");
  readonly #next: (from: number, signal: AbortSignal) => Promise<Piece<Row>>;
  readonly #sorted: () => boolean;
  #running: AbortController | undefined;

  // `next` fetches the piece that starts at row `from`; `sorted` says whether the table is sorted
  constructor(
    next: (from: number, signal: AbortSignal) => Promise<Piece<Row>>,
    sorted: () => boolean,
  ) {
    this.#next = next;
    this.#sorted = sorted;
  }

  // How many rows came and wait
  get waiting(): number {
    return this.#came.length - this.shown.length;
  }

  show(): void {
    this.shown = this.#came;
  }

  // Reads on from the rows that are there: at the start, and after a failure. A piece still on its way is dropped
  read(): Promise<void> {
    // Untracked, so an effect that calls this does not run again with each piece
    return untrack(() => this.#read());
  }

  async #read(): Promise<void> {
    this.stop();
    const { signal } = (this.#running = new AbortController());
    this.state = "reading";
    try {
      do {
        const piece = await this.#next(this.#came.length, signal);
        if (signal.aborted) return;
        // Without rows before the end, or without the number of all, there would be no end to the asking
        if (!Number.isInteger(piece.total))
          throw new Error("A piece came without the number of all rows.");
        if (piece.rows.length === 0 && this.#came.length < piece.total)
          throw new Error("A piece came without rows.");
        this.#came = [...this.#came, ...piece.rows];
        this.total = piece.total;
        if (this.#came.length >= piece.total) this.state = "done";
        // The first rows show in any case: there is none yet that they could move
        if (this.state === "done" || this.shown.length === 0 || !this.#sorted())
          this.show();
      } while (this.state !== "done");
    } catch (error) {
      if (signal.aborted) return;
      console.error(error);
      this.state = "failed";
    }
  }

  // Starts from nothing, for another list or a new one
  restart(): void {
    this.#came = [];
    this.shown = [];
    this.total = 0;
    void this.read();
  }

  // Ends the request that runs, as the page is left
  stop(): void {
    this.#running?.abort();
  }
}
