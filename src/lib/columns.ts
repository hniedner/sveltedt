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

// The display order of the given column ids (COL-09): the ids of `order` that name a given column, each at its first
// place, then the given columns it does not name, in their given order. An id that names no column or a repeat changes
// nothing, so a stored order outlives a release that adds or removes a column (COL-25)
export function columnOrder(
  ids: readonly string[],
  order: readonly string[] | null | undefined,
): string[] {
  // null is no order, as an absent one (COL-25 checks only an order that is given)
  const named = order ?? [];
  const rank = (id: string) => {
    const at = named.indexOf(id);
    return at === -1 ? named.length + ids.indexOf(id) : at;
  };
  return [...ids].sort((a, b) => rank(a) - rank(b));
}

// The whole next column state after a move of column `id` one place earlier (-1) or later (1) in `order`, the display
// order the table applies (COL-08): the next `order` lists every given column once and no other id; `hidden` and every
// other key are passed on as given. The chooser offers no move past either end (COL-10)
export function movedColumnState(
  state: DataTableColumnState | null | undefined,
  order: readonly string[],
  id: string,
  step: -1 | 1,
): DataTableColumnState {
  const next = order.filter((other) => other !== id);
  next.splice(order.indexOf(id) + step, 0, id);
  return { ...state, hidden: state?.hidden ?? [], order: next };
}
