import { untrack } from "svelte";
import type { DataTableColumnState, DataTableMessages } from "./types.ts";
import type { Resize } from "./widths.ts";

// What the words of a move or a resize read of their table: the column state given, the columns in their display order
// (read only while the input is valid), whether the input has a fault, the messages, and a column's width and resize
export interface ColumnWordsHost {
  readonly columnState: () => DataTableColumnState | null | undefined;
  readonly columns: () => readonly { readonly id: string; label: string }[];
  readonly faulty: () => boolean;
  readonly words: () => Pick<
    DataTableMessages,
    "columnMoved" | "columnResized"
  >;
  readonly sizeOf: (id: string) => Resize | undefined;
}

// The announcement of a column's move (COL-12, COL-18) and of a press on the chooser's "Narrower" or "Wider" (#1759),
// one per table. Built only while a component initialises (its effects need that context)
export class ColumnWords {
  // The words of the last change that `columnState` showed, a new element per change, so each is added to the status
  // region once
  shown = $state({ text: "", key: 0 });
  // The change the chooser or a grip emitted, until the next `columnState`: its words, or undefined when that state does
  // not show it
  #awaited: (() => string | undefined) | null = null;
  readonly #host: ColumnWordsHost;

  constructor(host: ColumnWordsHost) {
    this.#host = host;
    // The first `columnState` after a change announces it if it shows it, and only then (COL-12); the entries of
    // its `order` and `widths` are read too, so a state the application changes in place counts as well
    $effect(() => {
      const state = host.columnState();
      for (const given of [state?.order, state?.widths])
        void Object.values(given ?? {});
      untrack(() => {
        const awaited = this.#awaited;
        this.#awaited = null;
        // An invalid `columns` is no list to read
        const text = host.faulty() ? undefined : awaited?.();
        if (text === undefined) return;
        this.shown = {
          text,
          // Any new key makes a new element
          // Stryker disable next-line ArithmeticOperator: equivalent, see above
          key: this.shown.key + 1,
        };
      });
    });
    // A fault ends the words, so a fault that comes and goes does not add them again (COL-12)
    $effect(() => {
      if (host.faulty()) this.shown.text = "";
    });
  }

  // A move of column `id` to index `to`. "Shows it" is the column at that place, which is all the words say, whatever
  // the application did with the other columns
  awaitMove(id: string, to: number): void {
    this.#awaited = () => {
      const columns = this.#host.columns();
      const column = columns[to];
      if (column?.id !== id) return undefined;
      const place = { position: to + 1, count: columns.length };
      return this.#host.words().columnMoved({ label: column.label, ...place });
    };
  }

  // A column's width and its resize for the chooser, whose press is announced; a separator says its own width
  readonly sizeOf = (id: string): Resize | undefined => {
    const size = this.#host.sizeOf(id);
    return (
      size && {
        now: size.now,
        resize: (width) => {
          this.#awaited = () => {
            const column = this.#host.columns().find((each) => each.id === id);
            return column && this.#host.sizeOf(id)?.now === width
              ? this.#host.words().columnResized({ label: column.label, width })
              : undefined;
          };
          size.resize(width);
        },
      }
    );
  };
}
