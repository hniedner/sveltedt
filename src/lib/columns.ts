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
