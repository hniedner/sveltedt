import type { DataTableColumnState } from "./types.ts";

// The whole next column state after a press on the chooser's checkbox of column `id` (COL-05). SKELETON: not yet the
// rule
export function nextColumnState(
  state: DataTableColumnState | null | undefined,
  id: string,
): DataTableColumnState {
  return { hidden: [id].slice(0, state ? 0 : 0) };
}
