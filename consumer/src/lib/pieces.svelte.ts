// A list of rows that comes in pieces until it is complete, for a table that sorts and searches it in the browser. The
// first rows show as soon as they are there. While the user has sorted the table, later pieces wait until the user asks
// for them or all are there, so no row moves under the reader; without a sort they join at the end, where they move none.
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

  // `next` fetches the piece that starts at row `from`; `sorted` says whether the user sorts the table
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
  async read(): Promise<void> {
    this.stop();
    const { signal } = (this.#running = new AbortController());
    this.state = "reading";
    try {
      do {
        const piece = await this.#next(this.#came.length, signal);
        if (signal.aborted) return;
        // A piece without rows before the end would be asked for again without end
        if (piece.rows.length === 0 && this.#came.length < piece.total)
          throw new Error("A piece came without rows.");
        this.#came = [...this.#came, ...piece.rows];
        this.total = piece.total;
        if (this.#came.length >= piece.total) this.state = "done";
        if (this.state === "done" || !this.#sorted()) this.show();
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
    this.show();
    void this.read();
  }

  // Ends the request that runs, as the page is left
  stop(): void {
    this.#running?.abort();
  }
}
