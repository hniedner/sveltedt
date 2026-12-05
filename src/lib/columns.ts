import type { DataTableColumnState } from "./types.ts";

// The whole next column state after a press on the chooser's box of column `id` (COL-05): a shown column's id is added
// to `hidden`, a hidden one's every occurrence leaves it (a column named twice is no fault, COL-25), and every other
// key and id is passed on as given, so the application stores the state as it is and never merges a partial change
export function nextColumnState(
  state: DataTableColumnState | null | undefined,
  id: string,
): DataTableColumnState {
  const hidden = state?.hidden ?? [];
  return {
    ...state,
    hidden: hidden.includes(id)
      ? hidden.filter((other) => other !== id)
      : [...hidden, id],
  };
}
