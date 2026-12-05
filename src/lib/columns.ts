import type { DataTableColumnState } from "./types.ts";

// The whole next column state after a press on the chooser's box of column `id` (COL-05). `hidden` is the list the
// table applies: the given one, or only its ids that name no column while it names every column (COL-25). A shown
// column's id is added to it, a hidden one's every occurrence leaves it (a column named twice is no fault), and every
// other key and id is passed on as given, so the application stores the state as it is and never merges a partial
// change
export function nextColumnState(
  state: DataTableColumnState | null | undefined,
  hidden: readonly string[],
  id: string,
): DataTableColumnState {
  return {
    ...state,
    hidden: hidden.includes(id)
      ? hidden.filter((other) => other !== id)
      : [...hidden, id],
  };
}

// The display order of the given column ids (COL-09): STUB, the given order
export function columnOrder(
  ids: readonly string[],
  order: readonly string[] | undefined,
): string[] {
  void order;
  return [...ids];
}

// The whole next column state after a move of column `id` one place (COL-08): STUB
export function movedColumnState(
  state: DataTableColumnState | null | undefined,
  order: readonly string[],
  id: string,
  step: -1 | 1,
): DataTableColumnState {
  void order;
  void id;
  void step;
  return { ...state, hidden: state?.hidden ?? [] };
}
