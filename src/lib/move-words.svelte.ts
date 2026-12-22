import { untrack } from "svelte";
import type { DataTableColumnState } from "./types.ts";

// What the words of a move read of their table: the column state given, the columns' ids in their order (empty with a
// fault), whether the input has a fault, and the words for a column at a position
export interface MoveWordsHost {
  readonly columnState: () => DataTableColumnState | null | undefined;
  readonly orderIds: () => readonly string[];
  readonly faulty: () => boolean;
  readonly words: (place: { position: number; count: number }) => string;
}

// The announcement of a column's move, one per table (COL-12, COL-18). Built only while a component initialises (its
// effects need that context)
export class MoveWords {
  // The words of the last move that `columnState` showed, a new element per move, so each is added to the status region
  // once
  shown = $state({ text: "", key: 0 });
  // A move the chooser or a grip emitted, with the position it gives the column, until the next `columnState`
  #awaited: { id: string; position: number } | null = null;

  constructor(host: MoveWordsHost) {
    // The first `columnState` after a move announces it if it shows it, and only then (COL-12); its `order` is read too,
    // so a state the application changes in place counts as well. "Shows it" is the column at the position the move gave
    // it, which is all the words say, whatever the application did with the other columns
    $effect(() => {
      const state = host.columnState();
      void state?.order;
      untrack(() => {
        const awaited = this.#awaited;
        this.#awaited = null;
        const orderIds = host.orderIds();
        // With a fault the order is empty, so the position check returns
        if (awaited === null) return;
        const { id, position } = awaited;
        if (orderIds.indexOf(id) + 1 !== position) return;
        this.shown = {
          text: host.words({ position, count: orderIds.length }),
          // Any new key makes a new element
          // Stryker disable next-line ArithmeticOperator: equivalent, see above
          key: this.shown.key + 1,
        };
      });
    });
    // A fault ends the move words, so a fault that comes and goes does not add them again (COL-12)
    $effect(() => {
      if (host.faulty()) this.shown.text = "";
    });
  }

  await(id: string, position: number): void {
    this.#awaited = { id, position };
  }
}
